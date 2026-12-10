<div align="center">

<img src="web/public/icon-192.png" width="96" alt="">

# Sol y Cerveza

**Which terraces in Badajoz are in the sun right now — and what a caña costs there.**

[![CI](https://github.com/isroma/sol-y-cerveza/actions/workflows/ci.yml/badge.svg)](https://github.com/isroma/sol-y-cerveza/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-isroma.github.io%2Fsol--y--cerveza-f59e0b)](https://isroma.github.io/sol-y-cerveza/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-1f2328)](LICENSE)
[![Data: ODbL](https://img.shields.io/badge/data-ODbL-b45309)](#credits-and-license)

[**Open the app**](https://isroma.github.io/sol-y-cerveza/) · [Watch the 23 s demo](https://github.com/isroma/sol-y-cerveza/releases/tag/demo-2026-11) · [Roadmap](docs/roadmap.md) · [Contributing](CONTRIBUTING.md)

<img src="docs/images/map.jpg" width="240" alt="3D map with buildings, trees and their shadows">&nbsp;
<img src="docs/images/card.jpg" width="240" alt="A terrace card: sun left today, the day strip, caña and tercio prices">&nbsp;
<img src="docs/images/overview.jpg" width="240" alt="The zoomed-out overview: sunny terraces, with the standout spot highlighted">

</div>

## Features

- ☀️ **Sun or shade, terrace by terrace**, for today at any time: drag the time bar and watch the shade move.
- 🏙️ **A 3D map** of Badajoz's buildings and trees from LiDAR, with their shadows cast on the GPU.
- 🍺 **Beer prices** — a caña and tercios by brand — from the owner or agreed by visitors.
- 🗺️ **Every terrace's day at a glance**: when the sun comes, how long it stays.
- ✍️ **Suggest a change** from any card: a price, a moved or closed venue, a missing bar.
- 📴 **Works offline** for the areas you've already seen.

## How it works

```mermaid
flowchart LR
    subgraph offline["pipeline/ · offline, Python"]
        direction TB
        V["Venues<br/>OSM · Overture · Junta register"]
        L["LiDAR surface + terrain<br/>PNOA / CNIG"]
        C["Curated data<br/>terraces · corrections · reviews<br/>prices · sun reports"]
        B(["solycerveza.build"])
        V --> B
        L -->|"360° horizon per terrace"| B
        C --> B
    end

    B --> T[("terraces.json")]

    subgraph app["web/ · static client, TypeScript"]
        direction TB
        S["Sun position<br/>today, at the chosen time"]
        R{"Sun above<br/>the horizon?"}
        O["Sun or shade<br/>per terrace"]
        S --> R --> O
    end

    T --> R
    API["api/ · Cloudflare Worker<br/>prices, suggestions, reports"] <--> app
```

Shade is precomputed as each terrace's horizon: how high the surrounding buildings and trees rise in every direction. The app then only needs the sun's position, which it computes on the device. Prices, suggestions and reports go through a small API (`api/`, a Cloudflare Worker). More in [ADR-0001](docs/adr/0001-architecture.md) and the [data contract](docs/data-contract.md).

## Quick start

You need Node 26 and [uv](https://docs.astral.sh/uv/).

```bash
cd web && npm ci && npm run dev        # http://localhost:5173
```

Local API, admin, owner mode and browser tests: [development guide](docs/development.md).

## Project

|             |                                                               |
| ----------- | ------------------------------------------------------------- |
| `web/`      | The app: Vite, React, TypeScript, MapLibre GL JS              |
| `pipeline/` | Offline data build: venues, terraces, LiDAR horizons (Python) |
| `api/`      | Prices, suggestions and reports: Cloudflare Worker + D1       |
| `docs/`     | Guides, design standards, architecture decisions, research    |

**Status:** the sun/shade map, prices, suggestions, offline use and the admin are built; the iOS and Android apps are back in development, with no store release yet. What's next: [roadmap](docs/roadmap.md).

## Documentation

| Guide                                                                                                              | What's in it                                                    |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| [Development](docs/development.md)                                                                                 | Running everything locally, tests, the admin and owner mode     |
| [Design standards](docs/design/README.md)                                                                          | Brand, palette, typography, components, copy                    |
| [Pipeline](docs/pipeline.md)                                                                                       | Building `terraces.json`, LiDAR, seasonal trees, OSM write-back |
| [Admin](docs/admin.md)                                                                                             | Curating venues, terraces and prices; Publish                   |
| [API](api/README.md)                                                                                               | Endpoints, guardrails, deploys                                  |
| [Operations](docs/operations.md)                                                                                   | Deploys, secrets, the service worker, CI                        |
| [Data contract](docs/data-contract.md) · [ADRs](docs/adr/) · [Research](docs/research/) · [Mobile](docs/mobile.md) |                                                                 |

## Privacy

The app links here from the "i" in the map's legend (**Privacidad**); it carries no privacy text of its own.

**En pocas palabras:** Sol y Cerveza no usa cookies ni publicidad, y no necesitas cuenta. Tu ubicación solo se usa en tu dispositivo. Contamos de forma anónima cuánto se usa cada función. Si envías un precio o un aviso, guardamos lo que envías y unos códigos derivados de tu dirección IP, solo para evitar abusos. ¿Dudas, o quieres que borremos algo? Abre una [incidencia](https://github.com/isroma/sol-y-cerveza/issues).

The detail:

- **Controller.** Sol y Cerveza is a personal, non-commercial project by its author, the GitHub account [isroma](https://github.com/isroma). Questions and requests go to the [repository's issues](https://github.com/isroma/sol-y-cerveza/issues).
- **No cookies, no visitor accounts, no advertising or tracking.** The browser keeps a copy of the app, its data and the map tiles (the service worker's caches) so it opens fast and offline; nothing that identifies you. The only other browser storage is a timestamp in session storage that stops a reload loop after a failed update, a flag in local storage (`solycerveza.tourSeen`, the value `1`) so the first visit's guided tour doesn't show again, another (`solycerveza.located`, the value `1`, never your position) once the locate button has found you, so the map opens on you next time, and, for the owner only, the owner-mode login token.
- **Location.** Your position only centres the map on your device and is never sent: when you tap the locate button, and when the map opens once you have allowed location or used the button on this device. A first visit never asks; on an iPhone, the browser may ask again as the map opens after you have used the button, because iOS browsers don't let a page check a permission it was given before. Refusing clears that flag; in the iOS and Android apps the system asks the first time, only while the app is in use. Like any web map, it downloads the tiles of the area on screen.
- **Anonymous usage counters**, so we can improve the app, as daily totals only: page loads (phone or desktop), venue cards opened (which venue), the hour picked on the time bar, filters switched on, and whether the card's back, search, the locate button, "¿Falta un bar?" or a suggestion were used. Nothing is stored in your browser for this and no identifier is sent, and what is sent never includes what you type or where you are. Our database keeps only the daily totals: no IP address, browser, referring page or anything that ties one count to another. With Global Privacy Control or Do Not Track on, the app counts nothing. Details: [ADR-0013](docs/adr/0013-anonymous-usage-counters.md).
- **When you send something** (a price, a change to a venue or a missing bar, "the sun is on this terrace now" or "it is in shade now"), the API stores what you sent, when, and two salted hashes (keyed with a Worker secret): one of your IP address (IPv4, or the IPv6 /64) and one of your network (/24 or /48), never the address itself. They prevent abuse and keep one person from counting more than once (legitimate interest). They are kept while they serve that and the consensus, and deleted on request; there is no automatic purge yet. The log behind the daily caps is pruned after 48 hours ([api/README.md](api/README.md#spam-and-bot-guardrails)). An owner login attempt at `/admin` stores a hash of the network for a day.
- **Publication.** Prices and sun that several visitors agree on are shown in the app; what the owner accepts (a price, a move, a new bar) is published in the app and in this public repository, with nothing about who sent it.
- **Providers** that see your IP address because they serve the requests: GitHub Pages (the site, and the data files the iOS and Android apps load from it), OpenFreeMap (the map tiles and fonts), Cloudflare (the API Worker). The bot check (Turnstile) is Cloudflare's own service, loaded only when a form that sends something opens. GitHub and Cloudflare are US companies and may process data outside the EU, under the safeguards their own privacy policies describe. The Worker keeps no per-request invocation logs (`invocation_logs = false` in `api/wrangler.toml`); entries for errors (`console.error`, uncaught exceptions) remain in Workers Logs and may carry Cloudflare's own request metadata, which we have not inspected. GitHub and Cloudflare also run their own infrastructure logs, which we don't control. To check a shade report, the API asks Open-Meteo for the current sunshine over Badajoz; that request carries a fixed position and nothing about you, so Open-Meteo never sees your IP address.
- **Your rights.** Access, rectification, erasure, restriction, objection and portability through the contact above (tell us what you sent and when, so we can find it); complaints to the Spanish data protection authority, the AEPD ([www.aepd.es](https://www.aepd.es)).

Keep this section true: when what the app stores, sends or what the API keeps changes, update it in the same PR.

## Contributing

Spotted a wrong or missing terrace? You don't need GitHub: open it in [the app](https://isroma.github.io/sol-y-cerveza/) and use **Sugerir un cambio**.

For bugs, ideas and code, [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the workflow and the checks; issues labelled [`good first issue`](https://github.com/isroma/sol-y-cerveza/labels/good%20first%20issue) are a good start. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md), and security problems go privately through [SECURITY.md](SECURITY.md).

## Credits and license

Code is [MIT](LICENSE). `terraces.json` and the map's `buildings.json` contain OpenStreetMap data and are [ODbL](https://opendatacommons.org/licenses/odbl/).

<details>
<summary>Data sources and attribution</summary>

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL). Basemap tiles by [OpenFreeMap](https://openfreemap.org). The service worker keeps a bounded copy of the basemap files a visitor has already loaded in that visitor's browser (at most 600 files, 30 days), so areas already seen work offline; the project does not store or redistribute them.
- More venues from [Overture Maps](https://overturemaps.org) (CDLA-Permissive-2.0, [licence text](web/public/data/licenses/CDLA-Permissive-2.0.txt)); see [ADR-0003](docs/adr/0003-venue-base-osm-plus-overture.md).
- Venues from the Junta de Extremadura's restaurant register (CC BY 4.0), geocoded with CartoCiudad (CC BY 4.0 ign.es); see [ADR-0004](docs/adr/0004-junta-register-and-website-evidence.md).
- Terrace positions placed on the PNOA orthophoto © IGN (CC-BY 4.0).
- Surface and terrain models (PNOA-LiDAR 2nd coverage, flown 2018–19, 2 m): `Obra derivada de MDS02 2015-2021 CC-BY 4.0 scne.es` and `Obra derivada de MDT02-cob2 2015-2021 CC-BY 4.0 scne.es` (IGN/CNIG); [details](docs/research/lidar.md).
- Shade reports are checked against [weather data by Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0); the app shows no weather ([ADR-0014](docs/adr/0014-shade-reports.md)).
- Deciduous trees for the winter horizons (when built): `Contiene datos modificados de Copernicus Sentinel (2025)` (Sentinel-2 L2A, Copernicus open licence); [ADR-0007](docs/adr/0007-seasonal-trees.md).

Other sources are credited inside the data file ([data sources](docs/research/data-sources.md), [ADR-0002](docs/adr/0002-terrace-data-sources.md)).

</details>
