# The data pipeline

`pipeline/` (Python 3.14, [uv](https://docs.astral.sh/uv/)) runs offline, on the owner's machine. It builds `web/public/data/terraces.json`, the only data the app loads, following the [data contract](data-contract.md). The design is in [ADR-0001](adr/0001-architecture.md). Run every command below from `pipeline/` after `uv sync`.

## What the build produces

`python -m solycerveza.build` lists every named venue and, for each terrace, a 360° horizon profile: how high the surrounding buildings and trees rise in every direction, computed from a LiDAR surface model. The app only needs that and the sun's position, which it computes on the device.

Sources, in the order they are applied (a later one wins):

1. **Venues** from OSM, from Overture ([ADR-0003](adr/0003-venue-base-osm-plus-overture.md)) and recent entries of the Junta de Extremadura's restaurant register ([ADR-0004](adr/0004-junta-register-and-website-evidence.md)).
   - An Overture record whose only position source is BrightQuery (its `datasets` have `BrightQuery` and not `meta`) is dropped when a Meta-sourced Overture record has the same name (equal after case, accent and whitespace folding; generic words like "bar" count). On release 2026-11-18.0, Meta points were a median 14 m from the OSM position of the same venue and BrightQuery-only points a median 296 m, too far for the distance+name dedupe, so such pairs showed one venue twice. A pair is left alone when either record has a row in `venue_review.csv`.
2. **Terraces** come only from OSM (`outdoor_seating=yes` on a venue, or a `leisure=outdoor_seating` point within 40 m, which then sets the terrace position) and from `pipeline/data/curated_terraces.csv`, which wins over OSM.
3. **Corrections**: wrong Overture or Junta venues are dropped through `pipeline/data/venue_corrections.csv`. Wrong OSM venues should be fixed in OSM instead.
4. **Reviews**: the admin's `pipeline/data/venue_review.csv` ([admin guide](admin.md)) is applied last, on top of everything else.
5. **Prices**: `pipeline/data/venue_prices.csv` is attached to each record as `prices` (integer cents).
6. **Sun corrections**: the accepted sun reports in `pipeline/data/sun_corrections.csv` ([ADR-0012](adr/0012-sun-reports.md), issue #463) become each terrace's `sun_corrections`, horizon caps computed with the API's rules (`solycerveza.sun_corrections`, [data contract](data-contract.md)). The horizons themselves stay as the model computed them. Reports more than 365 days before the build's `generated` instant stop counting, and rows for a venue that is gone or has no horizon are logged and skipped.

`python -m solycerveza.build --refresh` downloads the venues from Overpass again instead of using the cache. Network calls happen only in fetch stages, and raw downloads are cached in `pipeline/.cache/` (gitignored).

## Rebuilding the data

```bash
cd pipeline
uv run python -m solycerveza.obstacles                 # surface + terrain rasters, once, from the 2 m MDS02/MDT02 sheets
                                                       # downloaded by hand (docs/research/lidar.md; the command says how)
# uv run python -m solycerveza.obstacles --source wcs  # fallback: automated 5 m MDS05/MDT05 (flown 2009–10); changes the attribution
uv run python -m solycerveza.leafoff                   # optional: leaf-off surface model for winter (ADR-0007)
uv run python -m solycerveza.build                     # venues + curated list + horizons -> terraces.json
```

- **`solycerveza.obstacles`** writes `pipeline/.cache/badajoz_dsm.tif` (surface) and `badajoz_dtm.tif` (terrain). By default it reads the 2 m PNOA-LiDAR MDS02/MDT02 sheets from `pipeline/.cache/cnig/mds02/` and `cnig/mdt02/` (other folders with `--dsm-dir` and `--dtm-dir`). CNIG downloads sit behind a reCAPTCHA, so the sheets are downloaded by hand; without them the command prints the steps. `--source wcs` downloads the older, coarser 5 m data instead. Products, licence and caveats: [LiDAR research](research/lidar.md).
- **Surface corrections.** `obstacles` then sets the surface to the terrain inside the `ground` areas of `pipeline/data/surface_corrections.geojson` (`surface_corrections.py`, #440): reviewed areas, each with a reason, where the 2018–19 surface shows something that isn't there (a LiDAR artefact, trees gone since the flight). Terraces' horizons, the leaf-off model, the tree crowns and the buildings all follow. Its `structure` areas are unmapped structures that `trees` leaves out and `buildings` draws as buildings. Add an area only after checking it on the PNOA aerial photos; `--corrections` reads another file.
- **`solycerveza.leafoff`** writes `pipeline/.cache/badajoz_dsm_leafoff.tif` (see below).
- **`solycerveza.build`** writes `web/public/data/terraces.json`. It flags a terrace pin more than `MAX_HEIGHT_ABOVE_GROUND_M` (2 m, in `build.py`) above the ground: it sits on a roof, an awning or a tree crown.

### Probing one point

```bash
uv run python -m solycerveza.probe --lat 38.8789 --lon -6.9707
```

It prints one JSON object: the horizon the build would store for a terrace there, the leaf-off one (`horizon_winter`, null when it is the same or there is no leaf-off model), the height above ground and the build's threshold. `--dsm`, `--dtm` and `--dsm-leafoff` override the raster paths. The admin's sun preview runs it (see [admin guide](admin.md#fixing-a-terrace)).

## Seasonal trees

While the deciduous trees are bare the app uses each terrace's `horizon_winter`: the horizon with deciduous tree crowns removed ([ADR-0007](adr/0007-seasonal-trees.md)). `solycerveza.leafoff` builds it from the DSM, the DTM, OSM building footprints (Overpass) and a Sentinel-2 NDVI composite (public COGs on AWS, no account). It writes `pipeline/.cache/badajoz_dsm_leafoff.tif`. Without that file the build writes no winter horizons and the app behaves as before.

With it, the build also writes when that is (`solycerveza.season`, #526): `leaf_off_from` and `leaf_off_until`, the dates the latest clear Sentinel-2 scenes show the crowns the leaf-off model removes at least 40 % bare, then in leaf again (data contract, "Leaf-off season"). It reads only the scenes of 1 October to 1 December and 1 March to 15 April that it hasn't measured yet (public COGs on AWS, as `leafoff`), and caches each scene's numbers in `pipeline/.cache/sentinel2_leaf_loss.json`, so a Publish in season reads a few new scenes at most. When Sentinel-2 can't be read the build logs a warning and keeps the dates of the previous `terraces.json`; the app falls back to 1 December and 15 April.

To check a rebuild:

1. `git diff --stat web/public/data/terraces.json`: count the terraces that gained a `horizon_winter` (the build also logs it). In the city centre, expect tens, not hundreds.
2. Open `pipeline/.cache/badajoz_dsm_leafoff.tif` and `badajoz_dsm.tif` in QGIS and look at their difference: only tree crowns should be lowered, never a roof, the city walls or the Alcazaba.
3. Pick 3–5 terraces you know: some under plane trees or mulberries (they should gain a winter horizon), and some under orange trees, palms or pines (they should not). Run the app with the clock in January (or the admin probe) and compare.
4. If evergreens come out as bare, raise `WINTER_DROP_MIN_NDVI` in `pipeline/src/solycerveza/leafoff.py`. If plane-tree squares are missed, lower it, or `SUMMER_MIN_NDVI`. Say what you changed in the PR.

## Map shadows

The map's sun shadows (`web/src/map/prismShadows.ts`) are flat polygons cast on the GPU from the objects the map draws, so every shadow has a visible caster: the [LiDAR buildings](#lidar-buildings) and the [tree crowns](#tree-crowns). A worker (`prismWorker.ts`) fetches both files, decodes them with the shared codec (`extrusionCodec.ts`) and builds, once, every outline edge with its base and top height, plus the triangulated outline of each floating crown band, sorted into 250 m cells (`prismGeometry.ts`); the layer uploads them as vertex buffers (about 8 MB). For each edge the vertex shader draws a ground quad from the edge at its base to the edge at its top, each pushed away from the sun by height ÷ tan(altitude) (at most 300 m, as far as the terrace horizons look); a crown band adds its outline pushed by its base. Together these cover exactly each prism's shadow on flat ground. The sun is two uniforms, so moving the time slider recasts nothing. Each pixel is shaded once (depth test at the layer's own depth), so overlaps don't darken; only the cells near the view are drawn. There is no terrain: shadows fall on a flat ground plane. MapLibre drops custom layers when the WebGL context is lost; `MapView.tsx` re-adds them, with the rest of its runtime setup, once the context is back.

Against the list, at the list's terraces and sun steps, the prisms agree 85.6 % of the time (an earlier prototype that marched through height tiles of the DSM and DTM agreed 94.5 % on the same data, and was dropped for it): no terrain, one height per building, merged and simplified outlines and banded crowns cost about 9 points. The owner prefers the clean polygons; the list's answer still comes from the full horizon.

Large files stay off `main`: `buildings.json` and `trees.json` live on the orphan branch `height-tiles` (the name is historical; the deploy uses it), which every Pages deploy copies into the site's `data/` (`.github/workflows/build-pages.yml`). To update one, rebuild it (below) and replace it there in one commit:

```sh
git worktree add ../height-tiles height-tiles
cp web/public/data/buildings.json web/public/data/trees.json ../height-tiles/
cd ../height-tiles && git add -A && git commit -m "data: rebuild LiDAR buildings and trees" && git push
```

The next deploy of `main` picks them up (or run **Deploy web to GitHub Pages** by hand).

### LiDAR buildings

OSM has almost no building heights in Badajoz, so the basemap draws nearly every building at its 5 m default, while the shadows are cast from the LiDAR. So the map draws its own buildings (`web/src/map/lidarBuildings.ts`): once `buildings.json` has loaded it hides the basemap's `building-3d` and `building-roof`, which stand in until then and stay if it never loads (offline with nothing cached, a 404), at the basemap's own heights and without shadows. `python -m solycerveza.buildings [--sources <csv>]` writes `web/public/data/buildings.json` (gitignored): every OSM `building=*` footprint (not `roof`) from the Overpass structures cache, at the 75th percentile of the surface height inside it, 1 m in from its edge (closer than the median to the rim that casts the shadow). Where the LiDAR finds under 2 m (newer than the 2018–19 flight), the height is `building:levels` × 3 m, or else 3 m; `--sources` lists each building's height and source. Inside each LiDAR-measured footprint, connected areas of at least 16 m² that stand 4 m or more above the building's height become their own blocks at their own height (`tall_parts`; about 130 in Badajoz, e.g. the cathedral's 35 m tower on its 15 m nave, the Edificio Siglo XXI's 83 m tower), so one height per footprint no longer flattens them. A part traced from the 2 m grid has stair-stepped edges, so one that fills at least 70 % of its minimum rotated rectangle becomes that rectangle (`straighten`); round domes fill a little more (a disc fills 79 %), so the ones the aerial photos show are listed in `KEEP_SHAPE` and keep their outline. Each straightened part was checked against the PNOA aerial photos (#434); two parts that are tree canopy over a low building are dropped (`CANOPY_PARTS`). The cathedral's tower (`CRENELLATED`) stops 1 m below its LiDAR height and gets 1.2 m merlons, 1.8 m tall, about every 2.4 m along its top (`crenellate`): the only groups with a base above 0, which the map and the shadows draw from that base. Both lists fail the build if an id goes missing (an OSM edit), rather than drop silently. The old town's landmarks are modelled by hand (`landmarks.py`, #438) from their OSM outlines, fetched by id into their own cache (`overpass_landmarks_*.json`; the build fails if one is missing) and the LiDAR: the Alcazaba's walls (an OSM wall line, so not drawn before), 2.6 m thick at the LiDAR height with battlements, and towers where the outline juts out; the Torre de Espantaperros as an octagonal body with a narrower crown and battlements; battlements on the Puerta de Palmas; and arcades on Plaza Alta's two long sides, the houses' fronts raised 3.6 m on pillars. Walls and towers are left out where taller houses already stand. These only change what the map draws: terraces' sun comes from the LiDAR horizons, not `buildings.json`. The four bridges over the Guadiana are modelled too (`bridges.py`, #444), from their OSM deck outlines (`man_made=bridge`, fetched by id into `overpass_bridges_*.json`): each deck is flat at its LiDAR height over the river (its surface over the lowest terrain beside it, the middle 60 %'s median) and eases down to the streets at both ends, since the map has no terrain and draws water and streets alike at 0. Puente de Palmas gets its 32 arches and pointed piers, Puente de la Universidad arch ribs and columns, Puente de la Autonomía girders deeper over twin piers, and Puente Real slim piers, with a 170 m ramp running 45 m on towards the Avenida de Elvas roundabout. Puente Real's A-shaped pylon and 28 cables are slanted, which extrusions can't draw, so `buildings` also writes `web/public/data/bridge-mesh.json` (`--mesh-out`, gitignored, about 20 KB): their triangles and the decks' outlines, drawn by `web/src/map/bridgeMesh.ts`, which also hides the basemap's own bridge roads under the decks once they are drawn. It lives on `height-tiles` with the other two files. Touching buildings within 1.5 m of each other's height are merged, and outlines are simplified by 0.5 m. Same compact format as `trees.json`, drawn at real heights (no ×1.4). About 13,000 buildings and parts in 11,000 outlines, 0.59 MB (0.18 MB gzipped). It lives on the `height-tiles` branch; the deploy copies it to `data/buildings.json` (and `bridge-mesh.json` to `data/bridge-mesh.json`).

### Tree crowns

The shadows include trees' shade, so the map also draws the trees, from the same LiDAR, and casts their shadows. `python -m solycerveza.trees` writes `web/public/data/trees.json` (gitignored): cells at least 2.5 m above the terrain and clear of OSM buildings and structures (buffered 4 m), with shapes narrower than 6 m opened away, polygonized in height bands (2.5, 7, 13 m), smoothed and simplified (1.5 m); crowns under 30 m² are dropped. Each polygon rises to its own crown's height (95th percentile of its cells), capped where the next band starts. The file is a compact JSON, not GeoJSON: polygons grouped by base and top, with coordinates as integer steps of 1e-5° (`encode` in `trees.py`). The app decodes it inside MapLibre's workers (`web/src/map/extrusionCodec.ts`, loaded by `importScriptInWorkers`), so the main thread does no work for it. About 21,600 polygons, 1.2 MB (0.35 MB gzipped). Unmapped buildings, kiosks and awnings come out as trees too. With the [leaf-off surface model](#seasonal-trees), the crown cells it lowers (deciduous) and the ones it keeps are polygonized apart: polygons are then grouped by base, top and that tag, and `d` lists one flag per group (1 = deciduous; older clients ignore it). Splitting the crowns, rather than tagging whole ones by the share of cells lowered, leaves exactly the leaf-off model's crowns standing in winter, which is what the list's winter horizons see (December agreement with the list, prism rule: 88.3 % split, 86.4 % tagging crowns at least half lowered, 87.0 % with no winter on the map). In the leaf-off period, when `terraces.json` has winter horizons (the list's rule, `web/src/sun/leafOff.ts`), the map draws those crowns bare and casts no shadow from them. It lives on the `height-tiles` branch; the deploy copies it to `data/trees.json`. Rebuild it after the leaf-off model changes.

## Prices from venue websites

```bash
cd pipeline && uv run python -m solycerveza.price_candidates   # --refresh to download the pages again
```

It reads the venues' own websites (the URLs in OSM and Overture; never social networks, review sites, booking or delivery apps, or addresses on a private network), honouring robots.txt, one request at a time, HTML only, cached in `pipeline/.cache/websites/`. It writes the caña and tercio prices it is sure about, with the page and the text they came from, to `pipeline/data/price_candidates.csv`.

These are candidates, not prices: the build never reads that file, and nothing reaches the app until the owner accepts one in the admin, which copies it into `venue_prices.csv` with `seen` set to the fetch date ([admin guide](admin.md#prices)). Menus published as PDF or image files are only listed in `pipeline/.cache/menu_leads.csv`, to read by hand. See [ADR-0006](adr/0006-price-candidates-from-venue-websites.md).

## Machine proposals for unreviewed venues

```bash
cd pipeline
git show 164f946^:web/public/data/terraces.json > .cache/terraces_pre_review.json   # once
uv run python -m solycerveza.proposals --evaluate --baseline .cache/terraces_pre_review.json --yes
uv run python -m solycerveza.proposals --evaluate --baseline .cache/terraces_pre_review.json --only position   # opt-in
uv run python -m solycerveza.proposals --limit 50     # then the unreviewed venues, 50 at a time
```

Three proposers suggest answers for venues nobody has reviewed (not in `venue_review.csv`), each optional and cached in `pipeline/.cache/`:

- a terrace (and where its tables are) read from a PNOA orthophoto crop by the Claude API (`ANTHROPIC_API_KEY`);
- a corrected position from a street address, through its CartoCiudad portal: the Junta register row that matches the venue (`junta+cartociudad`), the venue's own OSM `addr:street` + `addr:housenumber` (`osm-addr+cartociudad`) or its Overture `addresses` line (`overture-addr+cartociudad`). The trial scores each of the three apart. Overture parquets downloaded before #350 have no `addresses` column: re-run `uv run python -m solycerveza.overture`. The first run geocodes the new addresses (about one CartoCiudad request per address, cached in `.cache/cartociudad_portals_v2.json` with the register's). The trial on 2026-11-25 found no position source reaching 90 % precision (0 right out of 20), so this proposer is **opt-in**: it runs only when named (`--only position`, also for `--evaluate`) and a plain run leaves it out ([ADR-0008](adr/0008-machine-venue-proposals.md), Consequences);
- "not a venue" for weak Overture places, from their attributes.

They write `pipeline/data/venue_proposals.csv` (`venue_id,kind,lat,lon,confidence,evidence,source,generated`; `kind` is `terrace`, `no_terrace`, `position` or `not_venue`). These are proposals, not data: the build never reads the file, and the owner confirms each one in the admin ([admin guide](admin.md#machine-proposals)). See [ADR-0008](adr/0008-machine-venue-proposals.md).

1. **Run the trial first.** `--evaluate` scores each proposer against your 106 decisions, as the venues were before you reviewed them. The commit `164f946^` is the last one before the first review (`164f946`, PR #78, the first venue review on `main`). Without `--baseline` it rebuilds that state from the cached sources. The report (stdout and `pipeline/.cache/proposals_eval.md`) gives precision and recall, pin distances, and the confidence that reaches 90 % precision. Only that run's vision calls cost money: the command prints the estimate, about $2–5 for the 87 venues with a terrace decision. Without `--yes` or `--limit N` it uses cached answers only and makes no new calls.
2. **Trust a kind only above its threshold.** If the trial finds no threshold for a kind, ignore that kind.
3. **Then generate proposals** for the unreviewed venues (`--only` picks proposers, by default `vision,overture`; add `position` only when a new trial trusts it; `--min-confidence` sets the cut) and confirm them one by one in the admin.

### Vision answers from a Claude Code session (no API key)

A Claude Code session can look at the crops itself instead of the API:

```bash
cd pipeline
uv run python -m solycerveza.vision_session export --evaluate --baseline .cache/terraces_pre_review.json
# (or, for unreviewed venues: export --limit 50)
# the session answers each task in .cache/vision-session/tasks.json and saves a JSON list
uv run python -m solycerveza.vision_session import answers.json
uv run python -m solycerveza.proposals --vision session --evaluate --baseline .cache/terraces_pre_review.json
```

`export` fetches the crops still without a session answer and writes a task file holding only what the judge may see: an opaque key, the venue's name and kind, the crop and the API's own prompt (no venue id, no decision). `import` checks the whole file (known keys, no duplicates, the `VisionAnswer` shape, a pixel inside the image for "yes") and caches nothing unless every answer is valid. Answers are cached under the model label `claude-code-session` and give proposals with the source `pnoa-ortho+claude-session`, so they never mix with API answers; `--vision session` reads them and never calls the API.

For a blind trial, have subagents judge the crops, each given only its share of the task file and told not to read `pipeline/data/` or `terraces.json`.

**Trial result (2026-11-25, #388):** on the 109 venues with a terrace decision, 91 answers were "unsure"; `terrace` reached 67 % precision (8/12) and 15 % recall, `no_terrace` 50 % (3/6) and 5 %, and no confidence threshold gives 90 % precision for either, so neither kind is trusted. The right pins were a median 10 m (p90 48 m) from the owner's, against 9 m (p90 27 m) for the pre-review position. Details in [ADR-0008](adr/0008-machine-venue-proposals.md#consequences).

## Trust tiers for the admin

```bash
cd pipeline && uv run python -m solycerveza.trust [--evaluate]
```

It tiers every Overture-only venue as strong or weak, and flags BrightQuery-only positions as doubtful, from the Overture `confidence` and `datasets` and the Junta register's matches (`junta.add_register_venues`), on the venue list before `venue_review.csv` is applied. It writes `pipeline/.cache/venue_trust.json` for the admin's review queue ([admin guide](admin.md#trust-tiers)); `--evaluate` also prints the `not_venue` rate of reviewed venues per tier. It uses the same caches as the build. The build never reads the file.

## OSM write-back

```bash
cd pipeline && uv run python -m solycerveza.osm_export [--add <venue_id>]
```

It turns the admin's reviews into `pipeline/.cache/osm-review.osm`, a JOSM file holding only what OSM still lacks:

- `outdoor_seating=yes` / `no` on OSM venues reviewed as `terrace` / `no_terrace`;
- corrected positions of OSM venue nodes (ways and their nodes are never moved);
- new `leisure=outdoor_seating` nodes for terraces placed away from their venue, unless OSM already has one nearby.

The owner checks the file in JOSM and uploads it under their own OSM account; nothing uploads automatically. Venues from Overture, the Junta or `review:` go in only with `--add`, after a survey, because those licences don't allow copying into OSM. Running it again is safe: anything OSM already has is left out. Uploads stay in JOSM rather than going through the OSM API, and only edits with survey or orthophoto evidence qualify: [ADR-0016](adr/0016-osm-upload-stays-in-josm.md).

## OSM upload

```bash
cd pipeline && uv run python -m solycerveza.osm_upload --account <bot> [--limit 20] [--upload]
```

The bot side of the write-back ([ADR-0017](adr/0017-osm-bot-uploads-owner-accepted-changes.md)). It uploads only OSM venues the owner reviewed as `terrace`: `outdoor_seating=yes` where the venue has no `outdoor_seating` tag, the corrected node position, and the separate seating node. It edits each OSM object at most once (it reads the bot's own past changesets), skips elements whose version changed since Overpass read them, and keeps at most `--limit` changes. Without `--upload` it writes `pipeline/.cache/osm-upload.osc` and uploads nothing. `no_terrace` tags and `--add` venues stay in the JOSM file above.

The `OSM upload` workflow runs it after each Publish on `main`, and only uploads while the repository variable `OSM_UPLOAD` is `on`. A manual run (Actions → OSM upload → Run workflow) without "upload" is a dry run at any time. To switch it on, the owner:

1. Creates the bot's OSM account (e.g. `solycerveza_bot`) and says on its profile that it is theirs.
2. Publishes [docs/osm-bot.md](osm-bot.md) as the wiki page `Automated edits/<bot>`, posts the plan on the OSM Community Forum (Spanish section), and waits until no objection is open (about two weeks).
3. Creates the `osm` environment in the repository settings, with deployment limited to `main`.
4. Signed in as the bot, registers an OAuth 2 application at <https://www.openstreetmap.org/oauth2/applications/new> (confidential, redirect URI `urn:ietf:wg:oauth:2.0:oob`, only the "Modify the map" (`write_api`) permission), opens `https://www.openstreetmap.org/oauth2/authorize?response_type=code&client_id=<id>&redirect_uri=urn:ietf:wg:oauth:2.0:oob&scope=write_api`, and turns the code it shows into the secret without printing the token:

   ```bash
   curl -fsS https://www.openstreetmap.org/oauth2/token -d grant_type=authorization_code -d code=<code> -d redirect_uri=urn:ietf:wg:oauth:2.0:oob -d client_id=<id> -d client_secret=<secret> | jq -r .access_token | gh secret set OSM_TOKEN --env osm
   ```

5. Sets the repository variables `OSM_ACCOUNT` (the bot's name), `OSM_UPLOAD_LIMIT` to `10` for the pilot, and `OSM_UPLOAD` to `on`. After the pilot, deletes `OSM_UPLOAD_LIMIT` (default 20).

To stop it, set `OSM_UPLOAD` to anything else or revoke the token on openstreetmap.org (My account → OAuth 2 applications). Revert a bad changeset with JOSM's Reverter plugin, and answer changeset comments from the bot's account.

## Files in `pipeline/data/`

| File                    | Columns                                                                                      | Written by                                                 | Read by the build                         |
| ----------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------- |
| `curated_terraces.csv`  | `id,venue_id,name,kind,terrace_lat,terrace_lon,verified,ayto_ref,notes`                      | hand                                                       | yes: terraces, winning over OSM           |
| `venue_corrections.csv` | `venue_id,action,notes` (`action` is `drop`)                                                 | hand                                                       | yes: drops wrong Overture or Junta venues |
| `venue_review.csv`      | `venue_id,status,name,kind,venue_lat,venue_lon,terrace_lat,terrace_lon,reviewed,looks_right` | the admin                                                  | yes: applied last, wins over everything   |
| `venue_prices.csv`      | `venue_id,item,brand,cents,seen`                                                             | the admin (by hand, from a photo or an accepted candidate) | yes: each record's `prices`               |
| `sun_corrections.csv`   | `id,venue_id,leaf_off,azimuth,altitude,seen`                                                 | the admin (accepted sun reports, #463)                     | yes: each terrace's `sun_corrections`     |
| `price_candidates.csv`  | `venue_id,item,brand,cents,source_url,snippet,fetched,status`                                | `solycerveza.price_candidates`; the admin sets `status`    | **never**                                 |
| `venue_proposals.csv`   | `venue_id,kind,lat,lon,confidence,evidence,source,generated`                                 | `solycerveza.proposals`                                    | **never**                                 |

`venue_review.csv` columns: `status` is `terrace`, `no_terrace`, `not_venue` (the venue is dropped) or empty when only the position was fixed; `name` and `kind` only for `review:<slug>` venues added in the admin; `looks_right` is `yes` for a terrace the owner checked and found right (older files may lack the column). `venue_prices.csv`: `item` is `cana` or `tercio`, `brand` is required for a tercio, `cents` is an integer. `sun_corrections.csv`: one row per accepted report, sorted by `id` (the API's report id, unique), `leaf_off` is `0` or `1`, `azimuth` (0 to 360; 360.0, from the API's rounding, is north) and `altitude` (0 to 90) are degrees, `seen` is the report's ISO 8601 UTC instant. `venue_proposals.csv` holds only its header in the repository: its rows are a local work list, and Publish does not ship them. Details are in the docstrings of `review.py`, `prices.py`, `sun_corrections.py`, `corrections.py` and `terraces.py` in `pipeline/src/solycerveza/`.

## Quality gate

```bash
cd pipeline && uv sync && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run pytest
```
