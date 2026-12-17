<?php
/**
 * SmugMug API v2 (OAuth 1.0a, HMAC-SHA1). Key, secret and access token live only in this server's database.
 * Albums go into one Unlisted folder "Studio Gallery" on the connected SmugMug account.
 */
if (!defined('SG')) { http_response_code(403); exit; }

const SG_SMUG_API = 'https://api.smugmug.com';
const SG_SMUG_UPLOAD = 'https://upload.smugmug.com/';
const SG_SMUG_FOLDER_NAME = 'Studio Gallery';
const SG_SMUG_FOLDER_URL = 'Studio-Gallery';

function smug_cfg(): array {
    // smug_api_base / smug_upload_url: only for testing with a local stand-in, never set in production
    return [
        'key' => setting('smug_api_key'), 'secret' => setting('smug_api_secret'),
        'token' => setting('smug_token'), 'token_secret' => setting('smug_token_secret'),
        'nick' => setting('smug_nick'),
        'api' => rtrim(setting('smug_api_base') ?: SG_SMUG_API, '/'),
        'upload' => setting('smug_upload_url') ?: SG_SMUG_UPLOAD,
    ];
}

function smug_has_keys(): bool { $c = smug_cfg(); return $c['key'] !== '' && $c['secret'] !== ''; }
function smug_connected(): bool { $c = smug_cfg(); return smug_has_keys() && $c['token'] !== '' && $c['token_secret'] !== '' && $c['nick'] !== ''; }

function oauth_enc($s): string { return str_replace('%7E', '~', rawurlencode((string)$s)); }

function smug_oauth_header(string $method, string $url, array $params = [], array $extra = [], bool $useToken = true, ?string $tokOverride = null, ?string $secOverride = null): string {
    $c = smug_cfg();
    $o = [
        'oauth_consumer_key' => $c['key'], 'oauth_nonce' => bin2hex(random_bytes(16)),
        'oauth_signature_method' => 'HMAC-SHA1', 'oauth_timestamp' => (string)time(), 'oauth_version' => '1.0',
    ];
    $tokenSecret = '';
    if ($useToken) {
        $o['oauth_token'] = $tokOverride ?? $c['token'];
        $tokenSecret = $secOverride ?? $c['token_secret'];
    }
    foreach ($extra as $k => $v) $o[$k] = $v;
    $p = parse_url($url);
    if (!empty($p['query'])) { parse_str($p['query'], $q); $params = array_merge($q, $params); }
    $all = [];
    foreach (array_merge($params, $o) as $k => $v) $all[] = [oauth_enc($k), oauth_enc($v)];
    usort($all, fn($a, $b) => $a[0] === $b[0] ? strcmp($a[1], $b[1]) : strcmp($a[0], $b[0]));
    $norm = implode('&', array_map(fn($x) => $x[0] . '=' . $x[1], $all));
    $base = strtolower($p['scheme']) . '://' . strtolower($p['host']) . (isset($p['port']) ? ':' . $p['port'] : '') . ($p['path'] ?? '/');
    $sbs = strtoupper($method) . '&' . oauth_enc($base) . '&' . oauth_enc($norm);
    $o['oauth_signature'] = base64_encode(hash_hmac('sha1', $sbs, oauth_enc($c['secret']) . '&' . oauth_enc($tokenSecret), true));
    $parts = [];
    foreach ($o as $k => $v) $parts[] = oauth_enc($k) . '="' . oauth_enc($v) . '"';
    return 'OAuth ' . implode(', ', $parts);
}

/** Returns [http code, decoded JSON or raw string]. */
function smug_http(string $method, string $url, string $auth, $body = null): array {
    $ch = curl_init($url);
    $h = ['Accept: application/json', 'Authorization: ' . $auth];
    if ($body !== null) $h[] = 'Content-Type: application/json';
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 15, CURLOPT_HTTPHEADER => $h]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, is_string($body) ? $body : json_encode($body));
    $res = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if (PHP_VERSION_ID < 80000) curl_close($ch);
    if ($res === false) return [0, null];
    $j = json_decode($res, true);
    // SmugMug no longer accepts our saved login (key changed, or access removed in SmugMug): mark as not connected,
    // so the admin panel shows "Connect SmugMug account" again instead of failing on every upload.
    if ($code === 401 && preg_match('/oauth_problem=token_(rejected|revoked|expired)|token_rejected/i', is_string($res) ? $res : json_encode($j))
        && preg_match('/oauth_token="[^"]+"/', $auth) && !str_contains($url, '/oauth/1.0a/')) {
        smug_disconnect();
        throw new Exception('SmugMug connection has expired or was removed. Admin: open Settings and click “Connect SmugMug account” again, then try once more.');
    }
    return [$code, $j === null ? $res : $j];
}

function smug_api(string $method, string $path, $body = null): array {
    $c = smug_cfg();
    $url = str_starts_with($path, 'http') ? $path : $c['api'] . $path;
    return smug_http($method, $url, smug_oauth_header($method, $url), $body);
}

