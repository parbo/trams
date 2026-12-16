"""OSM topology in the shared projected grid. Never join tracks by proximity."""

import math
from .gtfs import DataError
from .osm import read
from .projection import Projection


def graph(path, projection):
    nodes, ways = {}, []
    root = read(path)
    if root.tag != "osm":
        raise DataError("Expected an OSM XML snapshot")
    for element in root.findall("node"):
        key = element.attrib["id"]
        lat, lon = float(element.attrib["lat"]), float(element.attrib["lon"])
        x, y = projection.xy(lat, lon)
        tags = {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}
        nodes[key] = {"id": key, "lat": lat, "lon": lon, "x": x, "y": y, "tags": tags}
    edges = []
    used = set()
    for way in root.findall("way"):
        tags = {tag.attrib["k"]: tag.attrib["v"] for tag in way.findall("tag")}
        if tags.get("railway") != "tram" or tags.get("area") == "yes":
            continue
        refs = [nd.attrib["ref"] for nd in way.findall("nd")]
        if any(ref not in nodes for ref in refs):
            raise DataError(f"OSM way {way.attrib['id']} has missing nodes; export referenced nodes too")
        ways.append({"id": way.attrib["id"], "nodes": refs, "tags": tags})
        used.update(refs)
        oneway = tags.get("oneway:tram", tags.get("oneway", "no"))
        for a, b in zip(refs, refs[1:]):
            length = math.hypot(nodes[a]["x"] - nodes[b]["x"], nodes[a]["y"] - nodes[b]["y"])
            edge = {"way_id": way.attrib["id"], "length_m": length,
                    "bridge": tags.get("bridge", "no") != "no", "layer": tags.get("layer", "0")}
            if oneway != "-1":
                edges.append({**edge, "from": a, "to": b})
            if oneway not in {"yes", "1", "true"}:
                edges.append({**edge, "from": b, "to": a})
    if not edges:
        raise DataError("OSM snapshot contains no tram-track edges")
    source_stops = [node for node in nodes.values()
                    if node["tags"].get("railway") == "tram_stop"
                    or (node["tags"].get("public_transport") in {"stop_position", "platform"}
                        and node["tags"].get("tram") == "yes")]
    return {"nodes": {key: nodes[key] for key in sorted(used)}, "ways": ways, "edges": edges,
            "source_stops": source_stops}


def project_segment(point, a, b):
    dx, dy = b["x"] - a["x"], b["y"] - a["y"]
    squared = dx * dx + dy * dy
    t = max(0, min(1, ((point[0] - a["x"]) * dx + (point[1] - a["y"]) * dy) / squared)) if squared else 0
    x, y = a["x"] + t * dx, a["y"] + t * dy
    return t, x, y, math.hypot(point[0] - x, point[1] - y)
