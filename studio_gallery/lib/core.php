<?php
/**
 * Studio Gallery – core: data folder, database, settings, session, auth, JSON helpers.
 */
if (!defined('SG')) { http_response_code(403); exit; }

error_reporting(E_ALL);
ini_set('display_errors', '0');
date_default_timezone_set('Asia/Kolkata');

/** Private data folder (database, sessions, temporary upload parts). Kept outside public_html when possible. */
function sg_data_dir(): string {
    static $dir = null;
    if ($dir !== null) return $dir;
    $site = dirname(__DIR__);
    $candidates = [];
    if (preg_match('#^(.*)/public_html(/|$)#', $site, $m)) $candidates[] = $m[1] . '/studio_gallery_data';
    $candidates[] = dirname($site) . '/studio_gallery_data';
    $candidates[] = $site . '/data';
    foreach ($candidates as $c) {
        if ((is_dir($c) || @mkdir($c, 0700, true)) && is_writable($c)) { $dir = $c; break; }
    }
    if ($dir === null) throw new RuntimeException('No writable data folder. Give write permission to the folder above this website.');
    if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    if (!is_file("$dir/index.html")) @file_put_contents("$dir/index.html", '');
    foreach (['tmp', 'sessions'] as $sub) if (!is_dir("$dir/$sub")) @mkdir("$dir/$sub", 0700, true);
    return $dir;
}

/**
 * Reads are buffered: all rows are taken at once and the read is closed straight away.
 * An open read keeps a lock on SQLite; when several uploads finish together, a later write in the same request
 * then fails with "database is locked". Buffering removes that, so busy_timeout can do its job.
 */
