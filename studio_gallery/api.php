<?php
/**
 * Studio Gallery – JSON API used by app.html (users), share.html (clients) and admin.html (admin).
 * Route: api.php?r=<route>
 */
define('SG', 1);
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/smugmug.php';
require __DIR__ . '/lib/razorpay.php';
require __DIR__ . '/lib/studio_site.php';
require __DIR__ . '/lib/site_api.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/jobs.php';
require __DIR__ . '/lib/security.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: SAMEORIGIN');

// ================================================================= public

function route_me(): void {
    ensure_htaccess();
    jobs_soon();
    $u = current_user();
    $setup = setup_open();
    if ($setup) setup_code();   // writes SETUP_CODE.php next to admin.html
    out([
        'user' => $u ? public_user($u) : null,
        'csrf' => $_SESSION['csrf'],
        'site' => site_info(),
        'setup_needed' => $setup,
        'setup_reset' => $setup && admin_exists(),
        // only before the first admin exists: tell the owner exactly where SETUP_CODE.php was written
        'setup_file' => $setup ? (admin_exists() ? 'SETUP_CODE.php' : __DIR__ . '/SETUP_CODE.php') : null,
    ]);
}

function site_info(): array {
    return [
        'name' => setting('site_name', 'Studio Gallery'),
        'support_whatsapp' => setting('support_whatsapp'),
        'support_email' => setting('support_email'),
        'support_phone' => setting('show_phone') === '1' ? setting('support_phone') : '',
        'trial_days' => (int)setting('trial_days', '0'),
        'keep_days' => keep_days(),
        'smug_connected' => smug_connected(),
        'mail_ready' => mail_ready(),
        'payments_ready' => rz_ready(),
        'pay_mode' => pay_mode(),
        'manual_ready' => setting('upi_id') !== '' || upi_qr_file() !== '',
    ];
}

function route_plans(): void {
    $rows = db()->query('SELECT id, name, price_paise, mrp_paise, offer_label, days, storage, description FROM plans WHERE active = 1 ORDER BY sort, price_paise')->fetchAll();
    out(['plans' => array_map(fn($p) => ['id' => (int)$p['id'], 'price_paise' => (int)$p['price_paise'], 'days' => (int)$p['days'],
        'mrp_paise' => (int)$p['mrp_paise'] > (int)$p['price_paise'] ? (int)$p['mrp_paise'] : 0] + $p, $rows)]);
}

function route_register(): void {
    $name = str_in('name', 80);
    $email = strtolower(str_in('email', 120));
    $phone = preg_replace('/[^0-9+]/', '', str_in('phone', 20));
    $pass = (string)(input()['password'] ?? '');
    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Please enter your name and a valid email.');
    if (strlen(preg_replace('/\D/', '', $phone)) < 10) fail('Please enter a valid mobile number.');
    if (strlen($pass) < 8) fail('Password must be at least 8 characters.');
    db()->prepare('DELETE FROM signups WHERE at < ?')->execute([time() - 3600]);
    $c = db()->prepare('SELECT COUNT(*) FROM signups WHERE ip = ?');
    $c->execute([client_ip()]);
    if ((int)$c->fetchColumn() >= 10) fail('Too many new accounts from this connection. Please try again after one hour.', 429);
    $st = db()->prepare('SELECT 1 FROM users WHERE email = ?');
    $st->execute([$email]);
    if ($st->fetchColumn()) fail('An account with this email already exists. Please log in.');
    db()->prepare('INSERT INTO signups (ip, at) VALUES (?, ?)')->execute([client_ip(), time()]);
    $trial = max(0, (int)setting('trial_days', '0'));
    // One free trial for one mobile number
    $st = db()->prepare("SELECT 1 FROM users WHERE substr(phone, -10) = ?");
    $st->execute([substr(preg_replace('/\D/', '', $phone), -10)]);
    if ($st->fetchColumn()) $trial = 0;
    db()->prepare('INSERT INTO users (email, name, phone, pass_hash, created_at, last_login_at, plan_expires_at, studio_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$email, $name, $phone, password_hash($pass, PASSWORD_DEFAULT), time(), time(), $trial ? time() + $trial * 86400 : 0, str_in('studio_name', 60)]);
    if ($trial) after_answer(fn() => send_mail($email, 'Welcome to ' . site_name(), "Hello $name,\n\nYour account is ready and your free trial runs for $trial days, till " . date('d M Y', time() + $trial * 86400) . ". Upload complete weddings, share one private link with each couple and receive their album selection.\n\nWe will email you before the trial ends.\n\n" . site_name_line()));
    sign_in((int)db()->lastInsertId());
    out(['user' => public_user(current_user_fresh())]);
}

function current_user_fresh(): array {
    $st = db()->prepare('SELECT * FROM users WHERE id = ?');
    $st->execute([(int)$_SESSION['uid']]);
    return $st->fetch();
}

function route_login(): void {
    $email = strtolower(str_in('email', 120));
    if (too_many_fails($email)) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    $st = db()->prepare('SELECT * FROM users WHERE email = ?');
    $st->execute([$email]);
    $u = $st->fetch();
    if (!$u || !password_verify((string)(input()['password'] ?? ''), $u['pass_hash'])) {
        note_fail($email);
        if ($u && $u['role'] === 'admin') audit('Wrong admin password', device_name(), $email);
        fail('Wrong email or password.', 401);
    }
    if ($u['status'] !== 'active') fail('Your account is blocked. Please contact the admin.', 403);
    finish_login($u);
}

function route_logout(): void {
    $_SESSION = ['csrf' => bin2hex(random_bytes(16))];
    session_regenerate_id(true);
    out();
}

function route_setup_admin(): void {
    if (!setup_open()) fail('Admin already exists. Please log in.');
    if (too_many_fails()) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    $given = clean_setup_code(str_in('code', 200));
    if (!hash_equals(setup_code(), $given)) {
        note_fail();
        fail('Wrong setup code (you entered ' . strlen($given) . ' characters, it must be 8). Open SETUP_CODE.php in File Manager (same folder as admin.html), refresh it, and copy the code after "setup code:".');
    }
    $name = str_in('name', 80);
    $email = strtolower(str_in('email', 120));
    $pass = (string)(input()['password'] ?? '');
    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) fail('Enter name, valid email and a password of at least 8 characters.');
    $st = db()->prepare('SELECT id, role FROM users WHERE email = ?');
    $st->execute([$email]);
    $has = $st->fetch();
    if ($has && $has['role'] !== 'admin' && admin_exists()) fail('This email belongs to a studio account. Please use another email for the admin.');
    $id = $has ? $has['id'] : 0;
    // Reset with a new email: the same admin account gets it, no second admin
    if (!$id) $id = db()->query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")->fetchColumn();
    if ($id) db()->prepare("UPDATE users SET role = 'admin', name = ?, email = ?, pass_hash = ?, status = 'active', totp_secret = '', totp_on = 0, backup_codes = '' WHERE id = ?")->execute([$name, $email, password_hash($pass, PASSWORD_DEFAULT), $id]);
    else {
        db()->prepare("INSERT INTO users (email, name, pass_hash, role, created_at, last_login_at) VALUES (?, ?, ?, 'admin', ?, ?)")
            ->execute([$email, $name, password_hash($pass, PASSWORD_DEFAULT), time(), time()]);
        $id = db()->lastInsertId();
    }
    @unlink(__DIR__ . '/SETUP_CODE.php');
    @unlink(__DIR__ . '/RESET_ADMIN.txt');
    set_setting('setup_code', '');
    audit('Admin login set with the setup code', device_name(), $email);
    sign_in((int)$id);
    out();
}

// ================================================================= user

function route_change_password(): void {
    $u = require_user();
    if (too_many_fails($u['email'])) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    if (!password_verify((string)(input()['current'] ?? ''), $u['pass_hash'])) { note_fail($u['email']); fail('Current password is wrong.'); }
    $new = (string)(input()['new'] ?? '');
    if (strlen($new) < 8) fail('New password must be at least 8 characters.');
    db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
    unset($_SESSION['pw']);   // stay logged in here
    if ($u['role'] === 'admin') audit('Admin password changed');
    out(['message' => 'Password changed. Other devices are logged out.']);
}

// ----------------------------------------------------------------- studio branding + enquiries

/** My profile: the account's own name and mobile, plus the studio name, logo and contacts a client sees on its galleries. */
function route_studio_save(): void {
    $u = require_user();
    $name = str_in('name', 80);
    if ($name === '') fail('Please enter your name.');
    $mobile = preg_replace('/[^0-9+]/', '', str_in('phone', 20));
    $md = strlen(preg_replace('/\D/', '', $mobile));
    // An account without a number (the admin) may stay without one
    if (($mobile !== '' || (string)$u['phone'] !== '') && ($md < 10 || $md > 15)) fail('Please enter a valid mobile number.');
    $phone = preg_replace('/[^0-9+]/', '', str_in('studio_phone', 20));
    $digits = strlen(preg_replace('/\D/', '', $phone));
    if ($phone !== '' && ($digits < 10 || $digits > 15)) fail('Please enter the full number for clients (10 digits).');
    $insta = preg_replace('#^(https?://)?(www\.)?instagram\.com/|^@#i', '', str_in('studio_insta', 120));
    $insta = preg_replace('#[/?].*$#', '', $insta);
    if ($insta !== '' && !preg_match('/^[A-Za-z0-9._]{1,30}$/', $insta)) fail('Please check the Instagram name.');
    $logo = save_image_upload('logo', 'studio_logos', 'u' . $u['id'], 2 * 1048576);
    $old = (string)$u['studio_logo'];
    $poster = save_image_upload('poster', 'studio_logos', 'p' . $u['id'], 6 * 1048576);
    $oldPoster = (string)$u['studio_poster'];
    $keepPoster = $poster !== '' ? $poster : (int_in('remove_poster') ? '' : $oldPoster);
    $keep = $logo !== '' ? $logo : (int_in('remove_logo') ? '' : $old);
    db()->prepare('UPDATE users SET name = ?, phone = ?, studio_name = ?, studio_phone = ?, studio_insta = ?, studio_logo = ?, studio_poster = ?, enquiry_on = ?, show_email = ?, show_phone = ? WHERE id = ?')
        ->execute([$name, $mobile, str_in('studio_name', 60), $phone, $insta, $keep, $keepPoster, int_in('enquiry_on') ? 1 : 0, int_in('show_email') ? 1 : 0, int_in('show_phone') ? 1 : 0, $u['id']]);
    if ($old !== '' && $old !== $keep) @unlink(sg_data_dir() . '/' . $old);
    if ($oldPoster !== '' && $oldPoster !== $keepPoster) @unlink(sg_data_dir() . '/' . $oldPoster);
    out(['message' => 'Profile saved. Your client links are updated.']);
}

