package com.example.smartdrill

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.example.smartdrill.ui.Disaster
import com.google.firebase.firestore.FirebaseFirestore

class AlertForegroundService : Service() {

    private var lastActiveAlertId: String? = null

    override fun onCreate() {
        super.onCreate()
        startForegroundServiceNotification()
        startAlertListener()
    }

    private fun startForegroundServiceNotification() {
        val channelId = "smart_drill_watcher_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Emergency Watcher Service",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps Smart Drill active in the background to receive live emergency alerts"
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }

        val intent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val notification: Notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("🛡️ Smart Drill EOC Watcher Active")
            .setContentText("Monitoring live campus emergency broadcasts...")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()

        startForeground(1999, notification)
    }

    private fun startAlertListener() {
        val db = FirebaseFirestore.getInstance()
        db.collection("alerts")
            .whereEqualTo("active", true)
            .addSnapshotListener { snapshot, error ->
                if (error != null) return@addSnapshotListener
                if (snapshot != null && !snapshot.isEmpty) {
                    val activeDoc = snapshot.documents.firstOrNull { doc ->
                        val activeVal = doc.get("active")
                        activeVal == true || activeVal.toString().lowercase() == "true" || activeVal.toString() == "1"
                    }

                    if (activeDoc != null) {
                        val alertId = activeDoc.id
                        val typeStr = activeDoc.getString("type") ?: "earthquake"
                        val disaster = Disaster.entries.find { it.name.equals(typeStr, true) } ?: Disaster.EARTHQUAKE
                        val msg = activeDoc.getString("message") ?: "Emergency Alert Active"
                        val stepsList = activeDoc.get("steps") as? List<*>?
                        val customSteps = stepsList?.mapNotNull { it?.toString() }
                        val approvedBy = activeDoc.getString("approvedBy") ?: "Admin EOC"

                        if (lastActiveAlertId != alertId) {
                            lastActiveAlertId = alertId
                            EmergencyNotifier.showEmergencyAlert(
                                context = applicationContext,
                                disaster = disaster,
                                senderId = approvedBy,
                                locationInfo = msg,
                                deviceInfo = EmergencyNotifier.getDeviceInfo(),
                                customSteps = customSteps
                            )
                        }
                    } else {
                        lastActiveAlertId = null
                        EmergencyNotifier.cancelAlert(applicationContext)
                    }
                } else {
                    lastActiveAlertId = null
                    EmergencyNotifier.cancelAlert(applicationContext)
                }
            }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }
}
