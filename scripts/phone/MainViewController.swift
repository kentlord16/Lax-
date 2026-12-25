import Capacitor
import UIKit

/// The game's window on an iPhone (written by scripts/phone.mjs: change it in scripts/phone, not here).
class MainViewController: CAPBridgeViewController {
    /// Thumbs live down there: a swipe that starts at the edge is the game's, unless it's done twice.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var prefersStatusBarHidden: Bool { true }

    override func capacitorDidLoad() {
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // a long wind-up on a face-off isn't somebody who's gone to bed
        UIApplication.shared.isIdleTimerDisabled = true
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }
}
