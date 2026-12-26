<?php
/** Email (the web server's own mail, or the owner's Gmail / Hostinger mailbox over secure SMTP) and the password reset code. */
if (!defined('SG')) { http_response_code(403); exit; }

const MAIL_HOSTS = ['gmail' => 'smtp.gmail.com', 'hostinger' => 'smtp.hostinger.com'];

const RESET_MINUTES = 10;       // a code works this long
const RESET_TRIES = 5;          // wrong tries allowed for one code
const RESET_PER_HOUR = 5;       // codes for one account
const RESET_PER_IP_HOUR = 20;   // requests from one internet connection

function mail_cfg(): array {
    $type = setting('mail_type');
    $host = MAIL_HOSTS[$type] ?? ($type === 'other' ? setting('mail_host') : '');
    $pass = setting('mail_pass');
    if ($type === 'gmail') $pass = preg_replace('/\s+/', '', $pass);   // Google shows the app password in groups of four
    $port = $type === 'other' ? (int)setting('mail_port') : 0;
    return ['host' => $host, 'user' => setting('mail_user'), 'pass' => $pass, 'ports' => $port ? [$port] : [465, 587]];
}

/** Nothing chosen in Settings: PHP's own mail(), which needs no setup, so a locked-out admin can also get a code. */
function mail_builtin(): bool { return !isset(MAIL_HOSTS[setting('mail_type')]) && setting('mail_type') !== 'other'; }

function mail_ready(): bool {
    if (mail_builtin()) return function_exists('mail');
    $c = mail_cfg();
    return $c['host'] !== '' && $c['pass'] !== '' && filter_var($c['user'], FILTER_VALIDATE_EMAIL) !== false;
}

