<?php
require __DIR__ . '/lib/site.php';
text_page('shipping.php', 'Shipping & Delivery Policy', 'Our service is fully online. Nothing is sent by post or courier.', '
<h2 style="margin-top:24px">How you receive the service</h2><p>After payment, the plan is added to your account on this website. There are no physical goods and no shipping charges.</p>
<h2>When it starts</h2><ul><li><b>Online payment through our payment gateway:</b> normally at once, when the payment succeeds.</li><li><b>Direct UPI payment:</b> after we check that the money has arrived, normally within 1 working day.</li></ul>
<h2>If your plan has not started</h2><p>First log in and open the Plan page, which shows the payment status. If it is still not active, contact us by ' . contact_line() . ' with your registered email and the payment ID or UTR number. We will start the plan or follow the <a href="refund.php">refund policy</a>.</p>');
