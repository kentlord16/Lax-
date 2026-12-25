// node scripts/phone.mjs android | ios
//
// Makes the phone project (android/ or ios/), or brings the one that's there up to date, and dresses it: sideways only, full
// screen, the game's own icon and launch picture, what the stores want to be told. Everything it changes it can change again, so
// neither folder's kept in the repo: run this and there it is. `npm run build` first; the web build goes in with it.
//
// APP_BUILD      the build's number (goes up every time; the stores insist). Default 1.
// ADMOB_APP      AdMob's id for the app (ca-app-pub-…~…). Without it there's no ad code in the app at all.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cut, decode, encode } from './phone/png.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const kit = (f) => join(HERE, 'phone', f);
const at = (...p) => join(ROOT, ...p);
const read = (f) => readFileSync(f, 'utf8');
const put = (f, s) => {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, s);
};
/** Change a file: each `from` becomes its `to`, and it's a mistake if neither of them's there. */
const change = (f, list) => {
  let s = read(f);
  for (const [from, to] of list) {
    if (s.includes(to)) continue;
    if (!s.includes(from)) throw new Error(`${f}: no "${from.slice(0, 80)}"`);
    s = s.replace(from, () => to);
  }
  put(f, s);
};
const swap = (f, re, to) => {
  const s = read(f);
  if (!re.test(s)) throw new Error(`${f}: nothing like ${re}`);
  put(f, s.replace(re, to));
};

const what = process.argv[2];
if (what !== 'android' && what !== 'ios') {
  console.error('node scripts/phone.mjs android | ios');
  process.exit(1);
}
if (!existsSync(at('dist', 'index.html'))) {
  console.error('Nothing built yet: npm run build first.');
  process.exit(1);
}
const { version } = JSON.parse(read(at('package.json')));
const build = String(Math.max(1, parseInt(process.env.APP_BUILD || '1', 10) || 1));
const ads = process.env.ADMOB_APP || '';
const DARK = '#0C0D10';

