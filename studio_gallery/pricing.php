<?php
require __DIR__ . '/lib/site.php';
page_head('Pricing: unlimited photo and video storage | ' . site_name(), 'Monthly and yearly plans for photo and video studios. Unlimited photos, unlimited videos and every feature included. Prices in Indian rupees.', 'pricing');
?>
<section class="phead"><div class="in"><h1>Pricing</h1><p>Every plan has every feature. You only choose how long you want to pay for.</p></div></section>
<section><div class="in" style="padding-top:8px"><div class="wide" style="margin-top:40px"><?php plan_cards(); ?></div>
<div class="more" style="background:none"><h2 style="margin-top:64px">Included in every plan</h2><dl>
<div><dt>Your own website</dt><dd>Launch a website with your portfolio, services, prices and booking form. You can connect your own domain.</dd></div>
<div><dt>Galleries and folders</dt><dd>Make as many galleries as you need, with folders inside each one.</dd></div>
<div><dt>Photos and videos</dt><dd>Upload both. Photos download as the original file you uploaded.</dd></div>
<div><dt>Client selection</dt><dd>Clients mark favourites and submit. You download just those.</dd></div>
<div><dt>Download control</dt><dd>Allow or stop client downloads for each gallery.</dd></div>
<div><dt>Selfie photo search</dt><dd>Guests find the photos they are in. Switch it on or off.</dd></div>
<div><dt>No automatic renewal</dt><dd>Each payment is for one period. Paying early adds days to your current plan.</dd></div>
</dl><p>Prices are in Indian rupees (INR). Read the <a href="refund">cancellation and refund policy</a> and the <a href="terms">terms</a> before paying.</p></div></div></section>
<?php page_foot();
