package com.mohamed.khotatiplan;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

/* تنبيهات صوتية (نطق عربي): الصلاة على النبي واقتربت صلاة كذا */
public class Speak {
    static final String PREFS = "kh_speak", KEY = "list";

    static PendingIntent pi(Context c, int id, String text, String title, String snd) {
        Intent i = new Intent(c, SpeakReceiver.class);
        i.setAction("com.mohamed.khotatiplan.SPEAK");
        i.putExtra("id", id); i.putExtra("text", text); i.putExtra("title", title); i.putExtra("snd", snd);
        return PendingIntent.getBroadcast(c, 500000 + id, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void one(Context c, int id, long at, String text, String title, String snd) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        try {
            if (snd.startsWith("adhan")) { PendingIntent sp = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, sp), pi(c, id, text, title, snd)); return; }
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, id, text, title, snd));
        }
        catch (Exception e) { try { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, id, text, title, snd)); } catch (Exception e2) { } }
    }

    static void cancelAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONArray a = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"));
            for (int k = 0; k < a.length(); k++) { JSONObject o = a.getJSONObject(k); am.cancel(pi(c, o.getInt("id"), o.optString("text"), o.optString("title"), o.optString("snd"))); }
        } catch (Exception e) { }
    }

    static int replace(Context c, JSONArray arr) {
        cancelAll(c);
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, arr.toString()).apply();
        return scheduleStored(c);
    }

    static int scheduleStored(Context c) {
        int n = 0; long now = System.currentTimeMillis();
        try {
            JSONArray a = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"));
            for (int k = 0; k < a.length(); k++) { JSONObject o = a.getJSONObject(k); long at = o.getLong("at"); if (at > now) { one(c, o.getInt("id"), at, o.optString("text"), o.optString("title"), o.optString("snd")); n++; } }
        } catch (Exception e) { }
        return n;
    }
}
