"""Upload the owner's accepted terrace changes to OSM from the project's bot account (ADR-0017).

`python -m solycerveza.osm_upload` plans the same changes as `osm_export`, but only for OSM venues
reviewed as `terrace`: `outdoor_seating=yes`, a corrected node position and a separate
`leisure=outdoor_seating` node. Before uploading it

- leaves out every element the bot has modified before, and every seating node within
  `EXISTING_SEATING_M` of one it created before: it edits each OSM object at most once, so a
  mapper's later change or revert stands;
- leaves out a venue whose `outdoor_seating` already holds another value;
- re-reads each element it would modify from the OSM API and leaves out any whose version moved;
- keeps at most `--limit` changes.

Without `--upload` it writes the osmChange to `pipeline/.cache/osm-upload.osc` and uploads nothing.
With it, it needs the bot's OAuth 2 token in `OSM_TOKEN` and uploads one changeset. The `OSM upload`
workflow runs it on `main` once the owner sets the `OSM_UPLOAD` variable to `on`.
"""

import argparse
import json
import logging
import os
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from xml.etree import ElementTree

import httpx

from solycerveza.geo import distance_m
from solycerveza.osm_export import (
    EXISTING_SEATING_M,
    Change,
    OsmElement,
    build_query,
    osm_ref,
    parse_elements,
    plan,
)
from solycerveza.review import REVIEW_CSV, Review, read_review
from solycerveza.venues import CACHE_DIR, USER_AGENT, LatLon, fetch_overpass

logger = logging.getLogger(__name__)

API = "https://api.openstreetmap.org"
OUTPUT = CACHE_DIR / "osm-upload.osc"
DEFAULT_LIMIT = 20
WIKI_PAGE = "https://wiki.openstreetmap.org/wiki/Automated_edits/{account}"
CHANGESET_COMMENT = "Badajoz: outdoor seating and venue positions for bars and cafés"
CHANGESET_SOURCE = "PNOA;local knowledge"
CREATED_BY = "sol-y-cerveza osm_upload"

Ref = tuple[str, int]


@dataclass(frozen=True)
class History:
    """What the bot uploaded before: the elements it touched and the seating nodes it created."""

    touched: frozenset[Ref] = frozenset()
    seating: tuple[LatLon, ...] = ()


@dataclass
class Upload:
    """The changes one run uploads, and why others were left out."""

    modified: dict[Ref, OsmElement] = field(default_factory=dict)
    created: list[dict[str, str | float]] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    @property
    def empty(self) -> bool:
        return not self.modified and not self.created

    @property
    def size(self) -> int:
        return len(self.modified) + len(self.created)


def eligible(reviews: Iterable[Review]) -> list[Review]:
    """OSM venues the owner reviewed as `terrace`: the only reviews the bot uploads."""
    return [r for r in reviews if r.status == "terrace" and osm_ref(r.venue_id) is not None]


def parse_history(changes: Iterable[str]) -> History:
    """The bot's past osmChange downloads -> what it touched and the seating nodes it created."""
    touched: set[Ref] = set()
    seating: list[LatLon] = []
    for xml in changes:
        for action in ElementTree.fromstring(xml):
            for element in action:
                touched.add((element.tag, int(element.attrib["id"])))
                if action.tag == "create" and _is_seating(element):
                    seating.append(
                        LatLon(lat=float(element.attrib["lat"]), lon=float(element.attrib["lon"]))
                    )
    return History(touched=frozenset(touched), seating=tuple(seating))


def _is_seating(element: ElementTree.Element) -> bool:
    return element.tag == "node" and any(
        t.get("k") == "leisure" and t.get("v") == "outdoor_seating" for t in element.iter("tag")
    )


