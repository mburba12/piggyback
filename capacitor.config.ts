import type { CapacitorConfig } from "@capacitor/cli";

/**
 * App Store / Google Play shell (DECISIONS #1, #129, #130). The app is the live website in a
 * native frame: it opens /welcome (logo + Log in), which sends signed-in people on to /home.
 * Point a test build at another server with CAP_SERVER_URL=https://... npx cap sync
 */
const server = process.env.CAP_SERVER_URL ?? "https://piggybackdeliveryapp.com";

const config: CapacitorConfig = {
  appId: "com.piggybackdelivery.app",
  appName: "Piggyback",
  webDir: "native/www", // only the offline fallback page; everything else loads from the server
  server: {
    url: `${server}/welcome`,
    cleartext: false,
    errorPath: "index.html",
  },
  // The site checks for this to keep the marketing homepage and store badges out of the app.
  // PiggybackPush marks builds that include Firebase (google-services.json). Android builds without it
  // must never ask for push, or the app crashes; the test build sets CAP_PUSH=0 when Firebase isn't set up.
  appendUserAgent: process.env.CAP_PUSH === "0" ? "PiggybackApp" : "PiggybackApp PiggybackPush",
  backgroundColor: "#fcf2d1",
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#fcf2d1", showSpinner: false },
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
  ios: { contentInset: "automatic" },
  android: { allowMixedContent: false },
};

export default config;