class SGStmt extends PDOStatement {
    private ?array $buf = null;
    protected function __construct() {}
    public function execute(?array $params = null): bool { $this->buf = null; return parent::execute($params); }
    private function load(): void {
        if ($this->buf !== null) return;
        $this->buf = $this->columnCount() > 0 ? parent::fetchAll(PDO::FETCH_BOTH) : [];
        $this->closeCursor();
    }
    public function fetch(int $mode = PDO::FETCH_DEFAULT, int $cursorOrientation = PDO::FETCH_ORI_NEXT, int $cursorOffset = 0): mixed {
        $this->load();
        $row = array_shift($this->buf);
        if ($row === null) return false;
        if ($mode === PDO::FETCH_DEFAULT || $mode === PDO::FETCH_ASSOC) return array_filter($row, 'is_string', ARRAY_FILTER_USE_KEY);
        if ($mode === PDO::FETCH_NUM) return array_values(array_filter($row, 'is_int', ARRAY_FILTER_USE_KEY));
        return $row;
    }
    public function fetchColumn(int $column = 0): mixed {
        $this->load();
        $row = array_shift($this->buf);
        return $row === null ? false : $row[$column];
    }
    public function fetchAll(int $mode = PDO::FETCH_DEFAULT, mixed ...$args): array {
        $out = [];
        if ($mode === PDO::FETCH_COLUMN) { while (($v = $this->fetchColumn((int)($args[0] ?? 0))) !== false) $out[] = $v; return $out; }
        while (($r = $this->fetch($mode)) !== false) $out[] = $r;
        return $out;
    }
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . sg_data_dir() . '/app.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->setAttribute(PDO::ATTR_STATEMENT_CLASS, ['SGStmt', []]);
    $pdo->exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 8000;');
    $pdo->exec("
    CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        phone TEXT DEFAULT '',
        pass_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active',
        plan_id INTEGER,
        plan_expires_at INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        last_login_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price_paise INTEGER NOT NULL,
        days INTEGER NOT NULL,
        storage TEXT NOT NULL DEFAULT 'Unlimited',
        description TEXT DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        sort INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id INTEGER,
        plan_name TEXT DEFAULT '',
        days INTEGER NOT NULL DEFAULT 0,
        amount_paise INTEGER NOT NULL,
        order_id TEXT UNIQUE,
        payment_id TEXT,
        status TEXT NOT NULL DEFAULT 'created',
        source TEXT NOT NULL DEFAULT 'razorpay',
        note TEXT DEFAULT '',
        created_at INTEGER NOT NULL,
        paid_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS galleries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        album_key TEXT NOT NULL,
        album_uri TEXT NOT NULL,
        share_token TEXT NOT NULL UNIQUE,
        client_name TEXT,
        client_note TEXT,
        submitted_at INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        gallery_id INTEGER NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
        image_uri TEXT NOT NULL,
        album_image_uri TEXT,
        file_name TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0,
        is_video INTEGER NOT NULL DEFAULT 0,
        thumb_url TEXT,
        created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS selections (
        gallery_id INTEGER NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
        media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
        PRIMARY KEY (gallery_id, media_id)
    );
    CREATE TABLE IF NOT EXISTS login_fails (ip TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS password_resets (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS reset_log (ip TEXT NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL);
    ");
    try { $pdo->exec('ALTER TABLE galleries ADD COLUMN allow_download INTEGER NOT NULL DEFAULT 1'); } catch (Throwable $e) {}
    // Folders inside a gallery + background hand-off to SmugMug (state: uploading / ready / failed)
    try { $pdo->exec('ALTER TABLE media ADD COLUMN mid_url TEXT'); } catch (Throwable $e) {}
    foreach (["ALTER TABLE media ADD COLUMN folder TEXT NOT NULL DEFAULT ''", "ALTER TABLE media ADD COLUMN state TEXT NOT NULL DEFAULT 'ready'", 'ALTER TABLE media ADD COLUMN error TEXT'] as $sql) {
        try { $pdo->exec($sql); } catch (Throwable $e) {}
    }
    // Find my photo (faces): one row per face found in a photo; d = 128 numbers (float32, base64)
    foreach (['ALTER TABLE media ADD COLUMN faces_done INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE galleries ADD COLUMN face_search INTEGER NOT NULL DEFAULT 1', 'ALTER TABLE galleries ADD COLUMN show_videos INTEGER NOT NULL DEFAULT 1', 'ALTER TABLE media ADD COLUMN upload_key TEXT', 'ALTER TABLE payments ADD COLUMN utr TEXT', 'ALTER TABLE payments ADD COLUMN proof TEXT', 'ALTER TABLE payments ADD COLUMN reviewed_at INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE payments ADD COLUMN reject_reason TEXT', 'ALTER TABLE plans ADD COLUMN mrp_paise INTEGER NOT NULL DEFAULT 0', "ALTER TABLE plans ADD COLUMN offer_label TEXT NOT NULL DEFAULT ''"] as $sql) {
        try { $pdo->exec($sql); } catch (Throwable $e) {}
    }
    // Studio branding on client galleries, chosen cover photo, enquiries sent from a gallery
    foreach (["ALTER TABLE users ADD COLUMN studio_name TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN studio_phone TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN studio_insta TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN studio_logo TEXT NOT NULL DEFAULT ''", 'ALTER TABLE users ADD COLUMN enquiry_on INTEGER NOT NULL DEFAULT 1', 'ALTER TABLE galleries ADD COLUMN cover_media INTEGER NOT NULL DEFAULT 0',
        // What clients see: email on; the number only for studios that had already given one for clients
        'ALTER TABLE users ADD COLUMN show_email INTEGER NOT NULL DEFAULT 1', "ALTER TABLE users ADD COLUMN show_phone INTEGER NOT NULL DEFAULT 0; UPDATE users SET show_phone = 1 WHERE studio_phone != ''",
        "ALTER TABLE users ADD COLUMN studio_poster TEXT NOT NULL DEFAULT ''"] as $sql) {
        try { $pdo->exec($sql); } catch (Throwable $e) {}
    }
    $pdo->exec('CREATE TABLE IF NOT EXISTS enquiries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        gallery_title TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        event TEXT NOT NULL DEFAULT \'\',
        event_date TEXT NOT NULL DEFAULT \'\',
        message TEXT NOT NULL DEFAULT \'\',
        sender TEXT NOT NULL,
        seen INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
    )');
    // Photographers' own websites
    $pdo->exec("CREATE TABLE IF NOT EXISTS sites (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        slug TEXT NOT NULL UNIQUE,
        design TEXT NOT NULL DEFAULT 'classic',
        color TEXT NOT NULL DEFAULT '#173f36',
        headline TEXT NOT NULL DEFAULT '',
        tagline TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        about TEXT NOT NULL DEFAULT '',
        services TEXT NOT NULL DEFAULT '[]',
        show_phone INTEGER NOT NULL DEFAULT 1,
        show_email INTEGER NOT NULL DEFAULT 0,
        permission INTEGER NOT NULL DEFAULT 0,
        cover INTEGER NOT NULL DEFAULT 0,
        live INTEGER NOT NULL DEFAULT 0,
        blocked INTEGER NOT NULL DEFAULT 0,
        domain TEXT NOT NULL DEFAULT '',
        domain_status TEXT NOT NULL DEFAULT '',
        domain_dns INTEGER NOT NULL DEFAULT 0,
        domain_ssl INTEGER NOT NULL DEFAULT 0,
        domain_note TEXT NOT NULL DEFAULT '',
        domain_checked INTEGER NOT NULL DEFAULT 0,
        launched_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0
    )");
    $pdo->exec("CREATE UNIQUE INDEX IF NOT EXISTS sites_domain ON sites (domain) WHERE domain != ''");
    $pdo->exec("CREATE TABLE IF NOT EXISTS site_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        file TEXT NOT NULL,
        thumb TEXT NOT NULL DEFAULT '',
        cat TEXT NOT NULL DEFAULT '',
        w INTEGER NOT NULL,
        h INTEGER NOT NULL,
        sort INTEGER NOT NULL DEFAULT 0
    )");
    $pdo->exec('CREATE INDEX IF NOT EXISTS site_photos_user ON site_photos (user_id, sort)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS enquiries_user ON enquiries (user_id, created_at)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS faces (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        gallery_id INTEGER NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
        media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
        d TEXT NOT NULL
    )');
    $pdo->exec('CREATE INDEX IF NOT EXISTS faces_gallery ON faces (gallery_id)');
    $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS media_upload_key ON media (upload_key)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS folders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        gallery_id INTEGER NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (gallery_id, name)
    )');
    if (!(int)$pdo->query('SELECT COUNT(*) FROM plans')->fetchColumn()) {
        $pdo->prepare('INSERT INTO plans (name, price_paise, days, storage, description, active, sort) VALUES (?, ?, ?, ?, ?, 1, 1)')
            ->execute(['Unlimited Monthly', 79900, 30, 'Unlimited', '']);
    }
    // One time: add the yearly plan (₹7,999 / 365 days) next to the monthly one. Admin can edit or hide it later.
    if (!$pdo->query("SELECT 1 FROM settings WHERE k = 'yearly_plan_v1'")->fetchColumn()) {
        if (!$pdo->query('SELECT 1 FROM plans WHERE days >= 360')->fetchColumn()) {
            $pdo->prepare('INSERT INTO plans (name, price_paise, days, storage, description, active, sort) VALUES (?, ?, ?, ?, ?, 1, 2)')
                ->execute(['Unlimited Yearly', 799900, 365, 'Unlimited', '']);
        }
        $pdo->exec("INSERT OR REPLACE INTO settings (k, v) VALUES ('yearly_plan_v1', '1')");
    }
    // Plan reminders and deleting files some days after a plan ends (lib/jobs.php)
    foreach (['ALTER TABLE users ADD COLUMN purge_at INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE users ADD COLUMN purged_at INTEGER NOT NULL DEFAULT 0', "ALTER TABLE users ADD COLUMN notice TEXT NOT NULL DEFAULT ''"] as $sql) {
        try { $pdo->exec($sql); } catch (Throwable $e) {}
    }
    // One time: new accounts get 14 free days (admin can change it in Settings)
    if (!$pdo->query("SELECT 1 FROM settings WHERE k = 'trial14_v1'")->fetchColumn()) {
        $pdo->exec("INSERT OR REPLACE INTO settings (k, v) VALUES ('trial_days', '14'), ('trial14_v1', '1')");
    }
    // One time: same support contact as aiphotoflow.in (admin can change it in Settings; the old values stay in contact_old)
    if (!$pdo->query("SELECT 1 FROM settings WHERE k = 'contact_v1'")->fetchColumn()) {
        $old = $pdo->query("SELECT k, v FROM settings WHERE k IN ('support_whatsapp', 'support_phone', 'support_email', 'show_phone')")->fetchAll(PDO::FETCH_KEY_PAIR);
        $put = $pdo->prepare('INSERT OR REPLACE INTO settings (k, v) VALUES (?, ?)');
        foreach (['support_whatsapp' => '919507736068', 'support_phone' => '+91 95077 36068', 'support_email' => 'support@aiphotoflow.in', 'show_phone' => '1',
            'support_hours' => 'Monday to Saturday, 10 AM to 7 PM (IST)', 'contact_old' => json_encode($old), 'contact_v1' => '1'] as $k => $v) $put->execute([$k, $v]);
    }
    // Admin protection (lib/security.php)
    foreach (["ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT ''", 'ALTER TABLE users ADD COLUMN totp_on INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE users ADD COLUMN totp_last INTEGER NOT NULL DEFAULT 0', "ALTER TABLE users ADD COLUMN backup_codes TEXT NOT NULL DEFAULT ''", "ALTER TABLE login_fails ADD COLUMN who TEXT NOT NULL DEFAULT ''"] as $sql) {
        try { $pdo->exec($sql); } catch (Throwable $e) {}
    }
    $pdo->exec('CREATE TABLE IF NOT EXISTS signups (ip TEXT NOT NULL, at INTEGER NOT NULL)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, ip TEXT NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL)');
    return $pdo;
}

function setting(string $k, string $default = ''): string {
    $st = db()->prepare('SELECT v FROM settings WHERE k = ?');
    $st->execute([$k]);
    $v = $st->fetchColumn();
    return ($v === false || $v === null) ? $default : (string)$v;
}

function set_setting(string $k, ?string $v): void {
    db()->prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')->execute([$k, $v]);
}

/**
 * One-time code needed to create the first admin account.
 * Written to SETUP_CODE.php next to admin.html: visible in File Manager, but a browser only gets an empty page
 * because PHP runs it (does not depend on .htaccess). Deleted once the admin is created.
 */
function setup_code(): string {
    $site = dirname(__DIR__);
    $code = setting('setup_code');
    // An older version wrote SETUP_CODE.txt here, which some servers serve publicly: remove it and issue a new code.
    // Done only once (flag), so the code can never keep changing even if a delete fails.
    if (setting('setup_code_v2') === '') {
        foreach ([$site . '/SETUP_CODE.txt', sg_data_dir() . '/SETUP_CODE.txt'] as $old) @unlink($old);
        $code = '';
        set_setting('setup_code_v2', '1');
    }
    if ($code === '') {
        $code = strtoupper(bin2hex(random_bytes(4)));
        set_setting('setup_code', $code);
        @unlink($site . '/SETUP_CODE.php');
    }
    $f = $site . '/SETUP_CODE.php';
    if (!is_file($f)) @file_put_contents($f, "<?php exit; ?>\n\nStudio Gallery admin setup code: $code\n\nOpen admin.html on your website and enter this code once.\nThis file is deleted automatically after the admin account is created.\n");
    return $code;
}

/** Accept the code however it was pasted: spaces, the whole line from the file, lower case, letter O for zero. */
function clean_setup_code(string $in): string {
    $in = strtoupper($in);
    if (preg_match('/CODE\s*:\s*([0-9A-FO]{8})/', $in, $m)) $in = $m[1];
    $in = str_replace('O', '0', $in);
    return preg_replace('/[^0-9A-F]/', '', $in);
}

/**
 * Admin forgot the login: the owner puts an empty file RESET_ADMIN.txt next to admin.html (only someone with hosting access can).
 * Then admin.html asks for a fresh setup code and a new email and password. All data stays.
 */
function admin_reset_file(): string {
    $f = dirname(__DIR__) . '/RESET_ADMIN.txt';
    clearstatcache(true, $f);
    return is_file($f) ? $f : '';
}

function setup_open(): bool {
    if (!admin_exists()) return true;
    $f = admin_reset_file();
    if ($f === '') return false;
    $mark = (string)filemtime($f);
    if (setting('setup_reset') !== $mark) { set_setting('setup_reset', $mark); set_setting('setup_code', ''); }   // never reuse an old code
    return true;
}

function site_name(): string { return setting('site_name', 'Studio Gallery'); }

function admin_exists(): bool {
    return (bool)db()->query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1")->fetchColumn();
}

// ---------------------------------------------------------------- request / response

function is_https(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') == 443);
}

/** True when the server follows our .htaccess, so /pricing works as well as /pricing.php. */
function clean_urls(): bool {
    return !empty($_SERVER['SG_CLEAN']) || !empty($_SERVER['REDIRECT_SG_CLEAN']) || getenv('SG_CLEAN') === '1';
}

/** Address of one of our pages: "app" or, where clean addresses do not work, "app.html". */
function page_link(string $page): string {
    if (clean_urls()) return $page;
    return $page . (in_array($page, ['app', 'admin', 'share'], true) ? '.html' : '.php');
}

/**
 * .htaccess is a hidden file and is easily missed in an upload. Put our part in place from lib/htaccess.txt;
 * anything else in the file (added by the hosting) is kept.
 */
function ensure_htaccess(): void {
    $file = dirname(__DIR__) . '/.htaccess';
    $ours = (string)@file_get_contents(__DIR__ . '/htaccess.txt');
    if ($ours === '') return;
    $now = is_file($file) ? @file_get_contents($file) : '';
    if ($now === false || str_contains($now, $ours)) return;
    $rest = preg_replace('/# BEGIN Studio Gallery\n.*?# END Studio Gallery\n?/s', '', $now);
    // Our own file from before the BEGIN/END marks
    if ($rest === null || str_contains($rest, "# robots.txt must stay readable for search engines")) $rest = '';
    if ($now !== '') @copy($file, sg_data_dir() . '/htaccess.old');
    $tmp = $file . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $ours . ($rest === '' ? '' : "\n" . ltrim($rest))) === false) return;
    @chmod($tmp, 0644);
    if (!@rename($tmp, $file)) @unlink($tmp);
}

