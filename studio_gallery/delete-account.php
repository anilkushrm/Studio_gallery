<?php
require __DIR__ . '/lib/site.php';
$n = h(site_name());
text_page('delete-account', 'Delete your account', 'How to delete your ' . site_name() . ' account and everything in it.', "
<h2 style=\"margin-top:24px\">In the Android app</h2><p>Open <b>Profile</b>, tap <b>Delete account</b>, enter your password and confirm.</p>
<h2>On this website</h2><p>Log in, open <b>My profile</b>, go to <b>Delete account</b> at the bottom, enter your password and confirm.</p>
<h2>If you cannot log in</h2><p>Write to us by " . contact_line() . " from your registered email or number. We check that the account is yours and delete it within 7 days.</p>
<h2>What is deleted</h2><ul><li>Your name, email, mobile number, studio name, logo, poster and Instagram name</li><li>All galleries, folders, photos and videos, also from our cloud storage</li><li>Client selections and notes, selfie search numbers and booking enquiries</li><li>Your studio website and its photos</li></ul><p>This happens at once and cannot be undone. Download anything you need first. Client links stop working.</p>
<h2>What is kept</h2><p>Payment records (plan, amount, date, payment ID or UTR, name and email) are kept as long as tax and accounting rules need them. Server logs are cleared in their normal cycle.</p>
<h2>Delete only some photos</h2><p>You do not have to delete the account. Open a gallery to delete one photo, many photos or the complete gallery.</p>");
