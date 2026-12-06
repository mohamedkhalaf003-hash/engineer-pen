package com.mohamed.fbdown;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.os.Bundle;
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
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/* متصفح داخلي: سجّل دخولك في فيسبوك، شغّل الفيديو، ويظهر زر التحميل لما يلقط رابط الفيديو */
public class BrowserActivity extends Activity {
    WebView wv; Button dl; final Set<String> found = new LinkedHashSet<>();

    static String clean(String u) { return u.replaceAll("([?&])(bytestart|byteend)=[^&]*&?", "$1").replaceAll("[?&]$", ""); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.WHITE);
        LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL); top.setPadding(16, 40, 16, 12); top.setBackgroundColor(Color.parseColor("#0b8f78"));
        Button back = new Button(this); back.setText("✕ إغلاق"); back.setOnClickListener(v -> finish());
        TextView tv = new TextView(this); tv.setText("  شغّل الفيديو وسيظهر زر التحميل"); tv.setTextColor(Color.WHITE); tv.setTextSize(15);
        top.addView(back); top.addView(tv); root.addView(top);
        wv = new WebView(this); root.addView(wv, new LinearLayout.LayoutParams(-1, 0, 1f));
        dl = new Button(this); dl.setText("⬇ تحميل الفيديو"); dl.setTextSize(18); dl.setVisibility(View.GONE); dl.setBackgroundColor(Color.parseColor("#0b8f78")); dl.setTextColor(Color.WHITE); dl.setOnClickListener(v -> pick()); root.addView(dl, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        WebSettings s = wv.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setUserAgentString(FbPlugin.UA); s.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);
        wv.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.contains("fbcdn") && (u.contains(".mp4") || u.contains("/v/t"))) { String c = clean(u); if (c.contains(".mp4")) synchronized (found) { if (found.add(c)) runOnUiThread(() -> { dl.setVisibility(View.VISIBLE); dl.setText("⬇ تحميل الفيديو (" + found.size() + ")"); }); } }
                return null;
            }
        });
        wv.loadUrl(getIntent().getStringExtra("url"));
    }

    void pick() {
        final List<String> all = new ArrayList<>(found);
        new Thread(() -> {
            final String[] labels = new String[all.size()];
            for (int i = 0; i < all.size(); i++) {
                long len = -1; try { HttpURLConnection h = (HttpURLConnection) new URL(all.get(i)).openConnection(); h.setRequestMethod("HEAD"); h.setRequestProperty("User-Agent", FbPlugin.UA); len = h.getContentLengthLong(); h.disconnect(); } catch (Exception e) { }
                labels[i] = "ملف " + (i + 1) + (len > 0 ? " — " + (len / 1048576) + " MB" : "");
            }
            runOnUiThread(() -> new AlertDialog.Builder(this).setTitle("اختر الملف (الأكبر عادةً هو الفيديو)").setItems(labels, (d, w) -> {
                try { FbPlugin.enqueue(this, all.get(w), "fb_video"); Toast.makeText(this, "بدأ التحميل — تابعه من الإشعارات، والملف في Movies/FBVideos", Toast.LENGTH_LONG).show(); } catch (Exception e) { Toast.makeText(this, "تعذر التحميل", Toast.LENGTH_LONG).show(); }
            }).show());
        }).start();
    }

    @Override public void onBackPressed() { if (wv.canGoBack()) wv.goBack(); else finish(); }
}
