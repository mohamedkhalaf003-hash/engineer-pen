package com.mohamed.cadmobile;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CadOpenPlugin.class);
        CadOpenPlugin.stash(getIntent());
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        CadOpenPlugin.stash(intent);
        try { getBridge().triggerWindowJSEvent("cadopen"); } catch (Throwable e) { }
    }
}
