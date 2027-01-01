package app.concretelax;

import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

/** The game's window on an Android (written by scripts/phone.mjs: change it in scripts/phone, not here). */
public class MainActivity extends BridgeActivity {

    private static long fell = -60000;

    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(GameOn.class);
        super.onCreate(state);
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

    /** There's a game on, or there isn't: the game says which (`gameOn` in src/shell.ts). */
    @CapacitorPlugin(name = "GameOn")
    public static class GameOn extends Plugin {

        @PluginMethod
        public void turn(PluginCall call) {
            boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
            getActivity().runOnUiThread(() -> {
                Window w = getActivity().getWindow();
                // a long wind-up on a face-off isn't somebody who's gone to bed
                if (on) w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                // and a thumb that runs in from the edge of the glass is a man running, not somebody after the way back
                // (the whole window: an older web view leaves a strip beside the camera hole that isn't the page's)
                View v = w.getDecorView();
                if (Build.VERSION.SDK_INT >= 29) v.setSystemGestureExclusionRects(
                    on ? Collections.singletonList(new Rect(0, 0, v.getWidth(), v.getHeight())) : Collections.emptyList()
                );
                call.resolve();
            });
        }

        /** How it stands (scripts/phone/tour.js asks). */
        @PluginMethod
        public void look(PluginCall call) {
            getActivity().runOnUiThread(() -> {
                int f = getActivity().getWindow().getAttributes().flags;
                call.resolve(new JSObject().put("lit", (f & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0));
            });
        }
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
