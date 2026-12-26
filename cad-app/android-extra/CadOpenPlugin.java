package com.mohamed.cadmobile;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/* يستلم الملف من «فتح بواسطة / مشاركة» وينسخه لمكان داخلي، والـJS يفتحه فورًا */
@CapacitorPlugin(name = "CadOpen")
public class CadOpenPlugin extends Plugin {
    static volatile Uri pending = null;
    static volatile String err = null;
    static volatile String last = "";

    static void stash(Intent it) {
        if (it == null) return;
        try {
            String a = it.getAction(); Uri u = null;
            last = a + " | " + it.getData() + " | " + it.getType() + " | clip=" + (it.getClipData() != null);
            if (Intent.ACTION_VIEW.equals(a) || Intent.ACTION_EDIT.equals(a)) u = it.getData();
            else if (Intent.ACTION_SEND.equals(a)) { Object o = it.getParcelableExtra(Intent.EXTRA_STREAM); if (o instanceof Uri) u = (Uri) o; }
            if (u == null && it.getClipData() != null && it.getClipData().getItemCount() > 0 && !Intent.ACTION_MAIN.equals(a)) u = it.getClipData().getItemAt(0).getUri();
            if (u != null) { pending = u; it.setData(null); it.setAction(Intent.ACTION_MAIN); }
        } catch (Throwable e) { err = String.valueOf(e); }
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject r = new JSObject();
        Uri u = pending; pending = null;
        if (u == null) { r.put("dbg", last + (err != null ? " ERR " + err : "")); call.resolve(r); return; }
        new Thread(() -> {
            JSObject o = new JSObject();
            try {
                ContentResolver cr = getContext().getContentResolver(); String name = null;
                if ("content".equals(u.getScheme())) {
                    try (Cursor c = cr.query(u, null, null, null, null)) { if (c != null && c.moveToFirst()) { int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (i >= 0) name = c.getString(i); } } catch (Throwable e) { }
                }
                if (name == null || name.isEmpty()) { name = u.getLastPathSegment(); if (name == null) name = "drawing"; int k = name.lastIndexOf('/'); if (k >= 0) name = name.substring(k + 1); }
                name = name.replaceAll("[\\\\/:*?\"<>|]", "_");
                File dir = new File(getContext().getCacheDir(), "open"); dir.mkdirs();
                File[] old = dir.listFiles(); if (old != null) for (File f : old) f.delete();
                File out = new File(dir, name);
                try (InputStream in = cr.openInputStream(u); FileOutputStream os = new FileOutputStream(out)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) os.write(b, 0, n); }
                o.put("path", out.getAbsolutePath()); o.put("name", name);
            } catch (Throwable e) { o.put("error", String.valueOf(e)); }
            call.resolve(o);
        }).start();
    }

}
