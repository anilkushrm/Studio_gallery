<?php
/** A photographer's public website: /s/verma-films, or their own domain (index.php hands over to this file). ?img=ID sends a portfolio photo. */
require_once __DIR__ . '/lib/site.php';
require_once __DIR__ . '/lib/studio_site.php';

$host = site_for_host();

/** The studio itself and the admin may look before launch. */
function site_may_preview(array $s): bool {
    if (empty($_COOKIE['sg_sess'])) return false;
    start_session();
    $u = current_user();
    session_write_close();
    return $u && ((int)$u['id'] === (int)$s['user_id'] || $u['role'] === 'admin');
}

// ----------------------------------------------------------------- photo
if (isset($_GET['img'])) {
    $logo = $_GET['img'] === 'logo';
    if ($logo) {
        $s = $host ?? site_find('s.slug = ?', [(string)($_GET['s'] ?? '')]);
        $file = $s ? $s['studio_logo'] : '';
    } else {
        $st = db()->prepare('SELECT * FROM site_photos WHERE id = ?');
        $st->execute([(int)$_GET['img']]);
        $p = $st->fetch();
        $s = $p ? site_find('s.user_id = ?', [$p['user_id']]) : null;
        $file = $p ? (($_GET['z'] ?? '') === 't' && $p['thumb'] !== '' ? $p['thumb'] : $p['file']) : '';
    }
    $open = $s && site_is_public($s);
    $path = sg_data_dir() . '/' . $file;
    if (!$s || $file === '' || !is_file($path) || (!$open && !site_may_preview($s))) { http_response_code(404); exit('Not found'); }
    header('Content-Type: ' . ([IMAGETYPE_JPEG => 'image/jpeg', IMAGETYPE_PNG => 'image/png', IMAGETYPE_WEBP => 'image/webp', IMAGETYPE_GIF => 'image/gif'][@getimagesize($path)[2] ?? 0] ?? 'application/octet-stream'));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: ' . ($open ? 'public' : 'private') . ', max-age=' . ($logo ? 3600 : 86400));
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;
}

// ----------------------------------------------------------------- page
$s = $host ?? site_find('s.slug = ?', [strtolower((string)($_GET['s'] ?? ''))]);
$public = $s && site_is_public($s) && (!$host || $s['domain_status'] === 'live');
$preview = $s && !$public && !$host && site_may_preview($s);
$b = base_url((bool)$host);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: private, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

if (!$public && !$preview) {
    http_response_code($s ? 503 : 404);
    $t = $s ? site_title($s) : 'Page not found';
    ?><!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title><?= h($t) ?></title>
<link rel="stylesheet" href="<?= h($b) ?>/assets/studio.css?v=<?= SITE_V ?>"></head>
<body class="off"><main><h1><?= h($t) ?></h1><p><?= $s ? 'This website is paused for now. Please check again later.' : 'There is no website at this address. Please check the link.' ?></p></main></body></html><?php
    exit;
}

