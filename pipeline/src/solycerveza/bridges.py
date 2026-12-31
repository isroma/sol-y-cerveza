"""The four bridges over the Guadiana, measured from street to street (#444, #669).

OSM draws them as flat roads, so the map drew nothing over the river. This measures each one from
its deck outline (OSM ``man_made=bridge``, fetched by id, ``BRIDGE_WAYS``), the streets on it and
the LiDAR, and writes the numbers to ``bridge-mesh.json``; the web builds the smooth 3D bridges
from them (``web/src/map/bridgeGeometry.ts``: arches, piers, girders, pylon and cables):

- The deck (``Deck``) is flat at its height over the river (the median, over the middle 60 % of
  its length, of the deck's surface above the lowest terrain beside it) and eases down to the
  street at both ends over ``RAMP_M`` (or the bridge's own ramps), running on a little past the
  outline along the approach road. The map has no terrain: water and streets are both at 0.
- The streets on the deck, as offsets from its centre line, so the web can draw the basemap's own
  streets on it (and hide the basemap's, inside the decks' outlines).
- Puente Real's pylon: where it stands and how high.

These only change what the map draws: terraces' sun comes from the LiDAR horizons.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import numpy.typing as npt
import shapely
from pyproj import Transformer
from rasterio.features import geometry_mask
from rasterio.transform import xy
from rasterio.windows import Window, from_bounds
from rasterio.windows import transform as window_transform
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.base import BaseGeometry

from solycerveza.buildings import Measured
from solycerveza.obstacles import Grid
from solycerveza.venues import cached_overpass

FloatArray = npt.NDArray[np.float64]
Vec = npt.NDArray[np.float64]

PALMAS = 620989342
UNIVERSIDAD = 620989341
AUTONOMIA = 620989941
REAL = 614293376
BRIDGE_WAYS = (PALMAS, UNIVERSIDAD, AUTONOMIA, REAL)

SAMPLE_M = 4.0  # deck profile step
WINDOW = 15  # samples (60 m): the most over the lowest ground, then a running mean
RAMP_M = 90.0
# How far round a deck the basemap's bridge roads are hidden, each line only if it is all inside.
# A footway leaves the Puente de la Autonomía in a loop, one line with the stretch on the deck.
DECK_WIDE_M = {PALMAS: 12.0, UNIVERSIDAD: 12.0, AUTONOMIA: 60.0, REAL: 12.0}
EXTEND_M = 18.0  # how far a deck runs on past its outline, melting into the street
EARTH_RADIUS_M = 6378137.0

KINDS = {PALMAS: "palmas", UNIVERSIDAD: "universidad", AUTONOMIA: "autonomia", REAL: "real"}
# OSM highway values by how the basemap draws them.
STREETS = {
    "trunk": "trunk",
    "primary": "trunk",
    "secondary": "secondary",
    "tertiary": "secondary",
    "footway": "path",
    "cycleway": "path",
    "path": "path",
    "pedestrian": "path",
}


def bridges_query() -> str:
    ids = ",".join(str(i) for i in BRIDGE_WAYS)
    return f"[out:json][timeout:60];\nway(id:{ids});\nout geom;\n"


def streets_query() -> str:
    ids = ",".join(str(i) for i in BRIDGE_WAYS)
    return (
        f"[out:json][timeout:60];\nway(id:{ids})->.bridges;\n"
        "way[highway](around.bridges:3);\nout tags geom;\n"
    )


def outlines(data: dict[str, Any], to_grid: Transformer) -> dict[int, Polygon]:
    """Each bridge's deck outline in the grid CRS; all of them must be there."""
    out: dict[int, Polygon] = {}
    for element in data.get("elements", []):
        if element.get("type") != "way" or element.get("id") not in BRIDGE_WAYS:
            continue
        points = [(float(p["lon"]), float(p["lat"])) for p in element.get("geometry", [])]
        if len(points) < 4 or points[0] != points[-1]:
            continue
        xs, ys = to_grid.transform([p[0] for p in points], [p[1] for p in points])
        out[int(element["id"])] = Polygon(zip(xs, ys, strict=True))
    if missing := sorted(set(BRIDGE_WAYS) - set(out)):
        raise ValueError(f"bridge ways not found or not closed: {missing}")
    return out


@dataclass(frozen=True)
class Street:
    """An OSM street on or next to a bridge, in the grid CRS."""

    kind: str  # one of STREETS' values
    bridge: bool
    points: tuple[tuple[float, float], ...]


