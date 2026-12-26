<?php
/**
 * Admin protection: 6-digit codes from Google Authenticator (TOTP, RFC 6238), backup codes, activity list.
 * The phone never needs internet and nothing is sent to Google: the code is worked out from a secret shown once as a QR.
 */
if (!defined('SG')) { http_response_code(403); exit; }

const TOTP_STEP = 30;
const LOGIN_CODE_MINUTES = 10;   // time to type the code after the password
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function b32_encode(string $bin): string {
    $bits = ''; foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    return implode('', array_map(fn($p) => B32[bindec(str_pad($p, 5, '0'))], str_split($bits, 5)));
}

function b32_decode(string $s): string {
    $bits = ''; foreach (str_split(strtoupper($s)) as $c) { $i = strpos(B32, $c); if ($i !== false) $bits .= str_pad(decbin($i), 5, '0', STR_PAD_LEFT); }
    $out = ''; foreach (str_split($bits, 8) as $p) if (strlen($p) === 8) $out .= chr(bindec($p));
    return $out;
}

function totp_at(string $secret, int $step): string {
    $h = hash_hmac('sha1', pack('J', $step), b32_decode($secret), true);
    $o = ord($h[19]) & 15;
    return str_pad((string)((unpack('N', substr($h, $o, 4))[1] & 0x7fffffff) % 1000000), 6, '0', STR_PAD_LEFT);
}

/** The time step this code belongs to (one step early or late is accepted), or 0. */
function totp_step(string $secret, string $code): int {
    $hit = 0; $now = intdiv(time(), TOTP_STEP);
    if (preg_match('/^\d{6}$/', $code) !== 1 || $secret === '') return 0;
    foreach ([$now - 1, $now, $now + 1] as $s) if (hash_equals(totp_at($secret, $s), $code)) $hit = $s;
    return $hit;
}

function clean_backup_code(string $s): string { return preg_replace('/[^A-Z2-9]/', '', strtoupper($s)); }

/** Checks a code from the app or a backup code. Each one works only once. */
function check_second_code(array $u, string $given): string {
    $digits = preg_replace('/\D/', '', $given);
    if (strlen($digits) === 6 && !preg_match('/[A-Za-z]/', $given)) {
        $step = totp_step((string)$u['totp_secret'], $digits);
        if (!$step) return '';
        $up = db()->prepare('UPDATE users SET totp_last = ? WHERE id = ? AND totp_last < ?');
        $up->execute([$step, $u['id'], $step]);
        return $up->rowCount() === 1 ? 'app' : '';
    }
    $h = hash('sha256', clean_backup_code($given));
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    $st = $pdo->prepare('SELECT backup_codes FROM users WHERE id = ?');
    $st->execute([$u['id']]);
    $all = json_decode((string)$st->fetchColumn(), true) ?: [];
    $left = array_values(array_filter($all, fn($x) => !hash_equals($x, $h)));
    $ok = count($left) < count($all);
    if ($ok) $pdo->prepare('UPDATE users SET backup_codes = ? WHERE id = ?')->execute([json_encode($left), $u['id']]);
    $pdo->exec('COMMIT');
    return $ok ? 'backup' : '';
}

function new_backup_codes(int $id): array {
    $codes = [];
    for ($i = 0; $i < 8; $i++) { $c = ''; for ($k = 0; $k < 10; $k++) $c .= B32[random_int(0, 31)]; $codes[] = substr($c, 0, 5) . '-' . substr($c, 5); }
    db()->prepare('UPDATE users SET backup_codes = ? WHERE id = ?')->execute([json_encode(array_map(fn($c) => hash('sha256', clean_backup_code($c)), $codes)), $id]);
    return $codes;
}

// ---------------------------------------------------------------- activity list

function audit(string $what, string $detail = '', ?string $who = null): void {
    $who ??= (string)(current_user()['email'] ?? '');
    db()->prepare('INSERT INTO audit (at, who, ip, what, detail) VALUES (?, ?, ?, ?, ?)')->execute([time(), $who, client_ip(), $what, mb_substr($detail, 0, 300)]);
    if (random_int(1, 50) === 1) db()->exec('DELETE FROM audit WHERE id <= (SELECT MAX(id) FROM audit) - 1000');
}

function device_name(): string {
    $a = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    $os = 'Unknown device';
    foreach (['iPhone' => 'iPhone', 'iPad' => 'iPad', 'Android' => 'Android phone', 'Windows' => 'Windows computer', 'Macintosh' => 'Mac', 'Linux' => 'Linux computer'] as $k => $v) if (str_contains($a, $k)) { $os = $v; break; }
    foreach (['Edg/' => 'Edge', 'OPR/' => 'Opera', 'Firefox/' => 'Firefox', 'Chrome/' => 'Chrome', 'CriOS/' => 'Chrome', 'Safari/' => 'Safari'] as $k => $v) if (str_contains($a, $k)) return "$v on $os";
    return $os;
}

// ---------------------------------------------------------------- login

/** Right password. The admin with an authenticator still has to give the code; everyone else is in. */
function finish_login(array $u): void {
    if ($u['role'] === 'admin' && (int)$u['totp_on'] === 1) {
        session_regenerate_id(true);
        unset($_SESSION['uid'], $_SESSION['pw']);
        $_SESSION['tf'] = ['id' => (int)$u['id'], 'at' => time(), 'n' => 0, 'mark' => login_mark($u)];
        out(['need_code' => true]);
    }
    complete_login($u, 'Password');
}