$name = site_title($s);
$img = fn(int $id, string $z = 'f') => $b . '/studio.php?img=' . $id . '&z=' . $z;
$photos = site_photos((int)$s['user_id']);
$cover = array_values(array_filter($photos, fn($p) => $p['id'] === (int)$s['cover']))[0] ?? ($photos[0] ?? null);
$cats = array_values(array_unique(array_filter(array_column($photos, 'cat'))));
usort($cats, fn($x, $y) => array_search($x, SITE_CATS) <=> array_search($y, SITE_CATS));
$services = site_services($s);
$phone = (int)$s['show_phone'] === 1 ? ($s['studio_phone'] ?: $s['phone']) : '';
$mail = (int)$s['show_email'] === 1 ? $s['email'] : '';
$form = (int)$s['enquiry_on'] === 1;
$digits = ltrim(preg_replace('/\D/', '', $phone), '0');
$wa = $digits === '' ? '' : 'https://wa.me/' . (strlen($digits) === 10 ? '91' . $digits : $digits) . '?text=' . rawurlencode("Hello $name, I saw your website and want to know about a booking.");
$headline = $s['headline'] ?: $name;
$title = $name . ($s['city'] !== '' ? ' | Photographer in ' . $s['city'] : ' | Photography and films');
$desc = $s['tagline'] ?: ($s['about'] !== '' ? mb_substr(preg_replace('/\s+/', ' ', $s['about']), 0, 155) : "$name: portfolio, services and contact.");
$url = site_public_url($s);
$price = fn(string $p) => $p === '' ? 'Ask for price' : (preg_match('/^\d{1,9}$/', $p) ? money((int)$p * 100) : $p);
$ld = ['@context' => 'https://schema.org', '@type' => 'ProfessionalService', 'name' => $name, 'url' => $url, 'description' => $desc];
if ($cover) $ld['image'] = $img($cover['id']);
if ($phone !== '') $ld['telephone'] = $phone;
if ($s['city'] !== '') $ld['areaServed'] = $s['city'];
if ($s['studio_insta'] !== '') $ld['sameAs'] = ['https://www.instagram.com/' . $s['studio_insta']];
$logo = $s['studio_logo'] !== '' ? $b . '/studio.php?img=logo&s=' . rawurlencode($s['slug']) . '&v=' . substr(md5($s['studio_logo']), 0, 8) : '';
$nav = ($photos ? ['work' => 'Portfolio'] : []) + ($services ? ['services' => 'Services'] : []) + ($s['about'] !== '' ? ['about' => 'About'] : []) + ['contact' => 'Contact'];
$second = $photos[1] ?? null;
foreach ($photos as $p) if ($p['id'] !== ($cover['id'] ?? 0)) { $second = $p; break; }
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= h($title) ?></title>
<meta name="description" content="<?= h($desc) ?>">
<?php if ($preview): ?><meta name="robots" content="noindex">
<?php else: ?><link rel="canonical" href="<?= h($url) ?>">
<?php endif ?>
<meta property="og:type" content="website">
<meta property="og:url" content="<?= h($url) ?>">
<meta property="og:title" content="<?= h($title) ?>">
<meta property="og:description" content="<?= h($desc) ?>">
<?php if ($cover): ?><meta property="og:image" content="<?= h($img($cover['id'])) ?>">
<meta name="twitter:card" content="summary_large_image">
<?php endif; if ($logo): ?><link rel="icon" href="<?= h($logo) ?>">
<?php endif ?>
<meta name="theme-color" content="<?= h($s['color']) ?>">
<link rel="stylesheet" href="<?= h($b) ?>/assets/studio.css?v=<?= SITE_V ?>">
<script type="application/ld+json"><?= json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) ?></script>
</head>
<body class="d-<?= h($s['design']) ?><?= $cover ? '' : ' nophoto' ?>" style="--g:<?= h($s['color']) ?>">
<?php if ($preview): ?><p class="pre">Preview. Only you can see this until you launch.</p><?php endif ?>
<div class="first">
<header><a class="lg" href="#top"><?php if ($logo): ?><img src="<?= h($logo) ?>" alt="<?= h($name) ?>"><?php else: ?><?= h($name) ?><?php endif ?></a>
  <nav aria-label="Main"><?php foreach ($nav as $k => $t): ?><a href="#<?= $k ?>"><?= $t ?></a><?php endforeach ?></nav>
  <?php if ($wa): ?><a class="btn w sm" href="<?= h($wa) ?>" target="_blank" rel="noopener">WhatsApp</a><?php else: ?><a class="btn w sm" href="#contact">Contact</a><?php endif ?></header>
<section class="hero" id="top">
  <?php if ($cover): ?><div class="pic"><img src="<?= h($img($cover['id'])) ?>" alt="" fetchpriority="high"></div><?php endif ?>
  <div class="say"><h1><?= h($headline) ?></h1><?php if ($s['tagline'] !== ''): ?><p><?= h($s['tagline']) ?></p><?php endif ?>
    <div class="row"><a class="btn w" href="#contact">Check your date</a><?php if ($photos): ?><a class="btn o" href="#work">See portfolio</a><?php endif ?></div></div>