/** Sends one plain email. Throws RuntimeException with a message the admin can act on. */
function send_mail(string $to, string $subject, string $text): void {
    if (!mail_ready()) throw new RuntimeException('Email is not set up yet.');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('This email address is not valid.');
    $me = strtolower(preg_replace('/[^A-Za-z0-9.-]/', '', preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''))) ?: 'localhost';
    $enc = fn(string $v) => '=?UTF-8?B?' . base64_encode(preg_replace('/[\r\n]+/', ' ', $v)) . '?=';
    $name = $enc(setting('site_name', 'Studio Gallery'));
    $type = ['Auto-Submitted: auto-generated', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64'];
    if (mail_builtin()) {
        $from = 'noreply@' . ltrim(preg_replace('/^www\./', '', $me), '-.');
        if (!@mail($to, $enc($subject), chunk_split(base64_encode($text)), implode("\r\n", ["From: $name <$from>", ...$type]), "-f$from")) throw new RuntimeException('The website server could not send the email. Choose Gmail or Hostinger email in Settings.');
        return;
    }
    $c = mail_cfg();
    $s = null;
    foreach ($c['ports'] as $port) {   // some servers close one of the two ports
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $c['host'], 'SNI_enabled' => true]]);
        $s = @stream_socket_client(($port === 465 ? 'ssl' : 'tcp') . "://{$c['host']}:$port", $en, $es, 10, STREAM_CLIENT_CONNECT, $ctx);
        if ($s) break;
    }
    if (!$s) throw new RuntimeException("Could not connect to the mail server {$c['host']}.");
    try {
        stream_set_timeout($s, 15);
        $say = function (string $line, array $want, string $problem) use ($s): string {
            if ($line !== '') fwrite($s, $line . "\r\n");
            $all = '';
            while (($l = fgets($s, 2048)) !== false) { $all .= $l; if (($l[3] ?? ' ') !== '-') break; }
            if (!in_array((int)substr($all, 0, 3), $want, true)) throw new RuntimeException($problem . ($all !== '' ? ' (' . mb_substr(trim(preg_replace('/\s+/', ' ', $all)), 0, 160) . ')' : ''));
            return $all;
        };
        $say('', [220], 'The mail server did not answer.');
        $say("EHLO $me", [250], 'The mail server refused the connection.');
        if ($port !== 465) {   // the password is never sent without encryption
            $say('STARTTLS', [220], 'The mail server has no secure connection on this port.');
            if (!@stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('Secure connection to the mail server failed.');
            $say("EHLO $me", [250], 'The mail server refused the connection.');
        }
        $say('AUTH LOGIN', [334], 'The mail server does not allow login.');
        $say(base64_encode($c['user']), [334], 'The mail server refused this email.');
        $say(base64_encode($c['pass']), [235], 'The email or its password is wrong. For Gmail use the 16-letter App password, not your normal password.');
        $say("MAIL FROM:<{$c['user']}>", [250], 'The mail server refused the sender.');
        $say("RCPT TO:<$to>", [250, 251], 'The mail server refused this email address.');
        $say('DATA', [354], 'The mail server refused the message.');
        $head = ['Date: ' . date('r'), "From: $name <{$c['user']}>", "To: <$to>", 'Subject: ' . $enc($subject),
            'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . substr(strrchr($c['user'], '@'), 1) . '>', ...$type];
        $say(implode("\r\n", $head) . "\r\n\r\n" . chunk_split(base64_encode($text)) . '.', [250], 'The mail server did not accept the message.');
        @fwrite($s, "QUIT\r\n");
    } finally { fclose($s); }
}

// ---------------------------------------------------------------- forgot password: code by email

function route_forgot_send(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Unknown request', 404);
    if (!mail_ready()) fail('Email is not set up yet. Please contact the admin.', 503);
    $now = time();
    $email = strtolower(str_in('email', 120));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Please enter a valid email.');
    db()->prepare('DELETE FROM reset_log WHERE at < ?')->execute([$now - 3600]);
    $c = db()->prepare('SELECT COUNT(*) FROM reset_log WHERE ip = ?');
    $c->execute([client_ip()]);
    if ((int)$c->fetchColumn() >= RESET_PER_IP_HOUR) fail('Too many requests. Please try again after one hour.', 429);
    $st = db()->prepare('SELECT * FROM users WHERE email = ?');
    $st->execute([$email]);
    $u = $st->fetch();
    if ($u) {
        $c = db()->prepare('SELECT COUNT(*), MAX(at) FROM reset_log WHERE user_id = ?');
        $c->execute([$u['id']]);
        [$n, $last] = $c->fetch(PDO::FETCH_NUM);
        if ($last && $now - (int)$last < 60) fail('Please wait ' . (60 - ($now - (int)$last)) . ' seconds, then ask for a new code.', 429);
        if ((int)$n >= RESET_PER_HOUR) fail('Too many codes sent. Please try again after one hour.', 429);
    }
    db()->prepare('INSERT INTO reset_log (ip, user_id, at) VALUES (?, ?, ?)')->execute([client_ip(), $u ? $u['id'] : 0, $now]);
    if (!$u) fail('No account has this email. Please check the spelling.', 404);   // the sign-up form says the same thing
    if ($u['status'] !== 'active') fail('Your account is blocked. Please contact the admin.', 403);
    $code = sprintf('%06d', random_int(0, 999999));
    db()->prepare('INSERT INTO password_resets (user_id, code_hash, expires_at, tries) VALUES (?, ?, ?, 0) ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0')
        ->execute([$u['id'], password_hash($code, PASSWORD_DEFAULT), $now + RESET_MINUTES * 60]);
    $site = setting('site_name', 'Studio Gallery');
    try {
        send_mail($u['email'], "$code is your $site code", "Hello {$u['name']},\n\nYour code to set a new password on $site is:\n\n$code\n\nIt works for " . RESET_MINUTES . " minutes. Do not share it with anyone.\n\nIf you did not ask for this, ignore this email. Your password stays the same.\n\n$site");
    } catch (Throwable $e) {
        error_log('Studio Gallery mail: ' . $e->getMessage());
        db()->prepare('DELETE FROM password_resets WHERE user_id = ?')->execute([$u['id']]);
        fail('The email could not be sent. Please contact the admin.', 502);
    }
    out(['message' => 'Code sent.', 'minutes' => RESET_MINUTES]);
}

function route_forgot_reset(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Unknown request', 404);
    $code = preg_replace('/\D/', '', str_in('code', 20));
    $pass = (string)(input()['password'] ?? '');
    if (strlen($pass) < 8) fail('Password must be at least 8 characters.');
    $st = db()->prepare("SELECT u.*, r.code_hash, r.expires_at FROM users u JOIN password_resets r ON r.user_id = u.id WHERE u.email = ? AND u.status = 'active'");
    $st->execute([strtolower(str_in('email', 120))]);
    $x = $st->fetch();
    if (!$x || (int)$x['expires_at'] < time()) fail('This code is over. Please ask for a new code.', 410, 'CODE_OVER');
    // Count the try before checking, so parallel guesses cannot get extra tries
    $up = db()->prepare('UPDATE password_resets SET tries = tries + 1 WHERE user_id = ? AND tries < ?');
    $up->execute([$x['id'], RESET_TRIES]);
    if ($up->rowCount() !== 1) fail('Too many wrong tries. Please ask for a new code.', 429, 'CODE_OVER');
    if (!password_verify($code, $x['code_hash'])) fail('Wrong code. Please check the latest email.');
    $del = db()->prepare('DELETE FROM password_resets WHERE user_id = ? AND code_hash = ?');
    $del->execute([$x['id'], $x['code_hash']]);
    if ($del->rowCount() !== 1) fail('This code is over. Please ask for a new code.', 410, 'CODE_OVER');
    $hash = password_hash($pass, PASSWORD_DEFAULT);
    db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([$hash, $x['id']]);
    if ($x['role'] === 'admin') audit('Admin password reset by email', device_name(), $x['email']);
    // Wrong passwords are forgiven; wrong authenticator codes are counted under another name and stay
    db()->prepare('DELETE FROM login_fails WHERE who = ?')->execute([$x['email']]);
    finish_login(['pass_hash' => $hash] + $x);   // an admin with an authenticator still needs its code
}

function route_admin_mail_test(): void {
    $u = require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Unknown request', 404);
    if (!mail_ready()) fail('Choose the email service, then fill the email and its password.');
    try { send_mail($u['email'], setting('site_name', 'Studio Gallery') . ' test email', "Email is working.\n\nUsers can now reset a forgotten password with a code sent by email."); }
    catch (RuntimeException $e) { fail($e->getMessage(), 502); }
    out(['message' => 'Test email sent to ' . $u['email'] . '. Check Inbox and Spam.']);
}
