<?php
require __DIR__ . '/lib/site.php';
$n = h(site_name()); $b = h(biz_name());
text_page('about.php', 'About us', site_name() . ' helps photographers and video studios deliver their work online.',
'<h2 style="margin-top:0">What we do</h2><p>' . $n . ' is an online gallery service for wedding, event and studio photographers. A studio uploads photos and videos, sends the client one link, and gets back the list of photos chosen for the album.</p>
<h2>Who it is for</h2><p>Photographers, videographers, album designers and studios who want to stop sending pen drives and long lists of photo numbers on chat.</p>
<h2>How we earn</h2><p>Studios pay for a monthly or yearly plan, shown on the <a href="pricing.php">pricing page</a>. Clients who open a gallery link pay nothing. We do not sell your photos or your data, and we do not show advertisements in galleries.</p>
<h2>Who runs it</h2><p>' . $n . ' is run by ' . $b . (setting('biz_city') ? ', ' . h(setting('biz_city')) : '') . '. You can reach us by ' . contact_line() . '.</p>', false);
