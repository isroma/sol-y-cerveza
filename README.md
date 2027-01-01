<div align="center">

<img src="web/public/icon-192.png" width="96" alt="">

# Sol y Cerveza

**Which terraces in Badajoz are in the sun right now — and what a caña costs there.**

[![CI](https://github.com/isroma/sol-y-cerveza/actions/workflows/ci.yml/badge.svg)](https://github.com/isroma/sol-y-cerveza/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-isroma.github.io%2Fsol--y--cerveza-f59e0b)](https://isroma.github.io/sol-y-cerveza/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-1f2328)](LICENSE)
[![Data: ODbL](https://img.shields.io/badge/data-ODbL-b45309)](#credits-and-license)

[**Open the app**](https://isroma.github.io/sol-y-cerveza/) · [Roadmap](docs/roadmap.md) · [Contributing](CONTRIBUTING.md)

<img src="docs/images/desktop.jpg" width="752" alt="On a desktop: the time bar, filters and list of bars next to the 3D map, with a terrace card open">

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

The privacy policy is a page of the site, in Spanish: [Privacidad](https://isroma.github.io/sol-y-cerveza/privacidad.html) (source: [`web/public/privacidad.html`](web/public/privacidad.html)), linked as **Privacidad** from the "i" in the map's legend and used as the store listings' privacy policy URL. In short: no cookies, accounts, ads or tracking; location stays on the device; anonymous daily usage counters ([ADR-0013](docs/adr/0013-anonymous-usage-counters.md)); what visitors send is stored with salted hashes of their IP address and network, never the address ([api/README.md](api/README.md)).

Keep the page true: when what the app stores, sends or what the API keeps changes, or the providers it loads, update it in the same PR.

## Contributing

Spotted a wrong or missing terrace? You don't need GitHub: open it in [the app](https://isroma.github.io/sol-y-cerveza/) and use **Sugerir un cambio**.

Map in OpenStreetMap? [`/osm/`](https://isroma.github.io/sol-y-cerveza/osm/) lists the changes we've approved that OSM doesn't have yet (terraces, positions, closures), with links to edit each one. Check them on the ground first; nothing is uploaded to OSM automatically.

For bugs, ideas and code, [CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the workflow and the checks, and the [open issues](https://github.com/isroma/sol-y-cerveza/issues) are where to start. Working with an AI coding agent? [AGENTS.md](AGENTS.md) is its guide; any agent that reads it can work here. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md), and security problems go privately through [SECURITY.md](SECURITY.md).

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
