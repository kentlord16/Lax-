import '@fontsource/anton';
import '@fontsource/permanent-marker';
import './styles.css';
import { arrived, titleScreen } from './ui/menus';
import { applySettings } from './ui/settings';
import './ui/nudges';
import { startBoards } from './ui/boards';
import { getModels } from './game/models';
import { getCrew } from './game/crew3';
import { getCrowd } from './game/crowd3';
import { getCity } from './game/city3';
import { getSet } from './game/setdress';
import { rescue, save, takeLink, takeLinkParam } from './store';
import { linkParts } from './links';
import { setGfx } from './game/render';
import './ui/install';
import { initAds } from './ads';
import { fitScreen, watchEdges } from './fit';
import { native, onLink, onNudge, splashDown } from './shell';
import { trapBack } from './ui/back';
import { mindTyping } from './ui/typing';
import { audio } from './game/audio';

fitScreen();
takeLinkParam();
onLink((url) => takeLink(linkParts(url)) && arrived());
onNudge((go) => takeLink(new URLSearchParams({ go })) && arrived());

// what comes down while the title's up, in the order it's wanted: the city it flies over, what a floor's built with (a twentieth of
// the men's size, and a floor that's up before it has stand-ins till it's here), the men, then the crowd and what's outside.
// (A page that can't wait for one asks for it itself)
const here = getCity()
  .then(getModels)
  .then(getCrew)
  .then(() => Promise.all([getCrowd(), getSet()]));

// it plays with no signal (everything but online games), on the home screen or not: public/sw.js. The app's got it all with it
// already, and keeping copies there would only show them the last version after an update
if (import.meta.env.PROD && !native() && 'serviceWorker' in navigator && window.isSecureContext) {
  const sw = navigator.serviceWorker;
  window.addEventListener('load', () => {
    // (asked outright whether there's a newer one: left to itself a browser gets round to that when it likes)
    sw.register('./sw.js')
      .then((r) => r.update())
      .catch(() => {});
    // (once the game's had what it wanted for itself, or a slow line has to carry the men twice)
    const files = document.querySelector<HTMLMetaElement>('meta[name=files]')?.content;
    if (files) void Promise.all([sw.ready, here]).then(([r]) => setTimeout(() => r.active?.postMessage(files), 5000));
  });
}

initAds();

watchEdges();
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

Promise.race([Promise.all([document.fonts.load('20px Anton'), document.fonts.load('20px "Permanent Marker"'), document.fonts.load('20px "Lax Marks"', '★')]), new Promise((r) => setTimeout(r, 2500))]).then(async () => {
  // (nothing where the save should be: the other copy might still be there)
  await rescue();
  applySettings();
  setGfx(save.settings.gfx);
  titleScreen();
  trapBack();
  mindTyping();
  // (an Android draws nothing at all till this is down, so there's no waiting for a frame)
  setTimeout(splashDown, 60);
  startBoards();
});
// (a phone plays on with nobody looking)
document.addEventListener('visibilitychange', () => audio.sleep(document.hidden));