/** Logo and poster: the studio itself, or a client with a working gallery link. */
function send_studio_image(string $column): void {
    if (($_GET['t'] ?? '') !== '') {
        $g = gallery_by_token();
        $st = db()->prepare("SELECT $column FROM users WHERE id = ?");
        $st->execute([$g['user_id']]);
        $file = (string)$st->fetchColumn();
    } else $file = (string)require_user()[$column];
    session_write_close();
    send_private_image($file === '' ? '' : sg_data_dir() . '/' . $file);
}

function route_studio_logo(): void { send_studio_image('studio_logo'); }

function route_studio_poster(): void { send_studio_image('studio_poster'); }

function route_gallery_cover(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    $st = db()->prepare('SELECT id FROM media WHERE id = ? AND gallery_id = ? AND is_video = 0');
    $st->execute([int_in('mid'), $g['id']]);
    $mid = (int)$st->fetchColumn();
    if (!$mid) fail('Please choose a photo from this gallery.');
    db()->prepare('UPDATE galleries SET cover_media = ? WHERE id = ?')->execute([$mid, $g['id']]);
    out();
}

function route_enquiries(): void {
    $u = require_user();
    $st = db()->prepare('SELECT id, gallery_title, name, phone, event, event_date, message, seen, created_at FROM enquiries WHERE user_id = ? ORDER BY id DESC LIMIT 500');
    $st->execute([$u['id']]);
    $rows = $st->fetchAll();
    db()->prepare('UPDATE enquiries SET seen = 1 WHERE user_id = ?')->execute([$u['id']]);
    out(['enquiries' => $rows]);
}

function route_enquiry_delete(): void {
    $u = require_user();
    db()->prepare('DELETE FROM enquiries WHERE id = ? AND user_id = ?')->execute([int_in('id'), $u['id']]);
    out();
}

/** Client or guest: "book this studio" form inside a gallery. Limited so nobody can flood a studio. */
function route_share_enquiry(): void {
    $g = gallery_by_token();
    $on = db()->prepare('SELECT enquiry_on FROM users WHERE id = ?');
    $on->execute([$g['user_id']]);
    if ((int)$on->fetchColumn() !== 1) fail('This studio is not taking enquiries here.', 403);
    save_enquiry((int)$g['user_id'], $g['title']);
}

function save_enquiry(int $uid, string $from): void {
    $name = str_in('name', 80);
    $phone = preg_replace('/[^0-9+]/', '', str_in('phone', 20));
    $digits = strlen(preg_replace('/\D/', '', $phone));
    if ($name === '') fail('Please enter your name.');
    if ($digits < 10 || $digits > 15) fail('Please enter a full mobile number.');
    $date = str_in('event_date', 10);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) $date = '';
    $sender = substr(hash('sha256', client_ip() . '|' . $uid), 0, 20);
    $c = db()->prepare('SELECT SUM(CASE WHEN sender = ? AND created_at > ? THEN 1 ELSE 0 END) AS mine, COUNT(*) AS day FROM enquiries WHERE user_id = ? AND created_at > ?');
    $c->execute([$sender, time() - 3600, $uid, time() - 86400]);
    $n = $c->fetch();
    if ((int)$n['mine'] >= 5 || (int)$n['day'] >= 200) fail('Too many enquiries just now. Please try again later.', 429);
    db()->prepare('INSERT INTO enquiries (user_id, gallery_title, name, phone, event, event_date, message, sender, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$uid, $from, $name, $phone, str_in('event', 60), $date, str_in('message', 500), $sender, time()]);
    out();
}

const GALLERY_STATS = "SELECT g.*,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id) AS media_count,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id AND m.is_video = 0) AS photo_count,
    (SELECT COUNT(*) FROM media m WHERE m.gallery_id = g.id AND m.is_video = 1) AS video_count,
    (SELECT COUNT(*) FROM selections s WHERE s.gallery_id = g.id) AS sel_count,
    (SELECT id FROM media m WHERE m.gallery_id = g.id AND m.is_video = 0 ORDER BY m.id = g.cover_media DESC, id LIMIT 1) AS cover_id
    FROM galleries g WHERE g.user_id = ? ORDER BY g.id DESC";

function gallery_row(array $g): array {
    return [
        'id' => (int)$g['id'], 'title' => $g['title'], 'created_at' => (int)$g['created_at'],
        'media_count' => (int)$g['media_count'], 'photo_count' => (int)$g['photo_count'], 'video_count' => (int)$g['video_count'],
        'sel_count' => (int)$g['sel_count'], 'cover_id' => $g['cover_id'] ? (int)$g['cover_id'] : null,
        'submitted_at' => (int)$g['submitted_at'], 'client_name' => $g['client_name'], 'client_note' => $g['client_note'],
    ];
}

function route_dashboard(): void {
    $u = require_user();
    $st = db()->prepare(GALLERY_STATS);
    $st->execute([$u['id']]);
    $e = db()->prepare('SELECT id, name, event, event_date FROM enquiries WHERE user_id = ? AND seen = 0 ORDER BY id DESC LIMIT 1');   // for the app's notification
    $e->execute([$u['id']]);
    out(['user' => public_user($u), 'galleries' => array_map('gallery_row', $st->fetchAll()), 'site' => site_info(), 'latest_enquiry' => $e->fetch() ?: null]);
}

function own_gallery(array $u, int $id): array {
    $st = db()->prepare('SELECT * FROM galleries WHERE id = ? AND user_id = ?');
    $st->execute([$id, $u['id']]);
    $g = $st->fetch();
    if (!$g) fail('Gallery not found.', 404);
    return $g;
}

