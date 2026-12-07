package com.mohamed.khotatiplan;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

public class SpeakReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String snd = in.getStringExtra("snd") == null ? "" : in.getStringExtra("snd");
        c.getSharedPreferences(Speak.PREFS, Context.MODE_PRIVATE).edit().putLong("lastFire", System.currentTimeMillis()).apply();
        Intent s = new Intent(c, SpeakService.class);
        s.putExtra("id", in.getIntExtra("id", 0)); s.putExtra("text", in.getStringExtra("text")); s.putExtra("title", in.getStringExtra("title")); s.putExtra("snd", snd);
        try { ContextCompat.startForegroundService(c, s); }
        catch (Exception e) {
            c.getSharedPreferences(Speak.PREFS, Context.MODE_PRIVATE).edit().putString("lastErr", String.valueOf(e)).apply();
            try {
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                String raw = snd.startsWith("adhan") ? snd : "salawat"; int rid = c.getResources().getIdentifier(raw, "raw", c.getPackageName());
                String ch = "kh_fb_" + raw;
                if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(ch) == null) {
                    NotificationChannel nc = new NotificationChannel(ch, "تنبيه صوتي احتياطي", NotificationManager.IMPORTANCE_HIGH);
                    if (rid != 0) nc.setSound(Uri.parse("android.resource://" + c.getPackageName() + "/" + rid), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
                    nm.createNotificationChannel(nc);
                }
                String t = in.getStringExtra("title") == null ? "خطتي" : in.getStringExtra("title");
                nm.notify(9000 + in.getIntExtra("id", 0) % 1000, new NotificationCompat.Builder(c, ch).setSmallIcon(c.getApplicationInfo().icon).setContentTitle(t).setContentText(in.getStringExtra("text")).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).build());
            } catch (Exception e2) { }
        }
    }
}
