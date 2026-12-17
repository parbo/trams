"""Compare a selected route to independent city linework; export evidence for review."""

import bisect
import math
from statistics import median

from .geometry import project_segment
from .gtfs import DataError
from .projection import Projection
from .scenery import extract


def point_at(path, distance):
    distances = [p["distance_m"] for p in path]
    index = max(0, min(len(path) - 2, bisect.bisect_right(distances, distance) - 1))
    a, b = path[index:index + 2]
    span = b["distance_m"] - a["distance_m"]
    if span <= 0 or not b["connected_from_previous"]:
        raise DataError("Review requires a continuous path with increasing distances")
    t = (distance - a["distance_m"]) / span
    return a["x"] + t * (b["x"] - a["x"]), a["y"] + t * (b["y"] - a["y"])


def align_city(city, projection):
    if city["projection"].get("crs") != "EPSG:3006":
        raise DataError("City reference must use the shared EPSG:3006 grid")
    dx = city["projection"]["origin_easting"] - projection.origin_easting
    dy = city["projection"]["origin_northing"] - projection.origin_northing
    return [{**f, "parts": [[[p[0] + dx, p[1] + dy, p[2]] for p in part] for part in f["parts"]]}
            for f in city["features"]]


def nearest_platform(point, direction, features):
    candidates = []
    dx, dy = direction
    for identity, parts in features:
        matches = [project_segment(point, {"x": a[0], "y": a[1]}, {"x": b[0], "y": b[1]})
                   for part in parts for a, b in zip(part, part[1:])]
        if not matches:
            continue
        _, x, y, distance = min(matches, key=lambda match: match[3])
        cross = dx * (y - point[1]) - dy * (x - point[0])
        side = "unknown" if abs(cross) < 1e-8 else "left" if cross > 0 else "right"
        candidates.append({"id": identity, "offset_m": distance, "side": side})
    return sorted(candidates, key=lambda candidate: (candidate["offset_m"], candidate["id"]))


def review(route_path, city_path, osm_path, output, spacing_m=10):
    from .build import read_json, sha256, write_json

    if not math.isfinite(spacing_m) or not 1 <= spacing_m <= 25:
        raise DataError("Review sampling spacing must be between 1 and 25 metres")
    pack, city = read_json(route_path), read_json(city_path)
    if sha256(osm_path) != pack["sources"]["osm"]["sha256"]:
        raise DataError("Review map snapshot differs from the selected route")
    projection = Projection(pack["projection"]["origin_lat"], pack["projection"]["origin_lon"])
    features = align_city(city, projection)
    rails = [(f["id"], a, b) for f in features if f["properties"]["typ"] == "Spårbunden trafik"
             for part in f["parts"] for a, b in zip(part, part[1:]) if a[2] is not None and b[2] is not None]
    if not rails:
        raise DataError("City reference contains no usable 3D rail lines")
    path = pack.get("source_path", pack["path"])
    length = pack["length_m"]
    # Uniform samples avoid turning small lateral/source-selection jitter into
    # artificial steep gradients between almost coincident OSM vertices.
    distances = sorted({0., length, *(i * spacing_m for i in range(1, int(length / spacing_m) + 1))})
    # Index the full 5 m search envelope, including long edges that cross cells.
    cells = {}
    for segment in rails:
        _, a, b = segment
        x0, y0 = (math.floor((min(a[i], b[i])-5)/50) for i in (0,1))
        x1, y1 = (math.floor((max(a[i], b[i])+5)/50) for i in (0,1))
        for x in range(x0,x1+1):
            for y in range(y0,y1+1):
                cells.setdefault((x,y), []).append(segment)
    anchors = []
    for distance in distances:
        point = point_at(path, distance)
        matches = []
        cell = tuple(math.floor(value/50) for value in point)
        for identity, a, b in cells.get(cell, ()):
            t, _, _, offset = project_segment(point, {"x": a[0], "y": a[1]}, {"x": b[0], "y": b[1]})
            if offset <= 5:
                matches.append((offset, a[2] + t * (b[2] - a[2]), identity))
        matches.sort()
        selected = [match for match in matches if match[0] <= matches[0][0] + 0.3] if matches else []
        spread = max(m[1] for m in selected) - min(m[1] for m in selected) if selected else None
        anchors.append({"distance_m": distance, "z_m": median(m[1] for m in selected) if selected else None,
                        "offset_m": matches[0][0] if matches else None, "height_spread_m": spread,
                        "records": sorted({m[2] for m in selected}), "confidence": "approximate",
                        "source": "Göteborgs Stad Baskarta 3D Spårbunden trafik; nearest line interpolation",
                        "date": "2026-12-16"})
    context = extract(osm_path, projection, pack["scenery"]["bounds"])
    city_platforms = [(f["id"], f["parts"]) for f in features if f["properties"]["typ"] == "Perrong"]
    source_nodes = {p["id"]: p for p in path}
    platforms = []
    for stop in pack["stops"]:
        a, b = (source_nodes[key] for key in stop["review"]["edge"])
        direction = (b["x"] - a["x"], b["y"] - a["y"])
        point = (stop["track_x"], stop["track_y"])
        osm_platforms = []
        for feature in context["features"]:
            if feature["kind"] != "platform" or feature["tags"].get("ref") != stop["platform_code"]:
                continue
            parts = feature["coordinates"] if feature["geometry"] == "PolygonRings" else [feature["coordinates"]]
            osm_platforms.append((feature["id"], parts))
        city_matches = nearest_platform(point, direction, city_platforms)[:3]
        osm_matches = nearest_platform(point, direction, osm_platforms)[:3]
        agreed = (city_matches and osm_matches and city_matches[0]["offset_m"] < 15
                  and osm_matches[0]["offset_m"] < 15 and city_matches[0]["side"] != "unknown"
                  and city_matches[0]["side"] == osm_matches[0]["side"])
        platforms.append({"stop_id": stop["stop_id"], "name": stop["name"], "platform_code": stop["platform_code"],
                          "proposed_side": city_matches[0]["side"] if agreed else "unknown",
                          "city": city_matches, "osm": osm_matches, "sources_agree": bool(agreed)})
    missing = sum(a["z_m"] is None for a in anchors)
    wide = sum(a["height_spread_m"] is not None and a["height_spread_m"] > 0.5 for a in anchors)
    grades = [abs((b["z_m"] - a["z_m"]) / (b["distance_m"] - a["distance_m"]))
              for a, b in zip(anchors, anchors[1:]) if a["z_m"] is not None and b["z_m"] is not None]
    result = {"schema_version": 1, "kind": "independent-city-route-review", "projection": pack["projection"],
              "osm_sha256": pack["sources"]["osm"]["sha256"], "city_reference_sha256": sha256(city_path),
              "source_path_nodes": [p["id"] for p in path], "sources": city["sources"], "anchors": anchors,
              "platforms": platforms, "vertical_datum": "RH2000", "sampling_spacing_m": spacing_m,
              "summary": {"missing_rail_matches": missing, "ambiguous_heights": wide,
                          "samples_outside_preferred_3m": sum(a["offset_m"] is not None and a["offset_m"] > 3 for a in anchors),
                          "max_track_offset_m": max((a["offset_m"] for a in anchors if a["offset_m"] is not None), default=None),
                          "max_grade": max(grades, default=None), "platform_sources_agree": all(p["sources_agree"] for p in platforms)},
              "review": {"confidence": "unverified", "date": "", "source": "", "notes": "Review these source comparisons before applying them. Height interpolation and GTFS stop-marker positions are approximations, not a new rail survey."}}
    write_json(output, result)
    return result