def streets(data: dict[str, Any], to_grid: Transformer) -> list[Street]:
    out = []
    for element in sorted(data.get("elements", []), key=lambda e: int(e["id"])):
        tags = element.get("tags", {})
        kind = STREETS.get(tags.get("highway", ""))
        points = [(float(p["lon"]), float(p["lat"])) for p in element.get("geometry", [])]
        if kind is None or len(points) < 2 or tags.get("tunnel") == "yes":
            continue
        xs, ys = to_grid.transform([p[0] for p in points], [p[1] for p in points])
        out.append(Street(kind, tags.get("bridge") == "yes", tuple(zip(xs, ys, strict=True))))
    return out


def load(cache_dir: Path, to_grid: Transformer) -> tuple[dict[int, Polygon], list[Street]]:
    """The four deck outlines and the streets on them."""
    with httpx.Client(timeout=httpx.Timeout(120.0, connect=15.0)) as client:
        decks = cached_overpass(
            bridges_query(), cache_dir, client=client, prefix="overpass_bridges"
        )
        roads = cached_overpass(
            streets_query(), cache_dir, client=client, prefix="overpass_bridge_streets"
        )
    return outlines(decks, to_grid), streets(roads, to_grid)


@dataclass(frozen=True)
class Lidar:
    """The surface and terrain models, on the same grid."""

    surface: FloatArray
    terrain: FloatArray
    grid: Grid


def percentile(geom: BaseGeometry, values: FloatArray, grid: Grid, q: float) -> float:
    """The ``q`` percentile of ``values`` inside ``geom`` (NaN if it covers no cell)."""
    window = from_bounds(*geom.bounds, transform=grid.transform).round_offsets().round_lengths()
    row, col = max(0, int(window.row_off)), max(0, int(window.col_off))
    block = values[row : row + int(window.height) + 1, col : col + int(window.width) + 1]
    if block.size == 0:
        return math.nan
    transform = window_transform(Window(col, row, block.shape[1], block.shape[0]), grid.transform)
    inside = geometry_mask([geom], out_shape=block.shape, transform=transform, invert=True)
    cells = block[inside & np.isfinite(block)]
    return float(np.percentile(cells, q)) if len(cells) else math.nan


class Deck:
    """A bridge deck along its outline's long axis: ``d`` metres from its first end."""

    def __init__(
        self,
        outline: Polygon,
        lidar: Lidar,
        *,
        ramps: tuple[float, float] | None = None,
        extend: tuple[float, float] = (0.0, 0.0),
    ) -> None:
        """``ramps`` and ``extend`` are (west end, east end), in metres."""
        rectangle = outline.minimum_rotated_rectangle
        if not isinstance(rectangle, Polygon):
            raise ValueError("a bridge outline needs an area")
        corners = [np.array(c) for c in list(rectangle.exterior.coords)[:4]]
        sides = sorted(
            range(4), key=lambda i: float(np.linalg.norm(corners[(i + 1) % 4] - corners[i]))
        )
        long_side, short_side = sides[-1], sides[0]
        a, b = corners[long_side], corners[(long_side + 1) % 4]
        self.length = float(np.linalg.norm(b - a))
        self.width = float(np.linalg.norm(corners[(short_side + 1) % 4] - corners[short_side]))
        self.u: Vec = (b - a) / self.length
        normal: Vec = np.array([-self.u[1], self.u[0]])
        if not rectangle.contains(Point(*(a + normal * self.width / 2))):
            normal = -normal
        self.n: Vec = normal
        self.o: Vec = a + normal * self.width / 2
        self.full = self.deck_height(lidar)
        default = min(RAMP_M, self.length * 0.3)
        ramp_w, ramp_e = ramps or (default, default)
        ext_w, ext_e = extend
        west_first = self.o[0] < self.at(self.length)[0]  # UTM x grows eastwards
        self.ramp0, self.ramp1 = (ramp_w, ramp_e) if west_first else (ramp_e, ramp_w)
        self.ext0, self.ext1 = (ext_w, ext_e) if west_first else (ext_e, ext_w)

    def at(self, d: float, off: float = 0.0) -> Vec:
        point: Vec = self.o + self.u * d + self.n * off
        return point

    def rect(self, d0: float, d1: float, width: float, off: float = 0.0) -> Polygon:
        h = width / 2
        return Polygon(
            [
                self.at(d0, off - h),
                self.at(d1, off - h),
                self.at(d1, off + h),
                self.at(d0, off + h),
            ]
        )

    def ground(self, d0: float, d1: float, off: float, lidar: Lidar) -> float:
        """The low terrain in an 18 m wide strip beside the deck."""
        return percentile(self.rect(d0, d1, 18, off), lidar.terrain, lidar.grid, 10)

    def deck_height(self, lidar: Lidar) -> float:
        """The deck's surface over the lowest terrain beside it, every ``SAMPLE_M``; islands and
        banks beside it lift that ground, and pylons and lamps the surface, so the most within
        ``WINDOW`` samples is smoothed; the deck is flat at the middle 60 %'s median."""
        xs = np.arange(0.0, self.length + 1.0, SAMPLE_M)
        profile = []
        for d in xs:
            d0, d1 = max(0.0, d - 5), min(self.length, d + 5)
            top = percentile(self.rect(d0, d1, self.width - 2), lidar.surface, lidar.grid, 25)
            beside = np.nanmin(
                [
                    self.ground(d0, d1, self.width / 2 + 12, lidar),
                    self.ground(d0, d1, -self.width / 2 - 12, lidar),
                ]
            )
            profile.append(top - beside)
        values = np.array(profile, dtype=np.float64)
        middle = (xs > 40) & (xs < self.length - 40)
        typical = float(np.nanmedian(values[middle]))
        bad = ~np.isfinite(values) | (values > typical + 6)  # a pylon is not the deck
        values[bad] = np.interp(xs[bad], xs[~bad], values[~bad])
        half = WINDOW // 2
        padded = np.pad(values, half, mode="edge")
        highest = np.array([padded[k : k + WINDOW].max() for k in range(len(values))])
        smooth = np.convolve(np.pad(highest, half, mode="edge"), np.ones(WINDOW) / WINDOW, "valid")
        inner = (xs > self.length * 0.2) & (xs < self.length * 0.8)
        return max(0.0, float(np.median(smooth[inner])))

    def h(self, d: float) -> float:
        """The deck's top at ``d``: flat, easing down to 0 at each (extended) end."""
        t0 = (d + self.ext0) / self.ramp0
        t1 = (self.length + self.ext1 - d) / self.ramp1
        t = float(np.clip(min(t0, t1), 0.0, 1.0))
        return self.full * t * t * (3 - 2 * t)


