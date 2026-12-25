import '@fontsource/anton';
import '@fontsource/permanent-marker';
import './styles.css';
import { titleScreen } from './ui/menus';
import { applySettings } from './ui/settings';
import './ui/nudges';
import { startBoards } from './ui/boards';
import { getModels } from './game/models';
import { getCrew } from './game/crew3';
import { getCrowd } from './game/crowd3';
import { getCity } from './game/city3';
import { getSet } from './game/setdress';
import { rescue, save, takeLinkParam } from './store';
import { setGfx } from './game/render';
import './ui/install';
import { initAds } from './ads';
import { fitScreen } from './fit';

fitScreen();
takeLinkParam();

// installed to the home screen, it plays with no signal (offline: everything but online games)
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// start the player and prop downloads while the menus are up
void getCity();
void getModels();
void getCrew();
void getCrowd();
void getSet();
initAds();

// Safe-area insets as plain numbers for the canvas-drawn controls.
function insets() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);visibility:hidden';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  document.documentElement.style.setProperty('--sal', cs.paddingLeft);
  document.documentElement.style.setProperty('--sar', cs.paddingRight);
  probe.remove();
}
insets();
window.addEventListener('resize', insets);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

Promise.race([Promise.all([document.fonts.load('20px Anton'), document.fonts.load('20px "Permanent Marker"')]), new Promise((r) => setTimeout(r, 2500))]).then(async () => {
  // (nothing where the save should be: the other copy might still be there)
  await rescue();
  applySettings();
  setGfx(save.settings.gfx);
  titleScreen();
  startBoards();
});
