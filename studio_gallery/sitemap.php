<?php
/** Sitemap for search engines; always uses the domain the website is running on. */
require __DIR__ . '/lib/site.php';
header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach (['', 'pricing', 'about', 'contact', ...array_keys(SITE_LEGAL)] as $p) {
    echo '<url><loc>' . h(base_url() . '/' . ($p ? page_link($p) : '')) . '</loc><lastmod>' . date('Y-m-d', filemtime(__DIR__ . '/' . ($p ?: 'index') . '.php')) . "</lastmod></url>\n";
}
echo "</urlset>\n";
