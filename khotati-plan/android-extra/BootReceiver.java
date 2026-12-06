package com.mohamed.khotatiplan;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) { Alarms.scheduleStored(c); Speak.scheduleStored(c); }
}
