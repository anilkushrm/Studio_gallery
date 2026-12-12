# Studio Gallery — फ़ोटो/वीडियो स्टोरेज वेबसाइट (SmugMug + Razorpay)

यूज़र अकाउंट बनाते हैं, ₹799/महीना (या आपका तय किया plan) देते हैं, और फ़ोटो-वीडियो अपलोड करते हैं।
फ़ाइलें सीधे आपके **SmugMug** अकाउंट में सेव होती हैं। क्लाइंट को लिंक भेजकर फ़ोटो दिखाई जाती हैं, क्लाइंट print के लिए फ़ोटो चुनता है और डाउनलोड भी कर सकता है।

**ढाँचा:** `index.html` + `api.php` (PHP)। किसी भी Hostinger या cPanel hosting पर चलता है, जैसे PhotoFlow चलता है।
**ज़रूरी:** PHP 8.0 या नया, जिसमें `pdo_sqlite` और `curl` चालू हों। Hostinger पर ये पहले से चालू होते हैं। MySQL की ज़रूरत नहीं है।

---

## 1. Hostinger पर अपलोड करें (10 मिनट)
1. hPanel → **File Manager** खोलें। सबडोमेन (जैसे `gallery.आपकाडोमेन.com`) का folder खोलें, या `public_html` के अंदर एक नया folder बनाएँ।
2. `studio_gallery` folder के **अंदर की सारी फ़ाइलें** वहाँ अपलोड करें (या zip अपलोड करके Extract करें):
   `index.html`, `share.html`, `admin.html`, `api.php`, `.htaccess`, `assets/`, `lib/`
3. Browser में `https://आपका-डोमेन/admin.html` खोलें।
   इससे एक private folder **`studio_gallery_data`** अपने-आप बन जाता है। यह आपकी website वाले folder के बाहर बनता है, और database उसी में रहता है।

## 2. Admin अकाउंट बनाएँ (सिर्फ़ एक बार)
1. File Manager में `studio_gallery_data/SETUP_CODE.txt` खोलें और उसमें लिखा 8 अक्षर का code कॉपी करें।
2. `admin.html` पर code, अपना नाम, ईमेल और पासवर्ड डालें → **Create admin**।

## 3. Settings भरें (Admin Panel → Settings)
- **Website name, Free trial days** (0 = पहले पैसे देने होंगे), और **Support WhatsApp** नंबर। यह नंबर यूज़र को "Forgot password?" पर दिखता है।
- **SmugMug:** https://api.smugmug.com/api/developer/apply से इस website के लिए **नई** API Key बनाएँ (PhotoFlow वाली Key दोबारा न डालें)। Key और Secret डालकर **Save** दबाएँ → **Connect SmugMug account** → SmugMug पर **Authorize** दबाएँ।
  सारी फ़ाइलें SmugMug में **"Studio Gallery"** folder (Unlisted) में जाती हैं, हर gallery का एक अलग album बनता है।
- **Razorpay:** Key ID और Key Secret डालें → **Save** → **Test Razorpay connection**।
  Razorpay Dashboard → Webhooks → Add: URL वही डालें जो Settings में दिखता है (`.../api.php?r=rz_webhook`), event **order.paid** चुनें, और वही Webhook Secret डालें जो Settings में डाला है।
  पहले `rzp_test_` वाली keys से टेस्ट करें, फिर live keys डालें।

---

## फ़ीचर
| पेज | क्या है |
|---|---|
| `index.html` (यूज़र) | ईमेल-पासवर्ड से Login / Create account (नाम, मोबाइल, ईमेल, पासवर्ड) · Gallery बनाना · फ़ोटो/वीडियो अपलोड (बड़ी फ़ाइलें टुकड़ों में जाती हैं, Hostinger की limit की दिक्कत नहीं आती) · देखना, original डाउनलोड करना, डिलीट करना · ♥ से print के लिए select/deselect · **📁 Selected** folder · "Download all selected" से चुनी हुई फ़ोटो एक नए folder **"<Gallery> - Selected"** में डाउनलोड (Chrome/Edge) · "Download all" · क्लाइंट लिंक (Copy/WhatsApp) · "Client can download" on/off · Plan खरीदना (Razorpay) · Account में पासवर्ड बदलना |
| `share.html` (क्लाइंट) | बिना login लिंक खोलना · फ़ोटो देखना (बड़ा करके) · ♥ से print के लिए चुनना · अपनी फ़ोटो डाउनलोड करना (अगर फ़ोटोग्राफ़र ने on रखा हो), एक-एक करके या सारी एक folder में · नाम और मैसेज के साथ Submit |
| `admin.html` (आप) | **Overview:** कुल यूज़र, active/expired plans, इस महीने और कुल कमाई, storage · **Users:** कौन-कौन इस्तेमाल कर रहा है, मोबाइल (WhatsApp link), plan कब तक है, कितनी फ़ाइलें, कितने पैसे दिए; **पासवर्ड reset** (नया पासवर्ड WhatsApp पर भेजने का बटन), cash/UPI मिलने पर दिन जोड़ना, block/unblock, details बदलना · **Plans & Pricing:** ₹799/महीना पहले से बना है, नए plan (जैसे yearly) जोड़ें या छुपाएँ · **Payments:** सारे payments · **Settings** |

