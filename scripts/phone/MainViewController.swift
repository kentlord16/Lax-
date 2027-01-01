import Capacitor
import UIKit

/// The game's window on an iPhone (written by scripts/phone.mjs: change it in scripts/phone, not here).
class MainViewController: CAPBridgeViewController {
    /// Thumbs live down there: a swipe that starts at the edge is the game's, unless it's done twice.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var prefersStatusBarHidden: Bool { true }

    private var loading: NSKeyValueObservation?

    override func capacitorDidLoad() {
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        // Come back from another app and the phone's often had the game's memory off it in the meantime, so the page starts over:
        // in the dark, not on a white sheet. (See-through only while it loads, or every frame costs a bit more.)
        loading = webView?.observe(\.isLoading) { web, _ in
            web.isOpaque = !web.isLoading
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // a long wind-up on a face-off isn't somebody who's gone to bed
        UIApplication.shared.isIdleTimerDisabled = true
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }
}
