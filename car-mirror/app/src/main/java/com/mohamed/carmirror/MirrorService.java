package com.mohamed.carmirror;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/** خدمة أمامية لازمة عشان MediaProjection (ميرور الشاشة) يفضل شغال والتطبيق في الخلفية. */
public class MirrorService extends Service {
  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent i, int f, int id) {
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("mirror", "ميرور العربية", NotificationManager.IMPORTANCE_LOW));
    Notification n = new Notification.Builder(this, "mirror").setSmallIcon(android.R.drawable.ic_menu_view)
        .setContentTitle("ميرور العربية شغال").setContentText("شاشة الموبايل بتتعرض على أندرويد أوتو").build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION); else startForeground(1, n);
    if (i != null && i.hasExtra("data")) {
      MediaProjectionManager m = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
      MediaProjection p = m.getMediaProjection(i.getIntExtra("code", 0), (Intent) i.getParcelableExtra("data"));
      p.registerCallback(new MediaProjection.Callback() {
        @Override public void onStop() { new Handler(Looper.getMainLooper()).post(() -> { Engine.projection = null; if (Engine.mode == Engine.MIRROR) Engine.setWeb(null); }); stopSelf(); }
      }, new Handler(Looper.getMainLooper()));
      Engine.projection = p;
      new Handler(Looper.getMainLooper()).post(Engine::setMirror);
    }
    return START_NOT_STICKY;
  }
}