def pylon(deck: Deck, lidar: Lidar) -> tuple[float, float]:
    """Puente Real's pylon, the highest surface over its deck: metres along it and height."""
    grid = lidar.grid
    zone = deck.rect(0, deck.length, deck.width + 12)
    window = from_bounds(*zone.bounds, transform=grid.transform).round_offsets().round_lengths()
    row, col = max(0, int(window.row_off)), max(0, int(window.col_off))
    block = lidar.surface[row : row + int(window.height) + 1, col : col + int(window.width) + 1]
    transform = window_transform(Window(col, row, block.shape[1], block.shape[0]), grid.transform)
    inside = geometry_mask([zone], out_shape=block.shape, transform=transform, invert=True)
    masked = np.where(inside & np.isfinite(block), block, -np.inf)
    r, c = np.unravel_index(int(np.argmax(masked)), masked.shape)
    px, py = xy(transform, int(r), int(c))
    along = LineString([deck.at(0), deck.at(deck.length)]).project(Point(px, py))
    middle = deck.rect(deck.length * 0.3, deck.length * 0.7, 80)
    river = percentile(middle, lidar.terrain, grid, 5)
    return float(along), float(masked[r, c]) - river


class Frame:
    """Metres along and across a bridge from its first end, as the web's map has them: x grows
    east and y south, and across is (-along.y, along.x)."""

    def __init__(self, deck: Deck, grid: Grid) -> None:
        self.to_wgs84 = Transformer.from_crs(grid.crs, "EPSG:4326", always_xy=True)
        start, end = deck.at(0), deck.at(deck.length)
        self.lon, self.lat = self.to_wgs84.transform(float(start[0]), float(start[1]))
        self.metres = 2 * math.pi * EARTH_RADIUS_M * math.cos(math.radians(self.lat))
        self.origin = self.mercator(self.lon, self.lat)
        run = self.local((float(end[0]), float(end[1])))
        self.length = float(np.linalg.norm(run))
        self.along: Vec = run / self.length

    @staticmethod
    def mercator(lon: float, lat: float) -> tuple[float, float]:
        y = math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
        return (lon + 180) / 360, (1 - y / math.pi) / 2

    def local(self, point: tuple[float, float]) -> Vec:
        mx, my = self.mercator(*self.to_wgs84.transform(*point))
        return np.array([(mx - self.origin[0]) * self.metres, (my - self.origin[1]) * self.metres])

    def place(self, point: tuple[float, float]) -> tuple[float, float]:
        """``point`` as metres along and across."""
        x, y = self.local(point)
        ux, uy = self.along
        return float(x * ux + y * uy), float(y * ux - x * uy)