</section>
</div>
<main>
<?php if ($photos): ?><section id="work"><div class="top"><h2>Portfolio</h2>
  <?php if (count($cats) > 1): ?><div class="f" role="group" aria-label="Show"><button type="button" class="on" data-cat="" aria-pressed="true">All</button><?php foreach ($cats as $c): ?><button type="button" data-cat="<?= h($c) ?>" aria-pressed="false"><?= h($c) ?></button><?php endforeach ?></div><?php endif ?></div>
  <div class="pf"><?php foreach ($photos as $i => $p): ?><a href="<?= h($img($p['id'])) ?>" data-cat="<?= h($p['cat']) ?>" style="--r:<?= round(min(2.4, max(0.5, $p['w'] / $p['h'])), 3) ?>" aria-label="Open photo <?= $i + 1 ?>"><img src="<?= h($img($p['id'], 't')) ?>" width="<?= $p['w'] ?>" height="<?= $p['h'] ?>" alt="<?= h(($p['cat'] ?: 'Photo') . ' by ' . $name) ?>" loading="<?= $i < 4 ? 'eager' : 'lazy' ?>"></a><?php endforeach ?></div></section><?php endif ?>
<?php if ($services): ?><section class="sv" id="services"><h2>Services</h2><ul><?php foreach ($services as $x): ?><li><b><?= h($x['n']) ?></b><span><?= h($x['d']) ?></span><i><?= h($price($x['p'])) ?></i></li><?php endforeach ?></ul></section><?php endif ?>
<?php if ($s['about'] !== ''): ?><section class="ab<?= $second ? '' : ' one' ?>" id="about"><?php if ($second): ?><img src="<?= h($img($second['id'])) ?>" alt="" loading="lazy"><?php endif ?><div><h2>About the studio</h2><?php foreach (preg_split('/\R{2,}/', $s['about']) as $para): ?><p><?= nl2br(h(trim($para))) ?></p><?php endforeach ?></div></section><?php endif ?>
<section class="ct<?= $form ? '' : ' one' ?>" id="contact"><div><h2>Tell us your date</h2><p><?= $form ? 'Send your function and date. We will contact you about availability.' : 'Contact us about your function and date.' ?></p>
  <?php if ($wa): ?><a class="btn" href="<?= h($wa) ?>" target="_blank" rel="noopener">Chat on WhatsApp</a><?php endif ?>
  <ul><?php if ($phone !== ''): ?><li><a href="<?= h(tel_url($phone)) ?>"><?= h($phone) ?></a></li><?php endif; if ($mail !== ''): ?><li><a href="mailto:<?= h($mail) ?>"><?= h($mail) ?></a></li><?php endif; if ($s['studio_insta'] !== ''): ?><li><a href="https://www.instagram.com/<?= h($s['studio_insta']) ?>" target="_blank" rel="noopener">@<?= h($s['studio_insta']) ?> on Instagram</a></li><?php endif; if ($s['city'] !== ''): ?><li><?= h($s['city']) ?></li><?php endif ?></ul></div>
  <?php if ($form): ?><form id="enq" data-s="<?= h($s['slug']) ?>" data-api="<?= h($b) ?>/api.php?r=site_enquiry">
    <label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
    <label>Mobile number<input name="phone" type="tel" required maxlength="20" autocomplete="tel"></label>
    <div class="two"><label>Function<input name="event" maxlength="60" placeholder="Wedding"></label><label>Date<input name="event_date" type="date"></label></div>
    <label>Message (optional)<textarea name="message" rows="3" maxlength="500"></textarea></label>
    <button class="btn"<?= $preview ? ' disabled' : '' ?>>Send enquiry</button><p class="msg" role="status"><?= $preview ? 'The form works after launch.' : '' ?></p></form><?php endif ?></section>
</main>
<footer><b><?= h($name . ($s['city'] !== '' ? ', ' . $s['city'] : '')) ?></b><span>Made with <?= h(site_name()) ?></span></footer>
<dialog id="lb" aria-label="Photo"><img alt=""><button type="button" data-go="-1" aria-label="Previous photo">‹</button><button type="button" data-go="1" aria-label="Next photo">›</button><button type="button" data-x aria-label="Close">✕</button></dialog>
<script src="<?= h($b) ?>/assets/studio.js?v=<?= SITE_V ?>"></script>
</body>
</html>
