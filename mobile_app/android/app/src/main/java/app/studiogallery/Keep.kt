package app.studiogallery

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat

/** Keeps the app awake while the page sends photos, with a progress notification, also when another app is open or the screen is off. */
object Keep {
    const val ID = 1
    @Volatile var done = 0; private set
    @Volatile var total = 0; private set
    val on get() = total > 0 && done < total
    var stop: (() -> Unit)? = null
    private var at = 0L

    fun channels(c: Context) = c.getSystemService(NotificationManager::class.java).createNotificationChannels(listOf(
        NotificationChannel("move", "Upload progress", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) },
        NotificationChannel("news", "Selections, enquiries and finished uploads", NotificationManager.IMPORTANCE_HIGH)))

    fun set(c: Context, d: Int, t: Int) {
        val was = on; val change = d != done || t != total; done = d; total = t
        val nm = c.getSystemService(NotificationManager::class.java)
        if (on && !was) start(c.applicationContext)
        else if (on && change && System.currentTimeMillis() - at > 700) { at = System.currentTimeMillis(); if (stop != null) nm.notify(ID, note(c)) }
        else if (!on && was) {
            stop?.invoke(); stop = null; if (Build.VERSION.SDK_INT >= 34) c.getSystemService(JobScheduler::class.java).cancel(ID)
            nm.cancel(ID); if (t > 0) nm.notify(2, base(c, "news").setContentTitle("Upload finished").setContentText("$t ${if (t == 1) "file" else "files"} sent.").setAutoCancel(true).setTimeoutAfter(3600_000).setSilent(true).build())
        }
    }
    private fun start(c: Context) {
        if (Build.VERSION.SDK_INT >= 34) c.getSystemService(JobScheduler::class.java).schedule(JobInfo.Builder(ID, ComponentName(c, KeepJob::class.java)).setUserInitiated(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setEstimatedNetworkBytes(0, 200_000_000).build())
        else runCatching { c.startForegroundService(Intent(c, KeepService::class.java)) }
    }
    fun tap(c: Context, open: String): PendingIntent = PendingIntent.getActivity(c, open.hashCode(), Intent(c, MainActivity::class.java).putExtra("open", open).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    fun base(c: Context, channel: String) = NotificationCompat.Builder(c, channel).setSmallIcon(R.drawable.ic_note).setColor(WINE).setContentIntent(tap(c, ""))
    fun note(c: Context): Notification = base(c, "move").setContentTitle("Uploading ${done + 1} of $total").setContentText("You can use other apps. Please do not swipe this app away.").setProgress(maxOf(total, 1), done, false)
        .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE).build()
}

/** Android 14 and newer: a data transfer the user started */
@RequiresApi(34)
class KeepJob : JobService() {
    override fun onStartJob(p: JobParameters): Boolean {
        setNotification(p, Keep.ID, Keep.note(this), JOB_END_NOTIFICATION_POLICY_REMOVE)
        if (!Keep.on) return false
        Keep.stop = { jobFinished(p, false) }; return true
    }
    override fun onStopJob(p: JobParameters): Boolean { Keep.stop = null; return Keep.on }   // no internet: Android starts it again when it is back
}

/** Android 10 to 13 */
class KeepService : Service() {
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (runCatching { startForeground(Keep.ID, Keep.note(this)) }.isFailure || !Keep.on) stopSelf() else Keep.stop = { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() }
        return START_NOT_STICKY
    }
}
