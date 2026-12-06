package com.mohamed.khotatiplan;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

public class SpeakReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        Intent s = new Intent(c, SpeakService.class);
        s.putExtra("id", in.getIntExtra("id", 0)); s.putExtra("text", in.getStringExtra("text")); s.putExtra("title", in.getStringExtra("title")); s.putExtra("snd", in.getStringExtra("snd"));
        try { ContextCompat.startForegroundService(c, s); } catch (Exception e) { }
    }
}
