<?php
putenv('SG_CLEAN=1');
// The clean addresses of studio_gallery/.htaccess, for PHP's own test server.
$p = ltrim(rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)), '/');
if (in_array($p, ['app', 'admin', 'share'], true)) { header('Content-Type: text/html; charset=utf-8'); readfile($_SERVER['DOCUMENT_ROOT'] . "/$p.html"); return true; }
if (preg_match('#^s/([A-Za-z0-9-]+)/?$#', $p, $m)) { $_GET['s'] = $m[1]; $_SERVER['SCRIPT_NAME'] = '/studio.php'; require $_SERVER['DOCUMENT_ROOT'] . '/studio.php'; return true; }
if ($p === 'sitemap.xml') $p = 'sitemap';
if (in_array($p, ['sitemap', 'pricing', 'about', 'contact', 'terms', 'privacy', 'refund', 'shipping', 'delete-account'], true)) { $_SERVER['SCRIPT_NAME'] = "/$p.php"; require $_SERVER['DOCUMENT_ROOT'] . "/$p.php"; return true; }
if ($p !== '' && !file_exists($_SERVER['DOCUMENT_ROOT'] . '/' . $p)) { $_SERVER['SCRIPT_NAME'] = '/404.php'; require $_SERVER['DOCUMENT_ROOT'] . '/404.php'; return true; }
return false;