function route_gallery_create(): void {
    $u = require_user();
    require_plan($u);
    $title = str_in('title', 60);
    if ($title === '') fail('Please give the gallery a name.');
    if (!smug_connected()) fail('Storage (SmugMug) is not connected yet. Please contact the admin.');
    $alb = smug_create_album($u['name'] . ' - ' . $title);
    db()->prepare('INSERT INTO galleries (user_id, title, album_key, album_uri, share_token, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$u['id'], $title, $alb['album_key'], $alb['album_uri'], random_token(), time()]);
    out(['id' => (int)db()->lastInsertId()]);
}

function route_gallery(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    $st = db()->prepare('SELECT m.id, m.file_name, m.is_video, m.size, m.folder, m.state, m.error, m.created_at, (s.media_id IS NOT NULL) AS selected FROM media m
        LEFT JOIN selections s ON s.media_id = m.id AND s.gallery_id = m.gallery_id WHERE m.gallery_id = ? ORDER BY m.id');
    $st->execute([$g['id']]);
    $media = array_map(function ($m) {
        $state = $m['state'];
        $error = (string)$m['error'];
        if ($state === 'uploading' && (int)$m['created_at'] < time() - 3 * 3600) { $state = 'failed'; $error = 'Upload was interrupted. Please delete it and upload again.'; }
        return ['id' => (int)$m['id'], 'file_name' => $m['file_name'], 'is_video' => (bool)$m['is_video'], 'size' => (int)$m['size'], 'selected' => (bool)$m['selected'],
            'folder' => (string)$m['folder'], 'state' => $state, 'error' => $error];
    }, $st->fetchAll());
    out([
        'gallery' => ['id' => (int)$g['id'], 'title' => $g['title'], 'submitted_at' => (int)$g['submitted_at'], 'client_name' => $g['client_name'], 'client_note' => $g['client_note'], 'allow_download' => (int)$g['allow_download'] === 1, 'face_search' => (int)$g['face_search'] === 1, 'show_videos' => (int)$g['show_videos'] === 1, 'cover_media' => (int)$g['cover_media']],
        'media' => $media,
        'folders' => gallery_folders((int)$g['id']),
        'faces' => face_stats((int)$g['id']),
        'share_url' => base_url() . '/' . page_link('share') . '?t=' . rawurlencode($g['share_token']),
        'user' => public_user($u),
        'chunk_size' => upload_chunk_size(),
    ]);
}

function face_stats(int $galleryId): array {
    $st = db()->prepare("SELECT SUM(CASE WHEN faces_done = 0 THEN 1 ELSE 0 END) AS todo, SUM(faces_done) AS done FROM media WHERE gallery_id = ? AND state = 'ready' AND is_video = 0");
    $st->execute([$galleryId]);
    $r = $st->fetch();
    $c = db()->prepare('SELECT COUNT(*) FROM faces WHERE gallery_id = ?');
    $c->execute([$galleryId]);
    return ['todo' => (int)$r['todo'], 'scanned' => (int)$r['done'], 'faces' => (int)$c->fetchColumn()];
}

function upload_chunk_size(): int {
    $toBytes = function ($v) {
        $v = trim((string)$v); $n = (float)$v; $u = strtolower(substr($v, -1));
        return (int)($u === 'g' ? $n * 1073741824 : ($u === 'm' ? $n * 1048576 : ($u === 'k' ? $n * 1024 : $n)));
    };
    $limit = min($toBytes(ini_get('upload_max_filesize') ?: '2M'), $toBytes(ini_get('post_max_size') ?: '8M'));
    // Bigger parts = fewer round trips; most photos go up in a single request.
    return max(512 * 1024, min(24 * 1048576, (int)($limit * 0.8)));
}

/**
 * Chunked upload. The browser sends each file in parts (several parts at the same time, in any order).
 * When the last part arrives the parts are joined and the browser gets its answer at once; the server then
 * hands the file to SmugMug in the background (SmugMug does not accept uploads sent straight from a browser).
 */
function route_upload_chunk(): void {
    $u = require_user();
    require_plan($u);
    $g = own_gallery($u, int_in('gallery'));
    $uploadId = preg_replace('/[^a-f0-9]/', '', str_in('upload_id', 40));
    $index = int_in('index');
    $total = int_in('total');
    $name = str_in('name', 200);
    $size = int_in('size');
    $type = str_in('type', 100);
    $folder = clean_folder(str_in('folder', 200));
    if (strlen($uploadId) < 16 || $total < 1 || $total > 100000 || $index < 0 || $index >= $total || $name === '') fail('Bad upload request.');
    $raw = preg_match('/\.(heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i', $name);
    if (!preg_match('#^(image|video)/#', $type) && !$raw) fail('Only photos and videos can be uploaded.');
    if (empty($_FILES['chunk']) || $_FILES['chunk']['error'] !== UPLOAD_ERR_OK) fail('Upload part failed (error ' . ($_FILES['chunk']['error'] ?? '?') . '). Please try again.');

    $tmpDir = sg_data_dir() . '/tmp';
    if (random_int(1, 40) === 1) foreach (glob($tmpDir . '/*') ?: [] as $old) if (is_file($old) && filemtime($old) < time() - 86400) @unlink($old);
    $base = $tmpDir . '/' . $u['id'] . '_' . $uploadId;
    if (!move_uploaded_file($_FILES['chunk']['tmp_name'], "$base.$index.c")) fail('Could not save the upload part. Please try again.');

    // Is this the last missing part? (lock: two parts can finish at the same moment)
    $lock = fopen("$base.lock", 'c');
    flock($lock, LOCK_EX);
    $have = 0;
    for ($i = 0; $i < $total; $i++) if (is_file("$base.$i.c")) $have++;
    $mine = $have === $total && !is_file("$base.asm") && touch("$base.asm");
    flock($lock, LOCK_UN);
    fclose($lock);
    if (!$mine) out(['received' => true]);

    $part = "$base.part";
    if ($total === 1) {
        rename("$base.0.c", $part);
    } else {
        $outF = fopen($part, 'wb');
        for ($i = 0; $i < $total; $i++) {
            $in = fopen("$base.$i.c", 'rb');
            stream_copy_to_stream($in, $outF);
            fclose($in);
            @unlink("$base.$i.c");
        }
        fclose($outF);
    }
    @unlink("$base.lock");
    @unlink("$base.asm");
    clearstatcache(true, $part);
    $got = (int)filesize($part);
    if ($size > 0 && $got !== $size) { @unlink($part); fail('File was not received completely. Please upload it again.'); }

    $isVideo = str_starts_with($type, 'video/') || preg_match('/\.(mp4|m4v|mov|avi|mts|m2ts|3gp|mkv|wmv)$/i', $name) ? 1 : 0;
    // The browser may send the last part again (e.g. it lost our answer). Never save the same upload twice.
    $key = $u['id'] . '_' . $uploadId;
    $prev = db()->prepare('SELECT id, state FROM media WHERE upload_key = ?');
    $prev->execute([$key]);
    $old = $prev->fetch();
    if ($old && $old['state'] === 'ready') { @unlink($part); out(['done' => true, 'id' => (int)$old['id']]); }
    ensure_folder((int)$g['id'], $folder);
    if ($old) {
        $newId = (int)$old['id'];
        db()->prepare("UPDATE media SET state = 'uploading', error = NULL WHERE id = ?")->execute([$newId]);
    } else {
        db()->prepare("INSERT INTO media (gallery_id, image_uri, album_image_uri, file_name, size, is_video, thumb_url, created_at, folder, state, upload_key) VALUES (?, '', NULL, ?, ?, ?, NULL, ?, ?, 'uploading', ?)")
            ->execute([$g['id'], $name, $got, $isVideo, time(), $folder, $key]);
        $newId = (int)db()->lastInsertId();
    }

    session_write_close();
    ignore_user_abort(true);
    @set_time_limit(0);
    $early = respond_early(['done' => true, 'id' => $newId, 'background' => true]);
    relay_to_smugmug($g, $newId, $part, $name, $type);
    if ($early) exit;
    $st = db()->prepare('SELECT state, error FROM media WHERE id = ?');
    $st->execute([$newId]);
    $row = $st->fetch();
    if ($row && $row['state'] === 'failed') fail($row['error'] ?: 'Upload to cloud failed.', 502);
    out(['done' => true, 'id' => $newId]);
}

/**
 * Which of these files are already in the gallery? Same file name (any upper/lower case) and same size = same photo.
 * The browser asks this before uploading, so repeated files are skipped and no data is sent for them.
 */
function route_upload_check(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $files = array_slice((array)(input()['files'] ?? []), 0, 10000);
    $st = db()->prepare("SELECT LOWER(file_name) AS n, size FROM media WHERE gallery_id = ? AND state != 'failed'");
    $st->execute([$g['id']]);
    $have = [];
    foreach ($st->fetchAll() as $r) $have[$r['n'] . '|' . (int)$r['size']] = true;
    $dup = [];
    foreach ($files as $i => $f) {
        $key = mb_strtolower(trim((string)($f['name'] ?? ''))) . '|' . (int)($f['size'] ?? -1);
        if (isset($have[$key])) $dup[] = (int)$i;
    }
    out(['duplicates' => $dup]);
}

/** Send the answer to the browser now and keep running (LiteSpeed on Hostinger, or PHP-FPM). */
function respond_early(array $data): bool {
    $fn = function_exists('litespeed_finish_request') ? 'litespeed_finish_request' : (function_exists('fastcgi_finish_request') ? 'fastcgi_finish_request' : '');
    if ($fn === '') return false;
    $body = json_encode(['ok' => true] + $data);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('Content-Length: ' . strlen($body));
    echo $body;
    $fn();
    return true;
}

function relay_to_smugmug(array $g, int $mediaId, string $part, string $name, string $type): void {
    try {
        $img = null; $err = '';
        for ($try = 1; $try <= 2 && !$img; $try++) {
            try { $img = smug_upload_file($g['album_uri'], $part, $name, $type ?: 'application/octet-stream'); }
            catch (Throwable $e) {
                $err = $e->getMessage();
                // Retry only when the connection itself failed; if SmugMug answered, a retry could make a second copy there.
                if (!str_starts_with($err, 'Upload to SmugMug failed')) break;
                if ($try < 2) sleep(3);
            }
        }
        $exists = db()->prepare('SELECT 1 FROM media WHERE id = ?');
        $exists->execute([$mediaId]);
        if (!$exists->fetchColumn()) {           // deleted by the user while it was being sent
            if ($img) { try { smug_delete_image($img['AlbumImageUri'] ?? $img['ImageUri']); } catch (Throwable $e) {} }
            return;
        }
        if ($img) {
            db()->prepare("UPDATE media SET image_uri = ?, album_image_uri = ?, state = 'ready', error = NULL WHERE id = ?")
                ->execute([$img['ImageUri'], $img['AlbumImageUri'] ?? null, $mediaId]);
        } else {
            db()->prepare("UPDATE media SET state = 'failed', error = ? WHERE id = ?")->execute([mb_substr($err ?: 'Upload to cloud failed.', 0, 300), $mediaId]);
        }
    } finally {
        @unlink($part);
    }
}

// ------------------------------------------------------------- find my photo (faces)
// The photographer's browser finds faces and sends only their "face prints" (128 numbers each).
// The client's browser does the same for a selfie; only the numbers are compared here. No photo of a face is stored.
function face_decode(string $b64): ?array {
    $bin = base64_decode($b64, true);
    if ($bin === false || strlen($bin) !== 512) return null;
    $v = array_values(unpack('g128', $bin));
    foreach ($v as $x) if (!is_finite($x)) return null;
    return $v;
}

function route_face_save(): void {
    $u = require_user();
    $st = db()->prepare('SELECT m.id, m.gallery_id FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ? AND g.user_id = ?');
    $st->execute([int_in('id'), $u['id']]);
    $m = $st->fetch();
    if (!$m) fail('File not found.', 404);
    $faces = array_slice((array)(input()['faces'] ?? []), 0, 150);
    $ok = [];
    foreach ($faces as $f) if (is_string($f) && face_decode($f) !== null) $ok[] = $f;
    $pdo = db();
    $pdo->beginTransaction();
    $pdo->prepare('DELETE FROM faces WHERE media_id = ?')->execute([$m['id']]);
    $ins = $pdo->prepare('INSERT INTO faces (gallery_id, media_id, d) VALUES (?, ?, ?)');
    foreach ($ok as $f) $ins->execute([$m['gallery_id'], $m['id'], $f]);
    $pdo->prepare('UPDATE media SET faces_done = 1 WHERE id = ?')->execute([$m['id']]);
    $pdo->commit();
    out(['saved' => count($ok)]);
}

/** Photos of a gallery that have not been scanned for faces yet. */
function route_face_todo(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $st = db()->prepare("SELECT id FROM media WHERE gallery_id = ? AND state = 'ready' AND is_video = 0 AND faces_done = 0 ORDER BY id");
    $st->execute([$g['id']]);
    out(['ids' => array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN))]);
}

/** A mid-size copy of one photo (owner only), so the browser can scan photos uploaded earlier. */
function route_face_src(): void {
    $u = require_user();
    $st = db()->prepare("SELECT m.* FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ? AND g.user_id = ? AND m.state = 'ready'");
    $st->execute([int_in('id'), $u['id']]);
    $m = $st->fetch();
    if (!$m) fail('File not found.', 404);
    session_write_close();
    $url = smug_face_size_url($m['image_uri']);
    if ($url === '') fail('Photo is not ready in cloud storage yet.', 409);
    $get = function (bool $signed) use ($url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 90, CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_HTTPHEADER => $signed ? ['Authorization: ' . smug_oauth_header('GET', $url)] : []]);
        $bin = curl_exec($ch);
        $r = [$bin, (int)curl_getinfo($ch, CURLINFO_HTTP_CODE), (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE)];
        if (PHP_VERSION_ID < 80000) curl_close($ch);
        return $r;
    };
    [$bin, $code, $type] = $get(false);                       // photo addresses are usually open links
    if ($bin === false || $code !== 200) [$bin, $code, $type] = $get(true);   // otherwise ask with the SmugMug key
    if ($bin === false || $code !== 200) fail('Could not load the photo from cloud storage.', 502);
    header('Content-Type: ' . ($type ?: 'image/jpeg'));
    header('Cache-Control: private, max-age=600');
    echo $bin;
    exit;
}

function route_gallery_video_toggle(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    db()->prepare('UPDATE galleries SET show_videos = ? WHERE id = ?')->execute([int_in('allow') ? 1 : 0, $g['id']]);
    out();
}

function route_gallery_face_toggle(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    db()->prepare('UPDATE galleries SET face_search = ? WHERE id = ?')->execute([int_in('allow') ? 1 : 0, $g['id']]);
    out();
}

/** Client: compare a selfie's face print with every face in this gallery. */
function route_share_face(): void {
    $g = gallery_by_token();
    if ((int)$g['face_search'] !== 1) fail('Find my photos is turned off for this gallery.', 403);
    $q = face_decode((string)(input()['d'] ?? ''));
    if ($q === null) fail('Could not read your face. Please try another selfie.');
    $st = db()->prepare("SELECT f.media_id, f.d FROM faces f JOIN media m ON m.id = f.media_id WHERE f.gallery_id = ? AND m.state = 'ready'");
    $st->execute([$g['id']]);
    $best = [];
    while ($r = $st->fetch()) {
        $bin = base64_decode($r['d']);
        if (strlen($bin) !== 512) continue;
        $v = unpack('g128', $bin);
        $sum = 0.0;
        for ($i = 0; $i < 128; $i++) { $d = $v[$i + 1] - $q[$i]; $sum += $d * $d; }
        $dist = sqrt($sum);
        $mid = (int)$r['media_id'];
        if (!isset($best[$mid]) || $dist < $best[$mid]) $best[$mid] = $dist;
    }
    $limit = 0.55;   // face-api.js: same person is usually below 0.5; a little room for wedding light
    $hits = array_filter($best, fn($d) => $d < $limit);
    asort($hits);
    out(['ids' => array_map('intval', array_keys($hits)), 'scores' => array_map(fn($d) => round($d, 3), array_values($hits))]);
}

