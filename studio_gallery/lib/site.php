<?php
/** Public website: shared header, footer and facts for index.php, pricing.php, about.php, contact.php and the policy pages. */
define('SG', 1);
require __DIR__ . '/core.php';
require __DIR__ . '/razorpay.php';
require_once __DIR__ . '/jobs.php';

const SITE_V = '202612261153';
const POLICY_DATE = '26 December 2026';

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function money(int $paise): string {   // Indian grouping: 1,00,000
    $r = (string)intdiv($paise, 100);
    $last = substr($r, -3); $rest = substr($r, 0, -3);
    if ($rest !== '') $last = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest) . ',' . $last;
    return '₹' . $last . ($paise % 100 ? sprintf('.%02d', $paise % 100) : '');
}
/** Legal / business name for the policy pages (falls back to the website name). */
function biz_name(): string { return setting('biz_name') ?: site_name(); }
function refund_days(): int { $d = setting('refund_days'); return $d === '' ? 7 : max(0, (int)$d); }
function plans_public(): array { return db()->query('SELECT * FROM plans WHERE active = 1 ORDER BY sort, price_paise')->fetchAll(); }
function per(int $days): string { return $days === 30 ? 'month' : (in_array($days, [365, 366], true) ? 'year' : "$days days"); }
function wa_url(string $text = ''): string {
    $d = ltrim(preg_replace('/\D/', '', setting('support_whatsapp')), '0');
    return $d === '' ? '' : 'https://wa.me/' . (strlen($d) === 10 ? '91' . $d : $d) . ($text !== '' ? '?text=' . rawurlencode($text) : '');
}
/** Phone number on the public pages: only when the admin switches it on (Settings → Support contact). */
function public_phone(): string { return setting('show_phone') === '1' ? setting('support_phone') : ''; }
function tel_url(string $p): string { return 'tel:' . preg_replace('/[^\d+]/', '', $p); }

