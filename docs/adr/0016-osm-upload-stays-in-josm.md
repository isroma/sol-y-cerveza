# ADR-0016: OSM uploads stay in JOSM, one owner-checked batch at a time

- Status: accepted (2026-12-10). [ADR-0017](0017-osm-bot-uploads-owner-accepted-changes.md) replaced decisions 2 and 3 with a bot, and was withdrawn on 2026-12-31: this ADR stands in full again
- Date: 2026-12-10
- Issue: #623
- Builds on: #140 (`solycerveza.osm_export`, [docs/pipeline.md](../pipeline.md#osm-write-back))

## Context

`solycerveza.osm_export` turns the admin's reviews into `pipeline/.cache/osm-review.osm`, and the owner checks and uploads it in JOSM under their own account. #623 asked whether the upload could go through the OSM API instead (an admin "Upload to OSM" button, or fully automatic), and under which OSM rules.

What we found:

**Scale.** A dry run on 2026-12-10 against live OSM gives the whole backlog since the admin started (2026-11-23, 270 review rows): **25 modified elements and 14 new nodes**. Of the 270 rows only 39 are OSM venues (26 terrace, 3 no terrace, 10 not a venue, which the export never touches); the rest are Overture, Junta or `review:` venues, which go to OSM only with `--add` after a survey. New reviews have slowed since the first week. One JOSM session covers it.

**OSM rules.**
- The [Automated Edits code of conduct](https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct) (the Mechanical Edit Policy redirects there) covers changes made "without review individually by the person controlling the edits", including scripted and find-and-replace edits. A script that prepares changes the owner then checks one by one, under their own account, falls outside it by implication; the page doesn't say so outright, and it asks people to discuss even changes they think are not automated.
- An automated edit needs a wiki page `Automated edits/<username>` (who, why, the algorithm, frequency, an opt-out), a post to the Community Forum or local list with a permanent record, a small first run, changesets grouped by area, `mechanical=yes` or `bot=yes`, and a `description` linking the page.
- [Import guidelines](https://wiki.openstreetmap.org/wiki/Import/Guidelines) apply to data from external sources: local buy-in, a forum review, 14 days' wait, and a dedicated `<username>_Import` account. Copying Overture, Junta or website data would be one, and their licences forbid it anyway; a venue the owner surveyed is ordinary mapping. `outdoor_seating` tags and moves the owner judged from survey or the PNOA orthophoto (on OSM's imagery whitelist) are ordinary mapping too, as long as each was checked by a person.

**API path.** It is workable: OAuth 2 with PKCE as a public client, the `write_api` scope, a redirect to `http://127.0.0.1:<port>` (OSM allows plain http only there); `PUT /api/0.6/changeset/create`, one `POST /api/0.6/changeset/<id>/upload` with an osmChange (one transaction: all or nothing), then close. A node edited since the export answers `409 Conflict` and nothing is applied, so the diff against live OSM would have to be recomputed right before upload, and every conflict resolved by hand. The dev server (`master.apis.dev.openstreetmap.org`) has its own empty database, so it can test the flow but not our real edits. Access tokens don't expire, so a token on the dev machine is a standing write key to the owner's OSM account.

## Decision

1. **Keep JOSM.** The owner opens `osm-review.osm`, checks each change against the PNOA orthophoto (and their survey), fixes or drops what is wrong, and uploads under their own account. JOSM already does what an admin button would have to rebuild: per-object review, imagery side by side, the validator, conflict resolution against live OSM, the upload dialog with changeset tags, and the Reverter plugin.
2. **No API upload in the admin, for now.** At tens of edits per batch it saves minutes and adds an OAuth app, a long-lived write token on the dev machine, and our own conflict handling. Revisit only if batches grow to hundreds per month **and** the owner asks.
3. **Fully automatic upload is rejected.** It is an automated edit by OSM's definition, needing a documented and discussed bot account; it would break the AGENTS.md invariant that a person checks every upload; and our evidence (reviews, orthophotos, Overture and Junta hints) is too uneven to push without a human looking at each object. It must never run in CI or the Worker.
4. **Which edits qualify.** An edit goes to OSM only with evidence the owner has seen themself:

   | Edit | Qualifies with |
   | --- | --- |
   | `outdoor_seating=yes` on an OSM venue | survey, or tables visible on the PNOA orthophoto |
   | `outdoor_seating=no` | survey only (an empty pavement on one photo doesn't show the absence of a terrace; many are seasonal) |
   | moving an OSM venue node | survey, or the entrance clear on the orthophoto |
   | new `leisure=outdoor_seating` node | survey, or tables visible on the orthophoto |
   | new venue (`--add`) | survey only (licences) |

   A visitor report, a website, Overture or the Junta register can make the owner go and look; they are never the evidence. `venue_review.csv` doesn't record which kind of evidence a decision had, so the owner applies this table while checking the batch in JOSM and deletes any change that doesn't qualify before uploading.
5. **Changeset hygiene.** One changeset per batch, all in Badajoz, with the export's `comment` and `source=survey;PNOA` (drop `survey` when none was done), `imagery_used=PNOA`, `created_by` left to JOSM, and `review_requested=yes` on the first batches so local mappers see them. No `mechanical=yes`: each object is checked by hand. The owner answers changeset comments from their OSM account; a batch found wrong is reverted with JOSM's Reverter plugin, which is simple while the batch is one small changeset.
6. **Pilot before the backlog.** The first upload is 10–20 of the 39 changes with the strongest evidence. If no local mapper objects within a couple of weeks, the rest follow. If the forum or a changeset discussion asks for it, the owner documents the method on their OSM user page; a separate account is not needed for hand-checked mapping.

The pilot is the owner's to run; its outcome is not recorded here yet.

## Alternatives considered

- **Admin "Upload to OSM" button** (diff shown, owner confirms, API upload). Keeps a human decision per batch, and would be allowed as ordinary mapping only if the owner checked each object in it, which means rebuilding JOSM's review in the admin. Not worth it at this scale; see decision 2.
- **Fully automatic, from CI or on Publish.** Rejected: decision 3.
- **A documented bot account with community approval.** The route OSM offers for automated edits. Weeks of process for tens of edits, and it still wouldn't fix the uneven evidence. Rejected.

## Consequences

- No code changes: `osm_export` and the JOSM flow stay as they are, and no OSM credential exists anywhere in the project.
- The owner has a 39-change backlog to pilot and upload ([docs/pipeline.md](../pipeline.md#osm-write-back)).
- If the evidence check in JOSM becomes tedious, a follow-up could add an evidence column to `venue_review.csv` so `osm_export` leaves out what doesn't qualify.