// ------------------------------------------------------------- folders inside a gallery
function clean_folder(string $s): string {
    $s = preg_replace('/[\x00-\x1F\x7F]+/u', '', $s);
    $parts = array_filter(array_map('trim', preg_split('#[/\\\\]+#', $s)), fn($p) => $p !== '' && $p !== '.' && $p !== '..');
    return mb_substr(implode(' / ', $parts), 0, 80);
}

function ensure_folder(int $galleryId, string $name): void {
    if ($name === '') return;
    db()->prepare('INSERT OR IGNORE INTO folders (gallery_id, name, created_at) VALUES (?, ?, ?)')->execute([$galleryId, $name, time()]);
}

function gallery_folders(int $galleryId, bool $readyOnly = false): array {
    $st = db()->prepare("SELECT f.name, (SELECT COUNT(*) FROM media m WHERE m.gallery_id = f.gallery_id AND m.folder = f.name" . ($readyOnly ? " AND m.state = 'ready'" : '') . ") AS c
        FROM folders f WHERE f.gallery_id = ? ORDER BY f.name COLLATE NOCASE");
    $st->execute([$galleryId]);
    return array_map(fn($r) => ['name' => $r['name'], 'count' => (int)$r['c']], $st->fetchAll());
}

function route_folder_create(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $name = clean_folder(str_in('name', 200));
    if ($name === '') fail('Enter a folder name.');
    ensure_folder((int)$g['id'], $name);
    out(['name' => $name]);
}

function route_folder_rename(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $from = clean_folder(str_in('name', 200));
    $to = clean_folder(str_in('to', 200));
    if ($from === '' || $to === '') fail('Enter a folder name.');
    if ($from === $to) out(['name' => $to]);
    // Folders inside it ("From / Haldi") move along
    $len = mb_strlen($from);
    $names = array_filter(array_column(gallery_folders((int)$g['id']), 'name'), fn($n) => $n === $from || str_starts_with($n, $from . ' / '));
    foreach ($names as $n) if (mb_strlen($to . mb_substr($n, $len)) > 80) fail('This name is too long for the folders inside it.');
    $pdo = db();
    $pdo->beginTransaction();
    $pdo->prepare("UPDATE media SET folder = ? || substr(folder, ?) WHERE gallery_id = ? AND (folder = ? OR substr(folder, 1, ?) = ?)")->execute([$to, $len + 1, $g['id'], $from, $len + 3, $from . ' / ']);
    foreach ($names as $n) $pdo->prepare('DELETE FROM folders WHERE gallery_id = ? AND name = ?')->execute([$g['id'], $n]);
    foreach ($names as $n) ensure_folder((int)$g['id'], $to . mb_substr($n, $len));
    $pdo->commit();
    out(['name' => $to]);
}

/** Deleting a folder keeps its files: they move back to the main gallery. */
function route_folder_delete(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $name = clean_folder(str_in('name', 200));
    db()->prepare("UPDATE media SET folder = '' WHERE gallery_id = ? AND folder = ?")->execute([$g['id'], $name]);
    db()->prepare('DELETE FROM folders WHERE gallery_id = ? AND name = ?')->execute([$g['id'], $name]);
    out();
}

function route_media_move(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('gallery'));
    $folder = clean_folder(str_in('folder', 200));
    $ids = array_slice(array_values(array_filter(array_map('intval', (array)(input()['ids'] ?? [])))), 0, 5000);
    if (!$ids) fail('Choose files to move.');
    ensure_folder((int)$g['id'], $folder);
    $q = implode(',', array_fill(0, count($ids), '?'));
    db()->prepare("UPDATE media SET folder = ? WHERE gallery_id = ? AND id IN ($q)")->execute(array_merge([$folder, $g['id']], $ids));
    out(['moved' => count($ids)]);
}

/** Media visible to its owner, or to whoever has the gallery share token (t). */
function media_access(bool $forDownload = false): array {
    $st = db()->prepare('SELECT m.*, g.user_id AS owner_id, g.share_token, g.allow_download, g.show_videos FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ?');
    $st->execute([int_in('id')]);
    $m = $st->fetch();
    if ($m && media_allowed($m, current_user(), (string)($_GET['t'] ?? ''), $forDownload)) return $m;
    http_response_code(404);
    exit('Not found');
}

/** The owner always; a client with the gallery's link token (downloads only if allowed, videos only if shown, plan on). */
function media_allowed(array $m, ?array $u, string $t, bool $forDownload): bool {
    if ($u && (int)$u['id'] === (int)$m['owner_id']) return true;
    return $t !== '' && hash_equals($m['share_token'], $t) && (!$forDownload || (int)$m['allow_download'] === 1)
        && ((int)$m['show_videos'] === 1 || (int)$m['is_video'] === 0) && owner_service_on((int)$m['owner_id']);
}

function not_in_cloud_yet(array $m): void {
    if ($m['image_uri'] !== '') return;
    http_response_code(409);
    header('Content-Type: text/plain; charset=utf-8');
    exit('This file is still being sent to cloud storage. Please try again in a minute.');
}

const PLACEHOLDER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#e9e3da"/><text x="150" y="155" font-family="sans-serif" font-size="16" fill="#8a8178" text-anchor="middle">Processing…</text></svg>';

/** Small picture. With z=m a sharper one (about 600 px), for covers and phone screens. */
function route_thumb(): void {
    $m = media_access();
    session_write_close();
    $mid = ($_GET['z'] ?? '') === 'm' && !(int)$m['is_video'];
    $col = $mid ? 'mid_url' : 'thumb_url';
    $url = (string)$m[$col];
    if ($url === '' && $m['image_uri'] !== '') {
        $url = $mid ? smug_mid_url($m['image_uri']) : (string)((smug_image($m['image_uri']) ?? [])['ThumbnailUrl'] ?? '');
        if ($url !== '') db()->prepare("UPDATE media SET $col = ? WHERE id = ?")->execute([$url, $m['id']]);
    }
    if ($url === '') { header('Content-Type: image/svg+xml'); header('Cache-Control: no-store'); exit(PLACEHOLDER_SVG); }
    header('Cache-Control: private, max-age=3600');
    header('Location: ' . $url, true, 302);
    exit;
}

function route_view(): void {
    $m = media_access();
    session_write_close();
    not_in_cloud_yet($m);
    $url = smug_largest_url($m['image_uri'], (bool)$m['is_video']);
    if ($url === '') { header('Content-Type: text/plain; charset=utf-8'); exit('SmugMug is still processing this file (videos can take a few minutes). Please try again shortly.'); }
    header('Location: ' . $url, true, 302);
    exit;
}

function route_download(): void {
    $m = media_access(true);
    session_write_close();
    not_in_cloud_yet($m);
    smug_stream_original($m);
}

/**
 * Many files as one ZIP, streamed (no compression, nothing stored on the server).
 * Used on phones and in browsers that cannot save straight into a folder. Up to 400 files / about 3.5 GB per ZIP;
 * the page splits bigger downloads into parts.
 */
function route_zip(): void {
    $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', explode(',', (string)($_GET['ids'] ?? '')))))), 0, 400);
    if (!$ids) fail('Nothing to download.');
    $u = current_user();
    $t = (string)($_GET['t'] ?? '');
    $rows = db()->query('SELECT m.*, g.user_id AS owner_id, g.share_token, g.allow_download, g.show_videos FROM media m JOIN galleries g ON g.id = m.gallery_id
        WHERE m.id IN (' . implode(',', $ids) . ") AND m.state = 'ready' AND m.image_uri != '' ORDER BY m.id")->fetchAll();
    $rows = array_values(array_filter($rows, fn($m) => media_allowed($m, $u, $t, true)));
    if (!$rows) { http_response_code(404); exit('Not found'); }
    session_write_close();
    @set_time_limit(0);
    while (ob_get_level()) ob_end_clean();
    $zipName = preg_replace('#[^\x20-\x7E]|["\\\\/:*?<>|]#', '_', mb_substr((string)($_GET['name'] ?? 'Photos'), 0, 80)) ?: 'Photos';
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="' . $zipName . '.zip"; filename*=UTF-8\'\'' . rawurlencode(mb_substr((string)($_GET['name'] ?? 'Photos'), 0, 80) . '.zip'));
    header('X-Accel-Buffering: no');
    header('Cache-Control: no-store');

    $offset = 0; $central = ''; $count = 0; $used = []; $failed = [];
    $put = function (string $bytes) use (&$offset) { echo $bytes; $offset += strlen($bytes); };
    $dosTime = function (): array { $d = getdate(); return [($d['hours'] << 11) | ($d['minutes'] << 5) | ($d['seconds'] >> 1), (($d['year'] - 1980) << 9) | ($d['mon'] << 5) | $d['mday']]; };
    $entryName = function (array $m, string $ctype) use (&$used): string {
        $clean = fn($s) => trim((string)preg_replace('#[\\\\/:*?"<>|\x00-\x1F]+#', '_', (string)$s));
        $name = $clean(smug_download_name($m, $ctype)) ?: 'file';
        $dir = !empty($_GET['flat']) ? '' : implode('/', array_filter(array_map($clean, explode(' / ', (string)$m['folder'])), fn($x) => $x !== ''));
        $full = ($dir !== '' ? $dir . '/' : '') . $name;
        for ($k = 1; isset($used[mb_strtolower($full)]); $k++) $full = ($dir !== '' ? $dir . '/' : '') . preg_replace('/(\.[^.]*)?$/', " ($k)$1", $name, 1);
        $used[mb_strtolower($full)] = true;
        return $full;
    };
    // one stored entry: local header, the bytes, then a data descriptor with CRC and size
    $writeEntry = function (callable $produce) use (&$offset, &$central, &$count, $put, $dosTime) {
        $start = $offset; $name = ''; $size = 0; $crc = hash_init('crc32b'); [$tm, $dt] = $dosTime(); $opened = false;
        $open = function (string $n) use (&$name, &$opened, $put, $tm, $dt) {
            $name = $n; $opened = true;
            $put(pack('VvvvvvVVVvv', 0x04034b50, 20, 0x0808, 0, $tm, $dt, 0, 0, 0, strlen($n), 0) . $n);
        };
        $data = function (string $b) use (&$size, $crc, $put) { hash_update($crc, $b); $size += strlen($b); $put($b); flush(); };
        $ok = $produce($open, $data);
        if (!$opened) return $ok;
        $c = unpack('N', hash_final($crc, true))[1];
        $put(pack('VVVV', 0x08074b50, $c, $size, $size));
        $central .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0x0808, 0, $tm, $dt, $c, $size, $size, strlen($name), 0, 0, 0, 0, 0, $start) . $name;
        $count++;
        return $ok;
    };
    foreach ($rows as $m) {
        if (connection_aborted()) exit;
        if ($offset > 3500 * 1048576) { $failed[] = $m['file_name'] . ' (not included: ZIP size limit, download it separately)'; continue; }
        $ok = $writeEntry(fn($open, $data) => smug_fetch_original($m, fn(string $ctype, int $len) => $open($entryName($m, $ctype)), $data));
        if (!$ok) $failed[] = $m['file_name'] . ((bool)$m['is_video'] ? ' (video not ready or failed)' : ' (failed)');
    }
    if ($failed) {
        $txt = "These files could not be added to this ZIP. Please download them again one by one:\r\n\r\n" . implode("\r\n", $failed) . "\r\n";
        $writeEntry(function ($open, $data) use ($txt) { $open('_FILES NOT DOWNLOADED.txt'); $data($txt); return true; });
    }
    $cdStart = $offset;
    $put($central);
    $put(pack('VvvvvVVv', 0x06054b50, 0, 0, $count, $count, strlen($central), $cdStart, 0));
    flush();
    exit;
}

