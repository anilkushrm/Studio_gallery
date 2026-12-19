<?php
/** Sitemap for search engines; always uses the domain the website is running on. */
require __DIR__ . '/lib/site.php';
require __DIR__ . '/lib/studio_site.php';
$own = site_for_host();
header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($own ? [] : ['', 'pricing', 'about', 'contact', ...array_keys(SITE_LEGAL)] as $p) {
    echo '<url><loc>' . h(base_url() . '/' . ($p ? page_link($p) : '')) . '</loc><lastmod>' . date('Y-m-d', filemtime(__DIR__ . '/' . ($p ?: 'index') . '.php')) . "</lastmod></url>\n";
}
$sites = $own ? [$own] : db()->query(SITE_SELECT . " WHERE s.live = 1 AND s.blocked = 0 AND s.domain_status != 'live'")->fetchAll();
foreach ($sites as $s) if (site_is_public($s)) echo '<url><loc>' . h(site_public_url($s)) . '</loc><lastmod>' . date('Y-m-d', (int)$s['updated_at']) . "</lastmod></url>\n";
echo "</urlset>\n";
