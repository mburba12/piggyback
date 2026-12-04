# Piggyback store apps (Capacitor)

The iPhone and Android apps are a native frame around the live site. They open
`https://piggybackdeliveryapp.com/welcome` (logo + Log in button); signed-in people go straight to /home (DECISIONS #129, #130).
Site changes reach the apps with each Vercel deploy. Rebuild and resubmit only when something
native changes (icons, permissions, plugins, app name, version).

| | |
|---|---|
| App ID | `com.piggybackdelivery.app` (permanent once published) |
| Config | `capacitor.config.ts` (server URL, user agent `PiggybackApp`, splash colors) |
| Offline page | `native/www/index.html` (shown when the site can't load) |
| Icon/splash sources | `assets/` → regenerate with `npx capacitor-assets generate --iconBackgroundColor '#fcf2d1' --splashBackgroundColor '#fcf2d1' --splashBackgroundColorDark '#fcf2d1'` (then delete the `icons/` folder and `public/manifest.webmanifest` it also writes) |
| Permissions | Camera (QR handoff, receipts), photos (screenshots), location while running a trip |

After changing the config or plugins: `npx cap sync`.
Test against another server: `CAP_SERVER_URL=https://piggyback-jmsz.vercel.app npx cap sync`.

## Android (works on this Windows PC)

1. Install Android Studio. Open the `android` folder.
2. Run on a phone or emulator with the ▶ button.
3. Release: Build → Generate Signed App Bundle → create an upload key. **Back up the key file and
   passwords somewhere safe** — losing them blocks future updates.
4. Upload the `.aab` in the Play Console (Google Play developer account, $25 once). New personal
   accounts must run a closed test (12+ testers, 14 days) before going public.

## iPhone (needs a Mac or a cloud build)

1. Apple Developer Program, $99/year, enrolled as PIGGYBACK DELIVERY LLC (needs the D-U-N-S number).
2. On a Mac: install Xcode, run `npx cap open ios`, set the Team under Signing, then Product → Archive → Distribute.
   No Mac: a cloud builder such as Codemagic or Ionic Appflow builds the `ios` folder.
3. In App Store Connect: create the app with bundle ID `com.piggybackdelivery.app`, add screenshots,
   privacy answers (camera, photos, location, email, payments), and the support/privacy URLs
   (`/legal/privacy`).

## Before submitting

- Apple rejects apps that are only a website in a frame (guideline 4.2). Add native features before
  the first iOS submission: push notifications for trip/order updates is the planned one.
- Swap the homepage store badges' placeholder links (`src/lib/app-links.ts`) for the real listings.
- Bump the version (Android `versionCode`/`versionName` in `android/app/build.gradle`, iOS in Xcode) for each upload.
