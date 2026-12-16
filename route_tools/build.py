"""Build a reproducible inspection pack; unresolved evidence is a release blocker."""

import hashlib
import gzip
from datetime import date
import json
import math
from pathlib import Path

from .geometry import Projection, graph, project_segment
from .gtfs import DataError, Feed
from .scenery import prepare
from .path import resample


def sha256(path):
    with open(path, "rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_json(path):
    if str(path).endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8-sig") as stream:
            return json.load(stream)
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def write_json(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n")


def evidence(value):
    if not isinstance(value, dict) or value.get("confidence") != "verified" or not value.get("source"):
        return False
    try:
        date.fromisoformat(value.get("date", ""))
        return True
    except (ValueError, TypeError):
        return False


def survey(osm_path, lat, lon, output, proposal=None):
    """Inspect OSM node IDs before writing an explicit, reviewed direction-specific path."""
    projection = Projection(lat, lon)
    pack = {"schema_version": 1, "id": "track-survey", "title": "Track survey — trip not selected",
            "synthetic": False, "projection": projection.metadata(),
            "sources": {"osm": {"filename": Path(osm_path).name, "sha256": sha256(osm_path),
                        "attribution": "© OpenStreetMap contributors", "license": "ODbL-1.0"}},
            "trip": {"trip_id": "not selected", "direction_id": "unknown"}, "service_date": "not selected",
            "graph": graph(osm_path, projection), "path": [], "stops": [], "shape_guide": [],
            "elevation": {}, "length_m": 0, "ready_for_scene": False,
            "issues": [{"severity": "error", "code": "survey_only", "entity": None,
                        "message": "Select a GTFS trip and review a directed path, platforms and elevations."}]}
    if proposal is not None:
        if proposal["source_sha256"] != pack["sources"]["osm"]["sha256"]:
            raise DataError("Proposal was generated from a different OSM snapshot")
        distance = 0
        edges = {(e["from"], e["to"]): e for e in pack["graph"]["edges"]}
        previous = None
        for key in proposal["path_nodes"]:
            if previous is not None:
                if (previous, key) not in edges:
                    raise DataError("Proposal contains a broken directed connection")
                distance += edges[(previous, key)]["length_m"]
            pack["path"].append({**pack["graph"]["nodes"][key], "distance_m": distance,
                                 "z": None, "connected_from_previous": True})
            previous = key
        pack["length_m"] = distance
        pack["proposal"] = proposal
        pack["title"] = "Line " + proposal["relation_tags"].get("ref", "?") + " — unverified OSM path proposal"
    from .inspection import render
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    context, pack["scenery"] = prepare(osm_path, projection, pack["path"] or list(pack["graph"]["nodes"].values()),
                                       output, pack["sources"]["osm"]["sha256"])
    pack["issues"].extend(context["issues"])
    write_json(output / "survey.json", pack)
    (output / "inspection.html").write_text(render(pack, context), encoding="utf-8", newline="\n")
    return pack


def build(config_path, gtfs_path, osm_path, output):
    config_path, output = Path(config_path), Path(output)
    config = read_json(config_path)
    reviews = {key: config.get(key, {}) for key in ("timetable_review", "track_review")}
    for review in reviews.values():
        if review.get("file") and review.get("sha256"):
            if sha256(config_path.parent / review["file"]) != review["sha256"]:
                raise DataError("Pinned review evidence SHA-256 does not match")
    trip = Feed(gtfs_path).trip(config["trip_id"], config["service_date"])
    route = trip["route"]
    if route["route_id"] != config["route_id"] or route.get("agency_id", "") != config["agency_id"]:
        raise DataError("Selected trip does not match the pinned route and agency")
    if trip.get("direction_id", "") != str(config["direction_id"]):
        raise DataError("Selected trip does not match the pinned direction")
    stops = trip["stops"]
    start = [i for i, stop in enumerate(stops) if stop["stop_id"] == config["from_stop_id"]]
    end = [i for i, stop in enumerate(stops) if stop["stop_id"] == config["to_stop_id"]]
    if len(start) != 1 or len(end) != 1 or start[0] >= end[0]:
        raise DataError("Corridor endpoints must occur once, in travel order, in the selected trip")
    stops = stops[start[0]:end[0] + 1]
    projection = Projection(stops[0]["stop_lat"], stops[0]["stop_lon"])
    track = graph(osm_path, projection)
    issues = []

    def issue(code, message, entity=None, severity="error"):
        issues.append({"severity": severity, "code": code, "message": message, "entity": entity})

    if config.get("synthetic", False):
        issue("synthetic", "Test fixture only. This is not a verified Göteborg route.")
    expected_names = config.get("expected_stop_names", [])
    if [stop["stop_name"] for stop in stops] != expected_names:
        issue("stop_order", "Scheduled stops differ from the independently reviewed corridor stop list.")
    if not evidence(config.get("timetable_review")):
        issue("timetable_review", "Reconcile this exact trip and service pattern with the published timetable.")
    if not evidence(config.get("track_review")):
        issue("track_review", "Review junctions, running direction and bridge approaches against references.")

    sources = {}
    for kind, path in (("gtfs", gtfs_path), ("osm", osm_path), ("selection", config_path)):
        digest = sha256(path)
        meta = config.get("sources", {}).get(kind, {}) if kind != "selection" else {}
        if meta.get("sha256") and meta["sha256"] != digest:
            raise DataError(f"Pinned {kind} SHA-256 does not match the supplied input")
        sources[kind] = {"filename": Path(path).name, "sha256": digest, **{
            key: meta[key] for key in ("url", "retrieved", "license", "attribution", "redistribution_reviewed") if key in meta
        }}
        if kind != "selection" and not (meta.get("url") and meta.get("retrieved") and meta.get("license")
                                        and meta.get("attribution") and meta.get("redistribution_reviewed") is True):
            issue("source_terms", f"Record {kind} provenance, attribution and redistribution review.", kind)

    # Editable corrections are explicit node sequences, not a shortest-path guess through turnouts.
    ids = [str(key) for key in config.get("path_nodes", [])]
    if len(ids) < 2 or any(key not in track["nodes"] for key in ids):
        raise DataError("path_nodes must list at least two existing OSM tram-track nodes")
    edges = {(edge["from"], edge["to"]): edge for edge in track["edges"]}
    sparse_reviews = {tuple(review["edge"]): review for review in config.get("geometry_reviews", [])}
    for review in sparse_reviews.values():
        if review.get("file") and sha256(config_path.parent / review["file"]) != review.get("sha256"):
            raise DataError("Pinned geometry review SHA-256 does not match")
    path = []
    distance = 0.0
    for index, key in enumerate(ids):
        if index:
            pair = (ids[index - 1], key)
            if pair not in edges:
                # Keep the draft inspectable, but do not draw a false connection on the map.
                issue("broken_connection", "No directed track edge between consecutive path nodes.", list(pair))
                length = math.hypot(track["nodes"][key]["x"] - path[-1]["x"],
                                    track["nodes"][key]["y"] - path[-1]["y"])
            else:
                length = edges[pair]["length_m"]
            if length < 0.1 or length > config.get("max_edge_m", 200):
                review = sparse_reviews.get(pair, {})
                if length >= 0.1 and evidence(review) and abs(length - review.get("length_m", -1)) < 0.001:
                    issue("reviewed_sparse_geometry", f"Reviewed {length:.1f} m source edge; sampled path retains the vertical profile.", list(pair), "warning")
                else:
                    issue("geometry", f"Track edge length {length:.1f} m needs review.", list(pair))
            distance += length
        path.append({**track["nodes"][key], "distance_m": distance, "z": None,
                     "connected_from_previous": index == 0 or (ids[index - 1], key) in edges})
    if len(set(ids)) != len(ids):
        issue("repeated_track", "Path repeats track nodes; review loops and route transitions.")
    # Profile anchors are explicit rail-top elevations, including bridge decks, in one stated datum.
    profile = dict(config.get("elevation", {}))
    if profile.get("reference_file"):
        reference_path = config_path.parent / profile["reference_file"]
        if sha256(reference_path) != profile.get("sha256"):
            raise DataError("Pinned rail profile reference SHA-256 does not match")
        reference = read_json(reference_path)
        if reference["projection"] != projection.metadata() or reference["osm_sha256"] != sources["osm"]["sha256"] or reference["source_path_nodes"] != ids:
            raise DataError("Rail profile reference belongs to a different source path")
        if reference["summary"]["missing_rail_matches"] or reference["summary"]["ambiguous_heights"]:
            raise DataError("Resolve missing or ambiguous rail reference heights before adoption")
        reviewed = profile.get("review", {})
        profile["anchors"] = [{**anchor, "confidence": reviewed.get("confidence", "unverified"),
                               "date": reviewed.get("date", ""),
                               "accuracy": "Interpolated mapped rail geometry; not a new survey"}
                              for anchor in reference["anchors"]]
        if reference["summary"].get("samples_outside_preferred_3m"):
            issue("source_alignment", "City/OSM rail alignment exceeds 3 m at a retained source comparison; see the review notes.", severity="warning")
    anchors = sorted(profile.get("anchors", []), key=lambda row: row["distance_m"])
    if not profile.get("datum") or len(anchors) < 2:
        issue("missing_elevation", "Rail-top profile and vertical datum are missing; unknown heights remain null.")
    else:
        if any(not math.isfinite(float(a[field])) for a in anchors for field in ("distance_m", "z_m")):
            raise DataError("Elevation anchors must be finite numbers")
        if anchors[0]["distance_m"] > 0 or anchors[-1]["distance_m"] < distance:
            issue("profile_coverage", "Elevation anchors do not cover the whole selected path.")
        for a in anchors:
            if not evidence(a):
                issue("elevation_review", "Elevation anchor is approximate or lacks dated evidence.", a["distance_m"])
        for a, b in zip(anchors, anchors[1:]):
            span = b["distance_m"] - a["distance_m"]
            if span <= 0:
                raise DataError("Elevation anchor distances must be unique and increasing")
            grade = (b["z_m"] - a["z_m"]) / span
            if abs(grade) > config.get("max_grade", 0.08):
                issue("grade", f"Profile grade {grade:.1%} needs review.", a["distance_m"])
            for point in path:
                if a["distance_m"] <= point["distance_m"] <= b["distance_m"]:
                    point["z"] = a["z_m"] + (point["distance_m"] - a["distance_m"]) * grade

    assignments = config.get("platforms", {})
    markers = []
    previous_distance = -1
    for stop in stops:
        key = stop["stop_id"]
        px, py = projection.xy(stop["stop_lat"], stop["stop_lon"])
        assignment = assignments.get(key, {})
        if assignment.get("evidence_file") and assignment.get("evidence_sha256"):
            if sha256(config_path.parent / assignment["evidence_file"]) != assignment["evidence_sha256"]:
                raise DataError("Pinned platform evidence SHA-256 does not match")
        pair = [str(node) for node in assignment.get("edge", [])]
        matches = [i for i in range(len(path) - 1) if ids[i:i + 2] == pair]
        marker = {"stop_id": key, "name": stop["stop_name"],
                  "platform_code": stop.get("platform_code", ""), "parent_station": stop.get("parent_station", ""),
                  "arrival_s": stop["arrival_s"], "departure_s": stop["departure_s"],
                  "timepoint": stop.get("timepoint", "1"),
                  "schedule_precision": "interpolated" if stop.get("timepoint") == "0" else "timing point",
                  "stop_headsign": stop.get("stop_headsign", ""),
                  "pickup_type": stop.get("pickup_type", "0"), "drop_off_type": stop.get("drop_off_type", "0"),
                  "x": px, "y": py, "track_x": None, "track_y": None, "distance_m": None,
                  "side": assignment.get("side", "unknown"), "review": assignment}
        if stop.get("location_type", "0") not in {"", "0"}:
            issue("station_not_platform", "GTFS stop is not a boarding location; review platform assignment.", key)
        if marker["side"] not in {"left", "right"} or not evidence(assignment):
            issue("platform_review", "Platform side/track assignment needs dated verification.", key)
        if len(matches) != 1:
            issue("platform_track", "Assign this platform to exactly one directed edge on the selected path.", key)
        else:
            index = matches[0]
            a, b = path[index:index + 2]
            t, x, y, offset = project_segment((px, py), a, b)
            position = a["distance_m"] + t * (b["distance_m"] - a["distance_m"])
            marker.update({"track_x": x, "track_y": y, "distance_m": position, "offset_m": offset})
            if not b["connected_from_previous"]:
                issue("platform_track", "Platform assigned to a broken track connection.", key)
            if offset > config.get("max_platform_offset_m", 35):
                issue("platform_offset", f"Platform marker is {offset:.1f} m from its assigned track.", key)
            if position <= previous_distance:
                issue("platform_order", "Platform chainage does not increase in scheduled stop order.", key)
            previous_distance = position
        markers.append(marker)
    shape = [dict(zip(("x", "y"), projection.xy(row["shape_pt_lat"], row["shape_pt_lon"])))
             for row in trip["shape"]]
    if not shape:
        issue("missing_shape", "GTFS has no shape for this trip; compare the path against other references.", severity="warning")
    pack = {"schema_version": 1, "id": config["id"], "title": config["title"],
            "synthetic": config.get("synthetic", False), "projection": projection.metadata(),
            "sources": sources, "trip": {key: trip.get(key, "") for key in
            ("trip_id", "route_id", "service_id", "direction_id", "trip_headsign", "shape_id")},
            "service_date": config["service_date"], "graph": track,
            "source_path": path, "path": resample(path, anchors) if anchors else path,
            "path_distance_kind": "horizontal track chainage in metres",
            "reviews": reviews,
            "stops": markers, "shape_guide": shape, "elevation": profile,
            "length_m": distance, "issues": issues,
            "approximations": config.get("approximations", []),
            "ready_for_scene": not any(row["severity"] == "error" for row in issues)}
    if not pack["trip"]["trip_headsign"] and stops[0].get("stop_headsign"):
        pack["trip"]["trip_headsign"] = stops[0]["stop_headsign"]
        pack["trip"]["headsign_source"] = "GTFS stop_times.stop_headsign"
    if config.get("city_review"):
        reference_path = config_path.parent / config["city_review"]["file"]
        digest = sha256(reference_path)
        if digest != config["city_review"]["sha256"]:
            raise DataError("Pinned city route review SHA-256 does not match")
        reference = read_json(reference_path)
        if reference["projection"] != pack["projection"] or reference["osm_sha256"] != sources["osm"]["sha256"] or reference["source_path_nodes"] != ids:
            raise DataError("City review belongs to a different route path or coordinate origin")
        pack["city_review"] = {**reference, "sha256": digest}
    if config.get("ground_reference"):
        from .terrain import attach_ground
        if config.get("ground_reference_sha256") and sha256(config_path.parent / config["ground_reference"]) != config["ground_reference_sha256"]:
            raise DataError("Pinned ground reference SHA-256 does not match")
        attach_ground(pack, config_path.parent / config["ground_reference"])
    from .inspection import render
    output.mkdir(parents=True, exist_ok=True)
    context, pack["scenery"] = prepare(osm_path, projection, path, output, sources["osm"]["sha256"])
    issues.extend(context["issues"])
    write_json(output / "route.json", pack)
    (output / "inspection.html").write_text(render(pack, context), encoding="utf-8", newline="\n")
    write_json(output / "validation.json", {key: pack[key] for key in ("ready_for_scene", "issues", "sources")})
    return pack
