<?php // Sample studio for trying the app: demo@studio.com / demo1234
[$_, $data, $img] = $argv; $d = new PDO("sqlite:$data/app.sqlite"); $d->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION); $n = time();
foreach (['site_name' => 'Studio Gallery', 'support_whatsapp' => '919507736068', 'trial_days' => '14', 'smug_api_key' => 'k', 'smug_api_secret' => 's', 'smug_api_base' => 'http://127.0.0.1:4200', 'smug_upload_url' => 'http://127.0.0.1:4200/upload', 'smug_token' => 't', 'smug_token_secret' => 'ts', 'smug_nick' => 'demo'] as $k => $v) $d->prepare('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)')->execute([$k, $v]);
$h = password_hash('demo1234', PASSWORD_DEFAULT);
$d->prepare('INSERT INTO users (email,name,phone,pass_hash,role,created_at) VALUES (?,?,?,?,?,?)')->execute(['admin@studio.com', 'Admin', '', $h, 'admin', $n]);
$add = $d->prepare('INSERT INTO users (email,name,phone,pass_hash,plan_expires_at,created_at,studio_name,studio_phone,studio_insta,show_phone) VALUES (?,?,?,?,?,?,?,?,?,1)');
$add->execute(['old@studio.com', 'Old Studio', '9000000007', $h, $n - 86400 * 3, $n, 'Old Studio', '', '']);
$add->execute(['demo@studio.com', 'Rohit Verma', '9000000000', $h, $n + 98 * 86400, $n, 'Verma Films', '9000000000', 'vermafilms']); $u = $d->lastInsertId();
$all = ['wed1', 'haldi2', 'mehndi1', 'baraat1', 'wed2', 'palace', 'haldi1', 'mehndi3', 'baraat2', 'wed3', 'guests', 'mehndi2', 'baraat3', 'couple'];
$fold = fn($f) => ['w' => 'Wedding', 'h' => 'Haldi', 'm' => 'Mehndi', 'b' => 'Baraat', 'p' => 'Wedding', 'g' => 'Wedding', 'c' => 'Wedding'][$f[0]];
foreach ([['Sana & Imran', 'mehndi2', 26, 0, '', 0], ['Anjali & Siddharth', 'couple', 42, 0, '', 0], ['Pooja & Amit', 'baraat2', 60, 24, 'Pooja', 1], ['Neha & Karan', 'haldi2', 82, 34, '', 0], ['Priya & Rahul', 'palace', 124, 38, 'Rahul', 1]] as $i => [$t, $cov, $c, $sel, $cl, $sub]) {
    $d->prepare('INSERT INTO galleries (user_id,title,album_key,album_uri,share_token,created_at,submitted_at,client_name,client_note) VALUES (?,?,?,?,?,?,?,?,?)')
        ->execute([$u, $t, "A$i", "/api/v2/album/A$i", 'demoDEMOdemo' . $i, $n - (5 - $i) * 86400, $sub ? $n - ($i == 4 ? 3600 : 90000) : 0, $cl, $i == 4 ? 'Please keep the varmala photos on a big page' : '']); $g = $d->lastInsertId();
    foreach (['Haldi', 'Mehndi', 'Baraat', 'Wedding'] as $f) $d->prepare('INSERT INTO folders (gallery_id,name,created_at) VALUES (?,?,?)')->execute([$g, $f, $n]);
    for ($k = 0; $k < $c; $k++) { $f = $all[$k % 14]; $d->prepare("INSERT INTO media (gallery_id,image_uri,file_name,size,state,created_at,folder,faces_done) VALUES (?,?,?,?,'ready',?,?,1)")->execute([$g, "/api/v2/image/$f", sprintf('DSC_%04d.jpg', 400 + $k), filesize("$img/$f.webp"), $n, $fold($f)]); $m = $d->lastInsertId();
        if ($f === $cov && $k < 14) $d->exec("UPDATE galleries SET cover_media=$m WHERE id=$g"); if ($k < $sel * 2 && $k % 2 == 0) $d->exec("INSERT INTO selections (gallery_id,media_id) VALUES ($g,$m)"); }
}
$e = $d->prepare('INSERT INTO enquiries (user_id,gallery_title,name,phone,event,event_date,message,sender,created_at,seen) VALUES (?,?,?,?,?,?,?,?,?,?)');
$e->execute([$u, 'Neha & Karan', 'Ritu Singh', '9000000003', 'Pre-wedding', '2027-04-21', 'One day, two places near Patna.', 'x', $n - 300000, 1]);
$e->execute([$u, 'Pooja & Amit', 'Sandeep Kumar', '9000000002', 'Engagement', '2027-03-02', '', 'y', $n - 200000, 1]);
$e->execute([$u, 'Priya & Rahul', 'Meera Joshi', '9000000001', 'Wedding', '2027-02-14', 'Wedding in Gaya, photo and video both.', 'z', $n - 720, 0]);
