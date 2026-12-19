#!/bin/bash
# Fills the local preview (tests/preview.sh first) with a sample studio to look at: login demo@studio.com / demo1234, client link share.html?t=demoDEMOdemo
T="$(cd "$(dirname "$0")" && pwd)"; D="$T/.preview/php/studio_gallery_data"
php -r '
$d=new PDO("sqlite:".$argv[1]."/app.sqlite"); $n=time(); @mkdir($argv[1]."/studio_logos"); 
$im=imagecreatetruecolor(360,110); imagefill($im,0,0,imagecolorallocate($im,255,255,255)); $c=imagecolorallocate($im,90,15,44); $s=imagecreatetruecolor(120,36); imagefill($s,0,0,imagecolorallocate($s,255,255,255)); imagestring($s,5,8,10,"DEMO STUDIO",imagecolorallocate($s,90,15,44)); imagecopyresampled($im,$s,0,0,0,0,360,110,120,36); imagepng($im,$argv[1]."/studio_logos/d.png");
$d->prepare("INSERT INTO users (email,name,phone,pass_hash,plan_expires_at,created_at,studio_name,studio_phone,studio_insta,studio_logo,show_phone) VALUES (?,?,?,?,?,?,?,?,?,?,1)")->execute(["demo@studio.com","Rohit Verma","9000000000",password_hash("demo1234",PASSWORD_DEFAULT),$n+9e6,$n,"Demo Studio","9000000000","demostudio","studio_logos/d.png"]); $u=$d->lastInsertId();
$d->prepare("INSERT INTO galleries (user_id,title,album_key,album_uri,share_token,created_at) VALUES (?,?,?,?,?,?)")->execute([$u,"Priya & Rahul","k","u","demoDEMOdemo",$n]); $g=$d->lastInsertId();
foreach (["wed1"=>"Wedding","haldi1"=>"Haldi","haldi2"=>"Haldi","mehndi1"=>"Mehndi","mehndi3"=>"Mehndi","baraat1"=>"Baraat","baraat2"=>"Baraat","wed2"=>"Wedding","wed3"=>"Wedding","palace"=>"Wedding"] as $f=>$o){ $d->prepare("INSERT INTO media (gallery_id,image_uri,file_name,size,state,created_at,thumb_url,folder,faces_done) VALUES (?,?,?,?,?,?,?,?,1)")->execute([$g,"/x",$f.".jpg",9000000,"ready",$n,"assets/img/".$f.".webp",$o]); $d->prepare("INSERT OR IGNORE INTO folders (gallery_id,name,created_at) VALUES (?,?,?)")->execute([$g,$o,$n]); }
$d->prepare("INSERT INTO users (email,name,phone,pass_hash,role,created_at) VALUES (?,?,?,?,?,?)")->execute(["admin@studio.com","Anil Admin","",password_hash("demo1234",PASSWORD_DEFAULT),"admin",$n]);
$d->prepare("UPDATE galleries SET cover_media=(SELECT id FROM media WHERE gallery_id=? AND file_name=\"palace.jpg\") WHERE id=?")->execute([$g,$g]);
$d->prepare("INSERT INTO enquiries (user_id,gallery_title,name,phone,event,event_date,message,sender,created_at) VALUES (?,?,?,?,?,?,?,?,?)")->execute([$u,"Priya & Rahul","Neha","9000000001","Wedding","2027-02-14","Two days, Patna. Photo and video both.","x",$n]);
' "$D"
