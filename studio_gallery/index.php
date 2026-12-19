<?php
require __DIR__ . '/lib/site.php';
require __DIR__ . '/lib/studio_site.php';
if (site_for_host()) { require __DIR__ . '/studio.php'; exit; }   // a photographer's own domain
$trial = (int)setting('trial_days', '0');
page_head('Wedding photo and video gallery for studios | ' . site_name(), 'Store unlimited wedding photos and videos, share one private link and get your client’s album selection. Selfie photo search, QR codes and original downloads.', 'home');
?>
<section class="hero">
  <div class="in say">
    <h1>Deliver every wedding in one private gallery</h1>
    <p>Store unlimited photos and unlimited videos, share one link, and receive your client’s album selection.</p>
    <p class="go"><a class="b dark big" href="app#/register"><?= $trial > 0 ? 'Start free trial' : 'Create your gallery' ?></a><a class="b line big" href="#pricing">See pricing</a></p>
    <p class="small"><?= $trial > 0 ? $trial . ' day' . ($trial > 1 ? 's' : '') . ' free for new accounts. ' : '' ?>Clients open the link without an account.</p>
  </div>
  <div class="in" id="how">
    <div class="tabs" role="tablist" aria-label="See how it works">
      <button role="tab" id="t1" aria-controls="p1" aria-selected="true"><b>Upload</b><span>Add complete folders to a gallery</span></button>
      <button role="tab" id="t2" aria-controls="p2" aria-selected="false" tabindex="-1"><b>Client selects</b><span>They open the link and tap hearts</span></button>
      <button role="tab" id="t3" aria-controls="p3" aria-selected="false" tabindex="-1"><b>You get the list</b><span>Download only the chosen photos</span></button>
    </div>
    <div class="win">
      <div class="pane" role="tabpanel" id="p1" aria-labelledby="t1">
        <div class="dbar"><div><b>My galleries</b><span>Sample studio account</span></div><span class="tag">New gallery</span></div>
        <ul class="gals"><li><img src="assets/img/wed1.webp" alt="Bride and groom laughing under the mandap"><b>Priya &amp; Rahul</b><span>Wedding</span></li><li><img src="assets/img/couple.webp" alt="Couple walking through a palace arch"><b>Neha &amp; Arjun</b><span>Pre-wedding</span></li><li><img src="assets/img/palace.webp" alt="Bride and groom in a palace corridor"><b>Simran &amp; Kabir</b><span>Wedding</span></li><li><img src="assets/img/haldi1.webp" alt="Couple at the haldi ceremony"><b>Isha &amp; Dev</b><span>Haldi</span></li></ul>
        <div class="upl"><div><b>Uploading to Priya &amp; Rahul</b><span>Files already in the gallery are skipped</span></div><ul><li>Haldi <i>Done</i></li><li>Mehndi <i>Done</i></li><li>Baraat <i>72%</i><u></u></li></ul></div>
      </div>
      <div class="pane" role="tabpanel" id="p2" aria-labelledby="t2" hidden>
      <div class="dbar"><div><b>Priya &amp; Rahul</b><span>Sample gallery. Tap a heart to select.</span></div><output id="cnt">2 selected</output></div>
      <div class="chips" role="group" aria-label="Folders"><button data-d="all" aria-pressed="true">All</button><button data-d="haldi">Haldi</button><button data-d="mehndi">Mehndi</button><button data-d="baraat">Baraat</button><button data-d="wed">Wedding</button></div>
      <div class="tiles" id="tiles"></div>
      <div class="dend"><span>The studio receives this list instantly.</span><button id="send">Send selection</button></div>
      </div>
      <div class="pane" role="tabpanel" id="p3" aria-labelledby="t3" hidden>
        <div class="dbar"><div><b>Priya &amp; Rahul</b><span>Selection received from the client</span></div><output id="cnt2"></output></div>
        <div class="picked" id="picked"></div>
        <div class="dend"><span>These are the photos you chose in the client step.</span><span class="tag">Download selected</span></div>
      </div>
    </div>
  </div>
</section>

<section class="unl" id="unlimited"><div class="in"><div class="ubox">
  <div><h2>Unlimited photos.<br>Unlimited videos.</h2><p>Keep the full wedding in one place: every photo, the highlight film, reels and raw clips. There is no limit on how many you store while your plan is active.</p><p class="go"><a class="b sun big" href="#pricing">See plans</a></p></div>
  <div class="umos"><figure><img src="assets/img/wed1.webp" alt="" loading="lazy"></figure><figure class="v"><img src="assets/img/baraat3.webp" alt="" loading="lazy"><span class="play" aria-hidden="true"></span><figcaption>Sangeet film</figcaption></figure><figure><img src="assets/img/mehndi2.webp" alt="" loading="lazy"></figure><figure class="v"><img src="assets/img/baraat1.webp" alt="" loading="lazy"><span class="play" aria-hidden="true"></span><figcaption>Highlights</figcaption></figure><figure><img src="assets/img/haldi1.webp" alt="" loading="lazy"></figure></div>