const cap = (...a) => execFileSync(process.execPath, [at('node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), ...a], { cwd: ROOT, stdio: 'inherit' });
cap(existsSync(at(what)) ? 'sync' : 'add', what);

/** The stick on its own, one colour: what Android wants for its notifications, and for icons that go with the wallpaper. */
const stick = (box, k) => {
  const o = (box - 24 * k) / 2;
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${box}dp"
    android:height="${box}dp"
    android:viewportWidth="${box}"
    android:viewportHeight="${box}">
    <group android:translateX="${o}" android:translateY="${o}" android:scaleX="${k}" android:scaleY="${k}">
        <group android:pivotX="12" android:pivotY="12" android:rotation="38">
            <path android:strokeColor="#FFFFFFFF" android:strokeWidth="1.9" android:strokeLineJoin="round" android:pathData="M12 13.2L8.6 9.8C6.4 6.6 7.4 1.6 12 1.6C16.600 1.6 17.600 6.6 15.4 9.8Z" />
            <path android:strokeColor="#FFFFFFFF" android:strokeWidth="2.3" android:strokeLineCap="round" android:pathData="M12 13.6L12 22.4" />
            <path android:strokeColor="#FFFFFFFF" android:strokeWidth="1" android:pathData="M10.4 2.2L10.4 11.2M13.6 2.2L13.6 11.2M7.8 5.2L16.2 5.2M8.2 8.4L15.8 8.4" />
        </group>
    </group>
</vector>
`;
};

function android() {
  const res = (...p) => at('android', 'app', 'src', 'main', 'res', ...p);
  const app = at('android', 'app', 'build.gradle');
  const man = at('android', 'app', 'src', 'main', 'AndroidManifest.xml');

  put(at('android', 'app', 'src', 'main', 'java', 'app', 'concretelax', 'MainActivity.java'), read(kit('MainActivity.java')));
  // a game (Android puts those where people look for games, and lets them stay sideways on a tablet)
  change(man, [
    ['        android:allowBackup="true"\n', '        android:allowBackup="true"\n        android:appCategory="game"\n        android:isGame="true"\n        android:hardwareAccelerated="true"\n'],
    // (the keyboard goes over the top: src/ui/typing.ts gets things out of its way)
    ['            android:launchMode="singleTask"\n', '            android:launchMode="singleTask"\n            android:screenOrientation="sensorLandscape"\n            android:windowSoftInputMode="adjustNothing"\n'],
  ]);
  // links of ours open it: concretelax://party (src/links.ts)
  change(man, [
    [
      '            </intent-filter>\n',
      `            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="concretelax" />
            </intent-filter>
`,
    ],
  ]);
  if (ads) change(man, [['    </application>', `        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${ads}" />\n    </application>`]]);

  // dark from the first moment, and out past the camera hole
  put(
    res('values', 'styles.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">
        <item name="colorPrimary">${DARK}</item>
        <item name="colorPrimaryDark">${DARK}</item>
        <item name="colorAccent">#FFE14A</item>
        <item name="android:windowBackground">@color/dark</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="AppTheme">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/dark</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>
</resources>
`,
  );
  put(res('values', 'colors.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="dark">${DARK}</color>\n</resources>\n`);
  put(res('drawable', 'ic_stat_lax.xml'), stick(24, 0.96));
  put(res('drawable', 'ic_launcher_mono.xml'), stick(108, 2.35));

  // the icon. Android cuts it to whatever shape the phone likes: the middle two thirds of a bigger picture
  const full = decode(readFileSync(at('store', 'appstore-1024.png')));
  const mask = decode(readFileSync(at('public', 'icon-maskable-512.png')));
  for (const [d, n] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    put(res(`mipmap-${d}`, 'ic_launcher.png'), encode(cut(full, 48 * n)));
    put(res(`mipmap-${d}`, 'ic_launcher_round.png'), encode(cut(full, 48 * n, 1, true)));
    put(res(`mipmap-${d}`, 'ic_launcher_foreground.png'), encode(cut(mask, 108 * n, 0.76)));
  }
  const icon = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_mono" />
</adaptive-icon>
`;
  put(res('mipmap-anydpi-v26', 'ic_launcher.xml'), icon);
  put(res('mipmap-anydpi-v26', 'ic_launcher_round.xml'), icon);
  put(res('values', 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FF9A1F</color>\n</resources>\n`);

  // the one you try out: next to the real one, not instead of it, and it goes in over the last one you tried (always the same key,
  // and no secret: it only ever opens that)
  put(at('android', 'app', 'src', 'debug', 'res', 'values', 'strings.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">Concrete Lax (test)</string>\n    <string name="title_activity_main">Concrete Lax (test)</string>\n</resources>\n`);

  // its number, and the store's key when there is one
  swap(app, /versionCode \d+/, `versionCode ${build}`);
  swap(app, /versionName "[^"]*"/, `versionName "${version}"`);
  change(app, [
    [
      '    buildTypes {\n        release {\n',
      `    signingConfigs {
        test {
            storeFile file('../../scripts/phone/test.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        store {
            def ks = System.getenv('ANDROID_KEYSTORE_FILE')
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD') ?: System.getenv('ANDROID_KEYSTORE_PASSWORD')
            }
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix '.test'
            signingConfig signingConfigs.test
        }
        release {
            if (System.getenv('ANDROID_KEYSTORE_FILE')) signingConfig signingConfigs.store
`,
    ],
  ]);
}

function ios() {
  const app = (...p) => at('ios', 'App', 'App', ...p);
  const proj = at('ios', 'App', 'App.xcodeproj', 'project.pbxproj');
  const info = app('Info.plist');

  for (const f of ['MainViewController.swift', 'PrivacyInfo.xcprivacy', 'App.entitlements']) put(app(f), read(kit(f)));
  change(app('SceneDelegate.swift'), [['rootViewController = CAPBridgeViewController()', 'rootViewController = MainViewController()']]);
  change(app('Base.lproj', 'Main.storyboard'), [['customClass="CAPBridgeViewController" customModule="Capacitor"', 'customClass="MainViewController" customModule="App" customModuleProvider="target"']]);

  // Xcode keeps a list of every file it's to use
  const REF = { swift: 'C0AC4E7E0000000000000001', privacy: 'C0AC4E7E0000000000000002', ent: 'C0AC4E7E0000000000000003' };
  const USE = { swift: 'C0AC4E7E0000000000000011', privacy: 'C0AC4E7E0000000000000012' };
  change(proj, [
    [
      '/* End PBXBuildFile section */',
      `		${USE.swift} /* MainViewController.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${REF.swift} /* MainViewController.swift */; };
		${USE.privacy} /* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile; fileRef = ${REF.privacy} /* PrivacyInfo.xcprivacy */; };
/* End PBXBuildFile section */`,
    ],
    [
      '/* End PBXFileReference section */',
      `		${REF.swift} /* MainViewController.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = MainViewController.swift; sourceTree = "<group>"; };
		${REF.privacy} /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference; lastKnownFileType = text.xml; path = PrivacyInfo.xcprivacy; sourceTree = "<group>"; };
		${REF.ent} /* App.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = App.entitlements; sourceTree = "<group>"; };
/* End PBXFileReference section */`,
    ],
    [
      '				504EC3071FED79650016851F /* AppDelegate.swift */,\n',
      `				504EC3071FED79650016851F /* AppDelegate.swift */,
				${REF.swift} /* MainViewController.swift */,
				${REF.privacy} /* PrivacyInfo.xcprivacy */,
				${REF.ent} /* App.entitlements */,
`,
    ],
    ['				504EC3081FED79650016851F /* AppDelegate.swift in Sources */,\n', `				504EC3081FED79650016851F /* AppDelegate.swift in Sources */,\n				${USE.swift} /* MainViewController.swift in Sources */,\n`],
    ['				50B271D11FEDC1A000F3C39B /* public in Resources */,\n', `				50B271D11FEDC1A000F3C39B /* public in Resources */,\n				${USE.privacy} /* PrivacyInfo.xcprivacy in Resources */,\n`],
  ]);
  let p = read(proj);
  if (!p.includes('CODE_SIGN_ENTITLEMENTS')) p = p.replaceAll('				CODE_SIGN_STYLE = Automatic;\n', '				CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n				CODE_SIGN_STYLE = Automatic;\n');
  p = p.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`);
  put(proj, p);

  const say = {
    UISupportedInterfaceOrientations: ['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft'],
    'UISupportedInterfaceOrientations~ipad': ['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft'],
    UIRequiredDeviceCapabilities: ['arm64'],
    UIRequiresFullScreen: true,
    UIStatusBarHidden: true,
    LSApplicationCategoryType: 'public.app-category.sports-games',
    // (nothing of its own: only what the phone does for any web page)
    ITSAppUsesNonExemptEncryption: false,
    NSPhotoLibraryAddUsageDescription: 'To keep the clips and pictures you save from the game.',
    ...(ads
      ? {
          GADApplicationIdentifier: ads,
          NSUserTrackingUsageDescription: 'The game is paid for by ads. If you allow this, the ones you see have more to do with you.',
        }
      : {}),
  };
  let s = read(info);
  const xml = (v) => (v === true ? '<true/>' : v === false ? '<false/>' : Array.isArray(v) ? `<array>${v.map((x) => `\n\t\t<string>${x}</string>`).join('')}\n\t</array>` : `<string>${v}</string>`);
  for (const [k, v] of Object.entries(say)) {
    const was = new RegExp(`(<key>${k.replace(/[~]/g, '\\$&')}</key>\\s*)(<true/>|<false/>|<string>[^<]*</string>|<array>[\\s\\S]*?</array>)`);
    s = was.test(s) ? s.replace(was, (_, key) => key + xml(v)) : s.replace(/<\/dict>\s*<\/plist>\s*$/, () => `\t<key>${k}</key>\n\t${xml(v)}\n</dict>\n</plist>\n`);
  }
  // links of ours open it: concretelax://party (src/links.ts)
  if (!s.includes('CFBundleURLTypes'))
    s = s.replace(/<\/dict>\s*<\/plist>\s*$/, () => '\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>app.concretelax</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>concretelax</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n</dict>\n</plist>\n');
  if (ads && !s.includes('SKAdNetworkItems'))
    s = s.replace(/<\/dict>\s*<\/plist>\s*$/, () => '\t<key>SKAdNetworkItems</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>SKAdNetworkIdentifier</key>\n\t\t\t<string>cstr6suwn9.skadnetwork</string>\n\t\t</dict>\n\t</array>\n</dict>\n</plist>\n');
  put(info, s);

  // the icon, and what's there before the game is
  put(app('Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'), readFileSync(at('store', 'appstore-1024.png')));
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) put(app('Assets.xcassets', 'Splash.imageset', f), readFileSync(at('store', 'splash-2732.png')));
  swap(app('Base.lproj', 'LaunchScreen.storyboard'), /<color key="backgroundColor"[^>]*\/>/, '<color key="backgroundColor" red="0.047" green="0.051" blue="0.063" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>');
}

(what === 'android' ? android : ios)();
console.log(`\n${what}/ is ready: Concrete Lax ${version} (${build})${ads ? ', with ads' : ''}`);
