<?php
/** A photographer's own public website: data, addresses, and who may see it. Shown by studio.php (or index.php on the photographer's own domain). */

const SITE_DESIGNS = ['classic', 'portrait', 'festive'];
/** Dark enough for white text on all of them. */
const SITE_COLORS = ['#173f36', '#5a0f2c', '#1d2f52', '#26262a', '#86361a', '#4a2553'];
const SITE_CATS = ['Wedding', 'Pre-wedding', 'Engagement', 'Haldi', 'Mehndi', 'Baraat', 'Reception', 'Birthday', 'Baby', 'Portrait', 'Event'];
const SITE_MAX_PHOTOS = 60;
const SITE_MIN_PHOTOS = 3;

const SITE_SELECT = "SELECT s.*, u.name AS person, u.email, u.phone, u.studio_name, u.studio_phone, u.studio_insta, u.studio_logo, u.enquiry_on FROM sites s JOIN users u ON u.id = s.user_id";

function site_find(string $where, array $args): ?array {
    $st = db()->prepare(SITE_SELECT . ' WHERE ' . $where);
    $st->execute($args);
    return $st->fetch() ?: null;
}

function site_title(array $s): string { return $s['studio_name'] !== '' ? $s['studio_name'] : $s['person']; }

/** Launched, not stopped by the admin, and the studio's plan is running. */
function site_is_public(array $s): bool {
    return (int)$s['live'] === 1 && (int)$s['blocked'] === 0 && owner_service_on((int)$s['user_id']);
}

function site_photos(int $uid): array {
    $st = db()->prepare('SELECT id, cat, w, h FROM site_photos WHERE user_id = ? ORDER BY sort, id');
    $st->execute([$uid]);
    return array_map(fn($p) => ['id' => (int)$p['id'], 'cat' => $p['cat'], 'w' => (int)$p['w'], 'h' => (int)$p['h']], $st->fetchAll());
}

function site_services(array $s): array {
    $l = json_decode((string)$s['services'], true);
    return is_array($l) ? $l : [];
}

/** Address on this website: /s/verma-films */
function site_path_url(array $s): string {
    return base_url() . (clean_urls() ? '/s/' : '/studio.php?s=') . $s['slug'];
}

/** The address to give out: the studio's own domain once it is live. */
function site_public_url(array $s): string {
    return $s['domain'] !== '' && $s['domain_status'] === 'live' ? 'https://' . $s['domain'] . '/' : site_path_url($s);
}

function clean_slug(string $s): string {
    $s = preg_replace('/[^a-z0-9]+/', '-', strtolower($s));
    return trim(substr(trim($s, '-'), 0, 40), '-');
}

function slug_taken(string $slug, int $uid): bool {
    $st = db()->prepare('SELECT 1 FROM sites WHERE slug = ? AND user_id != ?');
    $st->execute([$slug, $uid]);
    return (bool)$st->fetchColumn();
}

/** The studio's website row; made on first use with an address from the studio name. */
function site_of(array $u): array {
    $s = site_find('s.user_id = ?', [$u['id']]);
    if ($s) return $s;
    $slug = clean_slug($u['studio_name'] ?: $u['name']);
    if (strlen($slug) < 3) $slug = 'studio-' . $u['id'];
    if (slug_taken($slug, (int)$u['id'])) $slug = clean_slug(substr($slug, 0, 30) . '-' . $u['id']);
    if (slug_taken($slug, (int)$u['id'])) $slug = 'studio-' . $u['id'] . '-' . bin2hex(random_bytes(2));
    db()->prepare('INSERT OR IGNORE INTO sites (user_id, slug, updated_at) VALUES (?, ?, ?)')->execute([$u['id'], $slug, time()]);
    return site_find('s.user_id = ?', [$u['id']]);
}

// ----------------------------------------------------------------- own domains

