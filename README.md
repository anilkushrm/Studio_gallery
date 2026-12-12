# Studio Gallery — SmugMug Upload Website

लोग अकाउंट बनाकर फ़ोटो और वीडियो अपलोड करते हैं, जो सीधे **SmugMug** में सेव होते हैं।
वे अपनी फ़ाइलें देख और डाउनलोड कर सकते हैं, और क्लाइंट को लिंक भेजकर फ़ोटो सिलेक्ट करवा सकते हैं।

## SmugMug में फ़ाइलें कहाँ जाती हैं
- सारी फ़ाइलें **एक** SmugMug अकाउंट में जाती हैं (जिसे admin connect करता है)।
- वेबसाइट के हर यूज़र का SmugMug में एक अलग **Folder** बनता है, और हर Gallery उस Folder के अंदर एक **Album** होती है (Privacy: Unlisted)।

## पहली बार चलाने के लिए
1. **Node.js 22.13 या नया** चाहिए। यह बाहर की कोई database नहीं माँगता, Node का built-in SQLite इस्तेमाल होता है।
2. नई SmugMug API Key बनाएँ: https://api.smugmug.com/api/developer/apply
   (पुरानी वेबसाइट वाली Key यहाँ **न डालें**। SmugMug के नियम के हिसाब से हर वेबसाइट की अलग Key होनी चाहिए।)
3. इस फ़ोल्डर में Terminal खोलकर ये commands चलाएँ:
   ```
   npm install
   cp .env.example .env
   ```
4. `.env` फ़ाइल खोलकर भरें: `SESSION_SECRET` (`openssl rand -hex 32` से बना लें), `ADMIN_EMAIL`, `SMUGMUG_API_KEY`, `SMUGMUG_API_SECRET`।
5. वेबसाइट चालू करें:
   ```
   npm start
   ```
   फिर browser में खोलें: http://localhost:3000
6. **ADMIN_EMAIL वाले ईमेल से अकाउंट बनाएँ** → **Settings** → **Connect SmugMug account** → SmugMug में लॉगिन करके **Authorize** दबाएँ। यह सिर्फ़ एक बार करना होता है।

## ऑनलाइन (होस्टिंग पर) चलाने के लिए
- कोई भी Node.js होस्टिंग चलेगी (VPS, Render, Railway आदि)। `data/` फ़ोल्डर हमेशा बना रहना चाहिए, क्योंकि उसी में database है।
- `.env` में `BASE_URL=https://आपका-डोमेन.com` डालें। इसके बाद **Settings से SmugMug फिर से connect करें**, ताकि callback नए डोमेन पर आए।
- बड़ी वीडियो अपलोड करनी हों तो सर्वर (जैसे nginx) में `client_max_body_size` बढ़ाएँ और timeout भी लंबा रखें।

## फ़ीचर
| कौन | क्या कर सकता है |
|---|---|
| यूज़र | अकाउंट बनाना, Gallery बनाना, फ़ोटो/वीडियो अपलोड (drag & drop, progress bar), देखना, डाउनलोड (original), डिलीट |
| यूज़र | क्लाइंट को लिंक भेजना (Copy / WhatsApp), सिलेक्शन देखना, चुनी गई फ़ोटो के नाम की लिस्ट (.txt, Lightroom filter के लिए) डाउनलोड करना, "Allow client to edit again", "New link" |
| क्लाइंट | बिना लॉगिन लिंक खोलना, ♥ दबाकर फ़ोटो चुनना (अपने-आप सेव होता है), नाम और मैसेज के साथ Submit करना |
| Admin | SmugMug connect / disconnect करना |

## फ़ाइलें
- `server.js`: सारे पेज और routes
- `lib/smugmug.js`: SmugMug OAuth, album बनाना, अपलोड, डाउनलोड
- `lib/db.js`: database (`data/app.db`)
- `lib/views.js`: पेजों का HTML
- `public/`: CSS और browser वाला JavaScript
- `mockups/`: पहले बनाए गए डिज़ाइन की इमेज

## ध्यान दें
- SmugMug के API Terms में "service bureau / application service" जैसा business चलाने पर रोक लिखी है। अगर बाहर के लोग आपकी SmugMug storage इस्तेमाल करेंगे, खासकर पैसे देकर, तो पहले api@smugmug.com से पूछ लें।
- `.env` और `data/` किसी को न भेजें और GitHub पर न डालें। इनमें आपकी Key, SmugMug token और यूज़र्स की जानकारी है।