function smug_error($res, int $code): string {
    if (is_array($res) && isset($res['Message'])) return $res['Message'] . " (HTTP $code)";
    if (is_array($res) && isset($res['Response']['Message'])) return $res['Response']['Message'] . " (HTTP $code)";
    return "SmugMug HTTP $code";
}

// ------------------------------------------------------------- one-time connection (admin)
function smug_request_token(string $callback): array {
    $c = smug_cfg();
    $url = $c['api'] . '/services/oauth/1.0a/getRequestToken';
    [$code, $res] = smug_http('POST', $url, smug_oauth_header('POST', $url, [], ['oauth_callback' => $callback], false));
    parse_str(is_string($res) ? $res : '', $o);
    if ($code !== 200 || empty($o['oauth_token'])) throw new Exception("SmugMug refused the API key (HTTP $code). Check API Key and Secret in Settings.");
    return [$o['oauth_token'], $o['oauth_token_secret'] ?? ''];
}

function smug_authorize_url(string $requestToken): string {
    return smug_cfg()['api'] . '/services/oauth/1.0a/authorize?Access=Full&Permissions=Modify&oauth_token=' . rawurlencode($requestToken);
}

function smug_access_token(string $rt, string $rts, string $verifier): string {
    $c = smug_cfg();
    $url = $c['api'] . '/services/oauth/1.0a/getAccessToken';
    [$code, $res] = smug_http('POST', $url, smug_oauth_header('POST', $url, [], ['oauth_verifier' => $verifier], true, $rt, $rts));
    parse_str(is_string($res) ? $res : '', $o);
    if ($code !== 200 || empty($o['oauth_token'])) throw new Exception("SmugMug did not give the access token (HTTP $code).");
    set_setting('smug_token', $o['oauth_token']);
    set_setting('smug_token_secret', $o['oauth_token_secret'] ?? '');
    [$code, $res] = smug_api('GET', '/api/v2!authuser');
    $nick = $res['Response']['User']['NickName'] ?? '';
    if ($nick === '') throw new Exception('Connected, but the SmugMug account could not be read: ' . smug_error($res, $code));
    set_setting('smug_nick', $nick);
    set_setting('smug_folder', '');
    return $nick;
}

function smug_disconnect(): void {
    foreach (['smug_token', 'smug_token_secret', 'smug_nick', 'smug_folder'] as $k) set_setting($k, '');
}

// ------------------------------------------------------------- albums
function smug_folder_path(): string {
    $c = smug_cfg();
    $root = '/api/v2/folder/user/' . rawurlencode($c['nick']);
    $path = $root . '/' . SG_SMUG_FOLDER_URL;
    if (setting('smug_folder') === $path) return $path;
    [$code] = smug_api('GET', $path);
    if ($code !== 200) {
        [$code] = smug_api('POST', $root . '!folders', [
            'Name' => SG_SMUG_FOLDER_NAME, 'UrlName' => SG_SMUG_FOLDER_URL,
            'Privacy' => 'Unlisted', 'SmugSearchable' => 'No', 'WorldSearchable' => 'No',
        ]);
        if (!in_array($code, [200, 201], true)) {
            [$code] = smug_api('GET', $path);
            if ($code !== 200) return $root;
        }
    }
    set_setting('smug_folder', $path);
    return $path;
}

function smug_create_album(string $title): array {
    [$code, $res] = smug_api('POST', smug_folder_path() . '!albums', [
        'Name' => mb_substr($title, 0, 120), 'UrlName' => 'G' . strtoupper(bin2hex(random_bytes(6))),
        'Privacy' => 'Unlisted', 'SmugSearchable' => 'No', 'WorldSearchable' => 'No',
        'AllowDownloads' => true, 'Printable' => false,
    ]);
    $a = $res['Response']['Album'] ?? null;
    if (!in_array($code, [200, 201], true) || !$a || empty($a['AlbumKey'])) throw new Exception('SmugMug album could not be created: ' . smug_error($res, $code));
    return ['album_key' => $a['AlbumKey'], 'album_uri' => $a['Uri'] ?? ('/api/v2/album/' . $a['AlbumKey'])];
}

function smug_delete_album(string $albumKey): void {
    [$code, $res] = smug_api('DELETE', '/api/v2/album/' . rawurlencode($albumKey));
    if (!in_array($code, [200, 204, 404], true)) throw new Exception('SmugMug album could not be deleted: ' . smug_error($res, $code));
}

