<?php
/**
 * Plan reminders and clearing out ended accounts. Runs in the background after a page answer, at most every 10 minutes.
 *  - before a plan or trial ends: reminder emails 7, 3 and 1 day before
 *  - when it ends: an email with the date the files will be deleted (keep_days later, default 30)
 *  - 7 days and 1 day before that date: last reminders
 *  - on that date: every gallery, photo and video of the account is deleted (from SmugMug too). The account stays,
 *    so the studio can buy a plan again. Paying at any time before the date cancels the deletion.
 */
if (!defined('SG')) { http_response_code(403); exit; }

const JOB_EVERY = 600;
const PURGE_MIN_NOTICE = 7;   // days: someone who was already over when this started still gets a week

/** Days files are kept after a plan or trial ends. 0 = never delete. */
function keep_days(): int { $d = setting('keep_days'); return $d === '' ? 30 : max(0, min(365, (int)$d)); }

function user_has_files(int $id): bool {
    $st = db()->prepare('SELECT (SELECT COUNT(*) FROM galleries WHERE user_id = ?) + (SELECT COUNT(*) FROM site_photos WHERE user_id = ?)');
    $st->execute([$id, $id]);
    return (int)$st->fetchColumn() > 0;
}

/** Runs $fn after the page answer is sent: the visitor never waits for it. */
function after_answer(callable $fn): void {
    register_shutdown_function(function () use ($fn) {
        if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        try { $fn(); } catch (Throwable $e) { error_log('Studio Gallery background: ' . $e->getMessage()); }
    });
}

function jobs_soon(): void {
    static $on = false;
    if ($on || time() - (int)setting('jobs_at') < JOB_EVERY) return;
    $on = true;
    after_answer(function () { require_once __DIR__ . '/smugmug.php'; require_once __DIR__ . '/mail.php'; run_jobs(); });
}

function run_jobs(bool $force = false): array {
    $now = time();
    $last = setting('jobs_at');
    if (!$force && $now - (int)$last < JOB_EVERY) return [];
    if ($last === '') set_setting('jobs_at', '0');
    $lock = db()->prepare("UPDATE settings SET v = ? WHERE k = 'jobs_at' AND v = ?");   // only one runner at a time
    $lock->execute([(string)$now, $last === '' ? '0' : $last]);
    if ($lock->rowCount() !== 1) return [];
    @set_time_limit(120);
    ignore_user_abort(true);
    $done = ['mails' => 0, 'purged' => 0, 'scheduled' => 0];
    $keep = keep_days();

    // Paid again: no deletion
    db()->prepare('UPDATE users SET purge_at = 0 WHERE purge_at > 0 AND plan_expires_at > ?')->execute([$now]);
    if ($keep === 0) db()->exec('UPDATE users SET purge_at = 0 WHERE purge_at > 0');

    $st = db()->prepare("SELECT * FROM users WHERE role = 'user' AND status = 'active' AND plan_expires_at > 0 AND plan_expires_at <= ? ORDER BY plan_expires_at LIMIT 500");
    $st->execute([$now + 7 * 86400 + 3600]);
    foreach ($st->fetchAll() as $u) {
        if ($done['mails'] >= 40 || time() - $now > 60) break;
        $exp = (int)$u['plan_expires_at'];
        $sent = notices($u);
        $tell = function (string $key, string $subject, string $text) use (&$u, &$sent, &$done) {
            $sent[] = $key;
            db()->prepare('UPDATE users SET notice = ? WHERE id = ?')->execute([$u['plan_expires_at'] . ':' . implode(',', $sent), $u['id']]);
            try { send_mail($u['email'], $subject, "Hello {$u['name']},\n\n$text\n\n" . site_name_line()); $done['mails']++; }
            catch (Throwable $e) { error_log('Studio Gallery reminder: ' . $e->getMessage()); }
        };
        $what = $u['plan_id'] ? 'plan' : 'free trial';
        if ($exp > $now) {   // ending soon
            $left = (int)ceil(($exp - $now) / 86400);
            $stage = $left <= 1 ? 1 : ($left <= 3 ? 3 : 7);
            if (!array_intersect($sent, array_map(fn($d) => "b$d", array_filter([1, 3, 7], fn($d) => $d <= $stage)))) {
                $when = $left <= 1 ? 'tomorrow' : "in $left days";
                $tell("b$stage", "Your " . site_name() . " $what ends $when", "Your $what ends $when, on " . date('d M Y', $exp) . ".\n\nRecharge before then so your client links keep working. "
                    . ($keep ? "If the $what ends, your photos and videos are kept for $keep days and then deleted." : '') . "\n\nChoose a plan: " . plan_link());
            }
            continue;
        }
        if ($keep === 0) continue;
        $files = user_has_files((int)$u['id']);
        $purge = (int)$u['purge_at'];
        if (!$files) {   // nothing to delete: one message that it ended
            if (!in_array('x', $sent, true)) $tell('x', "Your " . site_name() . " $what has ended", "Your $what ended on " . date('d M Y', $exp) . ".\n\nChoose a plan to upload and share galleries again: " . plan_link());
            continue;
        }
        if ($purge === 0) {
            $purge = max($exp + $keep * 86400, $now + PURGE_MIN_NOTICE * 86400);
            db()->prepare('UPDATE users SET purge_at = ? WHERE id = ?')->execute([$purge, $u['id']]);
            $done['scheduled']++;
        }
        $date = date('d M Y', $purge);
        if (!in_array('x', $sent, true)) {
            $tell('x', "Your " . site_name() . " $what has ended. Files will be deleted on $date",
                "Your $what ended on " . date('d M Y', $exp) . ". Client links and uploads are stopped.\n\nYour photos and videos are kept until $date. On that day they will be permanently deleted and cannot be brought back.\n\nRecharge before $date to keep everything: " . plan_link() . "\n\nYou can also log in and download your files before then.");
            if ($purge - $now <= 7 * 86400) { $sent[] = 'd7'; db()->prepare('UPDATE users SET notice = ? WHERE id = ?')->execute([$exp . ':' . implode(',', $sent), $u['id']]); }   // this mail already says it
            continue;
        }
        $daysTo = (int)ceil(($purge - $now) / 86400);
        foreach ([1, 7] as $d) if ($daysTo <= $d && $purge > $now) {
            if (!in_array("d$d", $sent, true) && !($d === 7 && in_array('d1', $sent, true))) $tell("d$d", ($d === 1 ? 'Last day: ' : '') . "Your " . site_name() . " files will be deleted on $date",
                "Your photos and videos will be permanently deleted on $date" . ($d === 1 ? ' (tomorrow)' : '') . ".\n\nRecharge now to keep them: " . plan_link() . "\n\nOr log in and download them before then.");
            break;
        }
    }

    // Delete what is due
    if ($keep > 0) {
        $st = db()->prepare("SELECT * FROM users WHERE role = 'user' AND status = 'active' AND purge_at > 0 AND purge_at <= ? AND plan_expires_at <= ? LIMIT 5");
        $st->execute([$now, $now]);
        foreach ($st->fetchAll() as $u) {
            if (time() - $now > 80) break;
            if (purge_user_files($u, $now + 80)) {
                $done['purged']++;
                $sent = notices($u); $sent[] = 'gone';
                db()->prepare('UPDATE users SET purge_at = 0, purged_at = ?, notice = ? WHERE id = ?')->execute([time(), $u['plan_expires_at'] . ':' . implode(',', $sent), $u['id']]);
                try { send_mail($u['email'], 'Your ' . site_name() . ' files were deleted', "Hello {$u['name']},\n\nYour plan ended on " . date('d M Y', (int)$u['plan_expires_at']) . " and was not recharged, so your galleries, photos and videos have now been deleted.\n\nYour account is still there. Choose a plan to start again: " . plan_link() . "\n\n" . site_name_line()); }
                catch (Throwable $e) { error_log('Studio Gallery reminder: ' . $e->getMessage()); }
            }
        }
    }
    return $done;
}