function route_media_delete(): void {
    $u = require_user();
    $st = db()->prepare('SELECT m.* FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ? AND g.user_id = ?');
    $st->execute([int_in('id'), $u['id']]);
    $m = $st->fetch();
    if (!$m) fail('File not found.', 404);
    if ($m['image_uri'] !== '') smug_delete_image($m['album_image_uri'] ?: $m['image_uri']);
    db()->prepare('DELETE FROM media WHERE id = ?')->execute([$m['id']]);
    out();
}

function route_gallery_delete(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    smug_delete_album($g['album_key']);
    db()->prepare('DELETE FROM galleries WHERE id = ?')->execute([$g['id']]);
    out();
}

function route_gallery_rename(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    $title = str_in('title', 60);
    if ($title === '') fail('Name is required.');
    db()->prepare('UPDATE galleries SET title = ? WHERE id = ?')->execute([$title, $g['id']]);
    out();
}

/** Photographer marks / unmarks a photo as selected (for print) from the gallery page. */
function route_owner_toggle(): void {
    $u = require_user();
    $st = db()->prepare('SELECT m.id, m.gallery_id FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ? AND g.user_id = ?');
    $st->execute([int_in('id'), $u['id']]);
    $m = $st->fetch();
    if (!$m) fail('File not found.', 404);
    $has = db()->prepare('SELECT 1 FROM selections WHERE gallery_id = ? AND media_id = ?');
    $has->execute([$m['gallery_id'], $m['id']]);
    $was = (bool)$has->fetchColumn();
    if ($was) db()->prepare('DELETE FROM selections WHERE gallery_id = ? AND media_id = ?')->execute([$m['gallery_id'], $m['id']]);
    else db()->prepare('INSERT INTO selections (gallery_id, media_id) VALUES (?, ?)')->execute([$m['gallery_id'], $m['id']]);
    $c = db()->prepare('SELECT COUNT(*) FROM selections WHERE gallery_id = ?');
    $c->execute([$m['gallery_id']]);
    out(['selected' => !$was, 'count' => (int)$c->fetchColumn()]);
}

function route_gallery_download_toggle(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    db()->prepare('UPDATE galleries SET allow_download = ? WHERE id = ?')->execute([int_in('allow') ? 1 : 0, $g['id']]);
    out();
}

function route_gallery_unlock(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    db()->prepare('UPDATE galleries SET submitted_at = 0 WHERE id = ?')->execute([$g['id']]);
    out();
}

function route_gallery_newlink(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    db()->prepare('UPDATE galleries SET share_token = ? WHERE id = ?')->execute([random_token(), $g['id']]);
    out();
}

function route_selected_txt(): void {
    $u = require_user();
    $g = own_gallery($u, int_in('id'));
    $st = db()->prepare('SELECT m.file_name FROM selections s JOIN media m ON m.id = s.media_id WHERE s.gallery_id = ? ORDER BY m.id');
    $st->execute([$g['id']]);
    $names = $st->fetchAll(PDO::FETCH_COLUMN);
    $txt = $g['title'] . ' — client selection (' . count($names) . " files)\n";
    if ($g['client_name']) $txt .= 'Client: ' . $g['client_name'] . "\n";
    if ($g['client_note']) $txt .= 'Note: ' . $g['client_note'] . "\n";
    $txt .= "\n" . implode("\n", $names) . "\n\n--- For Lightroom filter (copy this line) ---\n"
        . implode(', ', array_map(fn($n) => preg_replace('/\.[^.]+$/', '', $n), $names)) . "\n";
    header('Content-Type: text/plain; charset=utf-8');
    header('Content-Disposition: attachment; filename="selected-' . (int)$g['id'] . '.txt"');
    exit($txt);
}

// ================================================================= client share page

function gallery_by_token(): array {
    $st = db()->prepare('SELECT * FROM galleries WHERE share_token = ?');
    $st->execute([str_in('t', 40)]);
    $g = $st->fetch();
    if (!$g) fail('This selection link is not valid any more. Please ask your photographer for a new link.', 404);
    if (!owner_service_on((int)$g['user_id'])) fail('This gallery is paused for now. Please contact your photographer.', 403, 'PAUSED');
    return $g;
}

function route_share(): void {
    $g = gallery_by_token();
    $owner = db()->prepare('SELECT name, email, phone, studio_name, studio_phone, studio_insta, studio_logo, studio_poster, enquiry_on, show_email, show_phone FROM users WHERE id = ?');
    $owner->execute([$g['user_id']]);
    $o = $owner->fetch();
    $st = db()->prepare("SELECT m.id, m.is_video, m.file_name, m.folder, m.size, (s.media_id IS NOT NULL) AS selected FROM media m LEFT JOIN selections s ON s.media_id = m.id AND s.gallery_id = m.gallery_id WHERE m.gallery_id = ? AND m.state = 'ready'" . ((int)$g['show_videos'] === 1 ? '' : ' AND m.is_video = 0') . " ORDER BY m.id");
    $st->execute([$g['id']]);
    out([
        'gallery' => ['title' => $g['title'], 'owner' => $o['studio_name'] ?: $o['name'], 'cover_media' => (int)$g['cover_media'], 'locked' => (int)$g['submitted_at'] > 0, 'client_name' => $g['client_name'], 'allow_download' => (int)$g['allow_download'] === 1,
            'face_search' => (int)$g['face_search'] === 1 && face_stats((int)$g['id'])['faces'] > 0],
        'media' => array_map(fn($m) => ['id' => (int)$m['id'], 'is_video' => (bool)$m['is_video'], 'selected' => (bool)$m['selected'], 'file_name' => $m['file_name'], 'folder' => (string)$m['folder'], 'size' => (int)$m['size']], $st->fetchAll()),
        'folders' => array_values(array_filter(gallery_folders((int)$g['id'], true), fn($f) => $f['count'] > 0)),
        'studio' => ['person' => $o['studio_name'] !== '' && $o['studio_name'] !== $o['name'] ? $o['name'] : '', 'email' => (int)$o['show_email'] === 1 ? $o['email'] : '',
            'phone' => (int)$o['show_phone'] === 1 ? ($o['studio_phone'] ?: $o['phone']) : '', 'insta' => $o['studio_insta'], 'logo' => $o['studio_logo'] !== '', 'poster' => $o['studio_poster'] !== '' ? substr(md5($o['studio_poster']), 0, 8) : '', 'enquiry' => (int)$o['enquiry_on'] === 1],
        'site' => ['name' => setting('site_name', 'Studio Gallery')],
    ]);
}

function route_share_toggle(): void {
    $g = gallery_by_token();
    if ((int)$g['submitted_at'] > 0) fail('Selection already submitted.', 409);
    $st = db()->prepare('SELECT id FROM media WHERE id = ? AND gallery_id = ?' . ((int)$g['show_videos'] === 1 ? '' : ' AND is_video = 0'));
    $st->execute([int_in('mid'), $g['id']]);
    $mid = $st->fetchColumn();
    if (!$mid) fail('Photo not found.', 404);
    $has = db()->prepare('SELECT 1 FROM selections WHERE gallery_id = ? AND media_id = ?');
    $has->execute([$g['id'], $mid]);
    $was = (bool)$has->fetchColumn();
    if ($was) db()->prepare('DELETE FROM selections WHERE gallery_id = ? AND media_id = ?')->execute([$g['id'], $mid]);
    else db()->prepare('INSERT INTO selections (gallery_id, media_id) VALUES (?, ?)')->execute([$g['id'], $mid]);
    $c = db()->prepare('SELECT COUNT(*) FROM selections WHERE gallery_id = ?');
    $c->execute([$g['id']]);
    out(['selected' => !$was, 'count' => (int)$c->fetchColumn()]);
}

function route_share_submit(): void {
    $g = gallery_by_token();
    if ((int)$g['submitted_at'] === 0) {
        db()->prepare('UPDATE galleries SET client_name = ?, client_note = ?, submitted_at = ? WHERE id = ?')
            ->execute([str_in('name', 80) ?: null, str_in('note', 500) ?: null, time(), $g['id']]);
    }
    out();
}

// ================================================================= payments (user)

