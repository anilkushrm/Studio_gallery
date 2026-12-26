<?php
require __DIR__ . '/lib/site.php';
require __DIR__ . '/lib/studio_site.php';
if (site_for_host()) { require __DIR__ . '/studio.php'; exit; }   // a photographer's own domain
$trial = (int)setting('trial_days', '0');
$start = $trial > 0 ? "Start $trial days free" : 'Create your account';
$month = null; foreach (plans_public() as $p) if ((int)$p['days'] === 30) { $month = money((int)$p['price_paise']); break; }
$wa = wa_url('Hello, I run a wedding studio and want to know more about ' . site_name() . '.');
// Sample albums on the shelf: couple, cover photo, inside left photo, four functions for the right page, spine colour
$albums = [
    ['Priya & Rahul', 'wed1', 'wed2', ['haldi2' => 'Haldi', 'mehndi1' => 'Mehndi', 'baraat3' => 'Sangeet', 'wed3' => 'Phera'], '#7d1538'],
    ['Neha & Arjun', 'couple', 'palace', ['mehndi3' => 'Portraits', 'baraat1' => 'Entry', 'haldi1' => 'Haldi', 'wed2' => 'Varmala'], '#0f5a45'],
    ['Isha & Dev', 'haldi1', 'baraat3', ['haldi2' => 'Decor', 'mehndi2' => 'Bride', 'guests' => 'Family', 'baraat2' => 'Baraat'], '#d98200'],
    ['Meera & Karan', 'mehndi2', 'mehndi3', ['mehndi1' => 'Mehndi', 'wed3' => 'Phera', 'baraat1' => 'Entry', 'haldi1' => 'Haldi'], '#4a1d63'],
    ['Simran & Kabir', 'palace', 'couple', ['wed1' => 'Mandap', 'guests' => 'Family', 'baraat2' => 'Baraat', 'haldi2' => 'Haldi'], '#a3303a'],
    ['Riya & Aman', 'baraat1', 'wed1', ['baraat3' => 'Sangeet', 'mehndi3' => 'Bride', 'wed2' => 'Varmala', 'mehndi1' => 'Mehndi'], '#14486b'],
    ['Anaya & Vivaan', 'wed3', 'baraat1', ['haldi1' => 'Haldi', 'baraat2' => 'Baraat', 'mehndi2' => 'Bride', 'wed1' => 'Mandap'], '#b5441c'],
    ['Tara & Rohan', 'mehndi3', 'guests', ['wed2' => 'Varmala', 'haldi2' => 'Decor', 'baraat3' => 'Sangeet', 'wed3' => 'Phera'], '#5f6b12'],
    ['Diya & Aarav', 'baraat3', 'haldi1', ['guests' => 'Family', 'mehndi1' => 'Mehndi', 'couple' => 'Couple', 'baraat1' => 'Entry'], '#8c1c5a'],
];
page_head('Unlimited storage for wedding photographers | ' . site_name(), 'Unlimited photo and video storage made for wedding studios. Keep every wedding, share one private link and get the couple’s album selection back.', 'home');
?>
<section class="hero dk">
  <div class="in">
    <div class="say">
      <h1>Unlimited <mark>storage</mark> for wedding studios</h1>
      <p class="lead">Keep every photo and film from every function. Send the couple one private link and get their album selection back.</p>
      <p class="go"><a class="b sun big" href="app#/register"><?= $start ?></a><a class="b ghost big" href="#try">Try it here</a></p>
      <ul class="oks"><?php if ($trial > 0): ?><li>No payment needed to start</li><?php endif ?><?php if ($month): ?><li>Then <?= $month ?> a month, any amount of data</li><?php endif ?></ul>
    </div>
    <div class="live" id="live" role="img" aria-label="Sample: a couple opens their gallery on a phone, taps hearts and sends the album selection to the studio">
      <div class="cell"><div class="lcov"><img src="assets/img/wed1.webp" alt=""><b>Priya &amp; Rahul</b><span>4,860 photos, 38 films</span></div>
        <div class="ltabs"><b>All</b><span>Haldi</span><span>Mehndi</span><span>Baraat</span></div>
        <div class="lgrid"><?php foreach (['mehndi3', 'wed2', 'haldi1', 'palace', 'baraat2', 'mehndi1', 'baraat1', 'couple', 'wed3'] as $im): ?><i><img src="assets/img/<?= $im ?>.webp" alt=""><svg viewBox="0 0 24 24"><path d="M12 21S3 15 3 8.600C3 5.500 5.400 3.500 7.900 3.500c1.800 0 3.300 1 4.100 2.500.8-1.500 2.300-2.500 4.100-2.500 2.500 0 4.900 2 4.900 5.100C21 15 12 21 12 21z"/></svg></i><?php endforeach ?></div>
        <div class="lbar"><span><b id="lnum">0</b> selected</span><u>Send selection</u></div></div>
      <div class="note1"><i></i><div><b>Baraat folder is safe</b><span>1,480 photos and 12 films stored</span></div></div>
      <div class="note2" id="lsent"><svg viewBox="0 0 24 24"><path d="M12 21S3 15 3 8.600C3 5.500 5.400 3.500 7.900 3.500c1.800 0 3.300 1 4.100 2.500.8-1.500 2.300-2.500 4.100-2.500 2.500 0 4.900 2 4.900 5.100C21 15 12 21 12 21z"/></svg><div><b>Priya sent the selection</b><span>The list is in your account</span></div></div>
      <small>Sample gallery</small>
    </div>
  </div>