/** Deletes every gallery (in SmugMug too) and website photo of one account. True when all is gone. */
function purge_user_files(array $u, int $until): bool {
    $id = (int)$u['id'];
    $gs = db()->prepare('SELECT id, album_key FROM galleries WHERE user_id = ?');
    $gs->execute([$id]);
    foreach ($gs->fetchAll() as $g) {
        if (time() > $until) return false;
        if (!smug_connected()) return false;   // try again later; nothing is half removed
        try { smug_delete_album((string)$g['album_key']); }
        catch (Throwable $e) { error_log("Studio Gallery purge user $id: " . $e->getMessage()); return false; }
        db()->prepare('DELETE FROM galleries WHERE id = ?')->execute([$g['id']]);
    }
    $ps = db()->prepare('SELECT file, thumb FROM site_photos WHERE user_id = ?');
    $ps->execute([$id]);
    foreach ($ps->fetchAll() as $p) foreach ([$p['file'], $p['thumb']] as $f) if ($f !== '' && !str_contains($f, '..')) @unlink(sg_data_dir() . '/' . $f);
    db()->prepare('DELETE FROM site_photos WHERE user_id = ?')->execute([$id]);
    db()->prepare('UPDATE sites SET live = 0, cover = 0 WHERE user_id = ?')->execute([$id]);
    return true;
}

/** Reminders already sent for the current end date. */
function notices(array $u): array {
    [$exp, $list] = array_pad(explode(':', (string)$u['notice'], 2), 2, '');
    return $exp === (string)$u['plan_expires_at'] && $list !== '' ? explode(',', $list) : [];
}

/** Our own address, as last seen by the admin (never taken from a stranger's request). */
function plan_link(): string { $a = setting('app_url'); return $a !== '' ? $a . '#/plan' : 'log in and open Plan'; }
function site_name_line(): string { return setting('site_name', 'Studio Gallery') . (setting('home_url') !== '' ? "\n" . setting('home_url') : ''); }

function route_admin_run_jobs(): void {
    require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Unknown request', 404);
    out(['done' => run_jobs(true)]);
}
