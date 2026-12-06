package com.mohamed.mashari3;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Folder")
public class FolderPlugin extends Plugin {
    @PluginMethod
    public void pick(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != android.app.Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) { call.reject("cancel"); return; }
        try {
            Uri tree = r.getData().getData();
            String rootId = DocumentsContract.getTreeDocumentId(tree);
            String name = rootId;
            Uri rootDoc = DocumentsContract.buildDocumentUriUsingTree(tree, rootId);
            try (Cursor c = getContext().getContentResolver().query(rootDoc, new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            }
            JSArray files = new JSArray();
            walk(tree, rootId, files, 0, name);
            JSObject o = new JSObject();
            o.put("name", name); o.put("files", files);
            call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    private void walk(Uri tree, String docId, JSArray out, int depth, String dir) {
        if (depth > 8 || out.length() > 2000) return;
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = getContext().getContentResolver().query(kids, new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE}, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0), nm = c.getString(1), mime = c.getString(2);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) { walk(tree, id, out, depth + 1, dir + "/" + nm); continue; }
                JSObject f = new JSObject();
                f.put("name", nm); f.put("size", c.getLong(3)); f.put("dir", dir);
                f.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString());
                out.put(f);
            }
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            Uri u = Uri.parse(call.getString("uri"));
            long off = call.getData().optLong("offset", 0);
            int len = call.getInt("length", 1048576);
            try (android.os.ParcelFileDescriptor pfd = getContext().getContentResolver().openFileDescriptor(u, "r");
                 java.io.FileInputStream in = new java.io.FileInputStream(pfd.getFileDescriptor())) {
                in.getChannel().position(off);
                byte[] buf = new byte[len]; int got = 0, n;
                while (got < len && (n = in.read(buf, got, len - got)) > 0) got += n;
                JSObject o = new JSObject();
                o.put("n", got);
                o.put("b64", got > 0 ? Base64.encodeToString(buf, 0, got, Base64.NO_WRAP) : "");
                call.resolve(o);
            }
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    /* ===== ربط دائم بالفولدر الرئيسي للمشاريع (يفضل متذكَّر) ===== */
    private Uri linkedTree() { String s = getContext().getSharedPreferences("mashari_link", 0).getString("tree", null); return s == null ? null : Uri.parse(s); }
    private String nameOfDoc(Uri tree, String id) {
        Uri d = DocumentsContract.buildDocumentUriUsingTree(tree, id);
        try (Cursor c = getContext().getContentResolver().query(d, new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) return c.getString(0); } catch (Exception e) { }
        return id;
    }
    @PluginMethod
    public void linked(PluginCall call) {
        JSObject o = new JSObject(); Uri t = linkedTree();
        try { if (t != null) { o.put("linked", true); o.put("name", nameOfDoc(t, DocumentsContract.getTreeDocumentId(t))); } else o.put("linked", false); } catch (Exception e) { o.put("linked", false); }
        call.resolve(o);
    }
    @PluginMethod
    public void link(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, i, "linkDone");
    }
    @ActivityCallback
    private void linkDone(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != android.app.Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) { call.reject("cancel"); return; }
        try {
            Uri t = r.getData().getData();
            getContext().getContentResolver().takePersistableUriPermission(t, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            getContext().getSharedPreferences("mashari_link", 0).edit().putString("tree", t.toString()).apply();
            JSObject o = new JSObject(); o.put("linked", true); o.put("name", nameOfDoc(t, DocumentsContract.getTreeDocumentId(t))); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
    private void lwalk(Uri tree, String docId, String rel, JSArray out, int depth) {
        if (depth > 4 || out.length() > 3000) return;
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = getContext().getContentResolver().query(kids, new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0), nm = c.getString(1), mime = c.getString(2);
                if (nm.startsWith(".") || nm.startsWith("~$")) continue;
                String rp = rel.isEmpty() ? nm : rel + "/" + nm;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) { lwalk(tree, id, rp, out, depth + 1); continue; }
                JSObject f = new JSObject(); f.put("rel", rp); f.put("name", nm); f.put("size", c.getLong(3)); f.put("mtime", (double) c.getLong(4)); out.put(f);
            }
        }
    }
    private String norm(String s) { return s == null ? "" : s.toLowerCase().replaceAll("[\\s_\\-.]+", ""); }
    /* يفحص فولدر المشروع المطلوب بس (dir) جوّه الفولدر المربوط — مش الشجرة كلها. dirs = أسماء الفولدرات الأولى فقط */
    @PluginMethod
    public void lscan(PluginCall call) {
        Uri t = linkedTree(); if (t == null) { call.reject("nolink"); return; }
        try {
            String rid = DocumentsContract.getTreeDocumentId(t), want = call.getString("dir"); JSArray files = new JSArray(), dirs = new JSArray();
            java.util.ArrayList<String[]> kids = new java.util.ArrayList<>();
            try (Cursor c = getContext().getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(t, rid), new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_DOCUMENT_ID}, null, null, null)) {
                if (c != null) while (c.moveToNext()) if (DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(1)) && !c.getString(0).startsWith(".")) { dirs.put(c.getString(0)); kids.add(new String[]{c.getString(0), c.getString(2)}); }
            }
            String start = null, actual = null;
            if (want != null && !want.isEmpty()) {
                for (String[] k : kids) if (k[0].equals(want)) { start = k[1]; actual = k[0]; break; }
                if (start == null) for (String[] k : kids) if (norm(k[0]).equals(norm(want))) { start = k[1]; actual = k[0]; break; }
                if (start == null && norm(nameOfDoc(t, rid)).equals(norm(want))) { start = rid; actual = ""; }
                if (start != null) lwalk(t, start, "", files, 0);
            }
            JSObject o = new JSObject(); o.put("files", files); o.put("dirs", dirs); o.put("found", start != null); o.put("actual", actual == null ? "" : actual); call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
    private Uri docOf(Uri t, String rel) { return DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t) + "/" + rel); }
    @PluginMethod
    public void lread(PluginCall call) {
        Uri t = linkedTree(); if (t == null) { call.reject("nolink"); return; }
        try { call.getData().put("uri", docOf(t, call.getString("rel")).toString()); } catch (Exception e) { call.reject("uri"); return; }
        read(call);
    }
    private Uri child(Uri t, Uri parent, String name, boolean dir) throws Exception {
        String pid = DocumentsContract.getDocumentId(parent);
        try (Cursor c = getContext().getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(t, pid), new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_DOCUMENT_ID}, null, null, null)) {
            if (c != null) while (c.moveToNext()) if (name.equals(c.getString(0))) return DocumentsContract.buildDocumentUriUsingTree(t, c.getString(1));
        }
        String mime = DocumentsContract.Document.MIME_TYPE_DIR;
        if (!dir) { String ext = android.webkit.MimeTypeMap.getFileExtensionFromUrl(name.replace(" ", "_")); String m = ext == null || ext.isEmpty() ? null : android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase()); mime = m == null ? "application/octet-stream" : m; }
        return DocumentsContract.createDocument(getContext().getContentResolver(), parent, mime, name);
    }
    @PluginMethod
    public void lwrite(PluginCall call) {
        Uri t = linkedTree(); if (t == null) { call.reject("nolink"); return; }
        try {
            String[] seg = call.getString("rel").split("/"); Uri cur = DocumentsContract.buildDocumentUriUsingTree(t, DocumentsContract.getTreeDocumentId(t));
            for (int i = 0; i < seg.length; i++) { if (seg[i].isEmpty()) continue; cur = child(t, cur, seg[i], i < seg.length - 1); if (cur == null) { call.reject("create"); return; } }
            byte[] d = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            try (java.io.OutputStream os = getContext().getContentResolver().openOutputStream(cur, call.getBoolean("append", false) ? "wa" : "wt")) { os.write(d); }
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
}