</section>

<div class="ribbon" aria-hidden="true"><div><?php for ($i = 0; $i < 4; $i++) foreach (['Haldi', 'Mehndi', 'Sangeet', 'Baraat', 'Varmala', 'Phera', 'Vidaai', 'Reception'] as $t): ?><span><?= $t ?><svg viewBox="0 0 24 24"><g><?php for ($k = 0; $k < 8; $k++): ?><ellipse cx="12" cy="5.500" rx="3" ry="5" transform="rotate(<?= $k * 45 ?> 12 12)"/><?php endfor ?></g></svg></span><?php endforeach ?></div></div>

<section class="bento" id="features"><div class="in">
  <div class="phd2"><h2>One place for the complete wedding</h2><p>Store it, share it, collect the selection and win the next booking. Every plan has all of this.</p></div>
  <div class="bgrid">
    <div class="c c7 night" id="functions">
      <div><h3>Every function in its own folder</h3><p>Drop the complete wedding folder. The folders inside it stay as they are.</p>
        <ul id="days"><?php foreach (['haldi2' => ['Haldi', 'Haldi decoration with marigolds'], 'mehndi1' => ['Mehndi', 'Hands with mehndi'], 'baraat3' => ['Sangeet', 'Sangeet dance floor'], 'baraat2' => ['Baraat', 'Groom ready for the baraat'], 'wed2' => ['Varmala', 'Varmala ceremony'], 'wed3' => ['Phera', 'Couple beside the sacred fire']] as $im => [$t, $alt]): ?><li><button type="button" data-img="<?= $im ?>" data-alt="<?= $alt ?>" aria-pressed="<?= $im === 'haldi2' ? 'true' : 'false' ?>"><?= $t ?></button></li><?php endforeach ?></ul></div>
      <figure id="dayp"><img src="assets/img/haldi2.webp" alt="Haldi decoration with marigolds" loading="lazy"></figure></div>
    <div class="c c5 rose"><h3>Album selection without the phone calls</h3><p>The couple taps hearts. You get the exact list, ready for Lightroom.</p>
      <div class="pile" aria-hidden="true"><i><img src="assets/img/wed2.webp" alt="" loading="lazy"></i><i><img src="assets/img/mehndi3.webp" alt="" loading="lazy"></i><i><img src="assets/img/couple.webp" alt="" loading="lazy"><svg viewBox="0 0 24 24"><path d="M12 21S3 15 3 8.600C3 5.500 5.400 3.500 7.900 3.500c1.800 0 3.300 1 4.100 2.500.8-1.500 2.300-2.500 4.100-2.500 2.500 0 4.900 2 4.900 5.100C21 15 12 21 12 21z"/></svg></i></div></div>
    <div class="c c5 sunny" id="selfie"><h3>One selfie finds every photo a guest is in</h3><p>The selfie is checked on the guest’s own phone and is never uploaded. You choose which galleries offer it.</p>
      <div class="scan" aria-hidden="true"><span><img src="assets/img/mehndi3.webp" alt="" loading="lazy"></span><div><i><img src="assets/img/mehndi2.webp" alt="" loading="lazy"></i><i><img src="assets/img/mehndi3.webp" alt="" loading="lazy"></i><i><img src="assets/img/mehndi1.webp" alt="" loading="lazy"></i></div></div></div>
    <div class="c c7 photo" id="studio"><img src="assets/img/palace.webp" alt="Sample gallery cover with a studio logo" loading="lazy"><div><span class="blogo">Your Studio</span><h3>Your name on every gallery</h3><p>Your logo, cover photo, WhatsApp and Instagram, seen by every guest who opens the link.</p></div></div>
    <div class="c c3 leaf" id="enquiry"><div class="benq"><small>New enquiry</small><b>Wedding, 14 Feb</b><span>“Are you free for two days?”</span></div><h3>Guests can book you</h3><p>Every gallery has a booking form.</p></div>
    <div class="c c3 white" id="qr"><div class="qrv"><?= file_get_contents(__DIR__ . '/assets/img/qr.svg') ?></div><h3>QR for the venue</h3><p>Guests scan and the gallery opens.</p></div>
    <div class="c c3 white" id="slideshow"><div class="tv"><img src="assets/img/couple.webp" alt="" loading="lazy"><span>Neha &amp; Arjun</span></div><h3>Slideshow on TV</h3><p>Full screen for the whole family.</p></div>
    <div class="c c3 white" id="download"><div class="zip"><span>Haldi <i>Saved</i></span><span>Mehndi <i>Saved</i></span><span>Phera <i>Saving</i></span></div><h3>Bulk download</h3><p>The full wedding, folders kept.</p></div>
  </div>
