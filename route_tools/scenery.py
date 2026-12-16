"""Import original OSM footprints into metric scenery chunks, without guessed heights."""

import math
from pathlib import Path
from .gtfs import DataError
from .osm import read, tags


def category(properties):
    if properties.get("building", "no") != "no" or properties.get("building:part", "no") != "no":
        return "building"
    if properties.get("natural") == "water" or properties.get("waterway") == "riverbank":
        return "water"
    if properties.get("public_transport") == "platform" or properties.get("railway") == "platform":
        return "platform"
    if properties.get("highway"):
        return "street"
    if properties.get("waterway") in {"river", "stream", "canal"} or properties.get("natural") == "coastline":
        return "waterline"
    if properties.get("leisure") in {"park", "garden"} or properties.get("landuse") in {"grass", "forest", "meadow", "recreation_ground"}:
        return "green"
    return None


def bounds_of(points):
    return [min(p[0] for p in points), min(p[1] for p in points),
            max(p[0] for p in points), max(p[1] for p in points)]


def overlaps(a, b):
    return a[0] <= b[2] and a[2] >= b[0] and a[1] <= b[3] and a[3] >= b[1]


def stitch(parts):
    """Join unordered, reversible way pieces into closed rings using node IDs only."""
    remaining = [list(part) for part in parts]
    rings = []
    while remaining:
        ring = remaining.pop(0)
        if len(ring) < 2:
            raise DataError("Multipolygon member has fewer than two nodes")
        while ring[0] != ring[-1]:
            matches = [(index, part) for index, part in enumerate(remaining)
                       if part[0] == ring[-1] or part[-1] == ring[-1]]
            if len(matches) != 1:
                raise DataError("Multipolygon ring has missing or ambiguous connections")
            index, part = matches[0]
            remaining.pop(index)
            ring.extend((part if part[0] == ring[-1] else list(reversed(part)))[1:])
        if len(ring) < 4:
            raise DataError("Polygon ring has fewer than three vertices")
        rings.append(ring)
    return rings


def metres(value):
    if value is None:
        return None
    try:
        # OSM default height unit is metres. Unknown units/compound values stay unknown.
        value = float(value.strip().removesuffix(" m").strip())
        return value if math.isfinite(value) and value > 0 else None
    except ValueError:
        return None


def extract(path, projection, bounds):
    root = read(path)
    if root.tag != "osm":
        raise DataError("Expected an OSM XML snapshot for scenery")
    nodes = {node.get("id"): projection.xy(node.get("lat"), node.get("lon")) for node in root.findall("node")}
    ways = {way.get("id"): way for way in root.findall("way")}
    features, issues, consumed = [], [], set()

    def warning(identity, message):
        issues.append({"severity": "warning", "code": "scenery_source", "entity": identity, "message": message})

    def feature(identity, kind, properties, geometry, coordinates):
        points = coordinates if geometry == "LineString" else [point for ring in coordinates for point in ring]
        extent = bounds_of(points)
        if overlaps(extent, bounds):
            features.append({"id": identity, "kind": kind, "geometry": geometry,
                             "coordinates": coordinates, "bounds": extent, "tags": properties,
                             "height_m": metres(properties.get("height")), "elevation_m": None,
                             "confidence": "source geometry; not independently verified"})

    for relation in root.findall("relation"):
        properties = tags(relation)
        kind = category(properties)
        if not kind or properties.get("type") != "multipolygon":
            continue
        members = [member for member in relation.findall("member") if member.get("type") == "way"]
        # Ignore wholly absent far-away relations; an extract contains parent relations outside its bounds.
        present = [ways[m.get("ref")] for m in members if m.get("ref") in ways]
        visible = [nodes[n.get("ref")] for way in present for n in way.findall("nd") if n.get("ref") in nodes]
        if not visible or not overlaps(bounds_of(visible), bounds):
            continue
        identity = "relation/" + relation.get("id")
        try:
            if any(m.get("ref") not in ways for m in members):
                raise DataError("Multipolygon has missing member ways; expand the source extract")
            if any(m.get("role", "") not in {"", "outer", "inner"} for m in members):
                raise DataError("Unsupported multipolygon member role")
            outer, inner = [], []
            for role, parts in (("outer", outer), ("inner", inner)):
                pieces = [[n.get("ref") for n in ways[m.get("ref")].findall("nd")]
                          for m in members if (m.get("role") or "outer") == role]
                if pieces:
                    parts.extend(stitch(pieces))
            if not outer:
                raise DataError("Multipolygon has no outer ring")
            coordinates = [[nodes[key] for key in ring] for ring in outer + inner]
            feature(identity, kind, properties, "PolygonRings", coordinates)
            consumed.update((m.get("ref"), kind) for m in members)
        except (DataError, KeyError) as error:
            warning(identity, f"Omitted incomplete polygon: {error}")
    for key in sorted(ways, key=int):
        way = ways[key]
        properties = tags(way)
        kind = category(properties)
        if not kind or (key, kind) in consumed:
            continue
        refs = [node.get("ref") for node in way.findall("nd")]
        visible = [nodes[key] for key in refs if key in nodes]
        if not visible or not overlaps(bounds_of(visible), bounds):
            continue
        identity = "way/" + key
        if len(visible) != len(refs):
            warning(identity, "Omitted feature with missing source nodes")
            continue
        polygon = kind in {"building", "water", "platform", "green"} or properties.get("area") == "yes"
        if polygon and (len(refs) < 4 or refs[0] != refs[-1]):
            # A railway platform can legitimately be mapped as a line.
            if kind == "platform" and len(refs) >= 2:
                polygon = False
            else:
                warning(identity, "Omitted open area boundary; no fabricated closing edge")
                continue
        if len(refs) < 2:
            continue
        feature(identity, kind, properties, "PolygonRings" if polygon else "LineString",
                [visible] if polygon else visible)
    features.sort(key=lambda f: f["id"])
    if not features:
        warning(None, "No streets, water, platforms or building footprints found inside the corridor bounds")
    return {"features": features, "issues": issues, "bounds": bounds}


