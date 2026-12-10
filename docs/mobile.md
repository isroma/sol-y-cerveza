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

### Android without Android Studio

The owner's Mac builds and runs the Android app from the terminal only (set up 2026-12-07):

```sh
brew install openjdk@21                      # keg-only: the default java is unchanged
brew install --cask android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@21 ANDROID_HOME=$HOME/Library/Android/sdk
yes | sdkmanager --sdk_root=$ANDROID_HOME --licenses
sdkmanager --sdk_root=$ANDROID_HOME platform-tools "platforms;android-36" "build-tools;36.0.0" emulator \
  "system-images;android-36;google_apis;arm64-v8a" "system-images;android-37.0;google_apis;arm64-v8a" "cmdline-tools;latest"
avdmanager create avd -n syc_pixel   -k "system-images;android-36;google_apis;arm64-v8a"   -d pixel_8
avdmanager create avd -n syc_pixel37 -k "system-images;android-37.0;google_apis;arm64-v8a" -d pixel_8
```

`syc_pixel` (Android 36) ships System WebView 133, which Capacitor pads below the system bars. `syc_pixel37` (Android 37) ships WebView 145, which draws edge to edge, as current phones do ([Status bar and safe areas](#status-bar-and-safe-areas)). Neither image has the Play Store, so their WebView never updates.

Run the emulator headless with `-gpu swangle_indirect` (SwiftShader through ANGLE): `$ANDROID_HOME/emulator/emulator -avd syc_pixel37 -no-window -no-audio -gpu swangle_indirect`. With `-gpu swiftshader_indirect` the map froze on Android 37, and with `-gpu host` the WebView's GPU process crashed (`Chrome runs only on top of OpenGL ES`). Both are emulator problems, not the app's. Right after boot the emulator may have no network for a few seconds, and the map shows "No se ha podido cargar el mapa" until you relaunch the app.

The same Mac also builds another project's iOS game. This project uses its own simulator, "SyC iPhone" (`xcrun simctl create "SyC iPhone" com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-26-5`), and keeps its DerivedData in `web/ios/App/build/` (gitignored).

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

Or, entirely from the terminal (what agents do):

```sh
# Build with the API features on, as CI builds the site (build-pages.yml):
VITE_PRICES_API=https://sol-y-cerveza-api.solycerveza.workers.dev VITE_TURNSTILE_SITE_KEY=0x4AAAAAAGPhSihcHDHipx55 npm run build
npx cap sync
# iOS
(cd ios/App && xcodebuild build -project App.xcodeproj -scheme App -configuration Debug \
  -destination 'platform=iOS Simulator,name=SyC iPhone' -derivedDataPath build CODE_SIGNING_ALLOWED=NO)
xcrun simctl install "SyC iPhone" ios/App/build/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl launch "SyC iPhone" io.github.isroma.solycerveza
# Android
(cd android && ./gradlew assembleDebug)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n io.github.isroma.solycerveza/.MainActivity
```

Without `VITE_PRICES_API` and `VITE_TURNSTILE_SITE_KEY` the apps show only the prices in `terraces.json`, and no suggestion forms. The apps call the live API from `capacitor://localhost` (iOS) and `https://localhost` (Android), which `ALLOWED_ORIGINS` in `api/wrangler.toml` allows. JavaScript console messages show in `adb logcat` under `Capacitor/Console` on Android, and in Xcode's console on iOS.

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

## App behaviour

What makes the apps behave like apps rather than a web page:

- **Android's back button** closes what's on top first: the card's back, then the card, the menu, the info panel, the city menu, the move or add picker and the tour, the latest opened first. With nothing open it leaves the app. `web/src/native/backButton.ts` keeps the stack: a component calls `useBackButton(open, close)`, and `@capacitor/app` (loaded only in the apps) delivers the button. Without that listener Capacitor closes the app at once, whatever is open. Anything new that opens over the map should call `useBackButton` too.
- **Portrait only on phones.** In landscape a phone leaves about 170 pt between the header and the time bar, too little for the map and the card. `UISupportedInterfaceOrientations` allows only portrait on iPhone (iPad keeps all four), and the Android activity sets `screenOrientation="portrait"`, which Android 16 ignores on large screens. The website still rotates.
- **No text selection.** A long press doesn't select text or show Copy / Look Up: `main.tsx` adds `native-app` to `<html>` in the apps, and `styles/base.css` turns selection off except in fields.
- **The search field** has autocorrect, autocapitalisation and spellcheck off on every platform. iOS used to turn "meson" into "Rain", and left its suggestion bubble over the map after the menu closed.
- **The keyboard** shrinks the WebView instead of covering the page (`@capacitor/keyboard`, `resize: native` in `capacitor.config.ts`), so a panel at the bottom (adding a bar, the card's price) stays above it. The WebView's own scroll is off on iOS (`ios.scrollEnabled: false`): the layout fills the screen and its lists scroll inside, and with it on, iOS scrolled the whole page up for the keyboard and left it there. `web/src/native/keyboard.ts` keeps iOS's ✓ bar above the keyboard, which the plugin hides by default, because the price field's decimal pad has no return key.
- **Links** (the credits, "Privacidad", which the website opens in the same tab) open in the system browser, with the platform's way back to the app.

## Location

The map's locate button follows the device through `web/src/native/location.ts`: `navigator.geolocation` on the website, and the native `@capacitor/geolocation` plugin in the apps, loaded only there. Through the WebView, iOS would ask twice, once for the app and once more for "localhost". The plugin asks once, with the system prompt. The app asks as the map opens on the first launch (and on later launches unless the visitor refused), and opens on the visitor when they are in Badajoz (`locationPermission()` reads the permission with the plugin's `checkPermissions`; precise or approximate both count; `web/src/map/locatedBefore.ts` remembers a refusal, #615). After a refusal only the locate button asks again.

- iOS: `NSLocationWhenInUseUsageDescription` in `ios/App/App/Info.plist` ("Para centrar el mapa en ti y ver las terrazas cercanas. Tu ubicación no sale del móvil."). Location is only asked for while the app is in use, never in the background.
- Android: `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` in `AndroidManifest.xml`, with GPS hardware optional. Android asks as the app first opens and lets the visitor choose approximate or precise.

To test it, set a position in Badajoz: `xcrun simctl location <device> set 38.8790,-6.9706` on iOS, or `adb emu geo fix -6.9706 38.8790` on Android.

## Data in the apps

The apps load `data/` from the live site, `https://isroma.github.io/sol-y-cerveza/data/` (`LIVE_DATA_BASE` in `web/src/data/dataUrl.ts`), not from the copy built into them:

- A Publish reaches the apps as soon as Pages deploys it, with no new app release.
- `trees.json`, `buildings.json` and `bridge-mesh.json` exist only on the deployed site (the Pages deploy copies them from the `height-tiles` branch). Built locally or in CI the app has none of them, and without the live site it would draw the basemap's flat buildings and no tree crowns or shadows.
- GitHub Pages sends `Access-Control-Allow-Origin: *` and `Cache-Control: max-age=600`.
- Offline, `terraces.json` falls back to the copy in the app (`loadTerraces` in `web/src/data/terraces.ts`). The LiDAR files come from the WebView's HTTP cache if it still has them, and otherwise don't load, as before.

The API (prices, sun corrections, suggestions) is the live Worker whenever the app is built with `VITE_PRICES_API` and `VITE_TURNSTILE_SITE_KEY` ([Everyday commands](#everyday-commands)).

## What CI builds

`.github/workflows/mobile.yml` runs on every PR that touches `web/`, `.nvmrc`, the workflow or `scripts/check-app-version.sh`, on the same paths on `main`, on every `v*` tag, and by hand (Actions → Mobile → Run workflow). It is not a required check: native toolchains are slow and runner image updates can break them, so a red Mobile run doesn't block a web change, but fix it before the next mobile PR. The native jobs build the web app and run `npx cap sync` for their platform, fail if that changed any file in `web/android` or `web/ios` (a Capacitor or plugin bump committed without its `npx cap sync`), then build with the CI build number:

- `version` (Ubuntu): `scripts/check-app-version.sh` ([Versions](#versions)).
- `android` (Ubuntu, JDK 21): `./gradlew assembleDebug`, and uploads the debug APK as the `sol-y-cerveza-debug-apk` artifact (kept 14 days). You can install it on a device or emulator with `adb install app-debug.apk`.
- `ios` (macOS 26, the runner's default Xcode): `xcodebuild` for the iOS Simulator with code signing disabled. It checks that the project compiles. It does not produce an installable artifact.

## Versions

The app has one version and one build number, and neither is edited in the native projects:

- **Version** (iOS `CFBundleShortVersionString`, Android `versionName`): `version` in `web/package.json`, `MAJOR.MINOR.PATCH`. Android's `app/build.gradle` reads it at build time. iOS can't, so `MARKETING_VERSION` in `project.pbxproj` is a copy that `npm version` keeps in step (the `version` script runs `web/scripts/sync-app-version.mjs`).
- **Build number** (iOS `CFBundleVersion`, Android `versionCode`): the Mobile workflow's run number plus `BUILD_NUMBER_OFFSET` (`.github/workflows/mobile.yml`), passed as `CURRENT_PROJECT_VERSION=` to `xcodebuild` and `-PversionCode=` to Gradle. Run numbers only go up, so every CI build, a `v*` tag's included, gets a higher build number than the one before. Local builds are 1. If the run number ever restarts (the workflow renamed or recreated), raise the offset above the last build uploaded to the stores.

To bump the version, from `web/` on a branch:

```sh
npm version minor --no-git-tag-version   # or patch, major, or an exact 1.2.0
```

It updates `package.json`, `package-lock.json` and `project.pbxproj`; commit them in a PR. `scripts/check-app-version.sh` (the Mobile workflow's `version` job) fails when the iOS copy differs from `package.json` or a native project stops reading these sources.

## Out of scope for now

- Store distribution, which will need:
  - an Apple Developer Program membership, a distribution certificate and provisioning profile, and an App Store Connect record for the bundle ID;
  - a Google Play Console account and an upload keystore (Play App Signing), with the release build signed in CI from GitHub secrets;
  - store listings, a privacy policy and the location permission justification: ready in [store-listing.md](store-listing.md), with the privacy manifest (`ios/App/App/PrivacyInfo.xcprivacy`) and the Data safety answers.