</div></div></section>

<section class="vs">
  <div class="in">
    <h2>Selection without file numbers on chat</h2>
    <p class="lead">A folder of file names makes the client do the work. A gallery lets them look and choose.</p>
    <div class="two">
      <div class="old"><h3>With a shared folder</h3>
        <div class="box files" aria-hidden="true"><span>DSC_4512.JPG</span><span>DSC_4513.JPG</span><span>DSC_4514.JPG</span><span>DSC_4515.JPG</span><p>“Please print 4512, 4531, the one near the stage, and 4608 or 4609.”</p></div>
        <ul><li>The client writes down file numbers</li><li>You search for each file again</li><li>Guests scroll through everything</li></ul></div>
      <div class="new"><h3>With <?= h(site_name()) ?></h3>
        <div class="box pick"><span><img src="assets/img/wed2.webp" alt="" loading="lazy"><i class="on"></i></span><span><img src="assets/img/mehndi2.webp" alt="" loading="lazy"><i class="on"></i></span><span><img src="assets/img/haldi2.webp" alt="" loading="lazy"><i></i></span><span><img src="assets/img/baraat2.webp" alt="" loading="lazy"><i class="on"></i></span></div>
        <ul><li>The client taps a heart on each photo</li><li>You download the selection in one go</li><li>Guests find themselves with a selfie</li></ul></div>
    </div>
  </div>
</section>

<section class="funcs" id="functions">
  <div class="in"><h2>A folder for every function</h2><p class="lead">Keep the wedding in the order it happened. Clients open one function at a time, or see everything together.</p>
    <ul><li><img src="assets/img/haldi2.webp" alt="Haldi decoration with marigolds" loading="lazy"><b>Haldi</b></li><li><img src="assets/img/mehndi1.webp" alt="Hands with mehndi" loading="lazy"><b>Mehndi</b></li><li><img src="assets/img/baraat3.webp" alt="Sangeet dance floor" loading="lazy"><b>Sangeet</b></li><li><img src="assets/img/baraat2.webp" alt="Groom ready for the baraat" loading="lazy"><b>Baraat</b></li><li><img src="assets/img/wed2.webp" alt="Varmala ceremony" loading="lazy"><b>Varmala</b></li><li><img src="assets/img/wed3.webp" alt="Couple beside the sacred fire" loading="lazy"><b>Phera</b></li></ul></div>
</section>

<section class="face" id="features"><div class="in">
  <img src="assets/img/guests.webp" alt="Three wedding guests smiling at photos on a phone" loading="lazy">
  <div><h2>Guests find their own photos with a selfie</h2><p>A wedding can have thousands of photos. A guest takes one selfie and sees the pictures they appear in.</p><p>The selfie is processed on the guest’s phone and is never uploaded. You choose which galleries offer it.</p><a class="b dark" href="app#/register">Create your gallery</a></div>
</div></section>

<section class="ctrl" id="control">
  <div class="in">
    <div><h2>You control what each client can do</h2><p>Each gallery has its own settings. Change them here to see what the client sees.</p>
      <div class="sw"><label><input type="checkbox" id="s1" checked><span></span>Client can download</label><label><input type="checkbox" id="s2" checked><span></span>Show videos to client</label><label><input type="checkbox" id="s3"><span></span>Find my photos with a selfie</label></div></div>
    <div class="phone" id="phone" aria-live="polite"><p class="ptitle">Priya &amp; Rahul</p><div class="pgrid"><i><img src="assets/img/wed2.webp" alt="" loading="lazy"></i><i class="v"><img src="assets/img/baraat3.webp" alt="" loading="lazy"><b>Video</b></i><i><img src="assets/img/mehndi3.webp" alt="" loading="lazy"></i><i><img src="assets/img/haldi2.webp" alt="" loading="lazy"></i><i class="v"><img src="assets/img/baraat1.webp" alt="" loading="lazy"><b>Video</b></i><i><img src="assets/img/wed3.webp" alt="" loading="lazy"></i></div><p class="pbtn face1">Find my photos</p><p class="pbtn dl1">Download all</p><p class="pbtn sub1">Submit selection</p></div>
  </div>
</section>