const SITE_NAV = ['./#features' => 'Features', 'pricing' => 'Pricing', 'about' => 'About', 'contact' => 'Contact'];
/** Features menu: group => [anchor on the home page, title, short text, icon path, photo, text on the photo card, new?] */
const SITE_FEATURES = [
    'Store and deliver' => [
        ['functions', 'Function folders', 'Haldi to phera, in order', 'M3 6.500A1.500 1.500 0 0 1 4.500 5H9l2 2.500h8.500A1.500 1.500 0 0 1 21 9v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18z', 'haldi2', 'Every function in its own folder, in the order it happened.', 0],
        ['unlimited', 'Unlimited photos and videos', 'Store the full wedding', 'M4 5h16v14H4zM10 9v6l5-3z', 'baraat3', 'Every photo, film and reel, with no limit on how many.', 0],
        ['download', 'Bulk download', 'Whole gallery or one folder', 'M12 4v10m-4-4 4 4 4-4M5 19h14', 'wed2', 'Save a full wedding in one go, with its folders kept.', 0],
    ],
    'For clients and guests' => [
        ['try', 'Album selection', 'Clients tap a heart', 'M12 20S4 15 4 9.200C4 6.500 6 5 8 5c1.700 0 3.200 1 4 2.500C12.800 6 14.300 5 16 5c2 0 4 1.500 4 4.200C20 15 12 20 12 20z', 'wed1', 'Clients pick their album photos and you get the list.', 0],
        ['selfie', 'Selfie photo search', 'Guests find themselves', 'M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8m8 0h2.500A1.500 1.500 0 0 1 20 5.500V8m0 8v2.500a1.500 1.500 0 0 1-1.500 1.500H16m-8 0H5.500A1.500 1.500 0 0 1 4 18.500V16M9 10v.5m6-.5v.5M9 14.500c1.700 1.600 4.300 1.600 6 0', 'guests', 'One selfie shows a guest every photo they are in.', 0],
        ['slideshow', 'Slideshow', 'Full screen, also on a TV', 'M3 5h18v12H3zM8 21h8', 'baraat1', 'Play the gallery on a big screen for the whole family.', 0],
    ],
    'For your studio' => [
        ['studio', 'Studio branding', 'Your logo on the gallery', 'M12 3l7 3v6c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2 2 4-4', 'couple', 'Your name, logo and cover photo on every gallery.', 0],
        ['enquiry', 'Booking enquiries', 'Guests can book you', 'M4 5h16v11H9l-5 4z', 'baraat1', 'People who love your photos can ask to book you.', 0],
        ['website', 'Your own website', 'Portfolio, prices, bookings', 'M3 5h18v14H3zM3 9.500h18M6.500 7.300h.01M9 7.300h.01', 'palace', 'Launch a website for your studio, with your own domain if you like.', 1],
        ['qr', 'Gallery QR code', 'Scan to open the photos', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2', 'wed3', 'Place it at the venue or on the album cover.', 0],
        ['control', 'Client controls', 'Decide who can download', 'M4 8h9m5 0h2M4 16h2m5 0h9M15.500 5.500v5M8.500 13.500v5', 'mehndi2', 'Set downloads, videos and selfie search per gallery.', 0],
    ],
];
const SITE_LEGAL = ['terms' => 'Terms & Conditions', 'privacy' => 'Privacy Policy', 'refund' => 'Cancellation & Refund', 'shipping' => 'Shipping & Delivery', 'delete-account' => 'Delete Account'];

/** Facts for search engines (home page): who runs it, what it is and the real prices. */
function site_schema(): string {
    $u = base_url() . '/'; $org = ['@type' => 'Organization', '@id' => $u . '#org', 'name' => biz_name(), 'url' => $u, 'logo' => $u . 'assets/icon-192.png'];
    if ($e = setting('support_email')) $org['email'] = $e;
    if ($p = public_phone()) $org['telephone'] = $p;
    $offers = array_map(fn($p) => ['@type' => 'Offer', 'name' => $p['name'], 'price' => number_format($p['price_paise'] / 100, 2, '.', ''), 'priceCurrency' => 'INR', 'url' => $u . page_link('pricing')], plans_public());
    return json_encode(['@context' => 'https://schema.org', '@graph' => [$org,
        ['@type' => 'WebSite', 'name' => site_name(), 'url' => $u, 'publisher' => ['@id' => $u . '#org']],
        ['@type' => 'SoftwareApplication', 'name' => site_name(), 'applicationCategory' => 'MultimediaApplication', 'operatingSystem' => 'Web', 'url' => $u, 'image' => $u . 'assets/img/share.jpg', 'description' => 'Unlimited photo and video storage and private client galleries, made for wedding studios.', 'offers' => $offers]]],
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG);
}

function page_head(string $title, string $desc, string $here = ''): void {
    require_once __DIR__ . '/studio_site.php';
    if (site_for_host()) { header('Location: /', true, 302); exit; }   // a photographer's domain has only their own page
    ensure_htaccess();
    jobs_soon();
    // Links are written as "pricing"; on a server without clean addresses they get their file name back
    if (!clean_urls()) ob_start(fn($html) => preg_replace_callback('/(href="|location\.replace\(\')(app|admin|share|pricing|about|contact|terms|privacy|refund|shipping|delete-account)(?=["#\'])/', fn($m) => $m[1] . page_link($m[2]), $html));
    header('Content-Type: text/html; charset=utf-8');
    $in = false;
    if (!empty($_COOKIE['sg_sess'])) { start_session(); $in = current_user() !== null; session_write_close(); }
    header('Cache-Control: private, no-cache, must-revalidate');
    ?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= h($title) ?></title>
<meta name="description" content="<?= h($desc) ?>">
<meta name="theme-color" content="#ffffff">
<?php $url = base_url() . '/' . (in_array($here, ['home', '404', ''], true) ? '' : page_link($here)); if ($here === '404'): ?><meta name="robots" content="noindex">
<base href="<?= h(base_url()) ?>/">
<?php else: ?><link rel="canonical" href="<?= h($url) ?>">
<meta property="og:url" content="<?= h($url) ?>">
<?php endif; if ($gv = setting('google_verify')): ?><meta name="google-site-verification" content="<?= h($gv) ?>">
<?php endif ?>
<meta property="og:type" content="website">
<meta property="og:site_name" content="<?= h(site_name()) ?>">
<meta property="og:image" content="<?= h(base_url()) ?>/assets/img/share.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:title" content="<?= h($title) ?>">
<meta property="og:description" content="<?= h($desc) ?>">
<link rel="icon" href="assets/icon.svg?v=<?= SITE_V ?>" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon-192.png">
<link rel="preload" href="assets/fonts/anek-latin-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/figtree-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<?php if ($here === 'home'): ?><script type="application/ld+json"><?= site_schema() ?></script>
<?php endif ?>
<link rel="stylesheet" href="assets/site.css?v=<?= SITE_V ?>">
<script>if (/^#\//.test(location.hash)) location.replace('app' + location.hash);</script>
</head>
<body<?= $here === 'home' ? ' class="home"' : '' ?>>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="in">
    <a class="brand" href="./"><img src="assets/icon.svg?v=<?= SITE_V ?>" alt="" width="36" height="36"><?= h(site_name()) ?></a>
    <button class="burger" id="burger" aria-expanded="false" aria-controls="menu">Menu</button>
    <nav id="menu" aria-label="Main">
      <div class="links">
        <a href="./#how">How it works</a>
        <div class="drop" id="drop"><button type="button" aria-expanded="false" aria-controls="feat">Features<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 4.500 6 8l3.500-3.500"/></svg></button>
          <div class="panel" id="feat"><div class="groups"><?php foreach (SITE_FEATURES as $grp => $items): ?><div><h2><?= $grp ?></h2><?php foreach ($items as [$u, $t, $d, $ic, $im, $tx, $new]): ?>
            <a href="./#<?= $u ?>" data-img="<?= $im ?>" data-tx="<?= h($tx) ?>"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="<?= $ic ?>"/></svg></i><span><b><?= $t ?><?= $new ? ' <em>New</em>' : '' ?></b><?= $d ?></span></a><?php endforeach ?></div><?php endforeach ?></div>
            <div class="mcard" id="mcard" aria-hidden="true"><img src="assets/img/guests.webp" alt="" loading="lazy"><div><b>Selfie photo search</b><p>One selfie shows a guest every photo they are in.</p></div></div></div></div>
        <?php foreach (array_slice(SITE_NAV, 1, null, true) as $u => $t): ?><a href="<?= $u ?>"<?= $u === $here ? ' aria-current="page"' : '' ?>><?= $t ?></a><?php endforeach ?>
      </div>
      <span class="acts"><?php if ($in): ?><a class="b dark" href="app#/login">My galleries</a><?php else: ?><a class="login" href="app#/login">Log in</a><a class="b dark" href="app#/register">Create account</a><?php endif ?></span>
    </nav>
  </div>
</header>
<main id="main">
<?php
}

function page_foot(): void {
    $wa = wa_url(); $ph = public_phone(); $em = setting('support_email'); $ad = setting('biz_address');
    ?>
</main>
<footer class="foot">
  <div class="in">
    <div class="who">
      <a class="brand" href="./"><img src="assets/icon.svg?v=<?= SITE_V ?>" alt="" width="36" height="36"><?= h(site_name()) ?></a>
      <p>Unlimited photo and video storage, made for wedding photographers and studios.</p>
      <?php if (biz_name() !== site_name()): ?><p>A service by <?= h(biz_name()) ?></p><?php endif ?>
    </div>
    <nav aria-label="Website"><h2>Website</h2><a href="./">Home</a><?php foreach (SITE_NAV as $u => $t): ?><a href="<?= $u ?>"><?= $t ?></a><?php endforeach ?></nav>
    <nav aria-label="Policies"><h2>Policies</h2><?php foreach (SITE_LEGAL as $u => $t): ?><a href="<?= $u ?>"><?= h($t) ?></a><?php endforeach ?></nav>
    <div class="reach"><h2>Contact</h2>
      <?php if ($ph): ?><a href="<?= h(tel_url($ph)) ?>"><?= h($ph) ?></a><?php endif ?>
      <?php if ($wa): ?><a href="<?= h($wa) ?>" target="_blank" rel="noopener">Chat on WhatsApp</a><?php endif ?>
      <?php if ($em): ?><a href="mailto:<?= h($em) ?>"><?= h($em) ?></a><?php endif ?>
      <?php if ($hr = setting('support_hours')): ?><p><?= h($hr) ?></p><?php endif ?>
      <?php if ($ad): ?><p><?= nl2br(h($ad)) ?></p><?php endif ?>
      <?php if (!$ph && !$wa && !$em): ?><a href="contact">Contact us</a><?php endif ?>
    </div>
  </div>
  <div class="in base"><span>© <?= date('Y') ?> <?= h(biz_name()) ?></span><span>Prices in Indian rupees (INR)</span></div>
</footer>
<?php if ($wa): ?><a class="wa" href="<?= h($wa) ?>" target="_blank" rel="noopener" aria-label="Chat on WhatsApp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.200-4.200A8 8 0 1 1 8.300 19z"/><path d="M8.500 10.500h7M8.500 13.500h4.500" stroke-linecap="round"/></svg></a><?php endif ?>
<script src="assets/site.js?v=<?= SITE_V ?>"></script>
</body>
</html>
<?php
}

/** Policy / text page: title, short intro, then the given HTML. */
function text_page(string $here, string $title, string $intro, string $html, bool $dated = true): void {
    page_head($title . ' – ' . site_name(), $intro, $here);
    echo '<section class="phead"><div class="in"><h1>' . h($title) . '</h1><p>' . h($intro) . '</p></div></section><div class="in text">';
    if ($dated) {
        echo '<nav class="side" aria-label="Policies">';
        foreach (SITE_LEGAL as $u => $t) echo '<a href="' . $u . '"' . ($u === $here ? ' aria-current="page"' : '') . '>' . h($t) . '</a>';
        echo '</nav>';
    }
    echo '<article>' . ($dated ? '<p class="date">Last updated: ' . POLICY_DATE . '</p>' : '') . $html . '</article></div>';
    page_foot();
}

/** What happens to files after a plan ends. Shown on the payment pages, not on the home page. */
function end_rule(): string {
    $k = keep_days();
    if ($k === 0) return 'Uploads and client links stop on the last day. You can still log in and download your files. Recharge any time to start again.';
    return "Uploads and client links stop on the last day. Your photos and videos stay with us for <b>$k more days</b>, and you can log in and download them. Recharge within these $k days and everything works again as before. If you do not recharge, all photos and videos in the account are <b>permanently deleted</b> after $k days, and nobody can bring them back.";
}
function remind_rule(): string { return 'We email you 7 days, 3 days and 1 day before a plan or free trial ends' . (keep_days() ? ', on the day it ends with the deletion date, and again 7 days and 1 day before files are deleted' : '') . '. The days left are also shown after you log in.'; }

/** One line with every way to reach the studio, used at the end of the policies. */
function contact_line(): string {
    $b = [];
    if ($e = setting('support_email')) $b[] = '<a href="mailto:' . h($e) . '">' . h($e) . '</a>';
    if ($p = public_phone()) $b[] = '<a href="' . h(tel_url($p)) . '">' . h($p) . '</a>';
    if ($w = wa_url()) $b[] = '<a href="' . h($w) . '" target="_blank" rel="noopener">WhatsApp</a>';
    return $b ? implode(', ', $b) . ' or the <a href="contact">contact page</a>' : 'the <a href="contact">contact page</a>';
}

function plan_cards(): void {
    $plans = plans_public();
    $trial = (int)setting('trial_days', '0');
    $m = null; foreach ($plans as $p) if ((int)$p['days'] === 30) { $m = $p; break; }
    echo '<div class="pcards">';
    foreach ($plans as $p) {
        $pr = (int)$p['price_paise']; $mrp = (int)$p['mrp_paise']; $days = (int)$p['days'];
        $year = $days >= 360;
        $save = $m && $year ? (int)$m['price_paise'] * 12 - $pr : 0;
        echo '<div class="pcard' . ($year ? ' year' : '') . '"><h3>' . h($p['name']) . '</h3>' . ($save > 0 ? '<span class="best">Best price</span>' : '');
        if ($mrp > $pr) echo '<p class="was"><s>' . money($mrp) . '</s> <b>' . round((1 - $pr / $mrp) * 100) . '% off</b>' . ($p['offer_label'] ? ' · ' . h($p['offer_label']) : '') . '</p>';
        elseif ($p['offer_label']) echo '<p class="was">' . h($p['offer_label']) . '</p>';
        echo '<p class="amt">' . money($pr) . '<small> for ' . ($days === 30 ? '30 days' : ($year ? '1 year' : "$days days")) . '</small></p>';
        echo '<p class="note">' . ($save > 0 ? money($save) . ' less than 12 monthly payments.' : ($p['description'] ? h($p['description']) : 'Pay only for the month you need.')) . '</p>';
        echo '<ul class="inc"><li>Unlimited photos</li><li>Unlimited videos</li><li>Unlimited weddings</li><li>Album selection</li><li>Selfie photo search</li><li>Your own website</li></ul>';
        echo '<a class="b big ' . ($year ? 'sun' : 'dark') . '" href="app#/register">Choose ' . ($year ? 'yearly' : ($days === 30 ? 'monthly' : 'this plan')) . '</a>' . ($trial > 0 ? "<p class=\"free\">Your first $trial days are free.</p>" : '') . '</div>';
    }
    echo '</div>';
}
