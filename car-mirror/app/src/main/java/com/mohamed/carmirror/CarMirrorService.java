package com.mohamed.carmirror;

import android.content.Intent;
import androidx.annotation.NonNull;
import androidx.car.app.CarAppService;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.Session;
import androidx.car.app.model.Action;
import androidx.car.app.model.ActionStrip;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.car.app.validation.HostValidator;

public class CarMirrorService extends CarAppService {
  @NonNull @Override public HostValidator createHostValidator() { return HostValidator.ALLOW_ALL_HOSTS_VALIDATOR; }
  @NonNull @Override public Session onCreateSession() {
    return new Session() {
      @NonNull @Override public Screen onCreateScreen(@NonNull Intent intent) { Engine.app = getApplicationContext(); return new MirrorScreen(getCarContext()); }
    };
  }

  static final class MirrorScreen extends Screen {
    MirrorScreen(CarContext c) {
      super(c);
      getLifecycle().addObserver(new androidx.lifecycle.DefaultLifecycleObserver() {
        @Override public void onCreate(@NonNull androidx.lifecycle.LifecycleOwner o) {
          c.getCarService(androidx.car.app.AppManager.class).setSurfaceCallback(new androidx.car.app.SurfaceCallback() {
            @Override public void onSurfaceAvailable(@NonNull androidx.car.app.SurfaceContainer s) {
              Engine.surface = s.getSurface(); Engine.w = s.getWidth(); Engine.h = s.getHeight(); Engine.dpi = s.getDpi() > 0 ? s.getDpi() : 160; Engine.apply();
            }
            @Override public void onSurfaceDestroyed(@NonNull androidx.car.app.SurfaceContainer s) { Engine.release(); Engine.surface = null; }
            @Override public void onScroll(float dx, float dy) { Engine.scroll(dx, dy); }
            @Override public void onClick(float x, float y) { Engine.click(x, y); }
          });
        }
      });
    }
    @NonNull @Override public Template onGetTemplate() {
      ActionStrip bar = new ActionStrip.Builder()
          .addAction(new Action.Builder().setTitle("يوتيوب").setOnClickListener(() -> Engine.setWeb(Engine.YT)).build())
          .addAction(new Action.Builder().setTitle("ميرور").setOnClickListener(() -> {
            if (Engine.projection == null) androidx.car.app.CarToast.makeText(getCarContext(), "ابدأ الميرور من تطبيق الموبايل الأول", androidx.car.app.CarToast.LENGTH_LONG).show();
            else Engine.setMirror(); }).build())
          .addAction(new Action.Builder().setTitle("رجوع").setOnClickListener(Engine::back).build())
          .addAction(new Action.Builder().setTitle("تحديث").setOnClickListener(Engine::reload).build())
          .build();
      return new NavigationTemplate.Builder().setActionStrip(bar)
          .setMapActionStrip(new ActionStrip.Builder().addAction(Action.PAN).build()).build();
    }
  }
}
