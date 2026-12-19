<?php
/** API of "My website" (studio) and "Websites" (admin). Loaded by api.php. */

function site_out(array $u, string $msg = ''): void {
    $s = site_of($u);
    out(['site' => [
        'slug' => $s['slug'], 'design' => $s['design'], 'color' => $s['color'], 'headline' => $s['headline'], 'tagline' => $s['tagline'], 'city' => $s['city'], 'about' => $s['about'],
        'services' => site_services($s), 'show_phone' => (int)$s['show_phone'] === 1, 'show_email' => (int)$s['show_email'] === 1, 'permission' => (int)$s['permission'] === 1,
        'cover' => (int)$s['cover'], 'live' => (int)$s['live'] === 1, 'blocked' => (int)$s['blocked'] === 1, 'public' => site_is_public($s),
        'prefix' => base_url() . (clean_urls() ? '/s/' : '/studio.php?s='), 'path_url' => site_path_url($s), 'url' => site_public_url($s),
        'domain' => site_domain_info($s), 'ips' => $s['domain'] !== '' ? server_ips() : [],
    ], 'photos' => site_photos((int)$u['id']), 'designs' => SITE_DESIGNS, 'colors' => SITE_COLORS, 'cats' => SITE_CATS, 'max_photos' => SITE_MAX_PHOTOS] + ($msg !== '' ? ['message' => $msg] : []));
}

function route_site(): void { site_out(require_user()); }

function route_site_save(): void {
    $u = require_user();
    $s = site_of($u);
    $slug = clean_slug(str_in('slug', 60));
    if (strlen($slug) < 3) fail('Website address needs at least 3 English letters or numbers.');
    if (slug_taken($slug, (int)$u['id'])) fail('This website address is already taken. Please choose another one.');
    $design = str_in('design', 20);
    $color = strtolower(str_in('color', 7));
    $services = [];
    foreach (array_slice((array)(input()['services'] ?? []), 0, 10) as $x) {
        if (!is_array($x)) continue;
        $f = fn($k, $max) => mb_substr(trim((string)($x[$k] ?? '')), 0, $max);
        if ($f('n', 60) !== '') $services[] = ['n' => $f('n', 60), 'd' => $f('d', 160), 'p' => $f('p', 30)];
    }
    db()->prepare('UPDATE sites SET slug = ?, design = ?, color = ?, headline = ?, tagline = ?, city = ?, about = ?, services = ?, show_phone = ?, show_email = ?, permission = ?, updated_at = ? WHERE user_id = ?')
        ->execute([$slug, in_array($design, SITE_DESIGNS, true) ? $design : $s['design'], in_array($color, SITE_COLORS, true) ? $color : $s['color'], str_in('headline', 80), str_in('tagline', 140), str_in('city', 60),
            str_in('about', 1500), json_encode($services, JSON_UNESCAPED_UNICODE), int_in('show_phone') ? 1 : 0, int_in('show_email') ? 1 : 0, int_in('permission') ? 1 : 0, time(), $u['id']]);
    site_out($u, 'Website saved.');
}

function route_site_launch(): void {
    $u = require_user();
    $s = site_of($u);
    if (!int_in('on')) {
        db()->prepare('UPDATE sites SET live = 0 WHERE user_id = ?')->execute([$u['id']]);
        site_out($u, 'Website is off. Nothing was deleted.');
    }
    require_plan($u);
    if ((int)$s['blocked'] === 1) fail('This website was stopped by the admin. Please contact us.', 403);
    if ($s['headline'] === '') fail('Write a headline first.');
    if (count(site_photos((int)$u['id'])) < SITE_MIN_PHOTOS) fail('Add at least ' . SITE_MIN_PHOTOS . ' portfolio photos first.');
    if ((int)$s['permission'] !== 1) fail('Please confirm that you have permission to show these photos.');
    $phone = (int)$s['show_phone'] === 1 && ($s['studio_phone'] !== '' || $s['phone'] !== '');
    if (!$phone && (int)$s['show_email'] !== 1 && (int)$s['enquiry_on'] !== 1) fail('Show your number, email or the enquiry form, so clients can reach you.');
    db()->prepare('UPDATE sites SET live = 1, launched_at = CASE WHEN launched_at = 0 THEN ? ELSE launched_at END WHERE user_id = ?')->execute([time(), $u['id']]);
    site_out($u, 'Your website is live.');
}