function route_pay_create(): void {
    $u = require_user();
    if (pay_mode() !== 'razorpay') fail('Online payment is not active. Please pay by UPI scanner on this page.');
    $st = db()->prepare('SELECT * FROM plans WHERE id = ? AND active = 1');
    $st->execute([int_in('plan_id')]);
    $p = $st->fetch();
    if (!$p) fail('Plan not found.');
    $orderId = rz_create_order((int)$p['price_paise'], 'u' . $u['id'] . '-' . time(), ['user_id' => (string)$u['id'], 'plan_id' => (string)$p['id'], 'email' => $u['email']]);
    db()->prepare('INSERT INTO payments (user_id, plan_id, plan_name, days, amount_paise, order_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$u['id'], $p['id'], $p['name'], $p['days'], $p['price_paise'], $orderId, time()]);
    out([
        'key_id' => rz_cfg()['key_id'], 'order_id' => $orderId, 'amount' => (int)$p['price_paise'], 'currency' => 'INR',
        'name' => setting('site_name', 'Studio Gallery'), 'description' => $p['name'],
        'prefill' => ['name' => $u['name'], 'email' => $u['email'], 'contact' => $u['phone']],
    ]);
}

function route_pay_verify(): void {
    $u = require_user();
    $orderId = str_in('razorpay_order_id', 60);
    $paymentId = str_in('razorpay_payment_id', 60);
    $sig = str_in('razorpay_signature', 200);
    $st = db()->prepare('SELECT * FROM payments WHERE order_id = ? AND user_id = ?');
    $st->execute([$orderId, $u['id']]);
    if (!$st->fetch()) fail('Payment not found.', 404);
    if (!rz_check_signature($orderId, $paymentId, $sig)) fail('Payment could not be verified. If money was deducted, please contact the admin with your payment ID: ' . $paymentId);
    mark_paid($orderId, $paymentId);
    out(['user' => public_user(current_user_fresh())]);
}

function route_my_payments(): void {
    $u = require_user();
    $st = db()->prepare("SELECT plan_name, amount_paise, status, payment_id, paid_at, created_at, source, utr, reject_reason FROM payments WHERE user_id = ? AND status IN ('paid', 'pending', 'rejected') ORDER BY id DESC LIMIT 50");
    $st->execute([$u['id']]);
    out(['payments' => $st->fetchAll()]);
}

// ------------------------------------------------------------- manual payment (UPI scanner, admin approves)
function save_image_upload(string $field, string $dir, string $prefix, int $maxBytes): string {
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) return '';
    $f = $_FILES[$field];
    if ($f['error'] !== UPLOAD_ERR_OK) fail('Image upload failed. Please try again.');
    if ($f['size'] > $maxBytes) fail('Image is too big (max ' . round($maxBytes / 1048576) . ' MB).');
    $info = @getimagesize($f['tmp_name']);
    $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif'][$info[2] ?? 0] ?? '';
    if ($ext === '') fail('Please choose a JPG, PNG or WEBP image.');
    $full = sg_data_dir() . '/' . $dir;
    if (!is_dir($full)) @mkdir($full, 0700, true);
    $name = $dir . '/' . $prefix . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], sg_data_dir() . '/' . $name)) fail('Could not save the image.');
    return $name;
}

