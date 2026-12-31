# ADR-0017: A documented bot uploads the owner's accepted venue changes to OSM

- Status: withdrawn (2026-12-31). The bot was never switched on: it uploaded nothing. The owner dropped it because the OSM community steps it needs (a wiki page and a forum discussion, which OSM doesn't allow an AI agent to write) outweigh a few dozen edits. Its code and workflow were removed; [ADR-0016](0016-osm-upload-stays-in-josm.md) stands in full again
- Date: 2026-12-10
- Issue: #630
- Would have superseded: [ADR-0016](0016-osm-upload-stays-in-josm.md) (decisions 2 and 3)

## Context

ADR-0016 kept OSM uploads in JOSM and rejected a job that uploads without a person checking each object. Its reading of OSM's rules stands: a job that uploads with nobody reviewing each object against live OSM at that moment is an **automated edit** under the [Automated Edits code of conduct](https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct). OSM doesn't forbid automated edits. It asks for a documented and discussed plan first, and it reverts edits and blocks accounts that skip that step.

The owner (2026-12-10) wants the upload automated because the data helps local mappers. Every venue change that could reach OSM was already decided by a person: visitors' venue reports never apply on their own (ADR-0009, ADR-0010), and the owner accepts each one in the admin, which writes `venue_review.csv`. Visitor consensus only makes prices and sun corrections live, and OSM holds neither. So the job would upload the owner's decisions, not the crowd's.

## Decision

1. **Follow the code of conduct, then automate.** Before the first upload the owner:
   - creates a separate OSM account for the job (e.g. `solycerveza_bot`) and states on its profile that it belongs to them;
   - publishes the wiki page `Automated edits/<account>` from `docs/osm-bot.md` (removed) and adds it to Category:Automated edits log;
   - posts the plan on the OSM Community Forum (the Spanish section), answers the replies, and starts only if no objection is left open. There is no fixed waiting period; two weeks is the plan.
2. **What the bot uploads.** Only what the owner accepted, in `pipeline/data/venue_review.csv`, for OSM venues reviewed as `terrace`:
   - `outdoor_seating=yes` on the venue;
   - the venue node's corrected position (ways and their nodes are never moved);
   - a new `leisure=outdoor_seating` node for a terrace placed away from its venue, unless OSM has one within 10 m.

   It never uploads `outdoor_seating=no` (absence can't be seen from imagery, and many terraces are seasonal), never deletes, and never adds venues: those, and the `--add` venues from Overture, the Junta or `review:` (licences, ADR-0016), stay in the JOSM flow, checked and uploaded by the owner from their own account.
3. **What the owner's accept means.** Accepting a terrace in the admin is the owner's statement that they saw it: on site, or tables visible on the PNOA orthophoto (on OSM's imagery whitelist). A visitor report, a website, Overture or the Junta register can prompt a look; they are never the evidence. The owner doesn't accept what they haven't seen.
4. **Each OSM object at most once.** Before planning, the job reads its own past changesets from the OSM API. An element the bot has modified before is never touched again, and no seating node is created within 10 m of one it created before. If a mapper changes or reverts the bot's edit, OSM wins: there is no edit war, and reverting an edit is also how a mapper opts out for that object.
5. **Fresh diff at upload time.** The job plans against live OSM (Overpass), then reads every element it would modify from the OSM API. An element whose version differs from what Overpass returned is skipped in that run. The upload is one osmChange in one changeset, which the API applies all or nothing; on `409 Conflict` nothing is applied and the run fails, so the next run starts over.
6. **Small batches.** At most `OSM_UPLOAD_LIMIT` changes per run (default 20). The first run is the pilot, with 10. Changesets carry `comment`, `created_by=sol-y-cerveza osm_upload`, `source=PNOA;local knowledge`, `imagery_used=PNOA`, `bot=yes` and `description` with the wiki page's URL.
7. **Where it runs.** The `OSM upload` workflow runs after a Publish lands on `main` (a push that changes `pipeline/data/venue_review.csv`) and on manual dispatch. It uploads nothing unless the repository variable `OSM_UPLOAD` is `on`, which only the owner sets, after step 1; a manual run without `upload` is a dry run at any time. The bot's OAuth 2 token (`write_api` scope only) is the `OSM_TOKEN` secret of the `osm` environment, restricted to `main`. It is never in the Worker or a pull request's workflow. `python -m solycerveza.osm_upload` without `--upload` prints the change it would make and uploads nothing.
8. **Stopping.** The owner sets `OSM_UPLOAD` to anything else, or revokes the token on openstreetmap.org. A bad batch is one changeset, reverted with JOSM's Reverter plugin. The owner answers changeset comments and messages to the bot account.

## Alternatives considered

- **Keep JOSM** (ADR-0016). Safe and allowed without any process, but it depends on the owner sitting down to upload, and the 39-change backlog shows that doesn't happen. Kept for what the bot doesn't upload.
- **Upload visitor consensus directly.** Rejected: no person would have checked those changes, visitors haven't agreed to contribute under OSM's terms, and venue reports don't go live on consensus in our own app either.
- **The owner's own account.** The code of conduct asks for scripted edits to be identifiable. A separate account keeps the owner's hand-checked mapping apart from the bot's, and lets mappers block the bot without blocking the owner.
- **A local state file of what was uploaded.** It would need CI to commit to `main`, which it never does. The bot's own changeset history on OSM holds the same facts.

## Consequences

- AGENTS.md's invariant changes from "nothing uploads to OSM automatically" to: only the `OSM upload` workflow, only owner-accepted terrace changes, only while the owner has it on.
- The owner has three one-time tasks (bot account, wiki page, forum post) and answers the community afterwards. docs/pipeline.md (section removed) lists the steps.
- `solycerveza.osm_upload` reuses `osm_export`'s planning; JOSM stays the path for `no_terrace` tags and `--add` venues.
- If the forum objects, the variable stays off and ADR-0016 applies again.
