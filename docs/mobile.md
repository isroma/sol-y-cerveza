# Mobile (iOS and Android)

The iOS and Android apps are [Capacitor](https://capacitorjs.com/) shells around the same web build that GitHub Pages serves (see [ADR-0001](adr/0001-architecture.md)). The native projects live in `web/ios/` and `web/android/`, and `web/capacitor.config.ts` holds the shared settings:

- App ID (bundle ID / application ID): `io.github.isroma.solycerveza`
- App name: `Sol y Cerveza`
- Web assets: `web/dist`, the Vite output. `base: './'` in `vite.config.ts` keeps asset paths relative, which the WebView needs.

The native projects are committed. Their build outputs and the web assets copied into them are not (see `web/ios/.gitignore` and `web/android/.gitignore`).

## Local setup

Requirements for Capacitor 8:

- Node from `.nvmrc`, as for the web app.
- iOS: macOS with Xcode 26.0 or newer, plus an iOS Simulator runtime (Xcode > Settings > Components). The iOS project uses Swift Package Manager, so CocoaPods is not needed.
- Android: Android Studio 2025.2.1 (Otter) or newer, which ships the JDK 21 that Capacitor 8 needs, and an Android SDK with API 36. To build from the command line, set `ANDROID_HOME` (usually `~/Library/Android/sdk` on macOS) and `JAVA_HOME` to a JDK 21.

## Everyday commands

Run them from `web/`:

```sh
npm ci
npm run build           # web app into dist/
npx cap sync            # copy dist/ and the plugin config into ios/ and android/
npx cap open ios        # open the project in Xcode
npx cap open android    # open the project in Android Studio
```

Run `npm run build && npx cap sync` after every web change you want to see in the apps. `npx cap sync ios` or `npx cap sync android` syncs only one platform.

To run the app:

- iOS Simulator: in Xcode, pick the `App` scheme and a simulator, then Run. Or, from the terminal, `npx cap run ios` and choose a simulator.
- Android emulator: create a virtual device in Android Studio (Device Manager), then Run. Or `npx cap run android` and choose the emulator.

Live reload against the Vite dev server is possible (`server.url` in the Capacitor config), but it is not set up yet.

## Icons and splash screens

The app icons and splash screens are the mark from `web/public/favicon.svg` on the brand cream (`#FFF4DC`, the adaptive icon background in `android/app/src/main/res/values/ic_launcher_background.xml`), made in #89:

- iOS: `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024 px, opaque) and the three `Splash.imageset` images (2732 px).
- Android: `ic_launcher`, `ic_launcher_round` and the adaptive `ic_launcher_foreground` in every `mipmap-*`, and `splash.png` in every `drawable*`. Android 12 and later ignore `splash.png` and draw the launcher icon on `windowSplashScreenBackground` (`AppTheme.NoActionBarLaunch` in `values/styles.xml`), which uses the same cream.

When the mark changes, regenerate these at the same sizes as well as the web icons (`npm run brand-images` covers only `web/public/`).

## Status bar and safe areas

The page is drawn edge to edge (`viewport-fit=cover` in `web/index.html`), and the phone layout pads the header and the time bar with `env(safe-area-inset-*)`. On the website this only matters on iPhones; in the apps it keeps the header clear of the status bar and the time bar clear of the home indicator.

The app's day and night themes follow the sun, not the device's dark mode, so `web/src/native/systemBars.ts` sets the status and navigation bar icons from the theme (Capacitor's core `SystemBars`): dark icons over the white day header, light ones at night. Android WebViews before Chromium 140 can't draw under the bars, so Capacitor pads them, and the bars show the native window background, which follows the device. The page sees a top inset of 0 there, and the icons follow the device too (`SystemBarsStyle.Default`). Current Android System WebView and every iOS version take the edge-to-edge path.

To check both paths locally there are two emulators: an Android 36 image (WebView 133, padded) and an Android 37 image (WebView 145, edge to edge).

## Location

The map's locate button follows the device through `web/src/native/location.ts`: `navigator.geolocation` on the website, and the native `@capacitor/geolocation` plugin in the apps, loaded only there. Through the WebView, iOS would ask twice, once for the app and once more for "localhost". The plugin asks once, with the system prompt.

- iOS: `NSLocationWhenInUseUsageDescription` in `ios/App/App/Info.plist` ("Para centrar el mapa en ti y ver las terrazas cercanas. Tu ubicación no sale del móvil."). Location is only asked for while the app is in use, never in the background.
- Android: `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` in `AndroidManifest.xml`, with GPS hardware optional. Android asks on the first tap and lets the visitor choose approximate or precise.

To test it, set a position in Badajoz: `xcrun simctl location <device> set 38.8790,-6.9706` on iOS, or `adb emu geo fix -6.9706 38.8790` on Android.

## What CI builds

`.github/workflows/mobile.yml` runs on every PR that touches `web/`, `.nvmrc` or the workflow, on the same paths on `main`, and by hand (Actions → Mobile → Run workflow). It is not a required check: native toolchains are slow and runner image updates can break them, so a red Mobile run doesn't block a web change, but fix it before the next mobile PR. Both jobs build the web app and run `npx cap sync` for their platform, then:

- `android` (Ubuntu, JDK 21): `./gradlew assembleDebug`, and uploads the debug APK as the `sol-y-cerveza-debug-apk` artifact (kept 14 days). You can install it on a device or emulator with `adb install app-debug.apk`.
- `ios` (macOS 26, the runner's default Xcode): `xcodebuild` for the iOS Simulator with code signing disabled. It checks that the project compiles. It does not produce an installable artifact.

## Out of scope for now

- Store distribution, which will need:
  - an Apple Developer Program membership, a distribution certificate and provisioning profile, and an App Store Connect record for the bundle ID;
  - a Google Play Console account and an upload keystore (Play App Signing), with the release build signed in CI from GitHub secrets;
  - store listings, a privacy policy and the location permission justification (the iOS string is in `Info.plist`).