function send_private_image(string $path): void {
    if ($path === '' || !is_file($path)) { http_response_code(404); exit('Not found'); }
    $type = [IMAGETYPE_JPEG => 'image/jpeg', IMAGETYPE_PNG => 'image/png', IMAGETYPE_WEBP => 'image/webp', IMAGETYPE_GIF => 'image/gif'][@getimagesize($path)[2] ?? 0] ?? 'application/octet-stream';
    header('Content-Type: ' . $type);
    header('Cache-Control: private, max-age=300');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

/** UPI details for the Plan page. */
function route_pay_info(): void {
    require_user();
    out(['mode' => pay_mode(), 'upi_id' => setting('upi_id'), 'upi_name' => setting('upi_name') ?: setting('site_name', 'Studio Gallery'), 'has_qr' => upi_qr_file() !== '']);
}

function route_upi_qr(): void {
    require_user();
    session_write_close();
    send_private_image(upi_qr_file());
}

/** User: "I have paid" — UTR / transaction ID + optional screenshot. The plan starts after the admin approves. */
function route_pay_manual_submit(): void {
    $u = require_user();
    if (pay_mode() !== 'manual') fail('Please use the online payment button.');
    $st = db()->prepare('SELECT * FROM plans WHERE id = ? AND active = 1');
    $st->execute([int_in('plan_id')]);
    $p = $st->fetch();
    if (!$p) fail('Plan not found.');
    $utr = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', str_in('utr', 60)));
    if ($utr !== '' && (strlen($utr) < 6 || strlen($utr) > 30)) fail('Check the UPI transaction ID / UTR number shown in your payment app (usually 12 digits), or leave it empty.');
    $dup = db()->prepare("SELECT 1 FROM payments WHERE utr = ? AND status IN ('pending', 'paid')");
    $dup->execute([$utr]);
    if ($utr !== '' && $dup->fetchColumn()) fail('This transaction ID was already sent. If you paid again, enter the new transaction ID.');
    $pend = db()->prepare("SELECT COUNT(*) FROM payments WHERE user_id = ? AND status = 'pending'");
    $pend->execute([$u['id']]);
    if ((int)$pend->fetchColumn() >= 3) fail('You already have payments waiting for approval. Please wait, or contact the admin.');
    $proof = save_image_upload('proof', 'proofs', 'u' . $u['id'], 8 * 1048576);
    db()->prepare("INSERT INTO payments (user_id, plan_id, plan_name, days, amount_paise, status, source, utr, proof, created_at) VALUES (?, ?, ?, ?, ?, 'pending', 'upi', ?, ?, ?)")
        ->execute([$u['id'], $p['id'], $p['name'], $p['days'], $p['price_paise'], $utr === '' ? null : $utr, $proof, time()]);
    out(['message' => 'Thank you! Your payment was sent for approval. Your plan will start as soon as the admin approves it.']);
}

function route_admin_payment_proof(): void {
    require_admin();
    session_write_close();
    $st = db()->prepare('SELECT proof FROM payments WHERE id = ?');
    $st->execute([int_in('id')]);
    $f = (string)$st->fetchColumn();
    send_private_image($f !== '' && !str_contains($f, '..') ? sg_data_dir() . '/' . $f : '');
}

function payer(int $id): string { $s = db()->prepare('SELECT email FROM users WHERE id = ?'); $s->execute([$id]); return (string)$s->fetchColumn(); }

function route_admin_payment_review(): void {
    $admin = require_admin();
    $decision = str_in('decision', 10);
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT * FROM payments WHERE id = ?');
        $st->execute([int_in('id')]);
        $p = $st->fetch();
        if (!$p) { $pdo->rollBack(); fail('Payment not found.', 404); }
        if ($p['status'] !== 'pending') { $pdo->rollBack(); fail('This payment was already ' . $p['status'] . '.', 409); }
        if ($decision === 'approve') {
            $pdo->prepare("UPDATE payments SET status = 'paid', paid_at = ?, reviewed_at = ?, payment_id = ?, note = ? WHERE id = ?")
                ->execute([time(), time(), $p['utr'] ? 'UPI ' . $p['utr'] : 'UPI (approved)', 'Approved by ' . $admin['email'], $p['id']]);
            $exp = extend_plan((int)$p['user_id'], (int)$p['days'], $p['plan_id'] ? (int)$p['plan_id'] : null);
            $pdo->commit();
            audit('Payment approved', payer((int)$p['user_id']) . ', ' . $p['plan_name'] . ', ₹' . $p['amount_paise'] / 100);
            out(['message' => 'Approved. Plan active till ' . date('d M Y', $exp) . '.', 'expires' => $exp]);
        }
        if ($decision === 'reject') {
            $pdo->prepare("UPDATE payments SET status = 'rejected', reviewed_at = ?, reject_reason = ? WHERE id = ?")
                ->execute([time(), mb_substr(str_in('reason', 200), 0, 200), $p['id']]);
            $pdo->commit();
            audit('Payment rejected', payer((int)$p['user_id']) . ', ₹' . $p['amount_paise'] / 100);
            out(['message' => 'Payment rejected.']);
        }
        $pdo->rollBack();
        fail('Unknown decision.');
    } catch (PDOException $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
}

function route_admin_qr_upload(): void {
    require_admin();
    $name = save_image_upload('qr', 'upi', 'qr', 5 * 1048576);
    if ($name === '') fail('Choose your UPI QR / scanner image.');
    $old = upi_qr_file();
    if ($old !== '') @unlink($old);
    set_setting('upi_qr', $name);
    out(['message' => 'QR scanner saved.']);
}

function route_admin_qr_delete(): void {
    require_admin();
    $old = upi_qr_file();
    if ($old !== '') @unlink($old);
    set_setting('upi_qr', '');
    out(['message' => 'QR removed.']);
}

function route_admin_qr(): void {
    require_admin();
    session_write_close();
    send_private_image(upi_qr_file());
}

function route_rz_webhook(): void {
    $raw = (string)file_get_contents('php://input');
    $secret = rz_cfg()['webhook_secret'];
    $sig = (string)($_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '');
    if ($secret === '' || !hash_equals(hash_hmac('sha256', $raw, $secret), $sig)) fail('Bad signature', 400);
    $e = json_decode($raw, true);
    if (($e['event'] ?? '') === 'order.paid' || ($e['event'] ?? '') === 'payment.captured') {
        $orderId = $e['payload']['order']['entity']['id'] ?? ($e['payload']['payment']['entity']['order_id'] ?? '');
        $paymentId = $e['payload']['payment']['entity']['id'] ?? '';
        if ($orderId !== '') mark_paid($orderId, $paymentId);
    }
    out();
}

// ================================================================= admin

function route_admin_stats(): void {
    require_admin();
    // The real address of this website, for links in reminder emails (never taken from a stranger's request)
    if (setting('home_url') !== base_url(true)) { set_setting('home_url', base_url(true)); set_setting('app_url', base_url(true) . '/' . page_link('app')); }
    $q = fn($sql, $p = []) => (function () use ($sql, $p) { $s = db()->prepare($sql); $s->execute($p); return (int)$s->fetchColumn(); })();
    $monthStart = strtotime(date('Y-m-01 00:00:00'));
    out(['stats' => [
        'users' => $q("SELECT COUNT(*) FROM users WHERE role = 'user' AND status != 'deleted'"),
        'pending_payments' => $q("SELECT COUNT(*) FROM payments WHERE status = 'pending'"),
        'active' => $q("SELECT COUNT(*) FROM users WHERE role = 'user' AND status = 'active' AND plan_expires_at > ?", [time()]),
        'expired' => $q("SELECT COUNT(*) FROM users WHERE role = 'user' AND status != 'deleted' AND plan_expires_at > 0 AND plan_expires_at <= ?", [time()]),
        'new_month' => $q("SELECT COUNT(*) FROM users WHERE role = 'user' AND status != 'deleted' AND created_at >= ?", [$monthStart]),
        'revenue_month' => $q("SELECT COALESCE(SUM(amount_paise), 0) FROM payments WHERE status = 'paid' AND paid_at >= ?", [$monthStart]),
        'revenue_total' => $q("SELECT COALESCE(SUM(amount_paise), 0) FROM payments WHERE status = 'paid'"),
        'galleries' => $q('SELECT COUNT(*) FROM galleries'),
        'files' => $q('SELECT COUNT(*) FROM media'),
        'bytes' => $q('SELECT COALESCE(SUM(size), 0) FROM media'),
    ], 'totp_on' => (int)current_user()['totp_on'] === 1, 'site' => site_info(), 'smug_nick' => setting('smug_nick'), 'expiring' => expiring_users(), 'purging' => purging_users(), 'keep_days' => keep_days(),
        'biz_missing' => array_values(array_filter(array_map(fn($k, $t) => setting($k) === '' ? $t : '', ['biz_name', 'biz_address', 'support_email'], ['business name', 'address', 'email'])))]);
}

/** Ended accounts whose files will be deleted (the admin can add days to stop it). */
function purging_users(): array {
    return db()->query("SELECT id, name, email, phone, plan_expires_at, purge_at FROM users WHERE role = 'user' AND status = 'active' AND purge_at > 0 ORDER BY purge_at LIMIT 100")->fetchAll();
}

/** Users whose plan ends within 5 days (so the admin can remind them). */
function expiring_users(): array {
    $st = db()->prepare("SELECT u.id, u.name, u.email, u.phone, u.plan_expires_at, COALESCE(p.name, '') AS plan_name FROM users u LEFT JOIN plans p ON p.id = u.plan_id
        WHERE u.role = 'user' AND u.status = 'active' AND u.plan_expires_at > ? AND u.plan_expires_at <= ? ORDER BY u.plan_expires_at LIMIT 100");
    $st->execute([time(), time() + 5 * 86400]);
    return $st->fetchAll();
}

function route_admin_users(): void {
    require_admin();
    $search = '%' . str_in('q', 80) . '%';
    $st = db()->prepare("SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.plan_expires_at, u.purge_at, u.purged_at, u.created_at, u.last_login_at, p.name AS plan_name,
        (SELECT COUNT(*) FROM galleries g WHERE g.user_id = u.id) AS galleries,
        (SELECT COUNT(*) FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = u.id) AS files,
        (SELECT COALESCE(SUM(m.size), 0) FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = u.id) AS bytes,
        (SELECT COALESCE(SUM(amount_paise), 0) FROM payments x WHERE x.user_id = u.id AND x.status = 'paid') AS paid_total
        FROM users u LEFT JOIN plans p ON p.id = u.plan_id
        WHERE u.status != 'deleted' AND (u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?) ORDER BY u.id DESC LIMIT 500");
    $st->execute([$search, $search, $search]);
    out(['users' => $st->fetchAll(), 'now' => time()]);
}

/**
 * Removes the account, all its galleries and every photo/video in SmugMug.
 * Payment records stay (for the accounts), marked with the deleted user's name and email. Returns albums that failed.
 */
function delete_account(array $u, bool $force = false): array {
    $id = (int)$u['id'];
    $gs = db()->prepare('SELECT id, album_key FROM galleries WHERE user_id = ?');
    $gs->execute([$id]);
    $errors = [];
    @set_time_limit(0);
    foreach ($gs->fetchAll() as $g) {
        if (!smug_connected()) { $errors[] = 'SmugMug is not connected. Admin: Settings → Connect SmugMug account.'; continue; }
        try { smug_delete_album((string)$g['album_key']); db()->prepare('DELETE FROM galleries WHERE id = ?')->execute([$g['id']]); }
        catch (Throwable $e) { $errors[] = $e->getMessage(); }
    }
    if ($errors && !$force) fail('Some galleries could not be removed from SmugMug, so the account was kept. (' . $errors[0] . ')', 502, 'SMUG_DELETE');
    if ($errors) db()->prepare('DELETE FROM galleries WHERE user_id = ?')->execute([$id]);   // admin chose: remove from website anyway
    $pdo = db();
    $pdo->beginTransaction();
    $pdo->prepare("UPDATE payments SET note = TRIM(COALESCE(note, '') || ' [Deleted user: ' || ? || ' <' || ? || '>]') WHERE user_id = ?")->execute([$u['name'], $u['email'], $id]);
    $pdo->prepare("UPDATE users SET status = 'deleted', name = 'Deleted user', email = ?, phone = '', pass_hash = '', plan_expires_at = 0, studio_name = '', studio_phone = '', studio_insta = '', studio_logo = '', studio_poster = '' WHERE id = ?")
        ->execute(['deleted-' . $id . '-' . time() . '@deleted.invalid', $id]);
    $pdo->prepare('DELETE FROM enquiries WHERE user_id = ?')->execute([$id]);
    $pdo->commit();
    site_wipe($id);
    foreach (['studio_logo', 'studio_poster'] as $c) if ((string)$u[$c] !== '') @unlink(sg_data_dir() . '/' . $u[$c]);
    return $errors;
}

/** The studio deletes its own account, from the app or My profile. */
function route_account_delete(): void {
    $u = require_user();
    if ($u['role'] === 'admin') fail('The admin account cannot be deleted.');
    if (str_in('confirm', 20) !== 'DELETE') fail('Type DELETE to confirm.');
    if (too_many_fails($u['email'])) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    if (!password_verify((string)(input()['password'] ?? ''), $u['pass_hash'])) { note_fail($u['email']); fail('Wrong password.'); }
    delete_account($u);
    audit('Account deleted by the user', $u['name'], $u['email']);
    after_answer(fn() => send_mail($u['email'], 'Your ' . site_name() . ' account is deleted', "Hello {$u['name']},\n\nYour account and all its galleries, photos and videos are deleted, as you asked. This cannot be undone.\n\nPayment records are kept only as long as tax and accounting rules need them.\n\n" . site_name_line()));
    $_SESSION = ['csrf' => bin2hex(random_bytes(16))];
    session_regenerate_id(true);
    out(['message' => 'Your account is deleted.']);
}

function route_admin_user_action(): void {
    $admin = require_admin();
    $id = int_in('id');
    $st = db()->prepare('SELECT * FROM users WHERE id = ?');
    $st->execute([$id]);
    $u = $st->fetch();
    if (!$u || $u['status'] === 'deleted') fail('User not found.', 404);
    $action = str_in('action', 30);
    $note = fn(string $what, string $more = '') => audit($what, $u['email'] . ($more !== '' ? ", $more" : ''));
    $end = fn(int $t) => date('d M Y', $t);
    $still = $u['status'] === 'blocked' ? ' This user is still blocked: press Unblock too.' : '';
    switch ($action) {
        case 'reset_password':
            $new = (string)(input()['password'] ?? '');
            if ($new === '') $new = substr(str_replace(['-', '_'], '', random_token(9)), 0, 8);
            if (strlen($new) < 8) fail('Password must be at least 8 characters.');
            $note('Password reset');
            db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $id]);
            if ($id === (int)$admin['id']) unset($_SESSION['pw']);
            out(['message' => 'New password set.', 'password' => $new]);
        case 'extend':
            $days = int_in('days');
            if ($days < 1 || $days > 3650) fail('Days must be between 1 and 3650.');
            $exp = extend_plan($id, $days);
            if (int_in('record_payment')) {
                db()->prepare("INSERT INTO payments (user_id, plan_name, days, amount_paise, status, source, note, created_at, paid_at) VALUES (?, ?, ?, ?, 'paid', 'manual', ?, ?, ?)")
                    ->execute([$id, 'Manual (admin)', $days, max(0, (int)round((float)str_in('amount', 12) * 100)), 'Added by ' . $admin['email'], time(), time()]);
            }
            $note('Days added', "$days days, till " . $end($exp));
            out(['message' => 'Plan extended till ' . $end($exp) . '.' . $still]);
        case 'set_end':   // exact last day, earlier or later than now
            $d = str_in('date', 10);
            $t = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? strtotime("$d 23:59:59") : false;
            if ($t === false || date('Y-m-d', $t) !== $d) fail('Please choose a date.');
            if ($t < time()) fail('Choose today or a later date. To stop a plan now, press Deactivate.');
            if ($t > time() + 3660 * 86400) fail('Please choose a date within 10 years.');
            db()->prepare('UPDATE users SET plan_expires_at = ?, purge_at = 0 WHERE id = ?')->execute([$t, $id]);
            $note('End date changed', $end((int)$u['plan_expires_at'] ?: time()) . ' to ' . $end($t));
            out(['message' => 'Plan now ends on ' . $end($t) . '.' . $still]);
        case 'activate_plan':
            $ps = db()->prepare('SELECT * FROM plans WHERE id = ?');
            $ps->execute([int_in('plan_id')]);
            $plan = $ps->fetch();
            if (!$plan) fail('Choose a plan.');
            $exp = extend_plan($id, (int)$plan['days'], (int)$plan['id'], str_in('start', 10) === 'today');
            $amt = str_in('amount', 12);
            if ($amt !== '' && (float)$amt > 0) {
                db()->prepare("INSERT INTO payments (user_id, plan_id, plan_name, days, amount_paise, status, source, note, created_at, paid_at) VALUES (?, ?, ?, ?, ?, 'paid', 'manual', ?, ?, ?)")
                    ->execute([$id, $plan['id'], $plan['name'], $plan['days'], (int)round((float)$amt * 100), 'Activated by ' . $admin['email'], time(), time()]);
            }
            $note('Plan activated', $plan['name'] . ', till ' . $end($exp) . ((float)$amt > 0 ? ', ₹' . (float)$amt : ', free'));
            out(['message' => $plan['name'] . ' activated till ' . $end($exp) . '.' . $still, 'expires' => $exp]);
        case 'end_plan':
            db()->prepare('UPDATE users SET plan_expires_at = ? WHERE id = ?')->execute([time() - 1, $id]);
            $note('Plan deactivated');
            out(['message' => 'Plan deactivated. Uploads and client links are stopped.' . (keep_days() && user_has_files($id) ? ' Files are kept for ' . keep_days() . ' days, then deleted.' : '')]);
        case 'block':
            if ($u['role'] === 'admin') fail('Admin account cannot be blocked.');
            db()->prepare("UPDATE users SET status = 'blocked' WHERE id = ?")->execute([$id]);
            $note('User blocked');
            out(['message' => 'User blocked.']);
        case 'unblock':
            db()->prepare("UPDATE users SET status = 'active' WHERE id = ?")->execute([$id]);
            $note('User unblocked');
            out(['message' => 'User unblocked.']);
        case 'delete':
            if ($u['role'] === 'admin') fail('The admin account cannot be deleted.');
            if (str_in('confirm', 20) !== 'DELETE') fail('Type DELETE to confirm.');
            $errors = delete_account($u, (bool)int_in('force'));
            $note('User deleted', $u['name']);
            out(['message' => $u['name'] . ' and all their galleries were deleted.' . ($errors ? ' Some albums may still be in SmugMug (folder “Studio Gallery”) — delete them there.' : '')]);
        case 'edit':
            $email = strtolower(str_in('email', 120));
            if (str_in('name', 80) === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Name and valid email are required.');
            $dup = db()->prepare('SELECT 1 FROM users WHERE email = ? AND id != ?');
            $dup->execute([$email, $id]);
            if ($dup->fetchColumn()) fail('Another account already uses this email.');
            $new = (string)(input()['password'] ?? '');   // typed in the same window: save it too
            if ($new !== '' && strlen($new) < 8) fail('Password must be at least 8 characters.');
            $note('Details changed', ($email !== $u['email'] ? "new email $email" : '') . ($new !== '' ? ' new password' : ''));
            if ($new !== '') db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $id]);
            if ($new !== '' && $id === (int)$admin['id']) unset($_SESSION['pw']);
            db()->prepare('UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?')->execute([str_in('name', 80), $email, preg_replace('/[^0-9+]/', '', str_in('phone', 20)), $id]);
            out(['message' => $new !== '' ? 'Details and new password saved.' : 'User saved.']);
    }
    fail('Unknown action.');
}