def select(change: Change, osm: dict[Ref, OsmElement], history: History) -> Upload:
    """Keep what the bot may upload: nothing it touched before, no overwritten values."""
    upload = Upload(notes=list(change.notes))
    for ref, element in sorted(change.modified.items()):
        label = f"osm:{ref[0]}/{ref[1]}"
        current = osm[ref].tags.get("outdoor_seating")
        if ref in history.touched:
            upload.notes.append(f"{label}: edited by the bot before, left to OSM")
        elif current not in (None, "yes"):
            upload.notes.append(f"{label}: OSM says outdoor_seating={current}, left for JOSM")
        else:
            upload.modified[ref] = element
    for new in change.created:
        here = LatLon(lat=float(new["lat"]), lon=float(new["lon"]))
        if any(distance_m(here, old) <= EXISTING_SEATING_M for old in history.seating):
            upload.notes.append(f"seating at {here.lat},{here.lon}: created by the bot before")
        else:
            upload.created.append(new)
    return upload


def drop_stale(upload: Upload, current: dict[Ref, OsmElement]) -> Upload:
    """Leave out elements whose version on the API differs from the planned one."""
    kept = Upload(created=upload.created, notes=list(upload.notes))
    for ref, element in upload.modified.items():
        live = current.get(ref)
        if live is not None and live.version == element.version:
            kept.modified[ref] = element
        else:
            kept.notes.append(f"osm:{ref[0]}/{ref[1]}: changed since Overpass read it, next run")
    return kept


def limit(upload: Upload, most: int) -> Upload:
    """At most `most` changes: modifications first, in id order, then new nodes."""
    refs = sorted(upload.modified)[:most]
    room = most - len(refs)
    kept = Upload(
        modified={ref: upload.modified[ref] for ref in refs},
        created=upload.created[: max(room, 0)],
        notes=list(upload.notes),
    )
    if kept.size < upload.size:
        kept.notes.append(f"{upload.size - kept.size} more changes wait for the next run")
    return kept


def to_osmchange(upload: Upload, changeset: int) -> str:
    """The osmChange document for the API: modified elements with their version, new nodes with
    negative ids."""
    root = ElementTree.Element("osmChange", version="0.6", generator=CREATED_BY)
    modify = ElementTree.SubElement(root, "modify")
    for ref, element in sorted(upload.modified.items()):
        attrs = {"id": str(ref[1]), "version": str(element.version), "changeset": str(changeset)}
        if element.type == "node":
            assert element.lat is not None and element.lon is not None
            attrs |= {"lat": f"{element.lat:.7f}", "lon": f"{element.lon:.7f}"}
        node = ElementTree.SubElement(modify, element.type, attrs)
        for nd in element.nodes:
            ElementTree.SubElement(node, "nd", ref=str(nd))
        _tags(node, element.tags)
    create = ElementTree.SubElement(root, "create")
    for index, new in enumerate(upload.created, start=1):
        node = ElementTree.SubElement(
            create,
            "node",
            id=str(-index),
            changeset=str(changeset),
            lat=f"{new['lat']:.7f}",
            lon=f"{new['lon']:.7f}",
        )
        _tags(node, {k: str(v) for k, v in new.items() if k not in ("lat", "lon")})
    ElementTree.indent(root)
    return ElementTree.tostring(root, encoding="unicode", xml_declaration=True) + "\n"


def changeset_xml(account: str) -> str:
    root = ElementTree.Element("osm")
    changeset = ElementTree.SubElement(root, "changeset")
    _tags(
        changeset,
        {
            "comment": CHANGESET_COMMENT,
            "created_by": CREATED_BY,
            "source": CHANGESET_SOURCE,
            "imagery_used": "PNOA",
            "bot": "yes",
            "description": WIKI_PAGE.format(account=account),
        },
    )
    return ElementTree.tostring(root, encoding="unicode")


def _tags(parent: ElementTree.Element, tags: dict[str, str]) -> None:
    for key in sorted(tags):
        ElementTree.SubElement(parent, "tag", k=key, v=tags[key])


