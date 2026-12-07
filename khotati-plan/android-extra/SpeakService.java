package com.mohamed.khotatiplan;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.MediaPlayer;
import android.speech.tts.Voice;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.util.Locale;

/* ينطق النص بصوت عربي (محرك النطق في الجهاز) ثم يقفل. لو مفيش صوت عربي يشغّل النغمة. */
public class SpeakService extends Service {
    static final String CH = "kh_speak_v1";
    TextToSpeech tts; MediaPlayer mp; PowerManager.WakeLock wl; Handler h = new Handler(Looper.getMainLooper());
    SensorManager sm; SensorEventListener shk; long lastSpike; boolean faceUp; long faceDown = 0; boolean done = false; int nid; String text = "", title = "", snd = "";

    @Override public IBinder onBind(Intent i) { return null; }

    Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel c = new NotificationChannel(CH, "تنبيهات صوتية", NotificationManager.IMPORTANCE_LOW);
            c.setSound(null, null); c.enableVibration(false); nm.createNotificationChannel(c);
        }
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CH).setSmallIcon(getApplicationInfo().icon).setContentTitle(title.isEmpty() ? "خطتي" : title).setContentText(text)
            .setContentIntent(pi).setOnlyAlertOnce(true).setAutoCancel(true).setCategory(NotificationCompat.CATEGORY_REMINDER)
            .addAction(0, "إيقاف الصوت", PendingIntent.getService(this, 7, new Intent(this, SpeakService.class).setAction("STOP"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
    }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        if (in != null && "STOP".equals(in.getAction())) { finish(); return START_NOT_STICKY; }
        nid = 8000 + (in == null ? 0 : in.getIntExtra("id", 0) % 1000);
        text = in == null || in.getStringExtra("text") == null ? "" : in.getStringExtra("text");
        title = in == null || in.getStringExtra("title") == null ? "" : in.getStringExtra("title");
        snd = in == null || in.getStringExtra("snd") == null ? "" : in.getStringExtra("snd");
        boolean adhan = snd.startsWith("adhan"), tsb = snd.equals("tsb"); long lim = adhan ? 260000 : (tsb ? 90000 : 45000);
        try {
            if (Build.VERSION.SDK_INT >= 29) ServiceCompat.startForeground(this, nid, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(nid, note());
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        try { PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE); wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kh:speak"); wl.acquire(lim + 5000); } catch (Exception e) { }
        h.postDelayed(() -> finish(), lim);
        startShake();
        if (!snd.isEmpty() && !adhan && !tsb) { playRaw(snd, () -> finish()); return START_NOT_STICKY; }
        Runnable afterSpeech = adhan ? () -> playRaw(snd, () -> finish()) : (tsb ? () -> playRaw("salawat", () -> finish()) : null);
        try {
            tts = new TextToSpeech(getApplicationContext(), st -> {
                if (st != TextToSpeech.SUCCESS) { fallback(afterSpeech); return; }
                int r = tts.setLanguage(new Locale("ar", "SA"));
                if (r < TextToSpeech.LANG_AVAILABLE) r = tts.setLanguage(new Locale("ar"));
                if (r < TextToSpeech.LANG_AVAILABLE) { fallback(afterSpeech); return; }
                try { maleVoice(); tts.setPitch(0.78f); tts.setSpeechRate(0.85f); tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()); } catch (Exception e) { }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    public void onStart(String u) { }
                    public void onDone(String u) { h.post(() -> { if (afterSpeech != null) afterSpeech.run(); else finish(); }); }
                    public void onError(String u) { h.post(() -> fallback(afterSpeech)); }
                });
                Bundle p = new Bundle(); p.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_ALARM);
                if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, "kh") != TextToSpeech.SUCCESS) fallback(afterSpeech);
            });
        } catch (Exception e) { fallback(afterSpeech); }
        return START_NOT_STICKY;
    }

    /* يفضّل صوت عربي رجالي لو متاح في الجهاز */
    void maleVoice() {
        try {
            Voice best = null;
            for (Voice v : tts.getVoices()) {
                if (!"ar".equals(v.getLocale().getLanguage())) continue;
                String n = v.getName().toLowerCase(Locale.ROOT);
                if (n.contains("female")) continue;
                boolean male = n.contains("-ard") || n.contains("-are") || n.contains("-arb") || n.contains("male");
                if (male && (best == null || (!v.isNetworkConnectionRequired() && best.isNetworkConnectionRequired()))) best = v;
            }
            if (best != null) tts.setVoice(best);
        } catch (Exception e) { }
    }

    /* هزّ التليفون بقوة يوقف التنبيه والأذان */
    void startShake() {
        try {
            if (!getSharedPreferences(Speak.PREFS, Context.MODE_PRIVATE).getBoolean("shake", true)) return;
            sm = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
            Sensor a = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER); if (a == null) return;
            shk = new SensorEventListener() {
                public void onAccuracyChanged(Sensor s, int x) { }
                public void onSensorChanged(SensorEvent e) {
                    float x = e.values[0], y = e.values[1], z = e.values[2];
                    long t = System.currentTimeMillis();
                    double g = Math.sqrt(x * x + y * y + z * z) - 9.81;
                    /* هزّة قوية: اندفاعتان خلال 1.5 ثانية */
                    if (Math.abs(g) > 5.5) { if (t - lastSpike > 80 && t - lastSpike < 1500) { h.post(() -> finish()); return; } lastSpike = t; }
                    /* قلب الشاشة لتحت لمدة 0.3 ثانية (بعد ما كانت لفوق أو جنب) */
                    if (z > 2) faceUp = true;
                    if (z < -7) { if (faceDown == 0) faceDown = t; else if (faceUp && t - faceDown > 300) { h.post(() -> finish()); } }
                    else faceDown = 0;
                }
            };
            sm.registerListener(shk, a, SensorManager.SENSOR_DELAY_GAME);
        } catch (Exception e) { }
    }

    void fallback(Runnable after) {
        if (done) return;
        if (after != null) { after.run(); return; }
        playRaw("salat", () -> finish());
    }

    void playRaw(String name, Runnable after) {
        if (done) return;
        try {
            int rid = getResources().getIdentifier(name, "raw", getPackageName());
            AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
            mp = rid == 0 ? null : MediaPlayer.create(this, rid, aa, AudioManager.AUDIO_SESSION_ID_GENERATE);
            if (mp == null) { after.run(); return; }
            mp.setOnCompletionListener(m -> after.run()); mp.start();
        } catch (Exception e) { after.run(); }
    }

    void finish() {
        if (done) return; done = true;
        try { if (sm != null && shk != null) sm.unregisterListener(shk); } catch (Exception e) { }
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception e) { }
        try { if (mp != null) { mp.release(); } } catch (Exception e) { }
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception e) { }
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(nid + 5000, note()); } catch (Exception e) { }
        stopForeground(true); stopSelf();
    }

    @Override public void onDestroy() { done = true; try { if (tts != null) tts.shutdown(); } catch (Exception e) { } super.onDestroy(); }
}
