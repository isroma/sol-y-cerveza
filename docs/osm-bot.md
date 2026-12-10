# Draft: OSM wiki page `Automated edits/<account>`

The owner publishes this on the OSM wiki before the first upload ([ADR-0017](adr/0017-osm-bot-uploads-owner-accepted-changes.md)). Replace `<account>` with the bot's OSM account and `<owner>` with the owner's own OSM account, then add the page to [Category:Automated edits log](https://wiki.openstreetmap.org/wiki/Category:Automated_edits_log). The text below the line is the page.

---

## Who

Run by [<owner>](https://www.openstreetmap.org/user/<owner>), who maps in Badajoz (Spain), from the account [<account>](https://www.openstreetmap.org/user/<account>). Code: <https://github.com/isroma/sol-y-cerveza> (`pipeline/src/solycerveza/osm_upload.py`).

## Why

[Sol y Cerveza](https://github.com/isroma/sol-y-cerveza) is a free app that shows which bar and café terraces in Badajoz are in the sun. It starts from OSM venues. While reviewing them, <owner> finds terraces that OSM doesn't tag and venue nodes in the wrong place. This bot gives those fixes back to OSM.

## What it changes

Only in the city of Badajoz, and only for venues <owner> reviewed one by one and confirmed as having a terrace, after seeing it on site or on the PNOA orthophoto:

- adds `outdoor_seating=yes` to the venue (a bar, pub, café, restaurant or similar `amenity`) when it has no `outdoor_seating` tag;
- moves the venue **node** to its entrance when it was misplaced (never ways or their nodes);
- adds a `leisure=outdoor_seating` node where the terrace sits away from the venue, unless one exists within 10 m.

It never deletes anything, never sets `outdoor_seating=no`, never creates venues, and never copies data from other sources (Overture, business registers, websites). Visitor reports in the app can prompt a review; they are never uploaded as such.

## How

1. Reads the owner's reviews from the project's repository.
2. Reads the reviewed venues and nearby `leisure=outdoor_seating` nodes from Overpass.
3. Reads this account's own past changesets. **It edits each object at most once**: anything it has modified before, or a seating node within 10 m of one it created before, is left alone. If you change or revert one of its edits, your version stays.
4. Re-reads every element it would modify from the API and skips any whose version changed.
5. Uploads at most 20 changes as one changeset, tagged `bot=yes`, `source=PNOA;local knowledge`, `imagery_used=PNOA`, and `description` linking this page.

## When

After the owner publishes new reviews, usually a few times a month, and a few dozen changes in all so far. The first run is a pilot of 10 changes.

## Consultation

<link to the Community Forum thread>

## Opting out and problems

- Revert or change any edit: the bot won't touch that object again.
- Comment on a changeset or message [<account>](https://www.openstreetmap.org/message/new/<account>) or [<owner>](https://www.openstreetmap.org/message/new/<owner>). The owner reads both and can stop the bot at once.
