package com.mohamed.fbdown;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.graphics.Color;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.ByteBuffer;
import java.util.LinkedHashSet;
import java.util.Set;

/* متصفح داخلي: سجّل دخولك، شغّل الفيديو (أو افتح بالرابط)، ويلتقط الفيديو والصوت ويدمجهم ويحفظهم في المعرض */
public class BrowserActivity extends Activity {
    WebView wv; Button dl; TextView info; final Set<String> vid = new LinkedHashSet<>(), aud = new LinkedHashSet<>(), mix = new LinkedHashSet<>();
    final Handler hh = new Handler(); boolean busy = false;

    static String clean(String u) { return u.replaceAll("([?&])(bytestart|byteend)=[^&]*&?", "$1").replaceAll("[?&]$", ""); }

    /* نوع المسار من باراميتر efg (مشفّر base64) */
    static String kind(String u) {
        try {
            int i = u.indexOf("efg="); if (i < 0) return "mix";
            String v = u.substring(i + 4); int e = v.indexOf('&'); if (e > 0) v = v.substring(0, e);
            v = URLDecoder.decode(v, "UTF-8"); String j = new String(Base64.decode(v, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP)).toLowerCase();
            if (j.contains("audio")) return "aud"; if (j.contains("video") || j.contains("dash")) return "vid";
        } catch (Exception e) { }
        return "mix";
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.WHITE);
        LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL); top.setPadding(16, 40, 16, 12); top.setBackgroundColor(Color.parseColor("#0b8f78"));
        Button back = new Button(this); back.setText("✕ إغلاق"); back.setOnClickListener(v -> finish());
        info = new TextView(this); info.setText("  شغّل الفيديو وانتظر زر التحميل"); info.setTextColor(Color.WHITE); info.setTextSize(14);
        top.addView(back); top.addView(info); root.addView(top);
        wv = new WebView(this); root.addView(wv, new LinearLayout.LayoutParams(-1, 0, 1f));
        dl = new Button(this); dl.setText("⬇ تحميل الفيديو"); dl.setTextSize(18); dl.setVisibility(View.GONE); dl.setBackgroundColor(Color.parseColor("#0b8f78")); dl.setTextColor(Color.WHITE); dl.setOnClickListener(v -> go()); root.addView(dl, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        WebSettings s = wv.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setUserAgentString(FbPlugin.UA); s.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);
        wv.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.contains("fbcdn") && u.contains(".mp4")) {
                    String c = clean(u), k = kind(u);
                    synchronized (vid) { boolean n = (k.equals("aud") ? aud : k.equals("vid") ? vid : mix).add(c); if (n) runOnUiThread(() -> upd()); }
                }
                return null;
            }
            @Override public void onPageFinished(WebView v, String url) {
                String js = "(function(){var x=document.querySelector('video');if(x){x.muted=false;x.play&&x.play();}})()";
                for (int d : new int[]{1500, 4000, 8000}) hh.postDelayed(() -> v.evaluateJavascript(js, null), d);
            }
        });
        wv.loadUrl(getIntent().getStringExtra("url"));
    }

    void upd() {
        info.setText("  التقاط: فيديو " + vid.size() + " • صوت " + aud.size() + " • كامل " + mix.size());
        if (!vid.isEmpty() || !mix.isEmpty()) { dl.setVisibility(View.VISIBLE); dl.setText(aud.isEmpty() ? "⬇ تحميل الفيديو" : "⬇ تحميل الفيديو بالصوت"); }
    }

    static long len(String u) { try { HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection(); h.setRequestMethod("HEAD"); h.setRequestProperty("User-Agent", FbPlugin.UA); long n = h.getContentLengthLong(); h.disconnect(); return n; } catch (Exception e) { return -1; } }
    static String biggest(Set<String> s) { String best = null; long bl = -2; for (String u : s) { long l = len(u); if (l > bl) { bl = l; best = u; } } return best; }

    static void save(String u, File f) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection(); h.setRequestProperty("User-Agent", FbPlugin.UA); h.setConnectTimeout(20000); h.setReadTimeout(30000);
        try (InputStream in = h.getInputStream(); OutputStream o = new FileOutputStream(f)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); }
    }

    static void copyTrack(MediaExtractor ex, MediaMuxer m, int t) {
        ByteBuffer buf = ByteBuffer.allocate(2 * 1024 * 1024); MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo(); int n;
        while ((n = ex.readSampleData(buf, 0)) >= 0) { bi.set(0, n, ex.getSampleTime(), (ex.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0); m.writeSampleData(t, buf, bi); ex.advance(); }
    }
    static int track(MediaExtractor ex, String pre) { for (int i = 0; i < ex.getTrackCount(); i++) { String m = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME); if (m != null && m.startsWith(pre)) return i; } return -1; }

    void toast(String m) { runOnUiThread(() -> Toast.makeText(this, m, Toast.LENGTH_LONG).show()); }

    void go() {
        if (busy) return; busy = true; dl.setEnabled(false); dl.setText("⏳ جارٍ التحميل…");
        new Thread(() -> {
            try {
                String v = vid.isEmpty() ? null : biggest(vid), a = aud.isEmpty() ? null : biggest(aud);
                File out = new File(getCacheDir(), "o.mp4"), fv = new File(getCacheDir(), "v.mp4"), fa = new File(getCacheDir(), "a.mp4");
                if (v != null && a != null) {
                    save(v, fv); save(a, fa);
                    MediaExtractor ve = new MediaExtractor(), ae = new MediaExtractor(); ve.setDataSource(fv.getPath()); ae.setDataSource(fa.getPath());
                    int vi = track(ve, "video/"), ai = track(ae, "audio/"); if (vi < 0 || ai < 0) throw new Exception("مسار ناقص");
                    ve.selectTrack(vi); ae.selectTrack(ai);
                    MediaMuxer m = new MediaMuxer(out.getPath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                    int vt = m.addTrack(ve.getTrackFormat(vi)), at = m.addTrack(ae.getTrackFormat(ai)); m.start(); copyTrack(ve, m, vt); copyTrack(ae, m, at); m.stop(); m.release(); ve.release(); ae.release();
                } else { String u = v != null ? v : biggest(mix); save(u, out); }
                ContentValues cv = new ContentValues(); cv.put(MediaStore.Video.Media.DISPLAY_NAME, "fb_" + System.currentTimeMillis() + ".mp4"); cv.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
                if (android.os.Build.VERSION.SDK_INT >= 29) cv.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/FBVideos");
                ContentResolver cr = getContentResolver(); Uri uri = cr.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, cv);
                try (InputStream in = new java.io.FileInputStream(out); OutputStream o = cr.openOutputStream(uri)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); }
                out.delete(); fv.delete(); fa.delete();
                toast("✅ تم الحفظ في المعرض (Movies/FBVideos)");
            } catch (Exception e) { toast("تعذر التحميل: " + e.getMessage()); }
            runOnUiThread(() -> { busy = false; dl.setEnabled(true); upd(); });
        }).start();
    }

    @Override public void onBackPressed() { if (wv.canGoBack()) wv.goBack(); else finish(); }
}