Line = list[tuple[float, float]]
JOIN_M = 0.5  # two ways meet when their ends are this close


def carry_on(line: Line, others: Sequence[Line], until: float) -> Line:
    """``line`` (rising along the bridge) followed by the ways that carry on from its last point,
    until ``until`` or a dead end."""
    out = list(line)
    while out[-1][0] < until:
        onward = [
            way
            for other in others
            for way in (other, other[::-1])
            if math.dist(way[0], out[-1]) < JOIN_M and way[1][0] > way[0][0] + 1
        ]
        if not onward:
            break
        before = len(out)
        for point in onward[0][1:]:
            if point[0] <= out[-1][0]:
                break
            out.append(point)
        if len(out) == before:
            break
    return out


def lanes(deck: Deck, frame: Frame, near: Sequence[Street]) -> list[dict[str, Any]]:
    """The streets on the deck: each as [along, across] points, rising along it."""
    zone = deck.rect(-EXTEND_M, deck.length + EXTEND_M, deck.width + 2)
    lines = [(s, [frame.place(p) for p in s.points]) for s in near]
    out = []
    for street, line in lines:
        run = LineString(street.points).intersection(zone).length
        if not street.bridge or run < deck.length / 2:
            continue
        others = [other for s, other in lines if s.kind == street.kind and not s.bridge]
        rising = line if line[0][0] < line[-1][0] else line[::-1]
        whole = carry_on(rising, others, frame.length + deck.ext1)
        back = carry_on([(-d, off) for d, off in reversed(whole)], mirrored(others), deck.ext0)
        points = [(-d, off) for d, off in reversed(back)]
        out.append({"class": street.kind, "line": [[round(v, 1) for v in p] for p in points]})
    return sorted(out, key=lambda lane: (lane["class"] == "path", lane["line"][0][1]))


def mirrored(lines: Sequence[Line]) -> list[Line]:
    return [[(-d, off) for d, off in line] for line in lines]


def describe(way: int, deck: Deck, near: Sequence[Street], lidar: Lidar) -> dict[str, Any]:
    frame = Frame(deck, lidar.grid)
    out: dict[str, Any] = {
        "kind": KINDS[way],
        "origin": [round(frame.lon, 7), round(frame.lat, 7)],
        "along": [round(float(v), 6) for v in frame.along],
        "length": round(frame.length, 1),
        "width": round(deck.width, 1),
        "height": round(deck.full, 2),
        "ramps": [round(deck.ramp0, 1), round(deck.ramp1, 1)],
        "extend": [deck.ext0, deck.ext1],
        "streets": lanes(deck, frame, near),
    }
    if way == REAL:
        along, height = pylon(deck, lidar)
        out["pylon"] = {"at": round(along, 1), "height": round(height, 1)}
    return out


def apply(
    measured: Sequence[Measured],
    shapes: dict[int, Polygon],
    near: Sequence[Street],
    lidar: Lidar,
) -> tuple[list[Measured], dict[str, Any]]:
    """``measured`` without buildings on the decks, and the bridges' file."""
    even = (EXTEND_M, EXTEND_M)
    decks = {way: Deck(shape, lidar, extend=even) for way, shape in shapes.items() if way != REAL}
    # The Avenida de Elvas end eases down longer, running on towards its roundabout.
    decks[REAL] = Deck(shapes[REAL], lidar, ramps=(170.0, 110.0), extend=(45.0, 10.0))
    kept = [
        m
        for m in measured
        if not any(
            m.building.footprint.intersection(s).area > 0.5 * m.building.footprint.area
            for s in shapes.values()
        )
    ]
    to_wgs84 = Transformer.from_crs(lidar.grid.crs, "EPSG:4326", always_xy=True)

    def wgs84(xy: npt.NDArray[np.float64]) -> npt.NDArray[np.float64]:
        return np.column_stack(to_wgs84.transform(xy[:, 0], xy[:, 1]))

    areas = []
    for way in BRIDGE_WAYS:
        wide = shapely.transform(shapes[way].buffer(DECK_WIDE_M[way], join_style="mitre"), wgs84)
        if isinstance(wide, Polygon):
            areas.append([[[round(x, 6), round(y, 6)] for x, y in wide.exterior.coords]])
    bridges = [describe(way, decks[way], near, lidar) for way in BRIDGE_WAYS]
    return kept, {"v": 2, "bridges": bridges, "decks": areas}