@dataclass(frozen=True)
class OsmApi:
    """The OSM API 0.6, read anonymously or written with the bot's token."""

    client: httpx.Client
    base: str = API
    token: str | None = None

    def _get(self, path: str, params: dict[str, str] | None = None) -> httpx.Response:
        response = self.client.get(
            f"{self.base}/api/0.6/{path}", params=params, headers=self._headers()
        )
        response.raise_for_status()
        return response

    def _headers(self) -> dict[str, str]:
        headers = {"User-Agent": USER_AGENT}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        return headers

    def account(self) -> str:
        details = self._get("user/details.json").json()
        return str(details["user"]["display_name"])

    def history(self, account: str) -> History:
        """Every changeset of the account, downloaded (the API lists the latest 100)."""
        try:
            response = self._get("changesets", {"display_name": account})
        except httpx.HTTPStatusError as error:
            if error.response.status_code != httpx.codes.NOT_FOUND:
                raise
            logger.warning("OSM has no account %r: no history to check", account)
            return History()
        listing = ElementTree.fromstring(response.text)
        ids = [c.attrib["id"] for c in listing.iter("changeset")]
        if len(ids) >= 100:
            logger.warning("the bot has 100+ changesets: older ones are not checked")
        return parse_history(self._get(f"changeset/{i}/download").text for i in ids)

    def current(self, refs: Iterable[Ref]) -> dict[Ref, OsmElement]:
        found: dict[Ref, OsmElement] = {}
        for kind in ("node", "way"):
            ids = sorted(ref[1] for ref in refs if ref[0] == kind)
            if ids:
                data = self._get(f"{kind}s.json", {f"{kind}s": ",".join(map(str, ids))}).json()
                found |= parse_elements(data)
        return found

    def upload(self, upload: Upload, account: str) -> int:
        """One changeset, created, uploaded and closed. Returns its id."""
        headers = self._headers() | {"Content-Type": "text/xml"}
        url = f"{self.base}/api/0.6/changeset"
        created = self.client.put(f"{url}/create", content=changeset_xml(account), headers=headers)
        created.raise_for_status()
        changeset = int(created.text)
        try:
            diff = to_osmchange(upload, changeset)
            self.client.post(
                f"{url}/{changeset}/upload", content=diff, headers=headers
            ).raise_for_status()
        finally:
            self.client.put(f"{url}/{changeset}/close", headers=headers).raise_for_status()
        return changeset


def prepare(api: OsmApi, reviews: Sequence[Review], account: str) -> Upload:
    """Plan against live OSM and keep what the bot may upload now."""
    history = api.history(account)
    osm = parse_elements(json.loads(fetch_overpass(build_query(reviews, []), client=api.client)))
    upload = select(plan(reviews, [], osm), osm, history)
    return drop_stale(upload, api.current(upload.modified))


def describe(upload: Upload) -> list[str]:
    lines = [f"modify {ref[0]}/{ref[1]} v{e.version}" for ref, e in sorted(upload.modified.items())]
    lines += [f"create node {n['lat']},{n['lon']} {n.get('leisure') or ''}" for n in upload.created]
    return lines


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Upload the owner's accepted terrace changes to OSM from the bot account."
    )
    parser.add_argument("--upload", action="store_true", help="upload (default: dry run)")
    parser.add_argument("--limit", type=int, default=DEFAULT_LIMIT, help="most changes per run")
    parser.add_argument(
        "--account",
        default=os.environ.get("OSM_ACCOUNT"),
        help="the bot's OSM display name (default: $OSM_ACCOUNT, or the token's account)",
    )
    parser.add_argument("--api", default=os.environ.get("OSM_API", API), help="OSM API base URL")
    parser.add_argument("--out", type=Path, default=OUTPUT, help="dry run's osmChange file")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

    token = os.environ.get("OSM_TOKEN") or None
    if args.upload and token is None:
        parser.error("--upload needs the bot's token in OSM_TOKEN")
    with httpx.Client(timeout=120) as client:
        api = OsmApi(client=client, base=args.api.rstrip("/"), token=token)
        account = args.account or (api.account() if token else None)
        if not account:
            parser.error("name the bot account with --account or OSM_ACCOUNT")
        reviews = eligible(read_review(REVIEW_CSV))
        upload = limit(prepare(api, reviews, account), args.limit)
        for note in upload.notes:
            logger.info(note)
        if upload.empty:
            logger.info("nothing to upload")
            return 0
        for line in describe(upload):
            logger.info(line)
        if not args.upload:
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(to_osmchange(upload, 0), encoding="utf-8")
            logger.info("dry run: %d changes -> %s, nothing uploaded", upload.size, args.out)
            return 0
        changeset = api.upload(upload, account)
    logger.info("uploaded %d changes in changeset %d", upload.size, changeset)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
