# ADR-0019: A public page lists where our approved venue data differs from OSM

- Status: accepted (2026-12-31)
- Date: 2026-12-31
- Issue: #659
- Builds on: [ADR-0016](0016-osm-upload-stays-in-josm.md) (nothing uploads to OSM automatically), [ADR-0017](0017-osm-bot-uploads-owner-accepted-changes.md) (withdrawn)

## Context

The owner approves venue changes in the admin (their own reviews and visitors' reports they accept), and many of them are things OSM lacks: terraces OSM doesn't tag, misplaced venue nodes, closed bars still mapped. ADR-0017's bot would have uploaded them, but OSM asks for a documented and discussed plan before any automated edit, and doesn't allow an AI agent to write the wiki page or post on the forum. The owner (2026-12-31) dropped the bot and asked instead for a page anyone who maps can work from. Badajoz has active local mappers: 345 of its 347 OSM notes are closed, and most of those since 2024 were closed within a month.

## Decision

1. **Computed on Publish.** After the build, Publish runs `python -m solycerveza.osm_diff`. It reads `pipeline/data/venue_review.csv`, fetches the reviewed OSM venues and the seating and named venues near them from Overpass, and writes `web/public/data/osm.json` ([data contract](../data-contract.md#osmjson)). `PUBLISHED` and both Publish review workflows gain that file. If Overpass fails, Publish keeps the last file and goes on; the page shows the date of its check.
2. **What it lists.** For OSM venues: `terrace` (reviewed with a terrace, OSM has no `outdoor_seating=yes`), `seating` (a terrace placed more than 5 m from its venue with no `leisure=outdoor_seating` within 10 m), `move` (a reviewed position more than 10 m from OSM's node), `no_terrace` (reviewed without one, OSM has no `outdoor_seating=no`) and `closed` (reviewed as not a venue while OSM still maps a bar, café or restaurant there). For the owner's `review:` venues: `missing`, when OSM has no venue of that name within 50 m.
3. **Never Overture or Junta.** Venues known only from Overture or the Junta register are left out, as their licences don't allow copying them into OSM, and the page would be an invitation to.
4. **`/osm/`, not linked from the app.** A plain Spanish page (`web/osm/index.html`, `web/src/osm/`), styled like the privacy page, with `noindex`. It is for people who map and is found through the repository's docs, not by visitors. Each item says what to do and links to the element on openstreetmap.org, its editor, and the place. The page asks people to check each item on the ground or on the orthophoto first, and says nothing is uploaded on its own. It opens with four steps for someone new to OSM.
5. **Nothing is uploaded.** ADR-0016 stands: anyone who maps, the owner included, edits OSM by hand under their own account. An item drops off at the next Publish after OSM has it.
6. **Readable by tools and agents** (#661). The page links `osm.json` and its format, and its head has `<link rel="alternate" type="application/json">`, so a mapper's script or AI agent can work through the list. The page says that automated edits to OSM, an agent's included, must follow OSM's Automated Edits code of conduct, and that a person checks and saves each edit.

## Alternatives considered

- **The bot of ADR-0017.** Withdrawn: see Context.
- **Comparing in the browser against live OSM.** Always fresh, but the page would load Overpass (a new provider for the privacy page), Overpass is often down, and closures aren't in `terraces.json`. The list changes only when the owner approves something, which is when Publish runs.
- **OSM Notes for each difference.** Notes reach local mappers where they already work, but opening them from a job is an automated activity with the same community steps, and low-quality notes annoy (closing comments in Badajoz say so). The page lets mappers choose; a person can still open a note from it.
- **Listing it in the app.** The owner wants the app for visitors only.

## Consequences

- Publish makes one more Overpass call (a narrow query on the reviewed venues) and may change one more file.
- The second Vite entry builds a small page (about 4 KB of script) next to the app; the service worker precaches its files with the rest. The app's map preloads stay on `index.html` only.
- Items can be a Publish behind OSM; the date on the page says when they were checked.