</div></section>

<section class="zoom dk" id="unlimited" aria-label="Unlimited photos and videos">
  <div class="stick"><canvas id="wall" aria-hidden="true"></canvas>
    <p class="z z1">You take one photo.</p>
    <p class="z z2">Then thousands more at every wedding.</p>
    <div class="z z3"><h2>All of it fits here</h2><p>No limit on photos, films or weddings while your plan is active.</p></div>
    <output id="seen" aria-hidden="true"></output>
  </div>
</section>

<section class="calc" id="space"><div class="in"><div class="box">
  <h2>How much does your studio shoot?</h2>
  <div class="cgrid">
    <div class="ask">
      <label for="cw"><span>Weddings in a year</span><output id="cwo">40</output></label><input type="range" id="cw" min="5" max="150" step="5" value="40">
      <label for="cg"><span>GB from one wedding</span><output id="cgo">250</output></label><input type="range" id="cg" min="50" max="1000" step="50" value="250">
      <p class="hint">Count photos and films together. 1 TB is 1,000 GB.</p>
    </div>
    <div class="ans" aria-live="polite">
      <p class="big"><b id="tb">10 TB</b><span>of new work every year</span></p>
      <div class="cmp">
        <div class="hdd"><div class="drives" id="drives" aria-hidden="true"></div><p><b id="dn">10 hard drives</b><span>of 2 TB each, if you keep two copies</span></p></div>
        <div class="one"><p><b><?= $month ? $month . ' a month' : 'One plan' ?></b><span>here, for any amount. The price does not grow with your data.</span></p><a class="b dark big" href="app#/register"><?= $start ?></a></div>
      </div>
    </div>
  </div>
</div></div></section>

<section class="flow dk" id="how"><div class="in">
  <div class="fl"><h2>From memory card to album list</h2><p>Six steps. Only the first three are yours.</p><p class="go"><a class="b sun big" href="app#/register"><?= $start ?></a></p></div>
  <ol id="flow"><li><b>1</b><div><h3>Make a gallery</h3><p>Name it after the couple. It takes a few seconds.</p></div></li><li><b>2</b><div><h3>Drop the folders</h3><p>Drag in Haldi, Baraat and Phera together. Photos you already added are skipped.</p></div></li><li><b>3</b><div><h3>Send one link</h3><p>On WhatsApp, or as a QR code. The client needs no account.</p></div></li><li><b>4</b><div><h3>The couple taps hearts</h3><p>They choose album photos on the phone, at home, with the family.</p></div></li><li><b>5</b><div><h3>You get the list</h3><p>Download only the chosen photos, or copy the file names into Lightroom.</p></div></li><li><b>6</b><div><h3>The next booking comes</h3><p>Guests see your name and send an enquiry from the same gallery.</p></div></li></ol>
</div></section>

