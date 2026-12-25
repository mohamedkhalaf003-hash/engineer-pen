package com.mohamed.khotatiplan;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        CrashGuard.install(this);
        registerPlugin(AlarmPlugin.class);
        registerPlugin(VoicePlugin.class);
        registerPlugin(SpeakPlugin.class);
        super.onCreate(savedInstanceState);
        CrashGuard.attach(this);
    }
}
