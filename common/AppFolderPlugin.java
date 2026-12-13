package __PKG__;

import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;

/* فولدر التطبيق على الذاكرة الداخلية: /storage/emulated/0/<الاسم> */
@CapacitorPlugin(name = "AppFolder")
public class AppFolderPlugin extends Plugin {
    private boolean granted() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return getContext().checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }
    private File base(String root) {
        String r = root == null ? "" : root.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return new File(Environment.getExternalStorageDirectory(), r);
    }
    private File file(String root, String rel) {
        File b = base(root), f = new File(b, rel == null ? "" : rel);
        try { if (!f.getCanonicalPath().startsWith(b.getCanonicalPath())) return null; } catch (Exception e) { return null; }
        return f;
    }

    @PluginMethod
    public void access(PluginCall call) { JSObject o = new JSObject(); o.put("granted", granted()); call.resolve(o); }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Intent i = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { getContext().startActivity(i); } catch (Exception e) { Intent j = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION); j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(j); }
            } else if (getActivity() != null) {
                getActivity().requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE, android.Manifest.permission.READ_EXTERNAL_STORAGE}, 7731);
            }
        } catch (Exception e) { }
        call.resolve();
    }

    @PluginMethod
    public void ensure(PluginCall call) {
        if (!granted()) { call.reject("denied"); return; }
        File b = base(call.getString("root"));
        if (!b.exists() && !b.mkdirs()) { call.reject("mkdir"); return; }
        JSObject o = new JSObject(); o.put("path", b.getAbsolutePath()); call.resolve(o);
    }

    @PluginMethod
    public void write(PluginCall call) {
        if (!granted()) { call.reject("denied"); return; }
        File f = file(call.getString("root"), call.getString("rel"));
        if (f == null) { call.reject("path"); return; }
        try {
            File p = f.getParentFile(); if (p != null) p.mkdirs();
            byte[] d = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            try (FileOutputStream os = new FileOutputStream(f, call.getBoolean("append", false))) { os.write(d); }
            JSObject o = new JSObject(); o.put("path", f.getAbsolutePath()); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    private void walk(File base, File dir, int depth, ArrayList<JSObject> out) {
        File[] fs = dir.listFiles(); if (fs == null) return;
        for (File f : fs) {
            String n = f.getName();
            if (n.startsWith(".") || n.startsWith("~$")) continue;
            if (f.isDirectory()) { if (depth < 5) walk(base, f, depth + 1, out); continue; }
            if (out.size() >= 3000) return;
            JSObject o = new JSObject();
            o.put("rel", base.toURI().relativize(f.toURI()).getPath()); o.put("name", n); o.put("size", f.length()); o.put("mtime", (double) f.lastModified());
            out.add(o);
        }
    }

    @PluginMethod
    public void scan(PluginCall call) {
        if (!granted()) { call.reject("denied"); return; }
        File b = base(call.getString("root")); ArrayList<JSObject> out = new ArrayList<>();
        if (b.exists()) walk(b, b, 0, out);
        JSArray a = new JSArray(); for (JSObject o : out) a.put(o);
        JSArray dl = new JSArray(); File[] ds = b.listFiles(); if (ds != null) for (File d : ds) if (d.isDirectory() && !d.getName().startsWith(".")) dl.put(d.getName());
        JSObject r = new JSObject(); r.put("files", a); r.put("dirs", dl); call.resolve(r);
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (!granted()) { call.reject("denied"); return; }
        File f = file(call.getString("root"), call.getString("rel"));
        if (f == null || !f.isFile()) { call.reject("missing"); return; }
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            long off = (long) (double) call.getDouble("offset", 0.0); int len = call.getInt("length", 1500000);
            r.seek(off); byte[] buf = new byte[(int) Math.max(0, Math.min((long) len, f.length() - off))]; r.readFully(buf);
            JSObject o = new JSObject(); o.put("data", Base64.encodeToString(buf, Base64.NO_WRAP)); o.put("size", f.length()); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    private Intent viewIntent(String root) {
        Intent v = new Intent(Intent.ACTION_VIEW);
        v.setDataAndType(Uri.parse("content://com.android.externalstorage.documents/document/" + Uri.encode("primary:" + root)), "vnd.android.document/directory");
        v.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return v;
    }

    @PluginMethod
    public void open(PluginCall call) {
        try { getContext().startActivity(viewIntent(call.getString("root"))); call.resolve(); }
        catch (Exception e) { call.reject("noapp"); }
    }

    @PluginMethod
    public void pin(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT < 26) { call.reject("old"); return; }
            ShortcutManager sm = getContext().getSystemService(ShortcutManager.class);
            if (sm == null || !sm.isRequestPinShortcutSupported()) { call.reject("unsupported"); return; }
            String root = call.getString("root"), label = call.getString("label", root);
            ShortcutInfo si = new ShortcutInfo.Builder(getContext(), "af-" + root).setShortLabel(label).setLongLabel(label)
                .setIcon(Icon.createWithResource(getContext(), getContext().getApplicationInfo().icon)).setIntent(viewIntent(root)).build();
            sm.requestPinShortcut(si, null); call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void netInfo(PluginCall call) {
        JSArray out = new JSArray();
        try {
            java.util.Enumeration<java.net.NetworkInterface> en = java.net.NetworkInterface.getNetworkInterfaces();
            while (en != null && en.hasMoreElements()) {
                java.net.NetworkInterface ni = en.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (java.net.InterfaceAddress a : ni.getInterfaceAddresses()) {
                    if (a.getAddress() instanceof java.net.Inet4Address) {
                        JSObject o = new JSObject(); o.put("n", ni.getName()); o.put("ip", a.getAddress().getHostAddress()); out.put(o);
                    }
                }
            }
        } catch (Throwable t) { }
        JSObject r = new JSObject(); r.put("list", out); call.resolve(r);
    }
}
