package com.example.smartdrill

import android.content.Context
import android.location.Location
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.example.smartdrill.ui.Disaster

object EmergencyNotifier {
    private const val CHANNEL_ID = "smart_drill_emergency_channel"

    private var mediaPlayer: MediaPlayer? = null
    private var activeVibrator: Vibrator? = null

    // Campus center coordinates (DNSC reference point)
    private const val CAMPUS_LAT = 7.313721
    private const val CAMPUS_LNG = 125.670175
    private const val MAX_CAMPUS_RADIUS_METERS = 1000.0 // 1 km radius geofence

    fun isInsideCampus(context: Context): Boolean {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val bestLocation = getBestLocation(lm) ?: return false
        val results = FloatArray(1)
        Location.distanceBetween(
            bestLocation.latitude, bestLocation.longitude,
            CAMPUS_LAT, CAMPUS_LNG, results
        )
        return results[0] <= MAX_CAMPUS_RADIUS_METERS
    }

    // Precise and robust GPS location fix
    fun getBestLocation(locationManager: LocationManager): Location? {
        try {
            val gpsLoc = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER)
            if (gpsLoc != null && (System.currentTimeMillis() - gpsLoc.time) < 60000) {
                return gpsLoc
            }
        } catch (_: SecurityException) {
        } catch (_: Exception) {
        }

        val providers = (locationManager.getProviders(true) ?: return null)
        var best: Location? = null
        for (provider in providers) {
            val l = try {
                locationManager.getLastKnownLocation(provider)
            } catch (_: SecurityException) {
                null
            } ?: continue
            if (best == null || l.accuracy < best.accuracy) {
                best = l
            }
        }
        return best
    }

    fun getLocationInfo(context: Context): String {
        val bestLocation = getBestLocation(context.getSystemService(Context.LOCATION_SERVICE) as LocationManager)
            ?: return "GPS location unavailable"
        return "📍 ${"%.6f".format(bestLocation.latitude)}, ${"%.6f".format(bestLocation.longitude)} (Accuracy: ${bestLocation.accuracy.toInt()}m)"
    }

    fun getSenderId(context: Context): String {
        val prefs = context.getSharedPreferences("sos_prefs", Context.MODE_PRIVATE)
        var id = prefs.getString("sender_id", null)
        if (id == null) {
            val randomNum = (1000..9999).random()
            id = "Sender-#$randomNum"
            prefs.edit().putString("sender_id", id).apply()
        }
        return id
    }

    fun getDeviceInfo(): String {
        val brand = Build.MANUFACTURER.replaceFirstChar { it.uppercase() }
        val model = Build.MODEL
        val version = Build.VERSION.RELEASE
        return "$brand $model (Android $version)"
    }

    // Resolves custom alarm sound from res/raw/ automatically (supporting "Amber alert sound Effect", "alarm_sound", or any raw file)
    private fun getAlarmUri(context: Context): Uri {
        val names = listOf("amber_alert_sound_effect", "alarm_sound", "amber alert sound effect")
        for (name in names) {
            val resId = context.resources.getIdentifier(name, "raw", context.packageName)
            if (resId != 0) {
                return Uri.parse("android.resource://${context.packageName}/$resId")
            }
        }

        // Reflection fallback: picks up any file placed in res/raw/ automatically
        try {
            val rawClass = Class.forName("${context.packageName}.R\$raw")
            for (field in rawClass.fields) {
                val resId = field.getInt(null)
                if (resId != 0) {
                    return Uri.parse("android.resource://${context.packageName}/$resId")
                }
            }
        } catch (_: Exception) {}

        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
    }

    // Max volume alarm audio and non-stop continuous looping vibration until admin ends the alert
    fun playIntenseAlarm(context: Context) {
        try {
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            audioManager.setStreamVolume(AudioManager.STREAM_ALARM, maxVolume, 0)

            stopAlarmAudio()

            // Play continuous looping emergency alarm sound (custom MP3 from res/raw/ or system alarm)
            val alarmUri = getAlarmUri(context)

            val audioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()

            mediaPlayer = MediaPlayer().apply {
                setDataSource(context, alarmUri)
                setAudioAttributes(audioAttributes)
                isLooping = true // CONTINUOUS LOOP UNTIL ADMIN ENDS ALERT
                prepare()
                start()
            }

            // Continuous repeating heavy vibration
            val pattern = longArrayOf(0, 1000, 200, 1000, 200, 1000)
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vibratorManager.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            activeVibrator = vibrator

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0)) // repeat = 0 loops continuously
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(pattern, 0)
            }
        } catch (_: Exception) {
            // Fallback tone generator
            try {
                val toneGen = ToneGenerator(AudioManager.STREAM_ALARM, 100)
                toneGen.startTone(ToneGenerator.TONE_CDMA_EMERGENCY_RINGBACK, 5000)
            } catch (_: Exception) {}
        }
    }

    fun stopAlarmAudio() {
        try {
            mediaPlayer?.let {
                if (it.isPlaying) {
                    it.stop()
                }
                it.release()
            }
            mediaPlayer = null
        } catch (_: Exception) {
        }
        try {
            activeVibrator?.cancel()
            activeVibrator = null
        } catch (_: Exception) {
        }
    }

    fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val name = "Emergency Alerts"
            val descriptionText = "Critical emergency drill and disaster alerts"
            val importance = NotificationManager.IMPORTANCE_HIGH
            val soundUri = getAlarmUri(context)
            val channel = NotificationChannel(CHANNEL_ID, name, importance).apply {
                description = descriptionText
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 1000, 200, 1000, 200, 1000)
                setSound(soundUri, null)
            }
            val notificationManager: NotificationManager =
                context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }
    }

    fun showEmergencyAlert(
        context: Context,
        disaster: Disaster,
        senderId: String,
        locationInfo: String,
        deviceInfo: String,
        customSteps: List<String>? = null
    ) {
        createChannel(context)
        playIntenseAlarm(context)

        val stepsToUse = if (!customSteps.isNullOrEmpty()) customSteps else disaster.steps
        val soundUri = getAlarmUri(context)

        // Intent that automatically opens the app on screen when alert arrives
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            putExtra("TRIGGERED_BY_ALARM", true)
        }
        val pendingIntent: PendingIntent = PendingIntent.getActivity(
            context, 0, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("🚨 CRITICAL ALERT: ${disaster.alertTitle}")
            .setContentText("Approved By: $senderId | 📱 $deviceInfo")
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .bigText("🚨 CRITICAL DISASTER ALERT: ${disaster.alertTitle}\n👤 Approved By: $senderId\n📱 Device: $deviceInfo\n📍 Location: $locationInfo\n\nSafety Steps:\n" + stepsToUse.joinToString("\n") { "• $it" })
            )
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(pendingIntent, true) // AUTOMATICALLY OPENS APP ON SCREEN
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setVibrate(longArrayOf(0, 1000, 200, 1000, 200, 1000))
            .setSound(soundUri)

        try {
            with(NotificationManagerCompat.from(context)) {
                notify(1001, builder.build())
            }
        } catch (_: SecurityException) {
        }
    }

    fun cancelAlert(context: Context) {
        stopAlarmAudio()
        val notificationManager = NotificationManagerCompat.from(context)
        try {
            notificationManager.cancel(1001)
        } catch (_: SecurityException) {
        }
    }
}