/** Website address including the folder, e.g. https://gallery.example.com or https://example.com/gallery */
function base_url(bool $thisHost = false): string {   // true: the address the visitor really used, e.g. a photographer's own domain
    $override = $thisHost ? '' : setting('base_url');
    if ($override !== '') return rtrim($override, '/');
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    return (is_https() ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $dir;
}

function out($data = []): void {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => true] + (is_array($data) ? $data : ['data' => $data]), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $code = 400, string $err = ''): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => false, 'error' => $msg, 'code' => $err], JSON_UNESCAPED_UNICODE);
    exit;
}

function input(): array {
    static $in = null;
    if ($in !== null) return $in;
    $in = $_POST;
    if (!$in && str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        $j = json_decode((string)file_get_contents('php://input'), true);
        $in = is_array($j) ? $j : [];
    }
    return $in;
}

function str_in(string $k, int $max = 500): string {
    $v = input()[$k] ?? ($_GET[$k] ?? '');
    return mb_substr(trim(is_scalar($v) ? (string)$v : ''), 0, $max);
}

function int_in(string $k): int {
    $v = input()[$k] ?? ($_GET[$k] ?? 0);
    return is_numeric($v) ? (int)$v : 0;
}

function client_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? ''); }

// ---------------------------------------------------------------- session & auth

