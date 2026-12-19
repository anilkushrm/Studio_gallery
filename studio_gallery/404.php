<?php
require __DIR__ . '/lib/site.php';
http_response_code(404);
page_head('Page not found – ' . site_name(), 'This page does not exist.', '404');
?>
<section class="phead"><div class="in"><h1>This page does not exist</h1><p>The link may be old or typed wrong. If a studio sent you a gallery link, please ask them for a new one.</p></div></section>
<div class="in" style="padding-block:40px 90px"><a class="b dark" href="index.php">Go to the home page</a></div>
<?php page_foot();
