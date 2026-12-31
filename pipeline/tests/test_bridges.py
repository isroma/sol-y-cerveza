import numpy as np
import pytest
from affine import Affine
from pyproj import Transformer
from rasterio.features import rasterize
from shapely.geometry import Polygon, box

from solycerveza.bridges import (
    AUTONOMIA,
    BRIDGE_WAYS,
    PALMAS,
    REAL,
    UNIVERSIDAD,
    Deck,
    Frame,
    Lidar,
    Street,
    apply,
    lanes,
    outlines,
    pylon,
    streets,
)
from solycerveza.buildings import Building, Measured
from solycerveza.obstacles import Grid

# A 2 m grid in UTM 29N, in Badajoz: 400 m east-west by 120 m.
X0, Y1 = 676000.0, 4304000.0
GRID = Grid("EPSG:25829", Affine(2.0, 0, X0, 0, -2.0, Y1), 200, 60)
TO_WGS84 = Transformer.from_crs(GRID.crs, "EPSG:4326", always_xy=True)
TO_GRID = Transformer.from_crs("EPSG:4326", GRID.crs, always_xy=True)
RIVER = 160.0
DECK_TOP = 172.0  # 12 m over the river
# The deck: 300 m long, 20 m wide, across the middle of the grid.
OUTLINE = box(X0 + 50, Y1 - 70, X0 + 350, Y1 - 50)


def lidar(mast: bool = False) -> Lidar:
    terrain = np.full((GRID.height, GRID.width), RIVER)
    surface = terrain.copy()
    deck = rasterize([(OUTLINE, 1)], out_shape=surface.shape, transform=GRID.transform)
    surface[deck == 1] = DECK_TOP
    if mast:  # a 70 m mast two thirds of the way along
        surface[29:31, 133:135] = RIVER + 70
    return Lidar(surface, terrain, GRID)


def test_outlines_need_every_bridge_closed() -> None:
    xs, ys = OUTLINE.exterior.xy
    lons, lats = TO_WGS84.transform(list(xs), list(ys))
    geometry = [{"lon": lo, "lat": la} for lo, la in zip(lons, lats, strict=True)]
    data = {"elements": [{"type": "way", "id": i, "geometry": geometry} for i in BRIDGE_WAYS]}
    shapes = outlines(data, TO_GRID)
    assert set(shapes) == set(BRIDGE_WAYS)
    assert shapes[REAL].area == pytest.approx(OUTLINE.area, rel=1e-3)
    with pytest.raises(ValueError, match=str(REAL)):
        outlines({"elements": data["elements"][:3]}, TO_GRID)


def test_a_deck_is_flat_over_the_river_and_meets_the_streets() -> None:
    deck = Deck(OUTLINE, lidar())
    assert deck.length == pytest.approx(300)
    assert deck.width == pytest.approx(20)
    assert deck.full == pytest.approx(12.0, abs=0.1)
    assert deck.h(150) == pytest.approx(deck.full)
    assert deck.h(0) == 0.0 and deck.h(300) == 0.0
    assert 0 < deck.h(45) < deck.full  # easing down over the 90 m ramps


def test_ramps_and_runs_on_are_per_end() -> None:
    deck = Deck(OUTLINE, lidar(), ramps=(170.0, 110.0), extend=(45.0, 10.0))
    west, east = (0.0, 300.0) if deck.o[0] < deck.at(300)[0] else (300.0, 0.0)
    step = 1.0 if west == 0.0 else -1.0
    assert deck.h(west - step * 45) == 0.0  # 45 m on past the west end
    assert deck.h(west) > 0.0
    assert deck.h(east + step * 10) == 0.0
    # The west ramp is the longer: 100 m in, it is still lower than 100 m in from the east.
    assert deck.h(west + step * 100) < deck.h(east - step * 100)


def test_streets_keep_only_what_the_basemap_draws() -> None:
    def way(number: int, **tags: str) -> dict[str, object]:
        geometry = [{"lon": -6.98, "lat": 38.87}, {"lon": -6.97, "lat": 38.87}]
        return {"type": "way", "id": number, "tags": tags, "geometry": geometry}

    found = streets(
        {
            "elements": [
                way(3, highway="footway", tunnel="yes"),
                way(2, highway="cycleway"),
                way(1, highway="trunk", bridge="yes"),
                way(4, highway="construction"),
            ]
        },
        TO_GRID,
    )
    assert [(s.kind, s.bridge) for s in found] == [("trunk", True), ("path", False)]


def test_lanes_are_offsets_from_the_centre_and_carry_on_past_the_bridge() -> None:
    deck = Deck(OUTLINE, lidar(), extend=(18.0, 18.0))
    middle = Y1 - 60
    on_deck = Street("secondary", True, ((X0 + 50, middle + 4), (X0 + 350, middle + 4)))
    onward = Street("secondary", False, ((X0 + 390, middle + 9), (X0 + 350, middle + 4)))
    under = Street("path", False, ((X0 + 200, Y1), (X0 + 200, Y1 - 120)))
    found = lanes(deck, Frame(deck, GRID), [on_deck, onward, under])
    assert [lane["class"] for lane in found] == ["secondary"]
    line = found[0]["line"]
    assert [p[0] for p in line] == sorted(p[0] for p in line)
    offsets = [abs(p[1]) for p in line]
    assert sorted(offsets) == pytest.approx([4, 4, 9], abs=0.2)
    assert max(p[0] for p in line) - min(p[0] for p in line) == pytest.approx(340, rel=0.01)


def test_the_pylon_is_the_highest_point_over_the_deck() -> None:
    deck = Deck(OUTLINE, lidar(mast=True))
    along, height = pylon(deck, lidar(mast=True))
    east = along if deck.at(300)[0] > deck.o[0] else deck.length - along
    assert east == pytest.approx(218, abs=4)
    assert height == pytest.approx(70)


def test_apply_describes_the_four_and_clears_their_decks() -> None:
    on_deck = Measured(
        Building("way/1", box(X0 + 100, Y1 - 65, X0 + 104, Y1 - 55), None), 12, "lidar"
    )
    ashore = Measured(Building("way/2", box(X0 + 10, Y1 - 20, X0 + 20, Y1 - 10), None), 8, "lidar")
    shapes: dict[int, Polygon] = {i: OUTLINE for i in (PALMAS, UNIVERSIDAD, AUTONOMIA, REAL)}
    kept, data = apply([on_deck, ashore], shapes, [], lidar(mast=True))
    assert kept == [ashore]
    assert data["v"] == 2
    kinds = [bridge["kind"] for bridge in data["bridges"]]
    assert kinds == ["palmas", "universidad", "autonomia", "real"]
    assert ["pylon" in bridge for bridge in data["bridges"]] == [False, False, False, True]
    first = data["bridges"][0]
    assert first["length"] == pytest.approx(300, rel=0.01)
    assert first["height"] == pytest.approx(12, abs=0.1)
    assert sum(v * v for v in first["along"]) == pytest.approx(1, abs=1e-4)
    assert len(data["decks"]) == 4
    ring = data["decks"][0][0]
    assert ring[0] == ring[-1] and len(ring) >= 4
