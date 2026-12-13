package com.mohamed.carmirror;

import android.app.Presentation;
import android.content.Context;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.projection.MediaProjection;
import android.os.SystemClock;
import android.view.Display;
import android.view.MotionEvent;
import android.view.Surface;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** يتحكم في اللي بيتعرض على سطح شاشة العربية: موقع (WebView) أو ميرور لشاشة الموبايل. كله على الـmain thread. */
final class Engine {
  static final int WEB = 0, MIRROR = 1;
  static final String YT = "https://www.youtube.com";
  static Context app;
  static int mode = WEB;
  static String url = YT;
  static Surface surface; static int w, h, dpi;
  static MediaProjection projection;
  static String status = "مفيش اتصال بالعربية";
  private static VirtualDisplay vd; private static WebPresentation pres;

  static void apply() {
    release();
    if (surface == null || !surface.isValid() || app == null) { status = "مفيش اتصال بالعربية"; return; }
    try {
      if (mode == MIRROR && projection != null) {
        vd = projection.createVirtualDisplay("carmirror", w, h, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, surface, null, null);
        status = "ميرور شاشة الموبايل شغال";
      } else {
        if (mode == MIRROR) mode = WEB;
        DisplayManager dm = (DisplayManager) app.getSystemService(Context.DISPLAY_SERVICE);
        vd = dm.createVirtualDisplay("carweb", w, h, dpi, surface,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY | DisplayManager.VIRTUAL_DISPLAY_FLAG_PRESENTATION);
        pres = new WebPresentation(app, vd.getDisplay());
        pres.show();
        status = "الموقع شغال على العربية";
      }
    } catch (Throwable t) { status = "خطأ: " + t.getMessage(); release(); }
  }

  static void release() {
    try { if (pres != null) pres.dismiss(); } catch (Throwable ignored) { }
    pres = null;
    try { if (vd != null) vd.release(); } catch (Throwable ignored) { }
    vd = null;
  }

  static void setWeb(String u) { mode = WEB; if (u != null && !u.isEmpty()) url = u.startsWith("http") ? u : "https://" + u; apply(); }
  static void setMirror() { if (projection != null) { mode = MIRROR; apply(); } }
  static void back() { if (pres != null && pres.wv != null && pres.wv.canGoBack()) pres.wv.goBack(); }
  static void reload() { if (pres != null && pres.wv != null) pres.wv.reload(); }
  static void scroll(float dx, float dy) { if (pres != null && pres.wv != null) pres.wv.scrollBy((int) dx, (int) dy); }
  static void click(float x, float y) {
    if (pres == null || pres.wv == null) return;
    final WebView v = pres.wv; long t = SystemClock.uptimeMillis();
    MotionEvent d = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0);
    MotionEvent u = MotionEvent.obtain(t, t + 60, MotionEvent.ACTION_UP, x, y, 0);
    v.dispatchTouchEvent(d); v.dispatchTouchEvent(u); d.recycle(); u.recycle();
  }

  static final class WebPresentation extends Presentation {
    WebView wv;
    WebPresentation(Context c, Display d) { super(c, d); }
    @Override protected void onCreate(android.os.Bundle b) {
      super.onCreate(b);
      wv = new WebView(getContext());
      WebSettings s = wv.getSettings();
      s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
      s.setUserAgentString("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
      CookieManager.getInstance().setAcceptCookie(true);
      wv.setWebViewClient(new WebViewClient());
      setContentView(wv);
      wv.loadUrl(url);
    }
  }
}
