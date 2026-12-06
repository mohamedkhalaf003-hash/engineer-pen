#!/bin/bash
# usage: common/android-setup.sh <android-dir> <package>
set -e
A=$1; PKG=$2; PD=$A/app/src/main/java/$(echo "$PKG" | tr . /)
mkdir -p "$PD"
sed "s/__PKG__/$PKG/" "$GITHUB_WORKSPACE/common/AppFolderPlugin.java" > "$PD/AppFolderPlugin.java"
M=$PD/MainActivity.java
if [ -f "$M" ] && grep -q "registerPlugin(" "$M"; then
  grep -q AppFolderPlugin "$M" || sed -i '0,/registerPlugin(/s//registerPlugin(AppFolderPlugin.class);\n        registerPlugin(/' "$M"
else
  cat > "$M" <<JAVA
package $PKG;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppFolderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA
fi
MF=$A/app/src/main/AndroidManifest.xml
grep -q MANAGE_EXTERNAL_STORAGE "$MF" || sed -i '0,/<application/s//<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE"\/>\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29"\/>\n    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="29"\/>\n    <application/' "$MF"
grep -c MANAGE_EXTERNAL_STORAGE "$MF"
