// Native wrapper config. See README "Phone builds".
const config = {
  appId: 'app.concretelax',
  appName: 'Concrete Lax',
  webDir: 'dist',
  backgroundColor: '#0c0d10',
  // iPads otherwise ask for the computer version of a page, and that takes no notice of how wide it says it is (src/fit.ts)
  ios: { preferredContentMode: 'mobile' },
};

export default config;