function route_site_photo_add(): void {
    $u = require_user();
    site_of($u);
    $c = db()->prepare('SELECT COUNT(*), COALESCE(MAX(sort), 0) FROM site_photos WHERE user_id = ?');
    $c->execute([$u['id']]);
    [$count, $sort] = $c->fetch(PDO::FETCH_NUM);
    if ((int)$count >= SITE_MAX_PHOTOS) fail('You can show up to ' . SITE_MAX_PHOTOS . ' photos. Remove one to add another.');
    $file = save_image_upload('photo', 'site_photos', 's' . $u['id'], 6 * 1048576);
    if ($file === '') fail('Please choose a photo.');
    $thumb = '';
    try { $thumb = empty($_FILES['thumb']) || $_FILES['thumb']['size'] > 2 * 1048576 || !@getimagesize($_FILES['thumb']['tmp_name']) ? '' : save_image_upload('thumb', 'site_photos', 't' . $u['id'], 2 * 1048576); } catch (Throwable $e) {}
    [$w, $h] = getimagesize(sg_data_dir() . '/' . $file);
    $cat = str_in('cat', 30);
    db()->prepare('INSERT INTO site_photos (user_id, file, thumb, cat, w, h, sort) VALUES (?, ?, ?, ?, ?, ?, ?)')->execute([$u['id'], $file, $thumb, in_array($cat, SITE_CATS, true) ? $cat : '', max(1, $w), max(1, $h), (int)$sort + 1]);
    out(['id' => (int)db()->lastInsertId()]);
}

function route_site_photo_edit(): void {
    $u = require_user();
    $st = db()->prepare('SELECT * FROM site_photos WHERE id = ? AND user_id = ?');
    $st->execute([int_in('id'), $u['id']]);
    $p = $st->fetch();
    if (!$p) fail('Photo not found.', 404);
    switch (str_in('action', 20)) {
        case 'cat':
            $cat = str_in('cat', 30);
            db()->prepare('UPDATE site_photos SET cat = ? WHERE id = ?')->execute([in_array($cat, SITE_CATS, true) ? $cat : '', $p['id']]);
            break;
        case 'cover':
            db()->prepare('UPDATE sites SET cover = ? WHERE user_id = ?')->execute([$p['id'], $u['id']]);
            break;
        case 'first':
            db()->prepare('UPDATE site_photos SET sort = (SELECT MIN(sort) - 1 FROM site_photos WHERE user_id = ?) WHERE id = ?')->execute([$u['id'], $p['id']]);
            break;
        case 'delete':
            db()->prepare('DELETE FROM site_photos WHERE id = ?')->execute([$p['id']]);
            db()->prepare('UPDATE sites SET cover = 0 WHERE user_id = ? AND cover = ?')->execute([$u['id'], $p['id']]);
            foreach ([$p['file'], $p['thumb']] as $f) if ($f !== '') @unlink(sg_data_dir() . '/' . $f);
            break;
        default: fail('Unknown action.');
    }
    site_out($u);
}

/** Puts a domain on a studio's website. It stays "waiting" until the admin approves it. */
function site_set_domain(array $s, string $raw): void {
    if (trim($raw) === '') {
        db()->prepare("UPDATE sites SET domain = '', domain_status = '', domain_dns = 0, domain_ssl = 0, domain_note = '', domain_checked = 0 WHERE user_id = ?")->execute([$s['user_id']]);
        return;
    }
    $d = clean_domain($raw);
    if ($d === '') fail('Please write the domain like vermafilms.com');
    if (is_our_domain($d)) fail('Please use your own domain.');
    if ($d === $s['domain']) return;
    $st = db()->prepare('SELECT 1 FROM sites WHERE domain = ? AND user_id != ?');
    $st->execute([$d, $s['user_id']]);
    if ($st->fetchColumn()) fail('This domain is already used by another studio. Please contact us.');
    db()->prepare("UPDATE sites SET domain = ?, domain_status = 'waiting', domain_dns = 0, domain_ssl = 0, domain_note = '', domain_checked = 0 WHERE user_id = ?")->execute([$d, $s['user_id']]);
}

