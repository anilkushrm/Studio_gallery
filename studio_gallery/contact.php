<?php
require __DIR__ . '/lib/site.php';
$ph = public_phone(); $em = setting('support_email'); $ad = setting('biz_address');
$wa = wa_url('Hello, I have a question about ' . site_name() . '.');
$topics = [
    ['A payment or plan', 'Send your registered email, the payment date, and the payment ID or UTR number.', 'Payment question'],
    ['Your account or password', 'Write from your registered email so we can find the account quickly.', 'Account help'],
    ['A photo of you in a gallery', 'Send the gallery link and tell us which photo. We will pass it to the studio.', 'Photo removal request'],
];
page_head('Contact us – ' . site_name(), 'How to reach ' . site_name() . ' for help with payments, accounts and galleries.', 'contact.php');
?>
<section class="phead"><div class="in"><h1>Contact us</h1><p>Tell us what you need help with. A few details in the first message let us solve it faster.</p></div></section>
<div class="in reachus">
  <div class="ways">
<?php if ($em): ?><div><h2>Email</h2><a href="mailto:<?= h($em) ?>"><?= h($em) ?></a></div><?php endif ?>
<?php if ($wa): ?><div><h2>WhatsApp</h2><p>Message us and we will reply there.</p><a class="b dark" href="<?= h($wa) ?>" target="_blank" rel="noopener">Open WhatsApp chat</a></div><?php endif ?>
<?php if ($ph): ?><div><h2>Phone</h2><a href="<?= h(tel_url($ph)) ?>"><?= h($ph) ?></a></div><?php endif ?>
<?php if ($ad): ?><div><h2>Address</h2><p><b><?= h(biz_name()) ?></b><br><?= nl2br(h($ad)) ?></p></div><?php endif ?>
<?php if (!$wa && !$ph && !$em && !$ad): ?><div><h2>Contact details</h2><p>Our contact details will be added here soon.</p></div><?php endif ?>
  </div>
  <div class="topics"><h2>What to include</h2>
<?php foreach ($topics as [$t, $d, $sub]): ?><div><h3><?= h($t) ?></h3><p><?= h($d) ?></p><?php if ($em): ?><a href="mailto:<?= h($em) ?>?subject=<?= rawurlencode($sub . ' – ' . site_name()) ?>">Email about this</a><?php endif ?></div>
<?php endforeach ?></div>
</div>
<?php page_foot();
