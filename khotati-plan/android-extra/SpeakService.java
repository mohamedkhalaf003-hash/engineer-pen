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
import android.media.MediaPlayer;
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
    boolean done = false; int nid; String text = "", title = "";

    @Override public IBinder onBind(Intent i) { return null; }

    Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel c = new NotificationChannel(CH, "تنبيهات صوتية", NotificationManager.IMPORTANCE_LOW);
            c.setSound(null, null); c.enableVibration(false); nm.createNotificationChannel(c);
        }
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CH).setSmallIcon(getApplicationInfo().icon).setContentTitle(title.isEmpty() ? "خطتي" : title).setContentText(text)
            .setContentIntent(pi).setOnlyAlertOnce(true).setAutoCancel(true).setCategory(NotificationCompat.CATEGORY_REMINDER).build();
    }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        nid = 8000 + (in == null ? 0 : in.getIntExtra("id", 0) % 1000);
        text = in == null || in.getStringExtra("text") == null ? "" : in.getStringExtra("text");
        title = in == null || in.getStringExtra("title") == null ? "" : in.getStringExtra("title");
        try {
            if (Build.VERSION.SDK_INT >= 29) ServiceCompat.startForeground(this, nid, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(nid, note());
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        try { PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE); wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kh:speak"); wl.acquire(30000); } catch (Exception e) { }
        h.postDelayed(() -> finish(), 25000);
        try {
            tts = new TextToSpeech(getApplicationContext(), st -> {
                if (st != TextToSpeech.SUCCESS) { fallback(); return; }
                int r = tts.setLanguage(new Locale("ar", "SA"));
                if (r < TextToSpeech.LANG_AVAILABLE) r = tts.setLanguage(new Locale("ar"));
                if (r < TextToSpeech.LANG_AVAILABLE) { fallback(); return; }
                try { tts.setSpeechRate(0.85f); tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()); } catch (Exception e) { }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    public void onStart(String u) { }
                    public void onDone(String u) { h.post(() -> finish()); }
                    public void onError(String u) { h.post(() -> fallback()); }
                });
                Bundle p = new Bundle(); p.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_ALARM);
                if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, "kh") != TextToSpeech.SUCCESS) fallback();
            });
        } catch (Exception e) { fallback(); }
        return START_NOT_STICKY;
    }

    void fallback() {
        if (done) return;
        try {
            mp = MediaPlayer.create(this, getResources().getIdentifier("salat", "raw", getPackageName()));
            if (mp == null) { finish(); return; }
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            mp.setOnCompletionListener(m -> finish()); mp.start();
        } catch (Exception e) { finish(); }
    }

    void finish() {
        if (done) return; done = true;
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception e) { }
        try { if (mp != null) { mp.release(); } } catch (Exception e) { }
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception e) { }
        try { ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(nid + 5000, note()); } catch (Exception e) { }
        stopForeground(true); stopSelf();
    }

    @Override public void onDestroy() { done = true; try { if (tts != null) tts.shutdown(); } catch (Exception e) { } super.onDestroy(); }
}