function route_site_domain(): void {
    $u = require_user();
    if (str_in('domain', 120) !== '') require_plan($u);
    site_set_domain(site_of($u), str_in('domain', 120));
    site_out($u, str_in('domain', 120) === '' ? 'Domain removed.' : 'Domain saved. Now add the two records below.');
}

function route_site_domain_check(): void {
    $u = require_user();
    $s = site_of($u);
    if ($s['domain'] === '') fail('Add your domain first.');
    if (time() - (int)$s['domain_checked'] < 10) fail('Checked just now. Please wait a few seconds.');
    $r = domain_check($s);
    site_out($u, $r['dns'] ? 'Domain is pointing to us.' : $r['note']);
}

/** Enquiry form of a photographer's website. */
function route_site_enquiry(): void {
    $s = site_find('s.slug = ?', [str_in('s', 60)]);
    if (!$s || !site_is_public($s)) fail('This website is not active now.', 404);
    if ((int)$s['enquiry_on'] !== 1) fail('This studio is not taking enquiries here.', 403);
    save_enquiry((int)$s['user_id'], 'My website');
}

// ----------------------------------------------------------------- admin

function route_admin_sites(): void {
    require_admin();
    $rows = db()->query(SITE_SELECT . ' ORDER BY (s.domain != \'\' AND s.domain_status = \'waiting\') DESC, s.live DESC, s.updated_at DESC LIMIT 1000')->fetchAll();
    out(['sites' => array_map(fn($s) => ['id' => (int)$s['user_id'], 'title' => site_title($s), 'email' => $s['email'], 'phone' => $s['phone'], 'live' => (int)$s['live'] === 1, 'blocked' => (int)$s['blocked'] === 1, 'public' => site_is_public($s),
        'url' => site_public_url($s), 'path_url' => site_path_url($s), 'slug' => $s['slug'], 'launched_at' => (int)$s['launched_at'], 'domain' => site_domain_info($s)], $rows),
        'ips' => server_ips(), 'server_ip' => setting('server_ip')]);
}

function route_admin_site_action(): void {
    require_admin();
    $action = str_in('action', 20);
    if ($action === 'server_ip') {
        $ip = str_in('ip', 45);
        if ($ip !== '' && !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) fail('Please enter an IP address like 123.45.67.89');
        set_setting('server_ip', $ip);
        out(['message' => 'Server IP saved.']);
    }
    $s = site_find('s.user_id = ?', [int_in('id')]);
    if (!$s) fail('Website not found.', 404);
    $set = fn(string $col, $v) => db()->prepare("UPDATE sites SET $col = ? WHERE user_id = ?")->execute([$v, $s['user_id']]);
    if (in_array($action, ['check', 'approve', 'domain_off'], true) && $s['domain'] === '') fail('This studio has no domain.');
    switch ($action) {
        case 'block': $set('blocked', 1); out(['message' => 'Website stopped.']);
        case 'unblock': $set('blocked', 0); out(['message' => 'Website allowed again.']);
        case 'domain': site_set_domain($s, str_in('domain', 120)); out(['message' => str_in('domain', 120) === '' ? 'Domain removed.' : 'Domain added.']);
        case 'check': $r = domain_check($s); out(['message' => $r['dns'] ? ($r['ssl'] ? 'DNS and SSL are correct.' : 'DNS is correct. SSL is not on yet: turn it on in hPanel.') : $r['note']]);
        case 'approve':
            $r = domain_check($s);
            if (!$r['dns']) fail('DNS is not correct yet. ' . $r['note']);
            if (!$r['ssl']) fail('SSL is not on yet. Add the domain in Hostinger and turn on SSL, then approve.');
            $set('domain_status', 'live');
            out(['message' => $s['domain'] . ' is live.']);
        case 'domain_off': $set('domain_status', 'off'); out(['message' => 'Domain turned off.']);
    }
    fail('Unknown action.');
}
