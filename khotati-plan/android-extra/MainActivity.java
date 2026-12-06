package com.mohamed.khotatiplan;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlarmPlugin.class);
        registerPlugin(VoicePlugin.class);
        registerPlugin(SpeakPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