function route_admin_plans(): void {
    require_admin();
    out(['plans' => db()->query('SELECT * FROM plans ORDER BY sort, id')->fetchAll()]);
}

function route_admin_plan_save(): void {
    require_admin();
    $id = int_in('id');
    $name = str_in('name', 60);
    $price = (int)round((float)str_in('price', 12) * 100);
    $days = int_in('days');
    if ($name === '' || $price < 100 || $days < 1 || $days > 3650) fail('Enter plan name, offer price (at least ₹1) and days.');
    // Original price is only shown (crossed out). The user always pays $price (the offer / final price).
    $mrp = (int)round((float)str_in('mrp', 12) * 100);
    if ($mrp <= $price) $mrp = 0;
    $vals = [$name, $price, $mrp, str_in('offer_label', 40), $days, str_in('storage', 40) ?: 'Unlimited', str_in('description', 300), int_in('active') ? 1 : 0, int_in('sort')];
    if ($id) db()->prepare('UPDATE plans SET name = ?, price_paise = ?, mrp_paise = ?, offer_label = ?, days = ?, storage = ?, description = ?, active = ?, sort = ? WHERE id = ?')->execute([...$vals, $id]);
    else db()->prepare('INSERT INTO plans (name, price_paise, mrp_paise, offer_label, days, storage, description, active, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute($vals);
    audit('Price or plan saved', "$name: ₹" . $price / 100 . ($mrp ? ' (was ₹' . $mrp / 100 . ', ' . round((1 - $price / $mrp) * 100) . '% off)' : '') . ", $days days" . (int_in('active') ? '' : ', hidden'));
    out(['message' => 'Plan saved. The website shows it now.']);
}

function route_admin_payments(): void {
    require_admin();
    $rows = db()->query("SELECT p.*, u.name AS user_name, u.email AS user_email, u.phone AS user_phone FROM payments p LEFT JOIN users u ON u.id = p.user_id ORDER BY (p.status = 'pending') DESC, p.id DESC LIMIT 500")->fetchAll();
    out(['payments' => $rows]);
}

const ADMIN_SETTING_KEYS = ['site_name', 'support_whatsapp', 'support_email', 'support_phone', 'support_hours', 'trial_days', 'smug_api_key', 'rz_key_id', 'pay_mode', 'upi_id', 'upi_name', 'biz_name', 'biz_city', 'biz_address', 'refund_days', 'show_phone', 'google_verify', 'keep_days', 'mail_type', 'mail_user', 'mail_host', 'mail_port'];
const ADMIN_SECRET_KEYS = ['smug_api_secret', 'rz_key_secret', 'rz_webhook_secret', 'mail_pass'];

function route_admin_settings(): void {
    require_admin();
    $s = [];
    foreach (ADMIN_SETTING_KEYS as $k) $s[$k] = setting($k);
    foreach (ADMIN_SECRET_KEYS as $k) $s[$k . '_set'] = setting($k) !== '';
    $s['trial_days'] = $s['trial_days'] === '' ? '0' : $s['trial_days'];
    $s['pay_mode'] = setting('pay_mode') ?: 'manual';
    out(['settings' => $s, 'has_qr' => upi_qr_file() !== '', 'pay_mode_now' => pay_mode(), 'rz_ready' => rz_ready(), 'smug_connected' => smug_connected(), 'smug_nick' => setting('smug_nick'),
        'callback_url' => base_url() . '/api.php?r=smug_callback', 'webhook_url' => base_url() . '/api.php?r=rz_webhook']);
}

function route_admin_settings_save(): void {
    require_admin();
    $in = input();
    $before = [setting('smug_api_key'), setting('smug_api_secret')];
    $old = []; foreach ([...ADMIN_SETTING_KEYS, ...ADMIN_SECRET_KEYS] as $k) $old[$k] = setting($k);
    foreach (ADMIN_SETTING_KEYS as $k) if (array_key_exists($k, $in)) set_setting($k, mb_substr(trim((string)$in[$k]), 0, 300));
    foreach (ADMIN_SECRET_KEYS as $k) if (!empty($in[$k])) set_setting($k, trim((string)$in[$k]));   // blank = keep old
    if (array_key_exists('pay_mode', $in) && !in_array(setting('pay_mode'), ['manual', 'razorpay'], true)) set_setting('pay_mode', 'manual');
    // Google code: accept the whole <meta> tag or just the code
    if (array_key_exists('google_verify', $in)) { $gv = (string)$in['google_verify']; if (preg_match('/content=["\']([^"\']+)/', $gv, $m)) $gv = $m[1]; set_setting('google_verify', preg_replace('/[^A-Za-z0-9_-]/', '', $gv)); }
    // The SmugMug login belongs to one API key: if the key or secret really changed, connect again.
    if ($before !== [setting('smug_api_key'), setting('smug_api_secret')]) smug_disconnect();
    $changed = array_keys(array_filter($old, fn($v, $k) => $v !== setting($k), ARRAY_FILTER_USE_BOTH));
    if ($changed) audit('Settings changed', implode(', ', $changed));   // names only, never the values
    // Read back what is stored, so the admin page can show exactly what was saved
    $c = smug_cfg();
    out(['message' => 'Settings saved.', 'smug_key_saved' => $c['key'] !== '', 'smug_secret_saved' => $c['secret'] !== '']);
}

function route_rz_test(): void {
    require_admin();
    if (!rz_ready()) fail('Enter Razorpay Key ID and Key Secret first, then Save.');
    [$code, $res] = rz_api('GET', '/v1/orders?count=1');
    if ($code === 200) out(['message' => 'Razorpay connected ✓ (' . (str_starts_with(rz_cfg()['key_id'], 'rzp_test') ? 'TEST mode' : 'LIVE mode') . ')']);
    fail('Razorpay refused the keys: ' . ($res['error']['description'] ?? "HTTP $code"));
}

function route_smug_connect(): void {
    require_admin();
    if (!smug_has_keys()) {
        $c = smug_cfg();
        $miss = $c['key'] === '' && $c['secret'] === '' ? 'API Key and API Secret are' : ($c['key'] === '' ? 'API Key is' : 'API Secret is');
        header('Location: ' . page_link('admin') . '#settings?e=' . rawurlencode("SmugMug $miss not saved yet. Paste them in Settings and click Save settings, then Connect.")); exit;
    }
    try {
        [$rt, $rts] = smug_request_token(base_url() . '/api.php?r=smug_callback');
    } catch (Throwable $e) {
        header('Location: ' . page_link('admin') . '#settings?e=' . rawurlencode($e->getMessage())); exit;
    }
    $_SESSION['smug_rt'] = $rt;
    $_SESSION['smug_rts'] = $rts;
    header('Location: ' . smug_authorize_url($rt), true, 302);
    exit;
}

function route_smug_callback(): void {
    require_admin();
    $rt = (string)($_SESSION['smug_rt'] ?? '');
    $rts = (string)($_SESSION['smug_rts'] ?? '');
    unset($_SESSION['smug_rt'], $_SESSION['smug_rts']);
    if ($rt === '' || !hash_equals($rt, (string)($_GET['oauth_token'] ?? '')) || empty($_GET['oauth_verifier'])) {
        header('Location: ' . page_link('admin') . '#settings?e=' . rawurlencode('SmugMug connection was cancelled or expired. Please try again.')); exit;
    }
    try {
        $nick = smug_access_token($rt, $rts, (string)$_GET['oauth_verifier']);
        header('Location: ' . page_link('admin') . '#settings?ok=' . rawurlencode("SmugMug connected as $nick ✓"));
    } catch (Throwable $e) {
        header('Location: ' . page_link('admin') . '#settings?e=' . rawurlencode($e->getMessage()));
    }
    exit;
}

function route_smug_disconnect(): void {
    require_admin();
    smug_disconnect();
    audit('SmugMug disconnected');
    out(['message' => 'SmugMug disconnected.']);
}

// ================================================================= dispatch (at the end, so all constants above are defined)
// Only these may be opened as a plain address. Everything that changes something needs POST and the page's own key,
// so a link or picture on another website can never act for a logged-in admin or studio.
const READ_ROUTES = ['me', 'plans', 'dashboard', 'gallery', 'enquiries', 'face_todo', 'face_src', 'thumb', 'view', 'download', 'zip', 'selected_txt', 'share', 'studio_logo', 'studio_poster', 'site', 'my_payments', 'pay_info', 'upi_qr',
    'admin_stats', 'admin_users', 'admin_plans', 'admin_payments', 'admin_payment_proof', 'admin_qr', 'admin_settings', 'admin_sites', 'admin_security', 'smug_connect', 'smug_callback'];
$r = preg_replace('/[^a-z_]/', '', (string)($_GET['r'] ?? ''));
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    // Razorpay webhook: no session, verified by its own signature
    if ($r === 'rz_webhook') route_rz_webhook();

    // On a photographer's own domain only the enquiry form works; accounts and galleries stay on our address
    if ($r !== 'site_enquiry' && site_for_host()) fail('Please open this on our main website.', 404);

    start_session();
    if ($method !== 'POST' && !in_array($r, READ_ROUTES, true)) fail('Unknown request', 404);
    $publicPost = ['share_toggle', 'share_submit', 'share_face', 'share_enquiry', 'site_enquiry'];                 // client page (share token is the key)
    if ($method === 'POST' && !in_array($r, $publicPost, true)) check_csrf();

    $fn = 'route_' . $r;
    if ($r === '' || !function_exists($fn)) fail('Unknown request', 404);
    $fn();
} catch (Throwable $e) {
    error_log('Studio Gallery: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    // Our own messages are Exception or RuntimeException; anything else (PHP errors) stays in the log
    fail($e instanceof PDOException ? 'Database error, please try again.' : (in_array(get_class($e), ['Exception', 'RuntimeException'], true) && $e->getMessage() !== '' ? $e->getMessage() : 'Something went wrong. Please try again.'), 500);
}
