<?php
require __DIR__ . '/lib/site.php';
$d = refund_days(); $one = $d === 1 ? 'day' : 'days';
text_page('refund', 'Cancellation & Refund Policy', 'How to stop a plan, and when you get your money back.', '
<h2 style="margin-top:24px">Cancellation</h2><p>Plans do not renew automatically, so there is nothing to cancel. If you do not pay again, the plan simply ends on its last day. ' . (keep_days() ? 'Your files are then kept for ' . keep_days() . ' more days and after that permanently deleted.' : '') . ' You can also ask us to close your account at any time.</p>
<h2>When we refund</h2><ul><li><b>Charged twice, or charged without a plan starting:</b> we start the plan or refund the extra payment in full.</li>' .
($d > 0 ? "<li><b>Service not right for you:</b> write to us within $d $one of payment and we refund that payment in full.</li></ul><p>After $d $one we do not refund the unused part of a month or year, unless the law requires it.</p>" : '</ul><p>Other payments are not refundable once the plan has started, unless the law requires it.</p>') . '
<p>We may refuse a refund where an account was closed for breaking the <a href="terms">terms</a>.</p>
<h2>How to ask</h2><p>Contact us by ' . contact_line() . '. Send your registered email, payment date, and the payment ID or UTR number.</p>
<h2>When the money arrives</h2><p>Approved refunds go back to the original payment method. Banks usually take 5 to 7 working days after we start the refund. The plan stops when a refund is made, so download your files first. ' . (keep_days() ? 'After that, files are kept for ' . keep_days() . ' days and then deleted, as written in the <a href="terms#plan-end">terms</a>.' : '') . '</p>');
