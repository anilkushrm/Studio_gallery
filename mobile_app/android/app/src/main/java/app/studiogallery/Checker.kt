package app.studiogallery

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.webkit.CookieManager
import androidx.core.app.NotificationCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** Asks the website every 15 minutes or so for a new album selection or enquiry, and tells the studio. */
class Checker(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result = try {
        val cookie = CookieManager.getInstance().getCookie(BuildConfig.SITE).orEmpty()
        if (cookie != "") {
            val h = URL(BuildConfig.SITE + "api.php?r=dashboard").openConnection() as HttpURLConnection
            h.setRequestProperty("Cookie", cookie); h.setRequestProperty("User-Agent", "StudioGalleryApp/" + BuildConfig.VERSION_NAME); h.connectTimeout = 20000; h.readTimeout = 30000
            if (h.responseCode == 200) JSONObject(h.inputStream.bufferedReader().readText()).takeIf { it.optBoolean("ok") }?.let { news(it) }
            h.disconnect()
        }
        Result.success()
    } catch (e: Exception) { Result.success() }   // the next look comes in 15 minutes

    private fun news(j: JSONObject) {
        val c = applicationContext; val old = told(c); val now = marks(j, old); keep(c, now)
        if (old == null || old.optInt("user") != now.optInt("user") || (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != 0)) return
        fun show(id: Int, title: String, text: String, open: String) = c.getSystemService(NotificationManager::class.java).notify(id, Keep.base(c, "news").setContentTitle(title).setContentText(text).setStyle(NotificationCompat.BigTextStyle().bigText(text)).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(Keep.tap(c, open)).build())
        val g = j.getJSONArray("galleries")
        for (i in 0 until g.length()) g.getJSONObject(i).let { x ->
            val id = x.getInt("id"); val at = x.optLong("submitted_at"); val n = x.optInt("sel_count")
            if (at > 0 && at != old.optLong("g$id")) show(1000 + id, "Selection received", "${x.optString("client_name").ifBlank { x.optString("title") }} has chosen $n ${if (n == 1) "photo" else "photos"} for the album.", "#/g/$id")
        }
        j.optJSONObject("latest_enquiry")?.let { e -> if (e.optInt("id") > old.optInt("enq")) show(3, "New enquiry", listOf(e.optString("name"), e.optString("event"), e.optString("event_date")).filter { it.isNotBlank() && it != "null" }.joinToString(", "), "#/enquiries") }
    }

    companion object {
        private fun prefs(c: Context) = c.getSharedPreferences("app", Context.MODE_PRIVATE)
        private fun told(c: Context) = runCatching { JSONObject(prefs(c).getString("told", "")!!) }.getOrNull()
        private fun keep(c: Context, o: JSONObject) = prefs(c).edit().putString("told", o.toString()).apply()
        private fun marks(j: JSONObject, old: JSONObject?) = JSONObject().apply {
            put("user", j.getJSONObject("user").getInt("id")); put("enq", maxOf(j.optJSONObject("latest_enquiry")?.optInt("id") ?: 0, old?.optInt("enq") ?: 0))
            val g = j.getJSONArray("galleries"); for (i in 0 until g.length()) g.getJSONObject(i).let { put("g${it.getInt("id")}", it.optLong("submitted_at")) }
        }
        fun seen(c: Context, dashboard: String) { runCatching { val j = JSONObject(dashboard); keep(c, marks(j, told(c))) } }
        fun start(c: Context) { WorkManager.getInstance(c).enqueueUniquePeriodicWork("news", ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<Checker>(15, TimeUnit.MINUTES).setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()) }
    }
}