<section class="brandsec" id="studio"><div class="in">
  <div><h2>Your studio’s name on every gallery</h2><p>Clients share the link with family and friends. Each person who opens it sees your work and how to reach you.</p>
    <ul class="pts"><li><b>Your logo and contacts</b>Studio name, logo, WhatsApp and Instagram on the gallery.</li><li><b>Your choice of cover</b>Pick the photo that opens the gallery.</li><li id="enquiry"><b>Booking enquiries</b>Visitors tap “Book this studio” and their details come to your account.</li></ul></div>
  <div class="bshot"><div class="bcover"><img src="assets/img/couple.webp" alt="Sample gallery cover with a studio logo" loading="lazy"><div><span class="blogo">Your Studio</span><b>Neha &amp; Arjun</b></div></div>
    <div class="benq"><small>New enquiry</small><b>Wedding, 14 February</b><p>“Saw Neha’s photos. Are you free for two days?”</p></div></div>
</div></section>

<section class="bento" id="more">
  <div class="in"><h2>Everything a studio needs to deliver</h2>
    <div class="cards">
      <div class="w2" id="videos"><div class="vis film"><img src="assets/img/wed1.webp" alt="" loading="lazy"><img src="assets/img/baraat3.webp" alt="" loading="lazy"><img src="assets/img/mehndi2.webp" alt="" loading="lazy"><span class="play" aria-hidden="true"></span></div><h3>Photos and videos together</h3><p>Highlights, reels and raw clips sit beside the photos. Clients can play or download them.</p></div>
      <div><div class="vis orig"><img src="assets/img/mehndi3.webp" alt="" loading="lazy"><span>Original file</span></div><h3>Original photos</h3><p>Photos download exactly as you uploaded them, without compression.</p></div>
      <div><div class="vis lnk"><span class="off">Old link <i>Stopped</i></span><span>New link <i>Active</i></span></div><h3>Private links</h3><p>Only people with the link can open a gallery. Make a new one any time and the old one stops.</p></div>
      <div><div class="vis memo"><span><b>Priya</b>Please use the varmala photo on the album cover.</span></div><h3>Client notes</h3><p>Clients can add their name and a note when they submit the selection.</p></div>
      <div id="download"><div class="vis zip"><span>Haldi <i>Saved</i></span><span>Mehndi <i>Saved</i></span><span>Phera <i>Saving</i></span></div><h3>Bulk download</h3><p>Save a whole gallery to a folder on a computer, or as a ZIP on a phone.</p></div>
      <div id="qr"><div class="vis qrv"><?= file_get_contents(__DIR__ . '/assets/img/qr.svg') ?><b>Scan to see the photos</b></div><h3>QR code for every gallery</h3><p>Download it and print it for the venue or the album cover. Guests scan it and the gallery opens.</p></div>
      <div class="w2" id="slideshow"><div class="vis tv"><img src="assets/img/palace.webp" alt="" loading="lazy"><span>Priya &amp; Rahul <i>12 / 720</i></span></div><h3>Slideshow for the big screen</h3><p>Play the gallery full screen on a laptop connected to a TV, or open the link in the TV’s browser.</p></div>
    </div></div>
</section>

<section class="price" id="pricing">
  <div class="in"><div class="phd"><h2>One plan, every feature</h2><p>Pay for a month or a year. Plans do not renew automatically, so you are never charged without your approval.</p><p><a href="refund">Cancellation and refund policy</a></p></div><?php plan_cards(); ?></div>
</section>

<section class="faq">
  <div class="in"><h2>Common questions</h2><div>
    <details open><summary>Does my client need an account?</summary><p>No. The link is enough to view, select and, if you allow it, download.</p></details>
    <details><summary>Can I store videos too?</summary><p>Yes. You can keep unlimited photos and unlimited videos while your plan is active. A new video takes a few minutes to get ready before it can be played or downloaded.</p></details>
    <details><summary>What happens when my plan ends?</summary><p>New uploads and client links pause. You can still log in and download your files. Recharge and everything starts again. Please do not leave files unattended for long on an ended plan; see the <a href="terms">terms</a>.</p></details>
    <details><summary>How do I pay?</summary><p><?= pay_mode() === 'razorpay' ? 'Online by UPI, card, net banking or wallet through Razorpay. The plan starts as soon as the payment succeeds.' : 'Scan our UPI QR with any UPI app and send the payment details. The plan starts after we check the payment.' ?></p></details>
  </div></div>
</section>

<section class="last"><div class="in"><div class="cta"><div><h2>Your next gallery can go out today</h2><p>Set up your account in about a minute and upload your first gallery.</p><p class="go"><a class="b sun big" href="app#/register">Create your gallery</a><?php if ($w = wa_url('Hello, I want to know more about ' . site_name() . '.')): ?><a class="b ghost big" href="<?= h($w) ?>" target="_blank" rel="noopener">Ask on WhatsApp</a><?php endif ?></p></div><img src="assets/img/palace.webp" alt="Bride and groom standing in a palace corridor" loading="lazy"></div></div></section>
<?php page_foot();
