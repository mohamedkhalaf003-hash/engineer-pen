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
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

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
            walk(tree, rootId, files, 0);
            JSObject o = new JSObject();
            o.put("name", name); o.put("files", files);
            call.resolve(o);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    private void walk(Uri tree, String docId, JSArray out, int depth) {
        if (depth > 8 || out.length() > 2000) return;
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
        try (Cursor c = getContext().getContentResolver().query(kids, new String[]{
                DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE}, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext()) {
                String id = c.getString(0), nm = c.getString(1), mime = c.getString(2);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) { walk(tree, id, out, depth + 1); continue; }
                JSObject f = new JSObject();
                f.put("name", nm); f.put("size", c.getLong(3));
                f.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString());
                out.put(f);
            }
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            Uri u = Uri.parse(call.getString("uri"));
            try (InputStream in = getContext().getContentResolver().openInputStream(u)) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                JSObject o = new JSObject();
                o.put("b64", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
                call.resolve(o);
            }
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }
}
