package com.mohamed.carmirror;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.*;

public class MainActivity extends Activity {
  TextView st; EditText url;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    Engine.app = getApplicationContext();
    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(40, 80, 40, 40); l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    TextView t = new TextView(this); t.setTextSize(24); t.setTextColor(Color.parseColor("#0f766e")); t.setText("ميرور العربية"); l.addView(t);
    TextView h = new TextView(this); h.setTextSize(15); h.setPadding(0, 20, 0, 20);
    h.setText("1) وصّل الموبايل بالعربية بكابل أندرويد أوتو.\n2) فعّل في أندرويد أوتو: وضع المطوّر ← Unknown sources.\n3) افتح «ميرور العربية» من قايمة التطبيقات على شاشة العربية.\n4) من هنا: اكتب موقع وسيبه يتعرض، أو ابدأ ميرور الشاشة.\nاستخدمه والعربية واقفة بس.");
    l.addView(h);
    url = new EditText(this); url.setText(Engine.url); url.setInputType(InputType.TYPE_TEXT_VARIATION_URI); url.setSingleLine(); l.addView(url);
    Button web = new Button(this); web.setText("اعرض الموقع على العربية"); web.setOnClickListener(v -> { Engine.setWeb(url.getText().toString().trim()); refresh(); }); l.addView(web);
    Button mir = new Button(this); mir.setText("ابدأ ميرور شاشة الموبايل"); mir.setOnClickListener(v -> startActivityForResult(((MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE)).createScreenCaptureIntent(), 7)); l.addView(mir);
    st = new TextView(this); st.setPadding(0, 30, 0, 0); st.setGravity(Gravity.START); l.addView(st);
    setContentView(l); refresh();
  }
  void refresh() { st.setText("الحالة: " + Engine.status); }
  @Override protected void onResume() { super.onResume(); refresh(); }
  @Override protected void onActivityResult(int rq, int rs, Intent d) {
    if (rq == 7 && rs == RESULT_OK && d != null) {
      Intent i = new Intent(this, MirrorService.class).putExtra("code", rs).putExtra("data", d);
      startForegroundService(i);
      st.postDelayed(this::refresh, 1500);
    }
  }
}