function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_save_path(sg_data_dir() . '/sessions');
    ini_set('session.gc_maxlifetime', (string)(30 * 86400));
    ini_set('session.use_strict_mode', '1');     // only session numbers made by us
    ini_set('session.use_only_cookies', '1');
    session_name('sg_sess');
    session_set_cookie_params(['lifetime' => 30 * 86400, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    // The 30 days start again with every day of use, so a studio that works daily is never logged out
    if (!empty($_SESSION['uid']) && time() - (int)($_SESSION['ck'] ?? 0) > 86400) {
        $_SESSION['ck'] = time();
        setcookie(session_name(), session_id(), ['expires' => time() + 30 * 86400, 'path' => '/', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax']);
    }
}

function check_csrf(): void {
    $sent = (string)($_SERVER['HTTP_X_CSRF'] ?? '');
    if ($sent === '' || !hash_equals((string)($_SESSION['csrf'] ?? ''), $sent)) fail('Session expired. Please refresh the page.', 403, 'CSRF');
}

function sign_in(int $id): void {
    session_regenerate_id(true);
    $_SESSION['uid'] = $id;
    $_SESSION['seen'] = time();
    unset($_SESSION['pw']);
}

const ADMIN_IDLE = 86400;   // the admin is logged out after a day without use

/** Changes with the password and the authenticator, so changing either one logs out every other device. */
function login_mark(array $u): string { return substr(hash('sha256', $u['pass_hash'] . ((int)$u['totp_on'] === 1 ? '|' . $u['totp_secret'] : '')), 0, 20); }

function current_user(): ?array {
    static $u = false;
    if ($u !== false) return $u;
    $u = null;
    if (!empty($_SESSION['uid'])) {
        $st = db()->prepare('SELECT * FROM users WHERE id = ?');
        $st->execute([(int)$_SESSION['uid']]);
        $row = $st->fetch();
        $mark = $row ? login_mark($row) : '';
        if ($row && $row['role'] === 'admin') {
            if (time() - (int)($_SESSION['seen'] ?? time()) > ADMIN_IDLE) { unset($_SESSION['uid'], $_SESSION['pw']); return null; }
            $_SESSION['seen'] = time();
        }
        if ($row && $row['status'] === 'active' && hash_equals((string)($_SESSION['pw'] ?? $mark), $mark)) { $u = $row; $_SESSION['pw'] = $mark; }
    }
    return $u;
}

function require_user(): array {
    $u = current_user();
    if (!$u) fail('Please log in.', 401, 'LOGIN');
    return $u;
}

function require_admin(): array {
    $u = require_user();
    if ($u['role'] !== 'admin') fail('Admin only.', 403, 'ADMIN');
    return $u;
}

function plan_active(array $u): bool {
    return $u['role'] === 'admin' || (int)$u['plan_expires_at'] > time();
}

/** Plan over = service stops (client links pause). Nothing is deleted: the owner can still log in, see and download. */
function owner_service_on(int $ownerId): bool {
    static $cache = [];
    if (!isset($cache[$ownerId])) {
        $st = db()->prepare('SELECT role, status, plan_expires_at FROM users WHERE id = ?');
        $st->execute([$ownerId]);
        $o = $st->fetch();
        $cache[$ownerId] = $o && $o['status'] === 'active' && ($o['role'] === 'admin' || (int)$o['plan_expires_at'] > time());
    }
    return $cache[$ownerId];
}

function require_plan(array $u): void {
    if (!plan_active($u)) fail('Your plan is not active. Please buy or renew a plan to upload.', 402, 'PLAN');
}

function public_user(array $u): array {
    return [
        'id' => (int)$u['id'], 'name' => $u['name'], 'email' => $u['email'], 'phone' => $u['phone'], 'role' => $u['role'],
        'studio' => ['name' => $u['studio_name'], 'phone' => $u['studio_phone'], 'insta' => $u['studio_insta'], 'logo' => $u['studio_logo'] !== '' ? substr(md5($u['studio_logo']), 0, 8) : '', 'poster' => $u['studio_poster'] !== '' ? substr(md5($u['studio_poster']), 0, 8) : '', 'enquiry_on' => (int)$u['enquiry_on'] === 1, 'show_email' => (int)$u['show_email'] === 1, 'show_phone' => (int)$u['show_phone'] === 1],
        'new_enquiries' => (int)db()->query('SELECT COUNT(*) FROM enquiries WHERE seen = 0 AND user_id = ' . (int)$u['id'])->fetchColumn(),
        'plan_active' => plan_active($u), 'plan_expires_at' => (int)$u['plan_expires_at'], 'purge_at' => (int)$u['purge_at'], 'trial' => !$u['plan_id'],
        'plan_name' => $u['plan_id'] ? (string)db()->query('SELECT name FROM plans WHERE id = ' . (int)$u['plan_id'])->fetchColumn() : '',
    ];
}

/** 10 wrong tries from one connection, or 30 for one account from anywhere, stop logins for 15 minutes. */
function too_many_fails(string $who = ''): bool {
    db()->prepare('DELETE FROM login_fails WHERE at < ?')->execute([time() - 900]);
    $st = db()->prepare("SELECT SUM(CASE WHEN ip = ? THEN 1 ELSE 0 END) AS a, SUM(CASE WHEN who = ? AND who != '' THEN 1 ELSE 0 END) AS b FROM login_fails");
    $st->execute([client_ip(), $who]);
    $r = $st->fetch();
    return (int)$r['a'] >= 10 || (int)$r['b'] >= 30;
}

function note_fail(string $who = ''): void {
    db()->prepare('INSERT INTO login_fails (ip, at, who) VALUES (?, ?, ?)')->execute([client_ip(), time(), $who]);
}

function random_token(int $bytes = 12): string {
    return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
}

/** Adds $days to the user's plan (from the current expiry if still active, otherwise from today; $fromToday drops what was left). */
function extend_plan(int $userId, int $days, ?int $planId = null, bool $fromToday = false): int {
    $st = db()->prepare('SELECT plan_expires_at FROM users WHERE id = ?');
    $st->execute([$userId]);
    $cur = $fromToday ? 0 : (int)$st->fetchColumn();
    $new = max(time(), $cur) + $days * 86400;
    if ($planId) db()->prepare('UPDATE users SET plan_expires_at = ?, plan_id = ?, purge_at = 0 WHERE id = ?')->execute([$new, $planId, $userId]);
    else db()->prepare('UPDATE users SET plan_expires_at = ?, purge_at = 0 WHERE id = ?')->execute([$new, $userId]);
    return $new;
}
