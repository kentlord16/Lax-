package app.concretelax;

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/** The game's window on an Android (written by scripts/phone.mjs: change it in scripts/phone, not here). */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // a long wind-up on a face-off isn't somebody who's gone to bed
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (getBridge() == null) return;
        WebView web = getBridge().getWebView();
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        // everything's laid out to the size it was drawn at, whatever size the phone's own words are set to
        s.setTextZoom(100);
        // a tablet goes by the width the page asks for (src/fit.ts)
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
    }

    /** The whole screen's ours. A swipe in from the edge shows the phone's own bars for a moment, and off they go again. */
    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (!has) return;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