<section class="demo" id="try">
  <div class="in">
    <div class="dh"><h2>Try it as your client would</h2><p>Tap the hearts, send the selection, and see what reaches you.</p></div>
    <div class="tabs" role="tablist" aria-label="See how it works">
      <button role="tab" id="t1" aria-controls="p1" aria-selected="false" tabindex="-1"><b>You upload</b><span>Add complete folders to a gallery</span></button>
      <button role="tab" id="t2" aria-controls="p2" aria-selected="true"><b>The couple selects</b><span>They open the link and tap hearts</span></button>
      <button role="tab" id="t3" aria-controls="p3" aria-selected="false" tabindex="-1"><b>You get the list</b><span>Download only the chosen photos</span></button>
    </div>
    <div class="win">
      <div class="pane" role="tabpanel" id="p1" aria-labelledby="t1" hidden>
        <div class="dbar"><div><b>My galleries</b><span>Sample studio account</span></div><span class="tag">New gallery</span></div>
        <ul class="gals"><li><img src="assets/img/wed1.webp" alt="Bride and groom laughing under the mandap"><b>Priya &amp; Rahul</b><span>Wedding</span></li><li><img src="assets/img/couple.webp" alt="Couple walking through a palace arch"><b>Neha &amp; Arjun</b><span>Pre-wedding</span></li><li><img src="assets/img/palace.webp" alt="Bride and groom in a palace corridor"><b>Simran &amp; Kabir</b><span>Wedding</span></li><li><img src="assets/img/haldi1.webp" alt="Couple at the haldi ceremony"><b>Isha &amp; Dev</b><span>Haldi</span></li></ul>
        <div class="upl"><div><b>Uploading to Priya &amp; Rahul</b><span>Files already in the gallery are skipped</span></div><ul><li>Haldi <i>Done</i></li><li>Mehndi <i>Done</i></li><li>Baraat <i>72%</i><u></u></li></ul></div>
      </div>
      <div class="pane" role="tabpanel" id="p2" aria-labelledby="t2">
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

<section class="trust" id="trust"><div class="in">
  <div class="tl"><h2>Made only for wedding work</h2><p>A wedding is not a holiday album. It is five functions, two cameras, a drone and a family waiting for the photos. We built the storage around that.</p><img src="assets/img/wed2.webp" alt="Couple exchanging garlands at the varmala" loading="lazy"></div>
  <ul>
    <li><h3>Your weddings stay</h3><p>We do not delete files from an active plan, however old the wedding is. Clients can never delete anything.</p></li>
    <li><h3>Photos come back as shot</h3><p>Download the original photos any time, one function or the full wedding, with your folders kept.</p></li>
    <li><h3>Only your people get in</h3><p>A gallery opens only with its private link. Make a new link and the old one stops working.</p></li>
    <li><h3>No surprise payments</h3><p>Plans never renew on their own.<?php if (refund_days() > 0): ?> If it does not suit you, ask within <?= refund_days() ?> days of paying for a <a href="refund">full refund</a>.<?php endif ?></p></li>
<?php if ($wa): ?>    <li><h3>A person to talk to</h3><p>Ask us anything on <a href="<?= h($wa) ?>" target="_blank" rel="noopener">WhatsApp</a>, before you pay or after.</p></li>
<?php endif ?>  </ul>
</div></section>

<section class="ctrl" id="control">
  <div class="in">
    <div><h2>You decide what the client can do</h2><p>Every gallery has its own switches. Try them and watch the phone.</p>
      <div class="sw"><label><input type="checkbox" id="s1" checked><span></span>Client can download</label><label><input type="checkbox" id="s2" checked><span></span>Show videos to client</label><label><input type="checkbox" id="s3"><span></span>Find my photos with a selfie</label></div></div>
    <div class="phone" id="phone" aria-live="polite"><p class="ptitle">Priya &amp; Rahul</p><div class="pgrid"><i><img src="assets/img/wed2.webp" alt="" loading="lazy"></i><i class="v"><img src="assets/img/baraat3.webp" alt="" loading="lazy"><b>Video</b></i><i><img src="assets/img/mehndi3.webp" alt="" loading="lazy"></i><i><img src="assets/img/haldi2.webp" alt="" loading="lazy"></i><i class="v"><img src="assets/img/baraat1.webp" alt="" loading="lazy"><b>Video</b></i><i><img src="assets/img/wed3.webp" alt="" loading="lazy"></i></div><p class="pbtn face1">Find my photos</p><p class="pbtn dl1">Download all</p><p class="pbtn sub1">Submit selection</p></div>
  </div>
</section>

<section class="own dk" id="website"><div class="in">
  <div class="owt"><h2>Your own website comes with it</h2><p>Choose a design, add your best photos, services and prices, and launch. Couples can check their date with you from the page. You can connect your own domain too.</p></div>
  <div class="sites" aria-hidden="true">
    <div class="site s-a"><img src="assets/img/palace.webp" alt="" loading="lazy"><b>Weddings across Rajasthan</b><u>Check your date</u></div>
    <div class="site s-b"><div><b>Quiet portraits, big weddings</b><u>Check your date</u></div><img src="assets/img/mehndi2.webp" alt="" loading="lazy"></div>
    <div class="site s-c"><span><img src="assets/img/wed1.webp" alt="" loading="lazy"></span><b>Colour, dhol and family</b><u>Check your date</u></div>
  </div>
