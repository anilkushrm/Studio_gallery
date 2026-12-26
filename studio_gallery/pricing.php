<?php
require __DIR__ . '/lib/site.php';
$trial = (int)setting('trial_days', '0'); $k = keep_days(); $rz = pay_mode() === 'razorpay';
page_head('Pricing: unlimited photo and video storage | ' . site_name(), 'Monthly and yearly plans for wedding photographers and studios. Unlimited photos, unlimited videos and every feature included. Prices in Indian rupees.', 'pricing');
?>
<section class="phead"><div class="in"><h1>One price. Any amount of data.</h1><p><?= $trial > 0 ? "Use everything free for $trial days. " : '' ?>Every plan has every feature. You only choose how long you want to pay for.</p></div></section>
<section class="price"><div class="in" style="padding-top:clamp(28px,4vw,56px)"><?php plan_cards(); ?></div></section>
<section class="bento"><div class="in" style="padding-top:0"><h2>Included in every plan</h2><dl class="incl">
<div><dt>Unlimited storage</dt><dd>Photos, films and weddings, as many as your studio shoots while the plan is active.</dd></div>
<div><dt>Galleries and folders</dt><dd>A gallery for each wedding, with a folder for each function.</dd></div>
<div><dt>Original downloads</dt><dd>Photos download as the original file you uploaded.</dd></div>
<div><dt>Album selection</dt><dd>Clients tap hearts and submit. You download just those photos.</dd></div>
<div><dt>Client controls</dt><dd>Allow or stop downloads and videos for each gallery.</dd></div>
<div><dt>Selfie photo search</dt><dd>Guests find the photos they are in. Switch it on or off.</dd></div>
<div><dt>Your own website</dt><dd>Portfolio, services, prices and a booking form. Connect your own domain if you have one.</dd></div>
<div><dt>Your branding</dt><dd>Your logo, poster and contact on every client gallery.</dd></div>
<div><dt>QR code and slideshow</dt><dd>For the venue, the album cover and the family TV.</dd></div>
</dl></div></section>
<section class="faq" id="payment-terms"><div class="in"><h2>Payment terms</h2><div>
<details open><summary>How do I pay, and when does the plan start?</summary><p><?= $rz ? 'Pay online by UPI, card, net banking or wallet through Razorpay. The plan starts by itself as soon as the payment succeeds.' : 'Scan our UPI QR on the Plan page with any UPI app and send the payment details. The plan starts after we check the payment, normally within 1 working day.' ?></p></details>
<?php if ($trial > 0): ?><details><summary>What happens after the <?= $trial ?> free days?</summary><p>Choose a monthly or yearly plan to continue. We never take money by ourselves. If you do not choose a plan, the same rule as for an ended plan applies (see below).</p></details>
<?php endif ?><details><summary>Will you take money automatically?</summary><p>No. Each payment is for one period and does not renew by itself. If you pay early, the new days are added to the days you still have.</p></details>
<details open><summary>What happens to my files when a plan ends?</summary><p><?= end_rule() ?></p></details>
<details><summary>Will you remind me before that?</summary><p>Yes. <?= remind_rule() ?></p></details>
<details><summary>Can I get my money back?</summary><p><?= refund_days() > 0 ? 'Yes, within ' . refund_days() . ' days of paying, if the service is not right for you. ' : '' ?>Read the <a href="refund">cancellation and refund policy</a> and the <a href="terms">terms</a>. Prices are in Indian rupees (INR).</p></details>
</div></div></section>
<?php page_foot();
