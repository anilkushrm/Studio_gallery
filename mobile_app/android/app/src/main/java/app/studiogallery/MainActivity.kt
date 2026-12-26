package app.studiogallery

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import kotlin.concurrent.thread

const val DEEP = 0xFF1C030E.toInt()
const val WINE = 0xFF5A0F2C.toInt()

/**
 * Shows the studio part of the website. The pages come from the website, so a change there shows here at once.
 * The app adds what a website cannot do on a phone: choosing files and folders, uploads that go on in the background,
 * saving originals to the phone, and notifications.
 */
class MainActivity : ComponentActivity() {
    private val site = BuildConfig.SITE
    private lateinit var web: WebView
    private lateinit var offline: View
    private var ready = false
    private var failed = false
    private var chosen: ValueCallback<Array<Uri>>? = null
    @Volatile private var wantFolder = false
    @Volatile private var paths = "[]"

    // ---------------------------------------------------------------- choosing files, without any storage permission
    private fun give(l: List<Uri>) { chosen?.onReceiveValue(l.toTypedArray().ifEmpty { null }); chosen = null }
    private val photo = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { give(listOfNotNull(it)) }
    private val photos = registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(limit())) { give(it) }
    private val files = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { give(it) }
    private val folder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { t -> if (t == null) give(emptyList()) else thread { val l = runCatching { walk(t) }.getOrDefault(emptyList()); runOnUiThread { if (l.isEmpty()) say("No photos or videos found there."); give(l) } } }
    private val notify = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    private fun limit() = if (Build.VERSION.SDK_INT >= 30 && android.os.ext.SdkExtensions.getExtensionVersion(30) >= 2) minOf(1000, MediaStore.getPickImagesMaxLimit()) else 100
    private val all = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)

    private fun choose(p: WebChromeClient.FileChooserParams) {
        if (wantFolder) { wantFolder = false; folder.launch(null); return }
        val many = p.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE
        if (!many) { photo.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)); return }
        AlertDialog.Builder(this).setTitle("Add photos and videos")
            .setItems(arrayOf("From the phone's gallery", "From files or memory card\n(camera file names are kept)")) { _, i -> if (i == 0) photos.launch(all) else files.launch(arrayOf("image/*", "video/*")) }
            .setOnCancelListener { give(emptyList()) }.show()
    }
    /** Every photo and video of a folder and the folders inside it. The website gets the folder of each file through paths(). */
    private fun walk(tree: Uri): List<Uri> {
        val out = ArrayList<Uri>(); val dirs = JSONArray(); val id = DocumentsContract.Document.COLUMN_DOCUMENT_ID; val nm = DocumentsContract.Document.COLUMN_DISPLAY_NAME; val mt = DocumentsContract.Document.COLUMN_MIME_TYPE
        val media = Regex("\\.(jpe?g|png|webp|tiff?|heic|heif|cr2|cr3|nef|arw|dng|raf|orf|rw2|mp4|m4v|mov|avi|mts|m2ts|3gp|mkv|wmv)$", RegexOption.IGNORE_CASE)
        fun go(d: String, path: String) {
            if (out.size >= 5000 || path.count { it == '/' } > 6) return
            contentResolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, d), arrayOf(id, nm, mt), null, null, null)?.use { q ->
                while (q.moveToNext()) {
                    val n = q.getString(1).orEmpty(); if (n.startsWith(".")) continue
                    if (q.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR) go(q.getString(0), "$path/$n")
                    else if (media.containsMatchIn(n)) { out += DocumentsContract.buildDocumentUriUsingTree(tree, q.getString(0)); dirs.put(path) }
                }
            }
        }
        val root = DocumentsContract.getTreeDocumentId(tree)
        go(root, contentResolver.query(DocumentsContract.buildDocumentUriUsingTree(tree, root), arrayOf(nm), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "Photos")
        paths = dirs.toString(); return out
    }

    // ---------------------------------------------------------------- called by the website (SG.native in assets/common.js)
    inner class Bridge {
        @JavascriptInterface fun folder() { wantFolder = true }
        @JavascriptInterface fun paths(): String = paths.also { paths = "[]" }
        @JavascriptInterface fun busy(done: Int, total: Int) { runOnUiThread { Keep.set(this@MainActivity, done, total) } }
        @JavascriptInterface fun save(list: String, title: String) { thread { val a = JSONArray(list); for (i in 0 until a.length()) a.getJSONObject(i).let { download(it.getString("url"), it.getString("name"), title + "/" + it.optString("folder").replace(" / ", "/"), a.length() > 5) } } }
        /** The galleries are on the screen: nothing in them is news any more */
        @JavascriptInterface fun seen(dashboard: String) { Checker.seen(this@MainActivity, dashboard); runOnUiThread { Checker.start(this@MainActivity); ask() } }
    }
    private fun ask() {
        val p = getSharedPreferences("app", MODE_PRIVATE)
        if (Build.VERSION.SDK_INT < 33 || p.getBoolean("asked", false) || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == 0) return
        p.edit().putBoolean("asked", true).apply()
        AlertDialog.Builder(this).setTitle("Know it at once").setMessage("Get a message when a couple sends its album selection, when somebody asks for a booking, and while photos are uploading.")
            .setPositiveButton("Turn on") { _, _ -> notify.launch(Manifest.permission.POST_NOTIFICATIONS) }.setNegativeButton("Not now", null).show()
    }

    // ---------------------------------------------------------------- saving to the phone
    private fun clean(s: String) = s.split("/").map { it.replace(Regex("[\\\\:*?\"<>|\\x00-\\x1F]"), "_").trim(' ', '.') }.filter { it != "" }.joinToString("/")
    private fun download(url: String, name: String, dir: String, many: Boolean = false) {
        if (!url.startsWith(site)) return
        try {
            getSystemService(DownloadManager::class.java).enqueue(DownloadManager.Request(Uri.parse(url)).addRequestHeader("Cookie", CookieManager.getInstance().getCookie(site).orEmpty()).setTitle(name)
                .setNotificationVisibility(if (many) DownloadManager.Request.VISIBILITY_VISIBLE else DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED).setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, clean("Studio Gallery/$dir/$name")))
        } catch (e: Exception) { runOnUiThread { say("This file could not be saved. Please try again.") } }
    }
    /** The QR code is made inside the page and comes as text */
    private fun picture(data: String) = thread {
        val ok = runCatching {
            val u = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, "QR code ${System.currentTimeMillis() / 1000}.png"); put(MediaStore.MediaColumns.MIME_TYPE, "image/png"); put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/Studio Gallery") })!!
            contentResolver.openOutputStream(u)!!.use { it.write(Base64.decode(data.substringAfter(","), Base64.DEFAULT)) }
        }.isSuccess
        runOnUiThread { say(if (ok) "Saved in your photos, album Studio Gallery." else "The picture could not be saved.") }
    }

    // ---------------------------------------------------------------- the page
    private fun mine(u: Uri) = u.toString().startsWith(site) && (u.path.orEmpty().trimStart('/').let { it == "app" || it == "app.html" || it.startsWith("api.php") })
    private fun outside(u: Uri) { try { startActivity(Intent(if (u.scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (_: ActivityNotFoundException) { say("No app on this phone can open this.") } }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        val splash = installSplashScreen(); splash.setKeepOnScreenCondition { !ready }
        enableEdgeToEdge(SystemBarStyle.dark(DEEP), SystemBarStyle.light(Color.WHITE, Color.WHITE))
        super.onCreate(b)
        Keep.channels(this)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.APPLICATION_ID.endsWith(".debug"))
        web = WebView(this); offline = noInternet()
        val top = View(this).apply { setBackgroundColor(DEEP) }; val bottom = View(this).apply { setBackgroundColor(Color.WHITE) }
        val page = FrameLayout(this).apply { addView(web, MATCH_PARENT, MATCH_PARENT); addView(offline, MATCH_PARENT, MATCH_PARENT) }
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(DEEP); addView(top, MATCH_PARENT, 0); addView(page, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f)); addView(bottom, MATCH_PARENT, 0) }
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, i ->
            val s = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); val k = i.getInsets(WindowInsetsCompat.Type.ime())
            top.layoutParams = top.layoutParams.apply { height = s.top }; bottom.layoutParams = bottom.layoutParams.apply { height = maxOf(s.bottom, k.bottom) }; v.setPadding(s.left, 0, s.right, 0); WindowInsetsCompat.CONSUMED
        }
        setContentView(root)

        web.setBackgroundColor(0xFFF9F2F4.toInt()); web.overScrollMode = View.OVER_SCROLL_NEVER; web.isVerticalScrollBarEnabled = false
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; mediaPlaybackRequiresUserGesture = false; allowFileAccess = false; userAgentString = "$userAgentString StudioGalleryApp/${BuildConfig.VERSION_NAME}" }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(), "StudioApp")
        web.setDownloadListener { url, _, disposition, type, _ -> if (url.startsWith("data:image/png")) picture(url) else { download(url, URLUtil.guessFileName(url, disposition, type), ""); say("Saving to your phone.") } }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url; if (mine(u)) return false
                val p = u.path.orEmpty().trim('/')
                // The home page and the price pages of the website are not part of the app
                if (u.toString().startsWith(site) && (p == "" || p == "index.php" || p == "pricing")) web.loadUrl(site + "app") else outside(u)
                return true
            }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) { failed = true; offline.visibility = View.VISIBLE; ready = true } }
            override fun onPageFinished(v: WebView, url: String) { ready = true; if (!failed) offline.visibility = View.GONE; CookieManager.getInstance().flush() }
            /** Android took the memory of the page away: start it again instead of closing the app */
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { Keep.set(this@MainActivity, 0, 0); recreate(); return true }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, c: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean { chosen?.onReceiveValue(null); chosen = c; try { choose(p) } catch (e: Exception) { say("This window could not be opened."); give(emptyList()) }; return true }
            override fun onJsConfirm(v: WebView, url: String, m: String, r: JsResult): Boolean { AlertDialog.Builder(this@MainActivity).setMessage(m).setPositiveButton("Yes") { _, _ -> r.confirm() }.setNegativeButton("Cancel") { _, _ -> r.cancel() }.setOnCancelListener { r.cancel() }.show(); return true }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // First close what lies on top of the page, then go one page back, then leave
                web.evaluateJavascript("(()=>{const c=document.querySelector('.menu'),d=[...document.querySelectorAll('dialog[open]')].pop(),l=document.querySelector('.lb');if(c){c.shut();return 1}if(d){d.close();return 1}if(l){l.querySelector('[data-a=x]').click();return 1}return /^#\\/(dashboard|login)?$/.test(location.hash)||!location.hash?2:0})()") {
                    if (it == "1") return@evaluateJavascript
                    if (it == "0" && web.canGoBack()) web.goBack() else moveTaskToBack(true)
                }
            }
        })
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(net)
        web.setNetworkAvailable(getSystemService(ConnectivityManager::class.java).activeNetwork != null)
        web.loadUrl(site + "app" + intent.getStringExtra("open").orEmpty())
        root.postDelayed({ ready = true }, 6000)
    }
    private val net = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(n: Network) { runOnUiThread { web.setNetworkAvailable(true); if (failed) again() } }
        override fun onLost(n: Network) { runOnUiThread { web.setNetworkAvailable(false) } }
    }
    private fun again() { failed = false; web.url?.takeIf { it.startsWith(site) }?.let { web.reload() } ?: web.loadUrl(site + "app") }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); i.getStringExtra("open")?.takeIf { it.startsWith("#/") }?.let { web.evaluateJavascript("location.hash=" + org.json.JSONObject.quote(it), null) } }
    override fun onStop() { super.onStop(); CookieManager.getInstance().flush() }   // the page is not paused: uploads go on
    override fun onDestroy() { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(net); Keep.set(this, 0, 0); web.destroy(); super.onDestroy() }

    private fun say(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()
    private fun noInternet(): View = LinearLayout(this).apply {
        val d = resources.displayMetrics.density; orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(0xFFF9F2F4.toInt()); setPadding((32 * d).toInt(), 0, (32 * d).toInt(), 0); visibility = View.GONE; isClickable = true
        addView(TextView(context).apply { text = "No internet"; textSize = 30f; setTextColor(WINE); typeface = android.graphics.Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER })
        addView(TextView(context).apply { text = "Please check your mobile data or Wi-Fi. Your galleries open again as soon as you are online."; textSize = 16f; setTextColor(0xFF655058.toInt()); gravity = Gravity.CENTER; setPadding(0, (10 * d).toInt(), 0, (22 * d).toInt()) })
        addView(Button(context).apply { text = "Try again"; isAllCaps = false; textSize = 16f; setTextColor(DEEP); background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = 99 * d; setColor(0xFFFFB21A.toInt()) }; setPadding((34 * d).toInt(), 0, (34 * d).toInt(), 0); stateListAnimator = null; setOnClickListener { again() } }, LinearLayout.LayoutParams(WRAP_CONTENT, (54 * d).toInt()))
    }
}
