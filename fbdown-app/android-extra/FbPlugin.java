package com.mohamed.fbdown;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.webkit.CookieManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONTokener;

@CapacitorPlugin(name = "Fb")
public class FbPlugin extends Plugin {
    static final String UA = "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
    String pending;

    static String textOf(Intent i) {
        if (i == null) return null;
        if (Intent.ACTION_SEND.equals(i.getAction())) return i.getStringExtra(Intent.EXTRA_TEXT);
        if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null) return i.getData().toString();
        return null;
    }

    @Override public void load() { pending = textOf(getActivity().getIntent()); }

    @Override protected void handleOnNewIntent(Intent i) {
        super.handleOnNewIntent(i);
        String t = textOf(i);
        if (t != null) { JSObject o = new JSObject(); o.put("text", t); notifyListeners("shared", o); }
    }

    @PluginMethod public void shared(PluginCall c) {
        JSObject o = new JSObject(); o.put("text", pending == null ? "" : pending); pending = null; c.resolve(o);
    }

    @PluginMethod public void browser(PluginCall c) {
        Intent i = new Intent(getContext(), BrowserActivity.class);
        i.putExtra("url", c.getString("url", "https://m.facebook.com/"));
        getActivity().startActivity(i); c.resolve();
    }

    static String unescape(String s) {
        try { return String.valueOf(new JSONTokener("\"" + s + "\"").nextValue()); } catch (Exception e) { return s.replace("\\/", "/").replace("\\u0025", "%").replace("\\u0026", "&").replace("&amp;", "&"); }
    }

    static String fetch(String u) throws Exception {
        String ck = null; try { ck = CookieManager.getInstance().getCookie("https://www.facebook.com"); } catch (Exception e) { }
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
            h.setInstanceFollowRedirects(false); h.setConnectTimeout(15000); h.setReadTimeout(25000);
            h.setRequestProperty("User-Agent", UA); h.setRequestProperty("Accept-Language", "ar,en;q=0.8"); h.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            if (ck != null && u.contains("facebook.com")) h.setRequestProperty("Cookie", ck);
            int code = h.getResponseCode();
            if (code >= 300 && code < 400 && h.getHeaderField("Location") != null) { u = new URL(new URL(u), h.getHeaderField("Location")).toString(); continue; }
            InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream(); ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n, tot = 0;
            while (in != null && (n = in.read(b)) > 0 && tot < 6000000) { bo.write(b, 0, n); tot += n; }
            return bo.toString("UTF-8");
        }
        return "";
    }

    @PluginMethod public void resolve(PluginCall c) {
        final String url = c.getString("url", "");
        new Thread(() -> {
            try {
                String html = fetch(url);
                Set<String> seen = new LinkedHashSet<>(); JSArray items = new JSArray();
                String[][] keys = { { "browser_native_hd_url", "HD" }, { "playable_url_quality_hd", "HD" }, { "hd_src_no_ratelimit", "HD" }, { "hd_src", "HD" }, { "browser_native_sd_url", "SD" }, { "playable_url", "SD" }, { "sd_src_no_ratelimit", "SD" }, { "sd_src", "SD" } };
                for (String[] k : keys) {
                    Matcher m = Pattern.compile("\"" + k[0] + "\"\\s*:\\s*\"(https?:[^\"]+)\"").matcher(html);
                    while (m.find()) { String v = unescape(m.group(1)); if (seen.add(v)) { JSObject o = new JSObject(); o.put("q", k[1]); o.put("url", v); items.put(o); } }
                }
                String title = ""; Matcher t = Pattern.compile("<meta property=\"og:title\" content=\"([^\"]*)\"").matcher(html);
                if (t.find()) title = t.group(1).replace("&amp;", "&").replace("&quot;", "\"").replace("&#039;", "'");
                JSObject r = new JSObject(); r.put("items", items); r.put("title", title); r.put("login", html.contains("/login") && items.length() == 0); c.resolve(r);
            } catch (Exception e) { c.reject(String.valueOf(e.getMessage())); }
        }).start();
    }

    static long enqueue(Context ctx, String url, String name) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\n\\r]", " ").trim(); if (safe.isEmpty()) safe = "video"; if (safe.length() > 60) safe = safe.substring(0, 60);
        safe += "_" + (System.currentTimeMillis() % 100000);
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
        r.setTitle(safe).setDescription("تنزيل فيديو").setMimeType("video/mp4").addRequestHeader("User-Agent", UA);
        r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        r.setDestinationInExternalPublicDir(Environment.DIRECTORY_MOVIES, "FBVideos/" + safe + ".mp4");
        return ((DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
    }

    @PluginMethod public void download(PluginCall c) {
        try { JSObject o = new JSObject(); o.put("id", enqueue(getContext(), c.getString("url"), c.getString("name", "video"))); c.resolve(o); }
        catch (Exception e) { c.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod public void status(PluginCall c) {
        try {
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            Cursor q = dm.query(new DownloadManager.Query().setFilterById(c.getInt("id", 0) * 1L));
            JSObject o = new JSObject();
            if (q != null && q.moveToFirst()) { o.put("st", q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))); o.put("got", q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))); o.put("tot", q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))); }
            if (q != null) q.close(); c.resolve(o);
        } catch (Exception e) { c.reject(String.valueOf(e.getMessage())); }
    }
}
