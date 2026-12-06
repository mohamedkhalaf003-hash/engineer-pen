package com.mohamed.fbdown;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FbPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
