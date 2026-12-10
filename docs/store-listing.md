# Store listing and privacy answers

The single place for what the App Store and Google Play ask: listing text, the location permission, the privacy answers and the screenshots. Copy from here into App Store Connect and the Play Console; don't edit a console without updating this file in the same PR.

Three things must say the same: this file, the iOS privacy manifest (`web/ios/App/App/PrivacyInfo.xcprivacy`) and README's [Privacy](../README.md#privacy) section. When what the app stores, sends or what the API keeps changes, update all three together (the rule in CLAUDE.md already covers README).

The listing text is visitor-facing, so it is in Spanish, like the app. The primary localisation is Spanish (Spain) on both stores.

## App identity

| Field | Value |
| --- | --- |
| Name (both stores) | Sol y Cerveza |
| Bundle ID / application ID | `io.github.isroma.solycerveza` |
| Primary language | Español (España) |
| Category | App Store: Food & Drink (secondary: Travel). Play: Food & Drink |
| Price | Free, no in-app purchases, no ads |
| Privacy policy URL | `https://github.com/isroma/sol-y-cerveza#privacy` (README's Privacy section; the same link as "Privacidad" in the app, `PRIVACY_URL` in `web/src/map/MapControls.tsx`) |
| Support URL | `https://github.com/isroma/sol-y-cerveza/issues` |
| Marketing URL | `https://isroma.github.io/sol-y-cerveza/` |
| Copyright (App Store) | © 2026 isroma |

The privacy policy anchor comes from the `## Privacy` heading; renaming that heading breaks both store listings and the app's link.

## Listing text

**Subtitle** (App Store, ≤ 30 characters): `Terrazas al sol en Badajoz`

**Short description** (Play, ≤ 80 characters): `Qué terrazas de Badajoz tienen sol ahora, y cuánto cuesta allí la caña.`

**Promotional text** (App Store, ≤ 170 characters, can change without a review): `Arrastra la barra de la hora y mira cómo se mueve la sombra por las terrazas de Badajoz.`

**Keywords** (App Store, ≤ 100 characters, comma-separated without spaces; the name's words already count): `terraza,terrazas,sombra,caña,tercio,bar,bares,mapa,precio,tapas,Extremadura,hora,soleado`

**Description** (both stores; Play allows 4000 characters, the App Store 4000):

```text
¿Qué terraza de Badajoz tiene sol ahora mismo? ¿Y cuánto cuesta allí la caña?

Sol y Cerveza calcula, terraza a terraza, si le da el sol o la sombra hoy, a la hora que elijas. Arrastra la barra de la hora y mira cómo se mueve la sombra de los edificios y los árboles por la ciudad.

• Sol o sombra en cada terraza, hoy, a cualquier hora del día.
• Un mapa en 3D de Badajoz, con sus edificios, sus árboles y sus sombras.
• El día de cada terraza de un vistazo: cuándo llega el sol y cuánto se queda.
• Precios de la caña y de los tercios por marca, del propio bar o en los que coinciden varios visitantes (marcados con «~»).
• Sugiere un cambio desde cualquier ficha: un precio, un bar que se ha movido o ha cerrado, o uno que falta.
• Funciona sin conexión en las zonas que ya has visto.

Sin cuentas, sin publicidad y sin cookies. Tu ubicación solo se usa en el móvil, para centrar el mapa en ti.

Las sombras salen de los datos LiDAR del PNOA (© Instituto Geográfico Nacional) y los bares, de OpenStreetMap (© colaboradores de OpenStreetMap) y otras fuentes abiertas. Es un proyecto personal y de código abierto.
```

**What's new**: written by hand for each release from the `feat` and `fix` commits on `main` since the previous release, in Spanish, a few short lines. For the first release: `Primera versión.`

## Location permission

The app uses location only while it is open, to centre the map on the visitor and open on them when they are in Badajoz. The position never leaves the device ([Location](mobile.md#location)).

- iOS asks with `NSLocationWhenInUseUsageDescription` in `web/ios/App/App/Info.plist`: "Para centrar el mapa en ti y ver las terrazas cercanas. Tu ubicación no sale del móvil." No "Always" permission, no background mode.
- Android declares `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION`, foreground only. There is no `ACCESS_BACKGROUND_LOCATION`, so Play's background-location declaration does not apply. If a reviewer asks, the justification is the sentence above.

### Permissions, checked

What the apps request (checked for #621; recheck when a plugin is added):

- iOS `Info.plist`: only `NSLocationWhenInUseUsageDescription`. `ITSAppUsesNonExemptEncryption` is `false`: the app uses only the system's HTTPS, which is exempt, so App Store Connect doesn't ask the export-compliance question on each upload.
- Android `AndroidManifest.xml`: `INTERNET` and the two location permissions; GPS hardware is optional. The merged manifest adds `ACCESS_NETWORK_STATE` (from the geolocation plugin's Play services) and AndroidX's `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, both normal permissions the visitor is never asked for. No `AD_ID`.

## Privacy answers

What the apps send, from README's Privacy section:

- **Location**: stays on the device. Neither store counts data processed only on the device as collected.
- **Anonymous usage counters** (`POST /v1/events`, [ADR-0013](adr/0013-anonymous-usage-counters.md)): daily totals of allowlisted events, with no identifier, IP address or anything that ties one count to another.
- **What a visitor chooses to send**: a price, a change to a venue, a missing bar, a sun or shade report. The API stores it with two salted hashes of the IP address and network, to prevent abuse.
- **Cloudflare Turnstile**, the bot check, loads only when a form that sends something opens. Cloudflare uses its signals for that check only.
- **Providers** that serve the requests (GitHub Pages, OpenFreeMap, Cloudflare) see the IP address. They act for us, so neither store counts them as sharing.

### App Store "App Privacy"

- **Do you or your third-party partners collect data from this app?** Yes.
- **Data types**:

  | Data type | Linked to the user? | Used for tracking? | Purposes |
  | --- | --- | --- | --- |
  | Usage Data → Product Interaction | No | No | Analytics |
  | User Content → Other User Content | No | No | App Functionality (includes preventing fraud and abuse) |

  Nothing else: no contact info, location, identifiers, diagnostics or purchases.
- **Tracking**: no. `NSPrivacyTracking` is `false` and there are no tracking domains.
- Resulting label: "Data Not Linked to You: Usage Data, User Content".

`PrivacyInfo.xcprivacy` declares the same two types. Its `NSPrivacyAccessedAPITypes` is empty: neither the app's Swift code nor Capacitor 8 and its plugins (`app`, `geolocation`, `keyboard`) call an API that needs a reason (Capacitor keeps its own settings in files, not `UserDefaults`, and Capacitor's own manifests declare none). Check again when a plugin is added: a plugin that uses such an API ships its own manifest or needs an entry here.

### Google Play "Data safety"

- **Does your app collect or share any of the required user data types?** Yes.
- **Is all of the user data collected by your app encrypted in transit?** Yes (HTTPS only).
- **Which of the following methods of account creation does your app support?** None. Owner mode is the maintainer's tool on the website (`/admin`), not reachable from the app.
- **Can users request that their data is deleted?** Yes, through the repository's issues (README's Privacy section). Play's deletion URL is required only for apps with accounts.
- **Data types**:

  | Category → type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
  | --- | --- | --- | --- | --- | --- |
  | App activity → App interactions | Yes | No | No | Required (the app gives no switch; GPC and DNT aren't set by the apps' WebViews) | Analytics |
  | App activity → Other user-generated content | Yes | No | No | Optional (only what the visitor sends) | App functionality; Fraud prevention, security and compliance |

  Location is not declared: it never leaves the device.
- **Security practices** shown on the listing: data encrypted in transit; users can request deletion.

### Ratings and other questionnaires

- **Age rating** (both stores): the app refers to alcohol throughout (beer prices) but sells none and shows no consumption scenes. Answer "frequent" to alcohol references on Apple's questionnaire, and "references to alcohol: yes, no purchase" on Play's IARC questionnaire; everything else (violence, sex, gambling, user chat, location sharing with others) is no. The stores compute the rating.
- **Target audience** (Play): 18 and over, because of the alcohol references. Not designed for children.
- **Ads** (Play): no ads.
- **App access** (Play) and **Sign-in** (App Store review): all features work without an account; no login details needed.
- **News, health, financial features, government** (Play declarations): no.
- **Content rights** (App Store): the app shows third-party data under its licences (OpenStreetMap ODbL, PNOA LiDAR CC BY 4.0, Overture CDLA-Permissive-2.0, the Junta de Extremadura register CC BY 4.0), credited in the app and README.

## Screenshots and graphics

Portrait only, from the release build on a simulator or emulator, without the debug overlay. Show the map with sun and shade, a venue card with prices, and the time bar.

| Store | Asset | Size | Count |
| --- | --- | --- | --- |
| App Store | iPhone 6.9" screenshots | 1320 × 2868 (or 1290 × 2796) | 1–10, required |
| App Store | iPad 13" screenshots (the app runs on iPad, `TARGETED_DEVICE_FAMILY = "1,2"`) | 2064 × 2752 | 1–10, required |
| App Store | App icon | 1024 × 1024, from the asset catalogue | in the build |
| Play | Phone screenshots | 1080 × 1920 or larger, 9:16; each side 320–3840 px | 2–8, required |
| Play | 7" and 10" tablet screenshots | 9:16 or 16:9, each side 320–3840 px | optional; needed to be featured on tablets |
| Play | Feature graphic | 1024 × 500, JPEG or 24-bit PNG, no transparency | 1, required |
| Play | App icon | 512 × 512, 32-bit PNG, ≤ 1 MB | 1, required |

Smaller App Store sizes are scaled from the 6.9" and 13" sets, so those two are enough.
