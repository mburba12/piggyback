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

## Push notifications (decision 131)

Every in-app notification (`notify()`) is also pushed to the member's phones. The app asks for
permission after sign-in and sends its token to `/api/push/register`. Tapping a notification opens its page.
Push stays off until the keys below are set, and nothing else breaks without them.

**Database:** run `prisma/sql/2026-12-05-push-devices.sql` in the Neon SQL Editor once.

**Android (Firebase, free):**
1. console.firebase.google.com → Add project → Add app → Android, package `com.piggybackdelivery.app`.
2. Download `google-services.json` into `android/app/`. **Required before any Android build that's
   handed out** — without it the app crashes when it asks for notification permission.
3. Project settings → Service accounts → Generate new private key. Put the whole JSON, on one line,
   in Vercel as `FIREBASE_SERVICE_ACCOUNT`.

**iPhone (Apple developer account):**
1. developer.apple.com → Keys → + → enable Apple Push Notifications service → download `AuthKey_XXXX.p8`
   (only downloadable once; keep it safe).
2. Vercel: `APNS_KEY` (file contents), `APNS_KEY_ID` (the key's ID), `APNS_TEAM_ID` (top right of the
   developer account). `APNS_SANDBOX=1` only while testing builds run from Xcode.
3. In Xcode: target App → Signing & Capabilities → + Capability → Push Notifications.

Redeploy Vercel after adding the variables.

## Try the app on a computer

`.\scripts\Open-AppPreview.ps1` opens a phone-sized app window that the site treats as the store app
(same welcome screen, login and feed). Add `-Local` for the dev server, `-Url https://piggyback-jmsz.vercel.app`
when a network blocks the domain, or `-Android` for an Android phone shape. It keeps its own sign-in.
Push notifications, the camera prompt and native back-button behavior need a real phone.

## Android test file from the cloud

GitHub builds an installable test app (`Piggyback-test.apk`) whenever the app shell changes on main,
or by hand under **Actions → Android test build → Run workflow** (you can point it at another site there).
Get it from the repository's **Releases → Android test build** on the phone, open it, and allow
"install unknown apps" when Android asks. It's a debug build for testing, not the Play Store file.
Add the Firebase file as a repository secret named `GOOGLE_SERVICES_JSON` (Settings → Secrets → Actions)
to include push notifications; without it push is simply off.
