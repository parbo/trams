"""Merge bounded OSM snapshots without inventing topology or fetching live data."""

import copy
import gzip
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from .gtfs import DataError


def read(path):
    with (gzip.open(path, "rb") if str(path).endswith(".gz") else open(path, "rb")) as stream:
        root = ET.parse(stream).getroot()
    if root.tag != "osm" or root.find("error") is not None:
        raise DataError(f"Not a usable OSM snapshot: {path}")
    return root


def tags(element):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}


def propose_path(path, relation_id, from_node, to_node, padding_m=0):
    """Use ordered OSM route members as a proposal, never a verified GTFS assignment.

    Missing relation members split runs. At a bidirectional way, keep both orientations
    until connectivity resolves them. No shortest-path or gap-filling is performed.
    """
    from .build import sha256
    from .geometry import Projection, graph

    if not math.isfinite(padding_m) or not 0 <= padding_m <= 500:
        raise DataError("Proposal endpoint padding must be between 0 and 500 metres")
    root = read(path)
    relation = next((r for r in root.findall("relation") if r.get("id") == str(relation_id)), None)
    if relation is None or tags(relation).get("route") != "tram":
        raise DataError("Select an existing OSM tram-route relation")
    node_elements = {n.get("id"): n for n in root.findall("node")}
    if str(from_node) not in node_elements or str(to_node) not in node_elements:
        raise DataError("Proposal endpoints are absent from this snapshot")
    origin = node_elements[str(from_node)]
    track = graph(path, Projection(origin.get("lat"), origin.get("lon")))
    edges = {(e["from"], e["to"]) for e in track["edges"]}
    lengths = {(e["from"], e["to"]): e["length_m"] for e in track["edges"]}
    ways = {w["id"]: w for w in track["ways"]}
    runs, active = [], []
    for member in relation.findall("member"):
        if member.get("type") != "way" or member.get("role", "") not in {"", "forward", "backward"}:
            continue
        way = ways.get(member.get("ref"))
        if way is None:
            runs.extend(active)
            active = []
            continue
        options = [way["nodes"], list(reversed(way["nodes"]))]
        if member.get("role") == "forward":
            options = options[:1]
        elif member.get("role") == "backward":
            options = options[1:]
        options = [nodes for nodes in options if all(pair in edges for pair in zip(nodes, nodes[1:]))]
        joined = [run + nodes[1:] for run in active for nodes in options if run[-1] == nodes[0]]
        runs.extend(run for run in active if not any(run[-1] == nodes[0] for nodes in options))
        active = joined or options
        if len(active) > 16:
            raise DataError("Ambiguous route relation; review an explicit path instead")
    runs.extend(active)
    candidates = set()
    for run in runs:
        starts = [i for i, key in enumerate(run) if key == str(from_node)]
        ends = [i for i, key in enumerate(run) if key == str(to_node)]
        for start in starts:
            for end in ends:
                if start < end:
                    before, after = start, end
                    distance = 0
                    while before > 0 and distance < padding_m:
                        distance += lengths[(run[before - 1], run[before])]
                        before -= 1
                    distance = 0
                    while after < len(run) - 1 and distance < padding_m:
                        distance += lengths[(run[after], run[after + 1])]
                        after += 1
                    candidates.add(tuple(run[before:after + 1]))
    if len(candidates) != 1:
        raise DataError("No unique continuous directed corridor in the ordered relation; review missing/ambiguous tracks")
    nodes = list(candidates.pop())
    indices = {key: i for i, key in enumerate(nodes)}
    stops = []
    for member in relation.findall("member"):
        key = member.get("ref")
        if member.get("type") == "node" and member.get("role", "").startswith("stop") and key in indices:
            node = node_elements[key]
            stops.append({"node_id": key, "tags": tags(node), "path_index": indices[key],
                          "lat": float(node.get("lat")), "lon": float(node.get("lon"))})
    if [s["path_index"] for s in stops] != sorted(s["path_index"] for s in stops):
        raise DataError("OSM relation stop order disagrees with the proposed track path")
    return {"status": "unverified OSM proposal; no GTFS trip, timetable, door sides or heights assigned",
            "relation_id": str(relation_id), "relation_tags": tags(relation),
            "source_sha256": sha256(path), "from_node": str(from_node), "to_node": str(to_node),
            "padding_m": padding_m,
            "path_nodes": nodes, "osm_stops": stops,
            "license": "ODbL-1.0", "license_url": "https://www.openstreetmap.org/copyright",
            "attribution": "© OpenStreetMap contributors"}


def merge(paths, output):
    from .build import sha256, write_json

    output = Path(output)
    if output.exists() or output.with_suffix(output.suffix + ".source.json").exists():
        raise DataError("Refusing to overwrite pinned merged inputs")
    elements, sources = {}, []
    for path in paths:
        root = read(path)
        if root.tag != "osm" or root.find("error") is not None:
            raise DataError(f"Not a usable OSM snapshot: {path}")
        source = {"filename": Path(path).name, "sha256": sha256(path)}
        sidecar = Path(path).with_suffix(Path(path).suffix + ".source.json")
        if sidecar.exists():
            metadata = json.loads(sidecar.read_text(encoding="utf-8-sig"))
            if metadata.get("sha256") != source["sha256"]:
                raise DataError(f"Snapshot sidecar hash mismatch: {path}")
            source.update(metadata)
        sources.append(source)
        for item in root:
            if item.tag not in {"node", "way", "relation"}:
                continue
            # Retain geometry, version and tags; don't ship contributor account metadata.
            item = copy.deepcopy(item)
            item.attrib = {k: v for k, v in item.attrib.items() if k in {"id", "lat", "lon", "version"}}
            for child in list(item):
                if child.tag not in {"nd", "member", "tag"}:
                    item.remove(child)
            identity = (item.tag, item.attrib["id"])
            previous = elements.get(identity)
            if previous is not None and ET.tostring(previous) != ET.tostring(item):
                # Whitespace/attribute order are not meaningful, but versions, tags and geometry are.
                def content(element):
                    return (element.attrib, [(c.tag, c.attrib) for c in element])
                if content(previous) != content(item):
                    raise DataError(f"Conflicting {identity}; acquire consistent source snapshots")
            elements[identity] = item
    result = ET.Element("osm", {"version": "0.6", "generator": "trams offline source merge",
                                "attribution": "© OpenStreetMap contributors", "license": "ODbL-1.0"})
    for kind in ("node", "way", "relation"):
        for key in sorted((key for key in elements if key[0] == kind), key=lambda key: int(key[1])):
            result.append(elements[key])
    output.parent.mkdir(parents=True, exist_ok=True)
    ET.indent(result)
    with output.open("xb") as stream:
        if str(output).endswith(".gz"):
            with gzip.GzipFile(filename="", mode="wb", fileobj=stream, mtime=0) as archive:
                ET.ElementTree(result).write(archive, encoding="utf-8", xml_declaration=True)
        else:
            ET.ElementTree(result).write(stream, encoding="utf-8", xml_declaration=True)
    metadata = {"filename": output.name, "sha256": sha256(output), "sources": sources,
                "license": "ODbL-1.0", "license_url": "https://www.openstreetmap.org/copyright",
                "attribution": "© OpenStreetMap contributors", "redistribution_reviewed": False,
                "counts": {kind: sum(key[0] == kind for key in elements) for kind in ("node", "way", "relation")}}
    write_json(output.with_suffix(output.suffix + ".source.json"), metadata)
    return metadata
