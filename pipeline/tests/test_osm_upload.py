from collections.abc import Callable
from datetime import date
from xml.etree import ElementTree

import httpx
import pytest

from solycerveza.osm_export import Change, OsmElement, parse_elements
from solycerveza.osm_upload import (
    History,
    OsmApi,
    Upload,
    drop_stale,
    eligible,
    limit,
    parse_history,
    select,
    to_osmchange,
)
from solycerveza.review import Review
from solycerveza.venues import LatLon

DAY = date(2026, 12, 10)
SEATING: dict[str, str | float] = {"lat": 38.866566, "lon": -6.982021, "leisure": "outdoor_seating"}


def review(venue_id: str, status: str) -> Review:
    return Review.model_validate({"venue_id": venue_id, "status": status, "reviewed": DAY})


def element(node_id: int, version: int = 3, **tags: str) -> OsmElement:
    return OsmElement(type="node", id=node_id, version=version, lat=38.8, lon=-6.9, tags=tags)


def osm(*elements: OsmElement) -> dict[tuple[str, int], OsmElement]:
    return {(e.type, e.id): e for e in elements}


def test_only_terrace_reviews_of_osm_venues_are_eligible() -> None:
    reviews = [
        review("osm:node/1", "terrace"),
        review("osm:node/2", "no_terrace"),
        review("osm:node/3", "not_venue"),
        review("overture:abc", "terrace"),
    ]
    assert [r.venue_id for r in eligible(reviews)] == ["osm:node/1"]


def test_history_lists_touched_elements_and_created_seating() -> None:
    xml = """<osmChange version="0.6">
      <modify><node id="7" version="4" lat="1" lon="2"/><way id="8" version="2"/></modify>
      <create>
        <node id="9" version="1" lat="38.866566" lon="-6.982021">
          <tag k="leisure" v="outdoor_seating"/>
        </node>
      </create>
    </osmChange>"""
    history = parse_history([xml])
    assert history.touched == {("node", 7), ("way", 8), ("node", 9)}
    assert history.seating == (LatLon(lat=38.866566, lon=-6.982021),)


def test_select_never_edits_twice_nor_overwrites_a_value() -> None:
    change = Change(
        modified=osm(
            element(1, outdoor_seating="yes"),
            element(2, outdoor_seating="yes"),
            element(3, outdoor_seating="yes"),
        ),
        created=[dict(SEATING), {"lat": 38.9, "lon": -6.9, "leisure": "outdoor_seating"}],
    )
    live = osm(element(1), element(2), element(3, outdoor_seating="no"))
    history = History(
        touched=frozenset({("node", 2)}), seating=(LatLon(lat=38.86657, lon=-6.98202),)
    )
    upload = select(change, live, history)
    assert list(upload.modified) == [("node", 1)]
    assert upload.created == [{"lat": 38.9, "lon": -6.9, "leisure": "outdoor_seating"}]
    assert len(upload.notes) == 3


def test_drop_stale_keeps_only_unchanged_versions() -> None:
    upload = Upload(modified=osm(element(1, version=3), element(2, version=3)))
    kept = drop_stale(upload, osm(element(1, version=3), element(2, version=4)))
    assert list(kept.modified) == [("node", 1)]
    assert kept.notes == ["osm:node/2: changed since Overpass read it, next run"]


def test_limit_takes_modifications_first() -> None:
    upload = Upload(modified=osm(element(2), element(1)), created=[dict(SEATING), dict(SEATING)])
    kept = limit(upload, 3)
    assert list(kept.modified) == [("node", 1), ("node", 2)]
    assert len(kept.created) == 1
    assert kept.notes == ["1 more changes wait for the next run"]


def test_osmchange_has_versions_changeset_and_negative_ids() -> None:
    upload = Upload(modified=osm(element(1, outdoor_seating="yes")), created=[dict(SEATING)])
    root = ElementTree.fromstring(to_osmchange(upload, 42))
    modified = root.find("modify/node")
    assert modified is not None
    assert modified.attrib == {
        "id": "1",
        "version": "3",
        "changeset": "42",
        "lat": "38.8000000",
        "lon": "-6.9000000",
    }
    created = root.find("create/node")
    assert created is not None
    assert (created.attrib["id"], created.attrib["changeset"]) == ("-1", "42")
    assert [(t.get("k"), t.get("v")) for t in created] == [("leisure", "outdoor_seating")]


def fake_api(handler: Callable[[httpx.Request], httpx.Response]) -> OsmApi:
    return OsmApi(client=httpx.Client(transport=httpx.MockTransport(handler)), token="t")


def test_upload_creates_uploads_and_closes_one_changeset() -> None:
    calls: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, request.url.path))
        assert request.headers["Authorization"] == "Bearer t"
        if request.url.path.endswith("/create"):
            body = request.content.decode()
            assert '<tag k="bot" v="yes" />' in body
            assert "Automated_edits/bot" in body
            return httpx.Response(200, text="42")
        return httpx.Response(200)

    upload = Upload(modified=osm(element(1, outdoor_seating="yes")))
    assert fake_api(handler).upload(upload, "bot") == 42
    assert calls == [
        ("PUT", "/api/0.6/changeset/create"),
        ("POST", "/api/0.6/changeset/42/upload"),
        ("PUT", "/api/0.6/changeset/42/close"),
    ]


def test_a_conflict_still_closes_the_changeset() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        if request.url.path.endswith("/create"):
            return httpx.Response(200, text="42")
        if request.url.path.endswith("/upload"):
            return httpx.Response(409, text="Version mismatch")
        return httpx.Response(200)

    with pytest.raises(httpx.HTTPStatusError):
        fake_api(handler).upload(Upload(modified=osm(element(1))), "bot")
    assert calls[-1] == "/api/0.6/changeset/42/close"


def test_history_reads_every_changeset_of_the_account() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/0.6/changesets":
            assert request.url.params["display_name"] == "bot"
            return httpx.Response(200, text='<osm><changeset id="5"/></osm>')
        assert request.url.path == "/api/0.6/changeset/5/download"
        return httpx.Response(200, text='<osmChange><modify><node id="7"/></modify></osmChange>')

    assert fake_api(handler).history("bot").touched == {("node", 7)}


def test_current_reads_elements_from_the_api() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/0.6/nodes.json"
        assert request.url.params["nodes"] == "1,2"
        nodes = [{"type": "node", "id": i, "version": 5, "lat": 1.0, "lon": 2.0} for i in (1, 2)]
        return httpx.Response(200, json={"elements": nodes})

    current = fake_api(handler).current([("node", 2), ("node", 1)])
    assert current == parse_elements(
        {
            "elements": [
                {"type": "node", "id": i, "version": 5, "lat": 1.0, "lon": 2.0} for i in (1, 2)
            ]
        }
    )
