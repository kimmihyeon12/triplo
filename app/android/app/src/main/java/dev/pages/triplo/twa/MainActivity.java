package dev.pages.triplo.twa;

import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 화면 끝에서 당기면 WebView가 늘어나는 효과(Android 12 이상)를 끈다.
        // 웹의 overscroll-behavior는 이 효과를 막지 못한다(2026-11-29 확인).
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }
}