function complete_login(array $u, string $how): void {
    unset($_SESSION['tf']);
    sign_in((int)$u['id']);
    db()->prepare('UPDATE users SET last_login_at = ? WHERE id = ?')->execute([time(), $u['id']]);
    if ($u['role'] === 'admin') {
        $dev = device_name(); $ip = client_ip();
        audit('Logged in', "$how, $dev", $u['email']);
        after_answer(fn() => send_mail($u['email'], 'New login to your ' . site_name() . ' admin panel', "Hello {$u['name']},\n\nSomeone logged in to the admin panel.\n\nTime: " . date('d M Y, h:i A') . "\nDevice: $dev\nIP address: $ip\n\nIf this was you, there is nothing to do.\n\nIf it was not you, change the admin password now. That logs out every other device.\n\n" . site_name_line()));
    }
    out(['user' => public_user($u)]);
}

function route_login_code(): void {
    $t = $_SESSION['tf'] ?? null;
    if (!$t || time() - $t['at'] > LOGIN_CODE_MINUTES * 60) { unset($_SESSION['tf']); fail('Please log in with your password again.', 401, 'RESTART'); }
    $st = db()->prepare("SELECT * FROM users WHERE id = ? AND status = 'active'");
    $st->execute([$t['id']]);
    $u = $st->fetch();
    if (!$u || !hash_equals($t['mark'], login_mark($u))) { unset($_SESSION['tf']); fail('Please log in with your password again.', 401, 'RESTART'); }
    if (too_many_fails('2fa:' . $u['email'])) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    $how = check_second_code($u, str_in('code', 30));
    if ($how === '') {
        note_fail('2fa:' . $u['email']);
        audit('Wrong authenticator code', device_name(), $u['email']);
        if (++$_SESSION['tf']['n'] >= 5) { unset($_SESSION['tf']); fail('Too many wrong codes. Please log in again.', 401, 'RESTART'); }
        fail('Wrong code. Use the newest 6-digit code from the app. Each code works once.');
    }
    complete_login($u, $how === 'app' ? 'Password and authenticator' : 'Password and backup code');
}

// ---------------------------------------------------------------- Security page (admin)

function security_out(array $extra = []): void {
    $st = db()->prepare('SELECT * FROM users WHERE id = ?');
    $st->execute([(int)$_SESSION['uid']]);
    $u = $st->fetch();
    out(['email' => $u['email'], 'totp_on' => (int)$u['totp_on'] === 1, 'backup_left' => count(json_decode((string)$u['backup_codes'], true) ?: []),
        'log' => db()->query('SELECT at, who, ip, what, detail FROM audit ORDER BY id DESC LIMIT 60')->fetchAll()] + $extra);
}

function route_admin_security(): void { require_admin(); security_out(); }

/** Security changes always ask for the password again, so an open computer is not enough. */
function need_password(array $u): void {
    if (too_many_fails($u['email'])) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    if (!password_verify((string)(input()['password'] ?? ''), $u['pass_hash'])) { note_fail($u['email']); fail('Wrong password.'); }
}

function need_code(array $u): void {
    if (too_many_fails('2fa:' . $u['email'])) fail('Too many wrong attempts. Please wait 15 minutes.', 429);
    if (check_second_code($u, str_in('code', 30)) === '') { note_fail('2fa:' . $u['email']); fail('Wrong code. Use the newest 6-digit code from the app. Each code works once.'); }
}

function route_totp_start(): void {
    $u = require_admin();
    if ((int)$u['totp_on'] === 1) fail('Google Authenticator is already on.');
    $_SESSION['totp_new'] = $s = b32_encode(random_bytes(20));
    $n = rawurlencode(str_replace(':', ' ', site_name()));
    out(['secret' => $s, 'uri' => "otpauth://totp/$n:" . rawurlencode($u['email']) . "?secret=$s&issuer=$n"]);
}

function route_totp_enable(): void {
    $u = require_admin();
    $s = (string)($_SESSION['totp_new'] ?? '');
    if ((int)$u['totp_on'] === 1 || $s === '') fail('Please open this window again and scan the new QR code.');
    need_password($u);
    $step = totp_step($s, preg_replace('/\D/', '', str_in('code', 20)));
    if (!$step) { note_fail($u['email']); fail('Wrong code. Check that the phone’s time is set to automatic, then type the newest code.'); }
    db()->prepare('UPDATE users SET totp_secret = ?, totp_on = 1, totp_last = ? WHERE id = ?')->execute([$s, $step, $u['id']]);
    unset($_SESSION['totp_new'], $_SESSION['pw']);   // this device stays logged in, all others are logged out
    audit('Google Authenticator turned on');
    security_out(['codes' => new_backup_codes((int)$u['id'])]);
}

function route_totp_disable(): void {
    $u = require_admin();
    if ((int)$u['totp_on'] !== 1) fail('Google Authenticator is not on.');
    need_password($u);
    need_code($u);
    db()->prepare("UPDATE users SET totp_secret = '', totp_on = 0, backup_codes = '' WHERE id = ?")->execute([$u['id']]);
    unset($_SESSION['pw']);
    audit('Google Authenticator turned off');
    after_answer(fn() => send_mail($u['email'], 'Google Authenticator was turned off', "Hello {$u['name']},\n\nGoogle Authenticator was turned off for your " . site_name() . " admin panel on " . date('d M Y, h:i A') . ". Now only the password protects it.\n\nIf this was not you, change the admin password now.\n\n" . site_name_line()));
    security_out();
}

function route_backup_codes(): void {
    $u = require_admin();
    if ((int)$u['totp_on'] !== 1) fail('Google Authenticator is not on.');
    need_password($u);
    need_code($u);
    audit('New backup codes made');
    security_out(['codes' => new_backup_codes((int)$u['id'])]);
}
