package __PKG__;

import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.PrintWriter;
import java.io.StringWriter;

/* يمنع قفل التطبيق لو الـWebView وقع، ويسجّل سبب أي عطل ويعرضه عند الفتح التالي */
public class CrashGuard {
    static final String P = "app_crash_guard";
    static long lastReload = 0; static int reloads = 0;

    static String env(Context c) {
        String s = "Android " + Build.VERSION.RELEASE + " (SDK " + Build.VERSION.SDK_INT + ") " + Build.MANUFACTURER + " " + Build.MODEL;
        try { if (Build.VERSION.SDK_INT >= 26) { android.content.pm.PackageInfo pi = WebView.getCurrentWebViewPackage(); if (pi != null) s += "\nWebView " + pi.packageName + " " + pi.versionName; } } catch (Throwable e) { }
        try { StatFs f = new StatFs(Environment.getDataDirectory().getPath()); s += "\nالتخزين الفاضي: " + (f.getAvailableBytes() / 1048576) + " MB"; } catch (Throwable e) { }
        try { ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE); ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo(); am.getMemoryInfo(mi); s += "\nالرام الفاضية: " + (mi.availMem / 1048576) + " MB من " + (mi.totalMem / 1048576) + " MB" + (mi.lowMemory ? " (الجهاز في وضع ذاكرة منخفضة)" : ""); } catch (Throwable e) { }
        return s;
    }

    static void save(Context c, String what) {
        try { c.getSharedPreferences(P, Context.MODE_PRIVATE).edit().putString("last", what + "\n" + env(c)).commit(); } catch (Throwable e) { }
    }

    /* قبل super.onCreate */
    public static void install(final BridgeActivity a) {
        final Context c = a.getApplicationContext();
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            boolean main = t == android.os.Looper.getMainLooper().getThread();
            try {
                Throwable r = e;
                for (int k = 0; k < 12; k++) {
                    Throwable n = r instanceof java.lang.reflect.InvocationTargetException ? ((java.lang.reflect.InvocationTargetException) r).getTargetException() : r.getCause();
                    if (n == null || n == r) break; r = n;
                }
                StringBuilder sb = new StringBuilder("السبب الأصلي: " + r + "\n");
                StackTraceElement[] fr = r.getStackTrace();
                for (int k = 0; k < Math.min(8, fr.length); k++) sb.append("  at ").append(fr[k]).append("\n");
                sb.append("الخيط: ").append(t.getName());
                save(c, sb.toString());
            } catch (Throwable x) { }
            if (!main) return; /* عطل في خيط خلفي (بلجن) ما يقفلش التطبيق */
            if (old != null) old.uncaughtException(t, e);
        });
    }

    /* بعد super.onCreate */
    public static void attach(final BridgeActivity a) {
        try {
            a.getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail d) {
                    boolean crashed = false; int prio = -1;
                    try { if (Build.VERSION.SDK_INT >= 26) { crashed = d.didCrash(); prio = d.rendererPriorityAtExit(); } } catch (Throwable e) { }
                    save(a.getApplicationContext(), "الـWebView وقع (" + (crashed ? "انهيار" : "النظام قفله بسبب الذاكرة") + ", priority " + prio + ")");
                    long now = System.currentTimeMillis();
                    if (now - lastReload > 60000) reloads = 0;
                    lastReload = now; reloads++;
                    if (reloads <= 2) {
                        a.runOnUiThread(() -> { try { a.getBridge().getWebView().reload(); } catch (Throwable e) { } });
                    } else {
                        a.runOnUiThread(() -> showLast(a));
                    }
                    return true;
                }
            });
        } catch (Throwable e) { }
        a.getWindow().getDecorView().post(() -> showLast(a));
    }

    static void showLast(final BridgeActivity a) {
        try {
            final SharedPreferences sp = a.getSharedPreferences(P, Context.MODE_PRIVATE);
            String s = sp.getString("last", "");
            if (s.isEmpty()) return;
            sp.edit().remove("last").commit();
            new AlertDialog.Builder(a).setTitle("سبب آخر إغلاق").setMessage(s + "\n\nصوّر الشاشة دي وابعتها.").setPositiveButton("تمام", null).show();
        } catch (Throwable e) { }
    }
}
