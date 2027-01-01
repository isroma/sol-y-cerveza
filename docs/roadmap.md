# Roadmap

What is done, what is left, and what is settled. Issues are the source of truth for work in progress; this page is the map. Last updated 2026-12-07.

## Where the project stands

From `web/public/data/terraces.json` (generated 2026-11-27):

- **Venues:** 668 named venues: 397 from Overture, 134 from OSM, 88 from the Junta register, 40 from curated rows and 9 added in the admin (each has one base source). About 270 have been reviewed in the admin.
- **Terraces:** 140 with a terrace position, all with a horizon; none is verified on site.
- **Seasonal trees:** 64 of the 140 have a leaf-off `horizon_winter`; this autumn's leaf-off season started on 23 November, as Sentinel-2 saw it.
- **Prices:** 25 prices at 14 venues in the data; visitor consensus and the owner's phone prices also load from the API at runtime.
- **Visitor sun and shade corrections:** none accepted into the data yet; the API serves visitor consensus as it forms.

The sun/shade answer is only as good as the terrace pin: a pin a few metres off (against a wall, under a crown) reads as shade all day.

## Done

- **Share links and link previews:** a URL opens a venue at a time, with an Open Graph image (#165, #167). The share button is off the card since the card back (#234, issue #233); `ShareButton` in `web/src/map/PinCard.tsx` is kept to bring it back.
- **Lazy map and web manifest:** the map chunk loads after first paint (#167).
- **Browser smoke tests in CI:** Playwright on a real map, phone and desktop (#166), offline project (#188), jobs per project group in parallel (#241).
- **Sun preview and "Needs a look" in the admin** (#168), with a Looks right (Y) button (#205).
- **Photo to price** in the admin (#178).
- **Price candidates from venue websites** (#179, admin #180; [ADR-0006](adr/0006-price-candidates-from-venue-websites.md)).
- **Visitor price suggestions** (API #98, web #103; guardrails #197; [ADR-0005](adr/0005-price-suggestions.md)).
- **Owner mode:** the owner saves prices from their phone on the public site (#192, #195), now through the visitor's own forms, saving changes instead of suggestions (#335). Photo reading moved to Workers AI (#327) and was then dropped with that change.
- **Admin on a phone:** built (#181), then removed in favour of owner mode (#199).
- **Offline caching:** a network-first service worker (#188; [ADR-0011](adr/0011-network-first-service-worker.md)).
- **Seasonal trees, code:** leaf-off horizons from Sentinel-2 while deciduous trees are bare, 1 December to 15 April at the latest (ADR #182, pipeline #183; [ADR-0007](adr/0007-seasonal-trees.md)). The earlier idea of classifying the LiDAR point cloud is superseded by Sentinel-2 (ADR-0007, "What the data can tell us").
- **Venue reports from visitors:** moved, closed, missing (API #207, admin #208, web #213), terrace yes/no and pin (API #217, admin #218; [ADR-0009](adr/0009-terrace-reports.md)).
- **Machine venue proposals:** proposers and trial (#214), admin review queue with proposals (#216; [ADR-0008](adr/0008-machine-venue-proposals.md)).
- **Card back for suggesting a change,** sending everything in one request behind one bot check (#234, #237, #240, API #243, web #245, #246, #250; [ADR-0010](adr/0010-one-change-request.md)).
- **Visitor terrace reports in the app:** "¿Tiene terraza?" on the card and marking the tables, sent with the card back's one request (#210; [ADR-0009](adr/0009-terrace-reports.md)).
- **OSM write-back file** for JOSM (#141) and the **probe CLI** behind the sun preview (#162).
- **Differences with OSM for mappers:** an unlisted `/osm/` page, refreshed on each Publish, lists the approved changes OSM lacks, with its data as `osm.json` for tools (#659, #661; [ADR-0019](adr/0019-osm-differences-page.md)). An upload bot was built and withdrawn before it ran (#630, #657; [ADR-0017](adr/0017-osm-bot-uploads-owner-accepted-changes.md)).
- **Seasonal trees, data:** leaf-off horizons built and published, with the season's dates seen by Sentinel-2 each year (#389, #530).
- **Owner prices into `venue_prices.csv`:** Publish copies the owner's phone prices into the repo (#263).
- **PNOA credit for admin review pins** (#264, #391).
- **Caña price on the map badge** (#265), and the best-value price where badges crowd.
- **Visitor sun reports:** "Ahora mismo da el sol", served on consensus of 3 networks and accepted in the admin (#364; [ADR-0012](adr/0012-sun-reports.md)), and **shade reports** checked against measured sunshine (#527; [ADR-0014](adr/0014-shade-reports.md)). A sun report under a deciduous tree corrects the whole crown (#535; [ADR-0015](adr/0015-sun-reports-span-deciduous-crowns.md)), and one far below the model clears the obstacle it contradicts ([ADR-0018](adr/0018-sun-reports-span-contradicted-obstacles.md)).
- **Anonymous usage counters** (#485; [ADR-0013](adr/0013-anonymous-usage-counters.md)).
- **LiDAR buildings and tree crowns on the map**, with the shadows cast from them on the GPU instead of the basemap's building heights (#396), with landmarks and bridges modelled by hand (#437, #439), and walls facing away from the sun drawn in shade (#570).
- **iOS and Android apps resumed** (2026-12-07): mobile CI on PRs again (#591), API access from the apps (#592), safe areas and a themed status bar (#593), a brand-cream splash on Android 12+ (#594), and the locate button through the native location permission (#595). Then an end-to-end test pass on both: Android's back button, portrait on phones and no text selection (#599), the iOS keyboard (#601), live data from the site including the LiDAR files (#603), and "now" catching up after the background (#605). A suggestion sent from the iOS app passed Turnstile and reached the API. They run in the simulator and emulator; they are not in the stores ([mobile](mobile.md)).
- **The card's sun box always on two lines**, so the card doesn't jump at night (#555).
- **Badges at the bar**, with the sun still computed at the terrace (#561), and names from zoom 16 on phones (#560).

## Open

The open issues are the list: [issues](https://github.com/isroma/sol-y-cerveza/issues). At the time of writing:

- **Proposals trial:** `python -m solycerveza.proposals --evaluate` has not been run; it needs the owner's machine (caches, network, API key). No proposer kind has a measured threshold yet ([ADR-0008](adr/0008-machine-venue-proposals.md)).
- **On-site checks:** no terrace position is verified on site yet; the sun answer is only as good as the pin.
- **Mobile store release:** needs the owner's Apple Developer and Google Play accounts, release signing in CI, and store listings ([mobile](mobile.md#out-of-scope-for-now)).
- **Research:** building shadows on walls and roofs (#566), a time bar that gives the next hours more room (#394), and the 3rd-coverage LiDAR once Extremadura publishes it (#446).

## Decided and parked

The settled decisions (today only, no weather) and the parked ones (accessibility pass, more cities) are in [AGENTS.md](../AGENTS.md), "Product decisions". Don't propose or start them unless the owner asks.

## How to iterate

- One issue, one small PR, auto-merge on green: keep it.
- Every UI change is checked at desktop and phone width (AGENTS.md), and by the smoke tests.
- Product choices that change what the app claims (trees, price trust rules) get an ADR first.
- Measure before optimising: record bundle sizes in the PR that changes them.

## History

### Review of 2026-11-23

A review of the whole project after the phone layout work. At the time: 700 named venues, 74 with a terrace position, no prices. Its findings, with what became of each:

| Area               | Finding                                                                                                                    | Action                                                      | Outcome                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Reach              | No link opens a venue or a time. No link preview.                                                                          | Share links, share button, Open Graph image                 | Done (#165, #167); share button hidden since #234       |
| First load         | One 1.4 MB script before anything paints.                                                                                  | Load the map chunk lazily; web manifest                     | Done (#167)                                             |
| Regressions        | Unit tests mock the map, so layout, pins, card and shadows are only checked by hand.                                       | Browser smoke tests on a real map in CI                     | Done (#166)                                             |
| Data upkeep        | A pin's sun can't be seen until the next build and deploy.                                                                 | Sun preview and a "needs a look" list in the admin          | Done (#168)                                             |
| Honesty            | Deciduous trees shade all year (LiDAR flown with leaves on).                                                               | Seasonal trees                                              | Code done (#183); data not built yet                    |
| Shadows on the map | Drawn from basemap building heights (×1.4), while the answer comes from LiDAR, so the picture and the answer can disagree. | Accept for now; say so in "Sobre los datos" if users notice | Done: LiDAR buildings and trees with GPU shadows (#396) |

Its "Next, in order" list was: photo to price, admin on a phone, prices from venue websites, visitor suggestions, seasonal trees, offline caching. All are in Done above.