// ------------------------------------------------------------- upload / images
/** Sends a file from disk to SmugMug's uploader. Returns the Image array (ImageUri, AlbumImageUri). */
function smug_upload_file(string $albumUri, string $path, string $fileName, string $mime): array {
    $c = smug_cfg();
    $name = preg_replace('/[\x00-\x1F\x7F"]+/', '', mb_substr($fileName, 0, 180));
    $size = filesize($path);
    $fh = fopen($path, 'rb');
    $ch = curl_init($c['upload']);
    curl_setopt_array($ch, [
        CURLOPT_UPLOAD => true, CURLOPT_CUSTOMREQUEST => 'POST', CURLOPT_INFILE => $fh, CURLOPT_INFILESIZE => $size,
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 0, CURLOPT_CONNECTTIMEOUT => 20,
        CURLOPT_HTTPHEADER => [
            'Authorization: ' . smug_oauth_header('POST', $c['upload']),
            'Content-Type: ' . ($mime ?: 'application/octet-stream'),
            'Content-MD5: ' . md5_file($path),
            'X-Smug-AlbumUri: ' . $albumUri,
            'X-Smug-FileName: ' . $name,
            'X-Smug-Title: ' . pathinfo($name, PATHINFO_FILENAME),
            'X-Smug-Version: v2',
            'X-Smug-ResponseType: JSON',
            'Accept: application/json',
            'Expect:',
        ],
    ]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    if (PHP_VERSION_ID < 80000) curl_close($ch);
    fclose($fh);
    if ($raw === false) throw new Exception('Upload to SmugMug failed: ' . $err);
    $res = json_decode($raw, true);
    if (!in_array($code, [200, 201], true) || !is_array($res) || ($res['stat'] ?? '') !== 'ok' || empty($res['Image']['ImageUri'])) {
        throw new Exception('SmugMug rejected the file: ' . (is_array($res) ? ($res['message'] ?? smug_error($res, $code)) : "HTTP $code"));
    }
    return $res['Image'];
}

function smug_image(string $imageUri): ?array {
    [$code, $res] = smug_api('GET', $imageUri);
    return $code === 200 ? ($res['Response']['Image'] ?? null) : null;
}

/** A mid-size JPEG of a photo (about 1280 px) for face scanning; falls back to the largest size. */
function smug_face_size_url(string $imageUri): string {
    [$code, $res] = smug_api('GET', $imageUri . '!sizes');
    if ($code === 200) {
        $s = $res['Response']['ImageSizes'] ?? [];
        foreach (['X2LargeImageUrl', 'XLargeImageUrl', 'LargeImageUrl', 'X3LargeImageUrl', 'MediumImageUrl'] as $k) if (!empty($s[$k])) return (string)$s[$k];
    }
    return smug_largest_url($imageUri, false);
}

function smug_largest_url(string $imageUri, bool $video): string {
    [$code, $res] = smug_api('GET', $imageUri . ($video ? '!largestvideo' : '!largestimage'));
    if ($code !== 200) return '';
    return (string)($video ? ($res['Response']['LargestVideo']['Url'] ?? '') : ($res['Response']['LargestImage']['Url'] ?? ''));
}

function smug_delete_image(string $albumImageUri): void {
    [$code, $res] = smug_api('DELETE', $albumImageUri);
    if (!in_array($code, [200, 204, 404], true)) throw new Exception('Could not delete from SmugMug: ' . smug_error($res, $code));
}

/** Streams the original file to the browser as a download. Falls back to the largest size. */
function smug_stream_original(array $m): void {
    $img = smug_image($m['image_uri']);
    $fname = $m['file_name'];
    $ascii = preg_replace('/[^\x20-\x7E]|"/', '_', $fname);
    $sendHeaders = function ($ch, $line) use ($fname, $ascii) {
        if (preg_match('/^(Content-Type|Content-Length):/i', $line)) header(trim($line));
        return strlen($line);
    };
    $try = function (string $url, bool $signed) use ($sendHeaders, $fname, $ascii) {
        $ch = curl_init($url);
        $started = false;
        curl_setopt_array($ch, [
            CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 0, CURLOPT_CONNECTTIMEOUT => 20,
            CURLOPT_HTTPHEADER => $signed ? ['Authorization: ' . smug_oauth_header('GET', $url)] : [],
            CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$started, $sendHeaders) {
                $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
                if ($code === 200) $sendHeaders($ch, $line);
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => function ($ch, $data) use (&$started, $fname, $ascii) {
                if ((int)curl_getinfo($ch, CURLINFO_HTTP_CODE) !== 200) return -1;
                if (!$started) {
                    $started = true;
                    header('Content-Disposition: attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($fname));
                }
                echo $data;
                flush();
                return strlen($data);
            },
        ]);
        curl_exec($ch);
        if (PHP_VERSION_ID < 80000) curl_close($ch);
        return $started;
    };
    @set_time_limit(0);
    while (ob_get_level()) ob_end_clean();
    if ($img && !empty($img['ArchivedUri']) && $try($img['ArchivedUri'], true)) exit;
    $url = smug_largest_url($m['image_uri'], (bool)$m['is_video']);
    if ($url !== '' && $try($url, false)) exit;
    header_remove('Content-Type');
    header_remove('Content-Length');
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'This file is not ready on SmugMug yet (videos take a few minutes to process). Please try again shortly.';
    exit;
}
