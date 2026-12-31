import json
from datetime import date
from typing import Any

from solycerveza.osm_diff import diff, listed, to_json
from solycerveza.osm_export import parse_elements
from solycerveza.review import Review

DAY = date(2026, 12, 31)
VENUE = (38.866701, -6.98176)
# About 20 m south-west of the venue.
TERRACE = (38.866566, -6.982021)


def review(venue_id: str, **fields: object) -> Review:
    return Review.model_validate({"venue_id": venue_id, "reviewed": DAY, **fields})


def node(node_id: int, at: tuple[float, float], **tags: str) -> dict[str, Any]:
    return {"type": "node", "id": node_id, "version": 1, "lat": at[0], "lon": at[1], "tags": tags}


def kinds(reviews: list[Review], *elements: dict[str, Any]) -> list[str]:
    return [i.kind for i in diff(reviews, parse_elements({"elements": list(elements)}))]


def test_terrace_lists_the_tag_and_a_seating_node() -> None:
    reviews = [
        review("osm:node/1", status="terrace", terrace_lat=TERRACE[0], terrace_lon=TERRACE[1])
    ]
    items = diff(reviews, parse_elements({"elements": [node(1, VENUE, amenity="bar", name="Ok")]}))
    assert [(i.kind, i.name, i.osm) for i in items] == [
        ("terrace", "Ok", "node/1"),
        ("seating", "Ok", "node/1"),
    ]
    assert (items[1].lat, items[1].lon) == TERRACE


def test_what_osm_already_has_is_not_listed() -> None:
    reviews = [
        review("osm:node/1", status="terrace", terrace_lat=TERRACE[0], terrace_lon=TERRACE[1]),
        review("osm:node/2", status="no_terrace"),
    ]
    assert (
        kinds(
            reviews,
            node(1, VENUE, amenity="bar", outdoor_seating="yes"),
            node(3, TERRACE, leisure="outdoor_seating"),
            node(2, VENUE, amenity="cafe", outdoor_seating="no"),
        )
        == []
    )


def test_a_conflicting_value_is_listed_with_osms_value() -> None:
    items = diff(
        [review("osm:node/1", status="no_terrace")],
        parse_elements({"elements": [node(1, VENUE, amenity="bar", outdoor_seating="yes")]}),
    )
    assert [(i.kind, i.osm_value) for i in items] == [("no_terrace", "yes")]


def test_a_far_move_is_listed_and_a_small_one_is_not() -> None:
    far = review("osm:node/1", venue_lat=VENUE[0], venue_lon=VENUE[1])
    near = review("osm:node/2", venue_lat=VENUE[0], venue_lon=VENUE[1] + 0.00005)
    items = diff(
        [far, near],
        parse_elements({"elements": [node(1, TERRACE, amenity="bar"), node(2, VENUE)]}),
    )
    assert [(i.kind, i.osm, i.distance_m) for i in items] == [("move", "node/1", 27)]


def test_closed_is_listed_only_while_osm_still_has_the_venue() -> None:
    reviews = [review("osm:node/1", status="not_venue"), review("osm:node/2", status="not_venue")]
    assert kinds(reviews, node(1, VENUE, amenity="pub"), node(2, VENUE, shop="clothes")) == [
        "closed"
    ]


def test_owner_added_venue_is_missing_unless_osm_has_its_name_nearby() -> None:
    added = review(
        "review:el-tato",
        status="terrace",
        name="El Tato",
        kind="bar",
        venue_lat=VENUE[0],
        venue_lon=VENUE[1],
    )
    assert kinds([added]) == ["missing"]
    assert kinds([added], node(9, TERRACE, amenity="bar", name="el tato")) == []


def test_overture_and_junta_venues_are_never_listed() -> None:
    reviews = [
        review("overture:abc", status="terrace"),
        review("junta:0123456789ab", status="no_terrace"),
        review("osm:node/1", status="terrace"),
    ]
    assert [r.venue_id for r in listed(reviews)] == ["osm:node/1"]


def test_json_drops_empty_fields_and_dates_the_check() -> None:
    items = diff(
        [review("osm:node/1", status="terrace")],
        parse_elements({"elements": [node(1, VENUE, amenity="bar", name="Ok")]}),
    )
    data = json.loads(to_json(items, DAY))
    assert data["checked"] == "2026-12-31"
    assert data["items"] == [
        {
            "kind": "terrace",
            "name": "Ok",
            "osm": "node/1",
            "lat": VENUE[0],
            "lon": VENUE[1],
            "reviewed": "2026-12-31",
        }
    ]
