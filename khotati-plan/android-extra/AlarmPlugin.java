package com.mohamed.khotatiplan;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.app.Activity;
import android.media.RingtoneManager;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "KhAlarm")
public class AlarmPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        try {
            JSArray in = call.getArray("alarms");
            JSONArray out = new JSONArray();
            for (int k = 0; k < in.length(); k++) {
                JSONObject o = in.getJSONObject(k);
                JSONObject x = new JSONObject();
                x.put("id", o.getInt("id")); x.put("at", o.getLong("at"));
                x.put("title", o.optString("title")); x.put("body", o.optString("body"));
                out.put(x);
            }
            int n = Alarms.replace(getContext(), out);
            JSObject r = new JSObject(); r.put("scheduled", n); call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void shake(PluginCall call) {
        getContext().getSharedPreferences("kh", 0).edit().putBoolean("shake", call.getBoolean("on", true)).apply();
        call.resolve();
    }

    @PluginMethod
    public void test(PluginCall call) {
        Alarms.one(getContext(), 999999, System.currentTimeMillis() + 5000, "🔔 اختبار الألارم", "لو سمعت الصوت فالألارم شغّال");
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext(); JSObject r = new JSObject();
        try { r.put("battery", ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName())); } catch (Exception e) { r.put("battery", false); }
        try { r.put("notif", ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled()); } catch (Exception e) { r.put("notif", true); }
        try {
            boolean fs = true;
            if (Build.VERSION.SDK_INT >= 34) fs = ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).canUseFullScreenIntent();
            r.put("fullscreen", fs);
        } catch (Exception e) { r.put("fullscreen", true); }
        call.resolve(r);
    }

    private void open(Intent i, PluginCall call) {
        try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); call.resolve(); }
        catch (Exception e) {
            try { Intent a = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())); a.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(a); call.resolve(); }
            catch (Exception e2) { call.reject(String.valueOf(e2.getMessage())); }
        }
    }

    @PluginMethod
    public void battery(PluginCall call) {
        open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName())), call);
    }

    @PluginMethod
    public void fullscreen(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34) open(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName())), call);
        else call.resolve();
    }

    @PluginMethod
    public void config(PluginCall call) {
        android.content.SharedPreferences.Editor e = getContext().getSharedPreferences("kh", 0).edit();
        e.putString("snd", call.getString("uri", "")); e.putInt("dur", call.getInt("dur", 5)); e.apply();
        call.resolve();
    }

    private String nameOf(Uri u) {
        try { return RingtoneManager.getRingtone(getContext(), u).getTitle(getContext()); } catch (Exception e) { return "نغمة مخصّصة"; }
    }

    @PluginMethod
    public void pick(PluginCall call) {
        Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALL);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "اختر نغمة التنبيه");
        String cur = getContext().getSharedPreferences("kh", 0).getString("snd", "");
        if (cur != null && cur.length() > 0) i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(cur));
        try { startActivityForResult(call, i, "picked"); } catch (Exception e) { call.reject("no-picker"); }
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null) { call.reject("cancelled"); return; }
        Uri u = r.getData().getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
        if (u == null) { call.reject("cancelled"); return; }
        JSObject o = new JSObject(); o.put("uri", u.toString()); o.put("name", nameOf(u)); call.resolve(o);
    }

    @PluginMethod
    public void pickFile(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("audio/*");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { startActivityForResult(call, i, "pickedFile"); } catch (Exception e) { call.reject("no-picker"); }
    }

    @ActivityCallback
    private void pickedFile(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) { call.reject("cancelled"); return; }
        Uri u = r.getData().getData();
        try { getContext().getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception e) { }
        String n = "ملف صوتي";
        try (android.database.Cursor c = getContext().getContentResolver().query(u, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) n = c.getString(0);
        } catch (Exception e) { }
        JSObject o = new JSObject(); o.put("uri", u.toString()); o.put("name", n); call.resolve(o);
    }
}
