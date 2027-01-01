package app.concretelax;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The game's window on an Android (written by scripts/phone.mjs: change it in scripts/phone, not here). */
public class MainActivity extends BridgeActivity {

    private static long fell = -60000;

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
        // The page's own process can go by itself: a phone short of memory takes it, or its graphics fall over. Left at that the whole
        // app's shut as a crash. So the page starts again (what's saved is saved), unless it only just has.
        getBridge().addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    long now = SystemClock.elapsedRealtime();
                    if (now - fell < 30000) return false;
                    fell = now;
                    recreate();
                    return true;
                }
            }
        );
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
