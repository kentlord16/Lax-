// The game as an app: what goes round it on a phone. `npm run android` / `npm run ios` make the projects (scripts/phone.mjs);
// see README "Phone builds".
const PLUGINS = [
  '@capacitor/app',
  '@capacitor/filesystem',
  '@capacitor/haptics',
  '@capacitor/local-notifications',
  '@capacitor/preferences',
  '@capacitor/share',
  '@capacitor/splash-screen',
  '@capacitor-community/in-app-review',
  '@bavrk/capacitor-game-center',
];

const config = {
  appId: 'app.concretelax',
  appName: 'Concrete Lax',
  webDir: 'dist',
  backgroundColor: '#0c0d10',
  // no AdMob account, no ad code in the app (ADS.md)
  includePlugins: process.env.ADMOB_APP ? [...PLUGINS, '@capacitor-community/admob'] : PLUGINS,
  ios: {
    // iPads otherwise ask for the computer version of a page, and that takes no notice of how wide it says it is (src/fit.ts)
    preferredContentMode: 'mobile',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    // (each has its own way of getting the bars out of the way: scripts/phone. Told to here, an iPhone hides its home bar as
    // well, and then won't hold back the swipe that goes with it)
    SystemBars: { initialViewportFitValueHint: 'cover' },
    // (the game takes it down itself when the title's up, src/shell.ts; this is for if it can't)
    SplashScreen: { launchShowDuration: 7000, launchFadeOutDuration: 260, backgroundColor: '#0c0d10', showSpinner: false },
    LocalNotifications: { smallIcon: 'ic_stat_lax', iconColor: '#FFE14A' },
  },
};

export default config;