/** "https://www.VermaFilms.com/x" → "vermafilms.com"; '' when it is not a domain name. */
function clean_domain(string $d): string {
    $d = preg_replace('#^[a-z]+://#', '', strtolower(trim($d)));
    $d = preg_replace('/^www\./', '', preg_replace('/[\/?#:].*$/', '', $d));
    return strlen($d) <= 100 && preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/', $d) ? $d : '';
}

function request_host(): string {
    return preg_replace('/:\d+$/', '', strtolower((string)($_SERVER['HTTP_HOST'] ?? '')));
}

/** Studio whose own domain this request came to, or null on our own address. Only domains the admin approved count. */
function site_for_host(): ?array {
    static $s = false;
    if ($s !== false) return $s;
    $h = preg_replace('/^www\./', '', request_host());
    return $s = $h === '' ? null : site_find("s.domain = ? AND s.domain != '' AND s.domain_status IN ('live', 'off')", [$h]);
}

/** Our own address, or a part of our own domain, can never be given to a studio. */
function is_our_domain(string $d): bool {
    $host = preg_replace('/^www\./', '', request_host());
    $p = explode('.', $host);
    $n = count($p);
    $base = implode('.', array_slice($p, $n >= 3 && strlen($p[$n - 2]) <= 3 ? -3 : -2));   // example.com, example.co.in
    return $d === $host || $d === $base || str_ends_with($d, '.' . $base);
}

/** IP address the photographer's domain must point to. */
function server_ips(): array {
    $own = setting('server_ip');
    if ($own !== '') return [$own];
    $h = request_host();
    return filter_var($h, FILTER_VALIDATE_IP) ? [$h] : (@gethostbynamel($h) ?: []);
}

/** Looks at the domain's DNS and, if it points here, its SSL certificate. */
function domain_check(array $s): array {
    $d = $s['domain'];
    $want = server_ips();
    $root = @gethostbynamel($d) ?: [];
    $www = @gethostbynamel('www.' . $d) ?: [];
    $okRoot = (bool)array_intersect($root, $want);
    $okWww = (bool)array_intersect($www, $want);
    $dns = $okRoot && $okWww;
    $note = $dns ? '' : (!$okRoot ? ($root ? "$d points to " . $root[0] . ', not to us.' : "No A record found for $d.") : ($www ? "www.$d points to " . $www[0] . ', not to us.' : "No record found for www.$d."));
    $ssl = false;
    if ($dns) {
        $c = @stream_socket_client("ssl://$d:443", $en, $es, 5, STREAM_CLIENT_CONNECT, stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $d]]));
        if ($c) { $ssl = true; fclose($c); }
    }
    db()->prepare('UPDATE sites SET domain_dns = ?, domain_ssl = ?, domain_note = ?, domain_checked = ? WHERE user_id = ? AND domain = ?')->execute([(int)$dns, (int)$ssl, $note, time(), $s['user_id'], $d]);
    return ['dns' => $dns, 'ssl' => $ssl, 'note' => $note];
}

function site_domain_info(array $s): array {
    return ['name' => $s['domain'], 'status' => $s['domain_status'], 'dns' => (int)$s['domain_dns'] === 1, 'ssl' => (int)$s['domain_ssl'] === 1, 'note' => $s['domain_note'], 'checked' => (int)$s['domain_checked']];
}

/** Account deleted: its website, photos and domain go too. */
function site_wipe(int $uid): void {
    $st = db()->prepare('SELECT file, thumb FROM site_photos WHERE user_id = ?');
    $st->execute([$uid]);
    foreach ($st->fetchAll() as $p) foreach ([$p['file'], $p['thumb']] as $f) if ($f !== '') @unlink(sg_data_dir() . '/' . $f);
    db()->prepare('DELETE FROM site_photos WHERE user_id = ?')->execute([$uid]);
    db()->prepare('DELETE FROM sites WHERE user_id = ?')->execute([$uid]);
}
