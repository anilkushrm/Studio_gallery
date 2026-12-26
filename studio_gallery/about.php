<?php
require __DIR__ . '/lib/site.php';
$n = h(site_name()); $trial = (int)setting('trial_days', '0'); $wa = wa_url('Hello, I want to know more about ' . site_name() . '.');
page_head('About us – ' . site_name(), site_name() . ' is storage made only for wedding photographers and studios, from the makers of Ai PhotoFlow. Read why we built it and who runs it.', 'about');
?>
<section class="phead ab-top"><div class="in"><div><h1>Built for the scale of a wedding</h1><p>From the makers of Ai PhotoFlow. <?= $n ?> keeps every function of every wedding you shoot, and brings the couple’s album selection back to you.</p>
<p class="go"><a class="b sun big" href="app#/register"><?= $trial > 0 ? "Start $trial days free" : 'Create account' ?></a><a class="b ghost big" href="contact">Talk to us</a></p></div>
<div class="ab-pile" aria-hidden="true"><i style="background-image:url(assets/img/haldi2.webp)"></i><i style="background-image:url(assets/img/mehndi2.webp)"></i><i style="background-image:url(assets/img/wed1.webp)"></i></div></div></section>

<section class="ab-facts"><div class="in"><dl>
<div><dt>Unlimited</dt><dd>photos, films and weddings while your plan is active</dd></div>
<div><dt>₹0 per GB</dt><dd>the price does not grow with your data</dd></div>
<div><dt>Original</dt><dd>photos download as the file you uploaded</dd></div>
<div><dt><?= $trial > 0 ? "$trial days" : 'No lock-in' ?></dt><dd><?= $trial > 0 ? 'free to test with your own wedding' : 'plans never renew by themselves' ?></dd></div>
</dl></div></section>

<section class="ab-why"><div class="in"><div><h2>Why we built it</h2><img src="assets/img/palace.webp" alt="A couple in the courtyard of a palace" width="800" height="600" loading="lazy"></div>
<div><p>One big wedding makes 3,000 to 10,000 photos across several functions and cameras, and then come the films.</p>
<p>After the edit, studios still had to use three separate things: hard drives to keep the work, a paid folder that costs more with every GB, and long chat messages full of photo numbers for the album.</p>
<p><?= $n ?> puts all three in one place, built around how a wedding studio really works.</p>
<blockquote>Good studio software should stay out of your way.</blockquote></div></div></section>

<section class="ab-rules"><div class="in"><h2>What we promise in every feature</h2><div class="ab-grid">
<div><h3>Your work stays yours</h3><p>You keep all rights in your photos. We do not sell them, use them for advertisements or show ads in your galleries.</p></div>
<div><h3>Private by default</h3><p>A gallery opens only with its private link. Make a new link and the old one stops working. Selfies stay on the guest’s own phone.</p></div>
<div><h3>One clear price</h3><p>Every plan has every feature. Plans never renew by themselves, and clients never pay to open a gallery.</p></div>
<div><h3>A person answers</h3><p>Message us on WhatsApp, call or email. You reach the team that builds <?= $n ?>.</p></div>
</div></div></section>

<section class="ab-team" id="team"><div class="in"><h2>The founder</h2>
<div class="ab-who"><figure><img src="assets/img/anil.webp" alt="Anil Kumar Sharma with a laptop" width="1000" height="1000" loading="lazy"><figcaption>10+ Years Filmmaking Experience</figcaption></figure><div><h3>Anil Kumar Sharma</h3><b>Founder &amp; CEO | AI Product Developer | Creative Educator</b>
<?php /* Same text as quickartphotography.in/about-us. Change it on every website together. */ ?>
<div lang="hi-Latn"><p>Anil Kumar Sharma AI aur creative technology ke kshetra mein kaam karte hain. Woh <a href="https://aiphotoflow.in/" target="_blank" rel="noopener">AI Photo Flow</a>, <a href="https://aivideoflow.in/" target="_blank" rel="noopener">AI Video Flow</a> aur <a href="https://aibotflow.in/" target="_blank" rel="noopener">AI Bot Flow</a> ke founder aur developer hain, aur in platforms ke product development aur operations mein sakriya roop se jude hue hain.</p>
<p>Woh <a href="https://quickartphotography.in/" target="_blank" rel="noopener">Quick Art Photography Academy</a> bhi chalate hain, jahan photography aur video editing ki intensive practical training di jaati hai. Unka focus sirf software chalana sikhana nahi, balki students ko independent studio owners aur high-earning wedding filmmakers banana hai.</p></div>
<p class="ab-links"><a href="https://www.youtube.com/@QuickartPhotographyAcademy/videos" target="_blank" rel="noopener">Free tutorials on YouTube</a><a href="https://www.instagram.com/quick.art.photography.academy/" target="_blank" rel="noopener">Instagram</a><a href="https://www.facebook.com/Quick.art.Photography.Academy" target="_blank" rel="noopener">Facebook</a></p></div></div>
</div></section>

<section class="ab-two"><div class="in"><h2>Two tools for one wedding</h2><div class="ab-pair">
<a href="https://aiphotoflow.in/" target="_blank" rel="noopener"><h3>Ai PhotoFlow</h3><p>Select the best shots, correct colour and retouch skin on your own Mac or Windows computer.</p><u>Visit aiphotoflow.in</u></a>
<a href="./#features"><h3><?= $n ?></h3><p>Keep the finished photos and films, share one private link and collect the album selection.</p><u>See the features</u></a>
</div>
<p class="ab-note"><?php if (biz_name() !== site_name()): ?><?= $n ?> is a service by <?= h(biz_name()) ?><?= setting('biz_city') ? ', ' . h(setting('biz_city')) : '' ?>. <?php endif ?>We earn from the monthly and yearly plans on the <a href="pricing">pricing page</a>. Reach us by <?= contact_line() ?>.</p></div></section>

<section class="last ab-end"><div class="in"><h2>Bring one wedding and try it</h2><p class="go"><a class="b dark big" href="app#/register"><?= $trial > 0 ? "Start $trial days free" : 'Create account' ?></a><?php if ($wa): ?><a class="b line big" href="<?= h($wa) ?>" target="_blank" rel="noopener">Ask on WhatsApp</a><?php endif ?></p></div></section>
<?php page_foot();
