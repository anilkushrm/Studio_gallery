<?php
require __DIR__ . '/lib/site.php';
$ph = public_phone(); $em = setting('support_email'); $ad = setting('biz_address'); $hr = setting('support_hours');
$wa = wa_url('Hello, I have a question about ' . site_name() . '.');
$topics = [   // shown in the form: topic => what helps us answer
    'Plans and price' => 'Tell us how many weddings you shoot in a year.',
    'Help me get started' => 'Tell us what you use today to keep and send your photos.',
    'Payment' => 'Write your registered email, the payment date, and the payment ID or UTR number.',
    'Account or password' => 'Write your registered email so we can find the account quickly.',
    'Uploading or a gallery' => 'Tell us the gallery name and what you see on the screen.',
    'My own website or domain' => 'Write the domain name and where you bought it.',
    'A photo of me in a gallery' => 'Send the gallery link and tell us which photo. We will pass it to the studio.',
];
page_head('Contact us – ' . site_name(), 'Talk to the ' . site_name() . ' team on WhatsApp, phone or email for help with plans, payments, accounts and galleries.', 'contact');
?>
<section class="phead"><div class="in"><h1>Talk to a real person</h1><p>Ask before you buy, or get help with your account. The team that builds <?= h(site_name()) ?> answers.</p></div></section>
<section class="ct"><div class="in">
<div class="ct-ways">
<?php if ($wa): ?><a class="w1" href="<?= h($wa) ?>" target="_blank" rel="noopener"><h2>WhatsApp</h2><p><?= $ph && preg_replace('/\D/', '', $ph) === preg_replace('/\D/', '', parse_url($wa, PHP_URL_PATH)) ? h($ph) : 'Message us and we will reply there.' ?></p><u>Open chat</u></a><?php endif ?>
<?php if ($ph): ?><a href="<?= h(tel_url($ph)) ?>"><h2>Call</h2><p><?= h($ph) ?></p><u>Call now</u></a><?php endif ?>
<?php if ($em): ?><a href="mailto:<?= h($em) ?>"><h2>Email</h2><p><?= h($em) ?></p><u>Write an email</u></a><?php endif ?>
</div>
<?php if ($hr): ?><p class="ct-hours"><b>Support hours</b> <?= h($hr) ?></p><?php endif ?>
<?php if (!$wa && !$ph && !$em && !$ad): ?><p class="ct-hours">Our contact details will be added here soon.</p><?php endif ?>
<div class="ct-main">
<?php if ($wa || $em): ?><form id="ask" action="<?= h($wa ? strtok($wa, '?') : 'mailto:' . $em) ?>" method="get" target="_blank" data-mail="<?= h($em) ?>" data-site="<?= h(site_name()) ?>">
  <h2>Send a message</h2>
  <div class="two"><label>Your name<input id="aName" autocomplete="name" maxlength="60" required></label><label>Studio name<input id="aStudio" autocomplete="organization" maxlength="60"></label></div>
  <label>What is it about?<select id="aTopic"><?php foreach ($topics as $t => $d): ?><option data-tip="<?= h($d) ?>"><?= h($t) ?></option><?php endforeach ?></select></label>
  <label>Message<textarea id="aMsg" name="text" rows="5" maxlength="1200" required aria-describedby="aTip"></textarea></label><p class="tip" id="aTip"><?= h(reset($topics)) ?></p>
  <p class="go"><?php if ($wa): ?><button class="b dark big" value="wa">Send on WhatsApp</button><?php endif ?><?php if ($em): ?><button class="b line big" type="submit" value="mail">Send by email</button><?php endif ?></p>
  <p class="tip">Your own <?= $wa && $em ? 'WhatsApp or email app' : ($wa ? 'WhatsApp' : 'email app') ?> opens with the message ready. You press send there.</p>
</form><?php endif ?>
<div class="ct-side">
  <div><h2>Who you are talking to</h2><img src="assets/img/founder.webp" alt="Anil Kumar Sharma, Founder &amp; CEO" width="600" height="600" loading="lazy"><p><b>Anil Kumar Sharma</b><br>Founder &amp; CEO, and the maker of <a href="https://aiphotoflow.in/" target="_blank" rel="noopener">Ai PhotoFlow</a></p><a href="about">Read about us</a></div>
<?php if ($ad): ?><div><h2>Address</h2><p><b><?= h(biz_name()) ?></b><br><?= nl2br(h($ad)) ?></p></div><?php elseif (biz_name() !== site_name()): ?><div><h2>Business</h2><p><b><?= h(biz_name()) ?></b></p></div><?php endif ?>
  <div><h2>Quick answers</h2><p><a href="pricing">Plans and price</a><br><a href="pricing#payment-terms">Payment terms</a><br><a href="refund">Cancellation and refund</a><br><a href="app#/login">Log in or reset your password</a></p></div>
</div></div>
</div></section>
<?php page_foot();