</div></section>

<section class="vs"><div class="in">
  <h2>Hard drive, shared folder or <?= h(site_name()) ?>?</h2>
  <div class="tw"><table>
    <thead><tr><td></td><th scope="col">Hard drive</th><th scope="col">Shared folder</th><th scope="col"><?= h(site_name()) ?></th></tr></thead>
    <tbody>
      <tr><th scope="row">Space</th><td>Until the drive is full</td><td>Until the storage plan is full</td><td>No limit</td></tr>
      <tr><th scope="row">Album selection</th><td>File numbers on chat</td><td>File numbers on chat</td><td>The couple taps hearts</td></tr>
      <tr><th scope="row">Guests</th><td>Ask you for their photos</td><td>Scroll through everything</td><td>Find themselves with a selfie</td></tr>
      <tr><th scope="row">Your brand</th><td>A sticker on the box</td><td>The folder company’s name</td><td>Your logo, contact and booking form</td></tr>
      <tr><th scope="row">If the drive breaks</th><td>The wedding goes with it</td><td>Files are online</td><td>Files are online</td></tr>
    </tbody></table></div>
</div></section>

<section class="price" id="pricing">
  <div class="in"><div class="phd"><h2>One price for every wedding you shoot</h2><p><?= $trial > 0 ? "Use everything free for $trial days, then choose a month or a year." : 'Choose a month or a year.' ?> Every plan has every feature.</p><p><a href="refund">Cancellation and refund policy</a></p></div><?php plan_cards(); ?></div>
</section>

<section class="faq">
  <div class="in"><h2>Before you ask</h2><div>
    <details open><summary>Is there really no limit?</summary><p>Yes. Store as many photos, films and weddings as your studio shoots while your plan is active. The price stays the same.</p></details>
    <details><summary>Which files can I upload?</summary><p>Photos such as JPG and HEIC, and videos such as MP4 and MOV. You can drop a complete folder and its sub-folders are kept. A new video takes a few minutes to get ready before it can be played or downloaded.</p></details>
    <details><summary>Does my client need an account?</summary><p>No. The link is enough to view, select and, if you allow it, download.</p></details>
    <details><summary>What if my internet stops during an upload?</summary><p>Add the same folder again. Files that are already in the gallery are skipped, so only the rest are sent.</p></details>
    <details><summary>How do I pay?</summary><p><?= pay_mode() === 'razorpay' ? 'Online by UPI, card, net banking or wallet through Razorpay. The plan starts as soon as the payment succeeds.' : 'Scan our UPI QR with any UPI app and send the payment details. The plan starts after we check the payment.' ?> More answers are on the <a href="pricing">pricing page</a>.</p></details>
  </div></div>
</section>

<section class="last"><div class="in"><h2>Put your next wedding on the shelf</h2><p class="go"><a class="b dark big" href="app#/register"><?= $start ?></a><?php if ($wa): ?><a class="b line big" href="<?= h($wa) ?>" target="_blank" rel="noopener">Ask on WhatsApp</a><?php endif ?></p></div>
  <div class="shelf" id="shelf" role="group" aria-label="Sample wedding albums">
    <div class="stage" id="stage"><?php foreach ($albums as $i => [$who, $cov, $left, $fn, $col]): ?>

      <button type="button" class="alb" style="--c:<?= $col ?>" aria-pressed="false" aria-label="Open the album of <?= h($who) ?>">
        <span class="spine"><b><?= h($who) ?></b></span><span class="back"></span><span class="edge"></span>
        <span class="page"><?php foreach ($fn as $im => $t): ?><i><img src="assets/img/<?= $im ?>.webp" alt="" loading="lazy" draggable="false"><em><?= $t ?></em></i><?php endforeach ?></span>
        <span class="lid"><span class="front"><img src="assets/img/<?= $cov ?>.webp" alt="" draggable="false"<?= $i > 4 ? ' loading="lazy"' : '' ?>><b><?= h($who) ?></b></span><span class="inner"><img src="assets/img/<?= $left ?>.webp" alt="" loading="lazy" draggable="false"></span></span>
      </button><?php endforeach ?>

    </div>
    <div class="plank"><div class="in"><p>Sample albums. Drag, or tap one to open it.</p><span><button type="button" id="prev" aria-label="Previous album"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" id="next" aria-label="Next album"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></span></div></div>
  </div>
</section>
<?php page_foot();
