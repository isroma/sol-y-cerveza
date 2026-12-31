"""Where the approved venue reviews differ from live OSM, for anyone who maps (ADR-0019).

`python -m solycerveza.osm_diff` reads `pipeline/data/venue_review.csv`, fetches the reviewed OSM
venues (and the seating and named venues near them) from Overpass, and writes
`web/public/data/osm.json`, which the `/osm/` page lists. Publish runs it after the build. It
uploads nothing: people who map pick the items up and check them before editing OSM.

Only OSM venues and the owner's own `review:` venues are listed. Venues known only from Overture or
the Junta register are left out: their licences don't allow copying them into OSM.
"""

import argparse
import json
import logging
from collections.abc import Sequence
from dataclasses import asdict, dataclass, replace
from datetime import date
from pathlib import Path
from typing import Literal

import httpx

from solycerveza.geo import distance_m
from solycerveza.osm_export import (
    EXISTING_SEATING_M,
    EXISTING_VENUE_M,
    SEPARATE_TERRACE_M,
    AddedVenue,
    OsmElement,
    build_query,
    osm_ref,
    parse_elements,
)
from solycerveza.review import REVIEW_CSV, Review, read_review
from solycerveza.venues import LatLon, fetch_overpass

logger = logging.getLogger(__name__)

OUTPUT = Path(__file__).resolve().parents[3] / "web" / "public" / "data" / "osm.json"

#: A venue node this far from the reviewed position is worth a mapper's look; closer is noise.
MOVE_LIST_M = 10.0
#: OSM venue kinds: a reviewed "not a venue" still tagged as one of these is worth checking.
VENUE_AMENITIES = frozenset({"bar", "pub", "cafe", "restaurant", "biergarten", "fast_food"})

Kind = Literal["terrace", "no_terrace", "seating", "move", "closed", "missing"]
#: The page's order: the most useful first.
ORDER: tuple[Kind, ...] = ("terrace", "seating", "move", "no_terrace", "closed", "missing")

OsmMap = dict[tuple[str, int], OsmElement]


@dataclass(frozen=True)
class Item:
    """One difference between a review and OSM."""

    kind: Kind
    name: str
    #: `node/123` or `way/456`; None for a venue OSM lacks.
    osm: str | None
    lat: float
    lon: float
    reviewed: str
    #: OSM's current `outdoor_seating`, for terrace / no_terrace.
    osm_value: str | None = None
    #: How far OSM's node is from the reviewed position, for move.
    distance_m: int | None = None


def position(element: OsmElement, osm: OsmMap) -> LatLon | None:
    """A node's position, or the mean of a way's nodes."""
    if element.location is not None:
        return element.location
    points = [p for n in element.nodes if (p := _node_location(osm, n)) is not None]
    if not points:
        return None
    return LatLon(
        lat=round(sum(p.lat for p in points) / len(points), 6),
        lon=round(sum(p.lon for p in points) / len(points), 6),
    )


def _node_location(osm: OsmMap, node_id: int) -> LatLon | None:
    node = osm.get(("node", node_id))
    return node.location if node else None


def osm_items(review: Review, element: OsmElement, osm: OsmMap) -> list[Item]:
    """The differences for one reviewed OSM venue."""
    here = review.venue or position(element, osm)
    if here is None:
        return []
    base = Item(
        kind="terrace",
        name=element.tags.get("name", review.name or f"{element.type}/{element.id}"),
        osm=f"{element.type}/{element.id}",
        lat=here.lat,
        lon=here.lon,
        reviewed=review.reviewed.isoformat(),
    )
    if review.status == "not_venue":
        listed = element.tags.get("amenity") in VENUE_AMENITIES
        return [replace(base, kind="closed")] if listed else []
    items: list[Item] = []
    seating = element.tags.get("outdoor_seating")
    if review.status == "terrace" and seating != "yes":
        items.append(replace(base, osm_value=seating))
    if review.status == "no_terrace" and seating != "no":
        items.append(replace(base, kind="no_terrace", osm_value=seating))
    mapped = element.location
    if review.venue is not None and mapped is not None:
        gap = distance_m(mapped, review.venue)
        if gap > MOVE_LIST_M:
            items.append(replace(base, kind="move", distance_m=round(gap)))
    if review.terrace is not None and _needs_seating(review.terrace, here, osm):
        t = review.terrace
        items.append(replace(base, kind="seating", lat=t.lat, lon=t.lon))
    return items


def _needs_seating(terrace: LatLon, venue: LatLon, osm: OsmMap) -> bool:
    """A terrace away from its venue with no `leisure=outdoor_seating` node near it."""
    if distance_m(terrace, venue) <= SEPARATE_TERRACE_M:
        return False
    return not any(
        e.tags.get("leisure") == "outdoor_seating"
        and e.location is not None
        and distance_m(e.location, terrace) <= EXISTING_SEATING_M
        for e in osm.values()
    )


def missing_item(review: Review, osm: OsmMap) -> Item | None:
    """A `review:` venue OSM lacks: no venue of that name within `EXISTING_VENUE_M`."""
    if review.status not in ("terrace", "no_terrace") or review.venue is None or not review.name:
        return None
    name = review.name.casefold()
    for element in osm.values():
        location = position(element, osm)
        if (
            element.tags.get("name", "").casefold() == name
            and location is not None
            and distance_m(location, review.venue) <= EXISTING_VENUE_M
        ):
            return None
    return Item(
        kind="missing",
        name=review.name,
        osm=None,
        lat=review.venue.lat,
        lon=review.venue.lon,
        reviewed=review.reviewed.isoformat(),
    )


def listed(reviews: Sequence[Review]) -> list[Review]:
    """OSM venues, and `review:` venues the owner added; never Overture or Junta ones."""
    return [r for r in reviews if osm_ref(r.venue_id) or r.venue_id.startswith("review:")]


def added_venues(reviews: Sequence[Review]) -> list[AddedVenue]:
    """`review:` venues as Overpass needs them, to look for one of the same name nearby."""
    return [
        AddedVenue(id=r.venue_id, name=r.name, kind=r.kind or "bar", location=r.venue)
        for r in reviews
        if r.venue_id.startswith("review:") and r.name and r.venue is not None
    ]


def diff(reviews: Sequence[Review], osm: OsmMap) -> list[Item]:
    """Every difference, in the page's order."""
    items: list[Item] = []
    for review in reviews:
        ref = osm_ref(review.venue_id)
        if ref is None:
            if (missing := missing_item(review, osm)) is not None:
                items.append(missing)
        elif (element := osm.get(ref)) is not None:
            items.extend(osm_items(review, element, osm))
    return sorted(items, key=lambda i: (ORDER.index(i.kind), i.name.casefold(), i.osm or ""))


def to_json(items: Sequence[Item], checked: date) -> str:
    payload = {
        "version": 1,
        "checked": checked.isoformat(),
        "attribution": "© OpenStreetMap contributors",
        "items": [{k: v for k, v in asdict(i).items() if v is not None} for i in items],
    }
    return json.dumps(payload, ensure_ascii=False, indent=1) + "\n"


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Write where the approved venue reviews differ from OSM, for /osm/."
    )
    parser.add_argument("--out", type=Path, default=OUTPUT, help="output JSON file")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

    reviews = listed(read_review(REVIEW_CSV))
    query = build_query(reviews, added_venues(reviews))
    with httpx.Client(timeout=120) as client:
        osm = parse_elements(json.loads(fetch_overpass(query, client=client)))
    items = diff(reviews, osm)
    args.out.write_text(to_json(items, date.today()), encoding="utf-8")
    logger.info("%d differences with OSM -> %s", len(items), args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
