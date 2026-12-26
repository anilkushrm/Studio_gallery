<?php
require __DIR__ . '/lib/site.php';
$n = h(site_name()); $b = h(biz_name());
text_page('about', 'About us', site_name() . ' is storage made only for wedding photographers and studios.',
'<h2 style="margin-top:0">What we do</h2><p>' . $n . ' is unlimited online storage with client galleries, designed for wedding studios that produce a very large amount of data. A studio keeps every function of every wedding, sends the couple one private link, and gets back the list of photos chosen for the album.</p>
<h2>Why only weddings</h2><p>One wedding has five or six functions, two or three cameras and hundreds of GB. Ordinary storage charges more as the data grows and knows nothing about albums. We keep one price for any amount, a folder for each function, and album selection inside the gallery.</p>
<h2>Who it is for</h2><p>Photographers, videographers, album designers and studios who want to stop sending pen drives and long lists of photo numbers on chat.</p>
<h2>How we earn</h2><p>Studios pay for a monthly or yearly plan, shown on the <a href="pricing">pricing page</a>. Clients who open a gallery link pay nothing. We do not sell your photos or your data, and we do not show advertisements in galleries.</p>
<h2>Who runs it</h2><p>' . $n . ' is run by ' . $b . (setting('biz_city') ? ', ' . h(setting('biz_city')) : '') . '. You can reach us by ' . contact_line() . '.</p>', false);
