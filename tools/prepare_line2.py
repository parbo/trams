"""Create draft selections from pinned inputs. Existing manual selections are never overwritten."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from route_tools.build import read_json, sha256, write_json
from route_tools.geometry import Projection, graph, project_segment
from route_tools.gtfs import DataError, Feed


def full_proposal(snapshot, direction):
    from route_tools.osm import propose_path, read
    relation, start, end = {
        'outbound': (53646,248205023,96546470),
        'inbound': (2413519,96544989,738267094),
    }[direction]
    proposal = propose_path(snapshot, relation, start, end, 80)
    # Include mapped loop tracks so the rear of the tram fits at departure
    # and the last stop can be served before the path ends.
    root = read(snapshot)
    def way(key):
        return [n.get('ref') for n in root.find(f"way[@id='{key}']").findall('nd')]
    path = proposal['path_nodes']
    if direction == 'inbound':
        lead = way(10865739)
        if lead[-1] != path[0]:
            raise DataError('Disconnected terminal approach')
        path[:0] = lead[:-1]
        for stop in proposal['osm_stops']:
            stop['path_index'] += len(lead)-1
    tail = way(203252324 if direction=='outbound' else 203242079)
    if path[-1] != tail[0]:
        raise DataError('Disconnected terminal exit')
    path.extend(tail[1:4] if direction == "outbound" else tail[1:])
    return proposal


def prepare(directory, full=False):
    directory = Path(directory)
    snapshot = directory / ("snapshots/line2-20261217.osm.gz" if full else "snapshots/corridor-20261216-v2.osm.gz")
    archive = directory / "snapshots/selected-trips-20261216.gtfs.zip"
    review = read_json(directory / "timetable-review.json")
    feed = Feed(archive)
    for direction in ("outbound", "inbound"):
        output = directory / (f"{direction}-full.json" if full else f"{direction}.json")
        if output.exists():
            print(f"Retaining existing editable selection: {output}")
            continue
        record = review[direction]
        trip = feed.trip(record["trip_id"], review["service_date"])
        for name, departure in record["timing_points"]:
            matches = [s for s in trip["stops"] if s["stop_name"] == name and s["departure_time"] == departure]
            if len(matches) != 1:
                raise DataError("Pinned GTFS disagrees with a reviewed published timing point")
        proposal = full_proposal(snapshot, direction) if full else read_json(directory / f"{direction}.proposal.json")
        if proposal["source_sha256"] != sha256(snapshot):
            raise DataError("Stale OSM proposal")
        names = [s["tags"]["name"] for s in proposal["osm_stops"]] if full else record["corridor_stop_names"]
        if full:
            if [s["stop_name"].casefold() for s in trip["stops"]] != [n.casefold() for n in names]:
                raise DataError("Full trip and relation disagree")
            names = [s["stop_name"] for s in trip["stops"]]
        positions = [next(i for i, s in enumerate(trip["stops"]) if s["stop_name"] == name) for name in (names[0], names[-1])]
        stops = trip["stops"][positions[0]:positions[1] + 1]
        if [s["stop_name"] for s in stops] != names:
            raise DataError("Selected corridor stop order disagrees with the trip review")
        projection = Projection(stops[0]["stop_lat"], stops[0]["stop_lon"])
        track = graph(snapshot, projection)
        path = proposal["path_nodes"]
        chainage = [0.0]
        for a, b in zip(path, path[1:]):
            pa, pb = track["nodes"][a], track["nodes"][b]
            chainage.append(chainage[-1] + ((pa["x"] - pb["x"]) ** 2 + (pa["y"] - pb["y"]) ** 2) ** 0.5)
        platforms = {}
        for stop in stops:
            candidates = [s for s in proposal["osm_stops"] if s["tags"].get("name", "").casefold() == stop["stop_name"].casefold()
                          and (full or s["tags"].get("local_ref", s["tags"].get("ref")) == stop["platform_code"])]
            if len(candidates) != 1:
                raise DataError("No unique OSM platform reference matching the GTFS boarding location")
            anchor = candidates[0]
            index = anchor["path_index"]
            local_edges = [i for i in range(len(path) - 1) if i == index-1 or abs(chainage[i] - chainage[index]) <= 80]
            point = projection.xy(stop["stop_lat"], stop["stop_lon"])
            edge_index = min(local_edges, key=lambda i: project_segment(point, track["nodes"][path[i]], track["nodes"][path[i + 1]])[3])
            platforms[stop["stop_id"]] = {
                "edge": path[edge_index:edge_index + 2], "side": "unknown",
                "source": f"Pinned GTFS platform {stop['platform_code']} matched to OSM stop node {anchor['node_id']}",
                "date": review["review_date"], "confidence": "approximate", "osm_stop_node": anchor["node_id"],
                "note": "Track association from source IDs and proximity. Door side and exact stopping-board position still require independent review."
            }
        config = {"id": "line2-" + direction + ("-full" if full else "-first-section"), "title": names[0] + " → " + names[-1],
                  "service_date": review["service_date"], "agency_id": trip["route"]["agency_id"],
                  "route_id": trip["route_id"], "trip_id": trip["trip_id"], "direction_id": trip["direction_id"],
                  "from_stop_id": stops[0]["stop_id"], "to_stop_id": stops[-1]["stop_id"],
                  "expected_stop_names": names, "path_nodes": path, "platforms": platforms,
                  "timetable_review": {"source": "timetable-review.json#" + direction,
                                       "date": review["review_date"], "confidence": "verified"},
                  "track_review": {"source": "OSM relation " + proposal["relation_id"],
                                   "date": review["review_date"], "confidence": "approximate"},
                  "elevation": {"datum": "RH2000", "anchors": []},
                  "sources": {
                      "gtfs": {"url": "https://opendata.samtrafiken.se/gtfs/vt/vt.zip", "retrieved": "2026-12-16",
                               "sha256": sha256(archive), "license": "CC0-1.0", "attribution": "Samtrafiken / Västtrafik · GTFS Regional",
                               "redistribution_reviewed": True},
                      "osm": {"url": "https://www.openstreetmap.org/copyright", "retrieved": "2026-12-16",
                              "sha256": sha256(snapshot), "license": "ODbL-1.0", "attribution": "© OpenStreetMap contributors",
                              "redistribution_reviewed": True}
                  }}
        if full:
            config["sources"]["osm"]["retrieved"]="2026-12-17"
            for stop, anchor in zip(stops,proposal["osm_stops"],strict=True):
                assignment=platforms[stop["stop_id"]]
                assignment["source"]=f"Ordered relation {proposal['relation_id']} stop {anchor['node_id']} and GTFS position"
                assignment["osm_refs"]=[anchor["tags"].get(k) for k in ("ref","local_ref")]
        write_json(output, config)
        print(f"Wrote {output} (draft; track, door sides and rail heights unverified)")


if __name__ == "__main__":
    prepare(sys.argv[1] if len(sys.argv) > 1 else "data/line2", "--full" in sys.argv)
