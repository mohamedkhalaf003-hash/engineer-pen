package com.mohamed.khotatiplan;

import android.content.Intent;
import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "KhSpeak")
public class SpeakPlugin extends Plugin {
    TextToSpeech probe;

    @PluginMethod
    public void set(PluginCall call) {
        try {
            JSArray in = call.getArray("items"); JSONArray out = new JSONArray();
            for (int k = 0; k < in.length(); k++) {
                JSONObject o = in.getJSONObject(k), x = new JSONObject();
                x.put("id", o.getInt("id")); x.put("at", o.getLong("at")); x.put("text", o.optString("text")); x.put("title", o.optString("title")); x.put("snd", o.optString("snd")); out.put(x);
            }
            getContext().getSharedPreferences(Speak.PREFS, android.content.Context.MODE_PRIVATE).edit().putBoolean("shake", call.getBoolean("shake", true)).apply();
            int n = Speak.replace(getContext(), out);
            JSObject r = new JSObject(); r.put("scheduled", n); call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void test(PluginCall call) {
        Intent s = new Intent(getContext(), SpeakService.class);
        s.putExtra("id", 999); s.putExtra("text", call.getString("text", "اقتربت صلاة الظهر")); s.putExtra("title", "اختبار الصوت"); s.putExtra("snd", call.getString("snd", ""));
        try { androidx.core.content.ContextCompat.startForegroundService(getContext(), s); call.resolve(); } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject(); android.content.SharedPreferences sp = getContext().getSharedPreferences(Speak.PREFS, android.content.Context.MODE_PRIVATE);
        r.put("lastFire", sp.getLong("lastFire", 0)); r.put("lastErr", sp.getString("lastErr", ""));
        try { r.put("stored", new JSONArray(sp.getString(Speak.KEY, "[]")).length()); } catch (Exception e) { r.put("stored", -1); }
        call.resolve(r);
    }

    @PluginMethod
    public void arabic(PluginCall call) {
        try {
            probe = new TextToSpeech(getContext().getApplicationContext(), st -> {
                JSObject r = new JSObject(); boolean ok = false;
                if (st == TextToSpeech.SUCCESS) { int a = probe.isLanguageAvailable(new Locale("ar", "SA")); int b = probe.isLanguageAvailable(new Locale("ar")); ok = a >= TextToSpeech.LANG_AVAILABLE || b >= TextToSpeech.LANG_AVAILABLE; }
                r.put("ok", ok); try { probe.shutdown(); } catch (Exception e) { } call.resolve(r);
            });
        } catch (Exception e) { JSObject r = new JSObject(); r.put("ok", false); call.resolve(r); }
    }

    @PluginMethod
    public void install(PluginCall call) {
        try { Intent i = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); }
        catch (Exception e) { try { Intent i = new Intent("com.android.settings.TTS_SETTINGS"); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getContext().startActivity(i); } catch (Exception e2) { } }
        call.resolve();
    }
}