def export(context, output, projection, source_sha256, chunk_m=256):
    from .build import sha256, write_json

    if not math.isfinite(chunk_m) or chunk_m <= 0:
        raise DataError("Scenery chunk size must be a positive finite number")
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    bounds = context["bounds"]
    cells = {}
    for feature in context["features"]:
        extent = feature["bounds"]
        clipped = [max(extent[0], bounds[0]), max(extent[1], bounds[1]),
                   min(extent[2], bounds[2]), min(extent[3], bounds[3])]
        # Include every intersecting tile, even when the feature has no vertex in that tile.
        for x in range(math.floor(clipped[0] / chunk_m), math.floor(clipped[2] / chunk_m) + 1):
            for y in range(math.floor(clipped[1] / chunk_m), math.floor(clipped[3] / chunk_m) + 1):
                cells.setdefault((x, y), []).append(feature)
    chunks = []
    for (x, y), features in sorted(cells.items()):
        name = f"{x}_{y}.json"
        tile_bounds = [x * chunk_m, y * chunk_m, (x + 1) * chunk_m, (y + 1) * chunk_m]
        write_json(output / name, {"schema_version": 1, "id": f"{x}_{y}", "bounds": tile_bounds,
                                  "features": features, "source_sha256": source_sha256})
        chunks.append({"id": f"{x}_{y}", "url": "scenery/" + name, "bounds": tile_bounds,
                       "feature_count": len(features), "sha256": sha256(output / name)})
    index = {"schema_version": 1, "chunk_size_m": chunk_m, "bounds": bounds,
             "projection": projection.metadata(), "source_sha256": source_sha256,
             "attribution": "© OpenStreetMap contributors", "license": "ODbL-1.0",
             "license_url": "https://www.openstreetmap.org/copyright",
             "feature_count": len(context["features"]), "chunks": chunks,
             "issues": context["issues"]}
    write_json(output / "index.json", index)
    return index


def prepare(osm_path, projection, points, output, source_sha256, margin_m=200):
    bounds = bounds_of([(p["x"], p["y"]) for p in points])
    bounds = [bounds[0] - margin_m, bounds[1] - margin_m, bounds[2] + margin_m, bounds[3] + margin_m]
    context = extract(osm_path, projection, bounds)
    return context, export(context, Path(output) / "scenery", projection, source_sha256)
