package dev.pages.triplo.twa;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    /** 사이트를 늦게 불러와도 스플래시를 이보다 오래 붙잡지 않는다. */
    private static final long SPLASH_MAX_MS = 4000;

    private volatile boolean pageLoaded = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 앱은 배포 사이트를 연다. 첫 화면을 불러오기 전에 흰 빈 화면이 보이지 않게 스플래시를 유지한다.
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        long startedAt = SystemClock.uptimeMillis();
        splash.setKeepOnScreenCondition(() -> !pageLoaded && SystemClock.uptimeMillis() - startedAt < SPLASH_MAX_MS);

        super.onCreate(savedInstanceState);

        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                pageLoaded = true;
            }
        });
        // 화면 끝에서 당기면 WebView가 늘어나는 효과(Android 12 이상)를 끈다.
        // 웹의 overscroll-behavior는 이 효과를 막지 못한다(2026-11-29 확인).
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }
}