### पासवर्ड भूल जाए तो
यूज़र "Forgot password?" दबाता है → आपके WhatsApp पर मैसेज भेजता है → आप **Admin → Users → Manage → Reset** दबाते हैं → नया पासवर्ड बनता है, जिसे "Send on WhatsApp" से यूज़र को भेज देते हैं। यूज़र login करके Account पेज से पासवर्ड बदल सकता है।

### Plan खत्म होने पर
यूज़र login करके अपनी फ़ाइलें देख और डाउनलोड कर सकता है, और क्लाइंट लिंक भी चलता रहता है। पर नई gallery बनाने और अपलोड करने के लिए plan renew करना होगा। Renew करने पर दिन पुरानी expiry date के बाद से जुड़ते हैं।

---

## सुरक्षा
- SmugMug और Razorpay की Secret Keys सिर्फ़ server के database में रहती हैं। ये browser को कभी नहीं भेजी जातीं।
- Database `studio_gallery_data` में है, website folder के बाहर। अगर वह folder website के अंदर बनता है, तो `.htaccess` उसे बाहर से खुलने से रोकता है।
- पासवर्ड hash करके सेव होते हैं। 10 बार गलत पासवर्ड डालने पर 15 मिनट के लिए login रुक जाता है।
- hPanel में **Backups ON** रखें, ताकि `studio_gallery_data` का backup बनता रहे।

## ध्यान दें — SmugMug की शर्तें
SmugMug के API Terms में "service bureau / application service" चलाने और *"charge fees specifically for the functionality provided by the SmugMug API"* पर रोक लिखी है।
यह website दूसरे लोगों से पैसे लेकर आपकी SmugMug storage इस्तेमाल करवाती है, इसलिए **live करने से पहले api@smugmug.com से लिखित में पूछ लें।** नहीं तो SmugMug आपकी API Key बंद कर सकता है।

## फ़ाइलें
- `studio_gallery/`: Hostinger पर यही अपलोड करना है
  - `index.html`, `share.html`, `admin.html`: पेज
  - `api.php`: सारा backend
  - `lib/core.php` (database, login), `lib/smugmug.php` (SmugMug), `lib/razorpay.php` (payment)
  - `assets/`: CSS और JavaScript
- `mockups/`: शुरुआत में बनाए गए डिज़ाइन की इमेज

## नए फ़ीचर (दिसंबर 2026)

- **Folders:** हर gallery में folder बनाइए (Haldi, Wedding…)। कंप्यूटर से पूरा folder drag करें तो नाम वही रहता है। फ़ोटो को folder पर drag करके या "☑ Select" से move करें। Folder delete करने पर फ़ाइलें नहीं मिटतीं।
- **Repeat skip:** "Skip files already uploaded (same name)" चालू हो तो जो फ़ोटो (same नाम + same size) पहले से है, वह दोबारा अपलोड नहीं होती।
- **Show videos to client:** बंद करने पर क्लाइंट के link में सिर्फ़ फ़ोटो दिखती हैं।
- **🤳 Find my photos:** क्लाइंट selfie लेकर अपनी फ़ोटो ढूँढ सकता है। Face scan फ़ोटोग्राफ़र के browser में होता है, सिर्फ़ face code (128 नंबर) सेव होता है। क्लाइंट की selfie अपलोड नहीं होती। Library: face-api.js (jsDelivr से)।
- **तेज़ upload:** 6 हिस्से एक साथ, server पीछे से SmugMug पर भेजता है।

## Hostinger CDN

`studiogallery` subdomain पर **Hostinger CDN बंद ही रखें**। CDN चालू होने पर upload लगभग 3 गुना धीमा हो जाता है (जाँच: CDN से 0.6 MB/s, सीधे server पर 1.5–2 MB/s)।
