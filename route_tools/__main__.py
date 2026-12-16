import argparse
import json
import sys
from zipfile import BadZipFile
import xml.etree.ElementTree as ET

from .build import build, read_json, survey, write_json
from .gtfs import DataError, Feed
from .osm import merge, propose_path
from .terrain import profile
from .subset import subset
from .shapefile import import_transport
from .review import review


def main(argv=None):
    parser = argparse.ArgumentParser(description="Trams offline route inspection tools")
    sub = parser.add_subparsers(dest="command", required=True)
    compare = sub.add_parser("review-route", help="Compare route and platforms with independent city 3D linework")
    for arg in ("route", "city", "osm", "out"):
        compare.add_argument("--" + arg, required=True)
    city = sub.add_parser("city-transport", help="Import corridor rail/platform PolyLineZ references from the city's CC0 base map")
    city.add_argument("--shp", required=True)
    city.add_argument("--route", required=True)
    city.add_argument("--out", required=True)
    pin = sub.add_parser("subset-gtfs", help="Pin selected full scheduled trips and their dependencies")
    pin.add_argument("--gtfs", required=True)
    pin.add_argument("--trip-id", action="append", required=True)
    pin.add_argument("--out", required=True)
    terrain = sub.add_parser("terrain-profile", help="Sample a city ground DEM along a surveyed path; never set rail heights")
    terrain.add_argument("--survey", required=True)
    terrain.add_argument("--tiles", nargs="+", required=True)
    terrain.add_argument("--out", required=True)
    merge_parser = sub.add_parser("merge-osm", help="Merge pinned adjacent OSM XML snapshots offline")
    merge_parser.add_argument("--osm", nargs="+", required=True)
    merge_parser.add_argument("--out", required=True)
    proposal = sub.add_parser("propose-path", help="Extract a continuous corridor from an ordered OSM route relation")
    for arg in ("osm", "relation-id", "from-node", "to-node", "out"):
        proposal.add_argument("--" + arg, required=True)
    proposal.add_argument("--padding-m", type=float, default=0, help="Retain approach and departure track around endpoint stop nodes")
    candidates = sub.add_parser("trips", help="Discover scheduled tram trips on a pinned service day")
    candidates.add_argument("--gtfs", required=True)
    candidates.add_argument("--date", required=True)
    candidates.add_argument("--route-name", default="2")
    candidates.add_argument("--agency-id")
    candidates.add_argument("--route-id")
    candidates.add_argument("--contains", action="append", default=[], help="Require a stop-name substring; repeatable")
    inspect = sub.add_parser("survey", help="Inspect track graph and node IDs before assigning a path")
    inspect.add_argument("--osm", required=True)
    inspect.add_argument("--origin-lat", type=float, required=True)
    inspect.add_argument("--origin-lon", type=float, required=True)
    inspect.add_argument("--out", required=True)
    inspect.add_argument("--proposal", help="Unverified OSM path proposal JSON to overlay")
    compile_parser = sub.add_parser("build", help="Export route.json, validation.json and inspection.html")
    for arg in ("config", "gtfs", "osm", "out"):
        compile_parser.add_argument("--" + arg, required=True)
    compile_parser.add_argument("--strict", action="store_true", help="Return exit code 2 for review blockers")
    args = parser.parse_args(argv)
    try:
        if args.command == "review-route":
            result = review(args.route, args.city, args.osm, args.out)
            print(json.dumps(result["summary"], indent=2))
            return 0
        if args.command == "city-transport":
            result = import_transport(args.shp, args.route, args.out)
            print(f"Wrote {args.out}; {len(result['features'])} city transport features; height interpretation requires review")
            return 0
        if args.command == "subset-gtfs":
            print(json.dumps(subset(args.gtfs, args.trip_id, args.out), ensure_ascii=False, indent=2))
            return 0
        if args.command == "terrain-profile":
            result = profile(args.survey, args.tiles, args.out)
            missing = sum(s["ground_z_m"] is None for s in result["samples"])
            print(f"Wrote {args.out}; {len(result['samples'])} ground samples, {missing} missing; rail heights remain unknown")
            return 0
        if args.command == "propose-path":
            result = propose_path(args.osm, args.relation_id, args.from_node, args.to_node, args.padding_m)
            write_json(args.out, result)
            print(f"Wrote {args.out}; {len(result['path_nodes'])} track nodes, {len(result['osm_stops'])} OSM stops; UNVERIFIED")
            return 0
        if args.command == "merge-osm":
            metadata = merge(args.osm, args.out)
            print(json.dumps(metadata, ensure_ascii=False, indent=2))
            return 0
        if args.command == "survey":
            survey(args.osm, args.origin_lat, args.origin_lon, args.out,
                   read_json(args.proposal) if args.proposal else None)
            print(f"Wrote {args.out}/inspection.html (track survey only)")
            return 0
        if args.command == "trips":
            trips = Feed(args.gtfs).candidates(args.date, args.route_name, args.agency_id, args.route_id)
            trips = [trip for trip in trips if all(any(name.casefold() in stop["stop_name"].casefold()
                     for stop in trip["stops"]) for name in args.contains)]
            print(json.dumps(trips, ensure_ascii=False, indent=2))
            return 0
        pack = build(args.config, args.gtfs, args.osm, args.out)
        print(f"Wrote {args.out}/inspection.html and route.json; {len(pack['issues'])} review findings")
        print("READY" if pack["ready_for_scene"] else "DRAFT: unresolved review blockers")
        return 2 if args.strict and not pack["ready_for_scene"] else 0
    except (DataError, OSError, BadZipFile, ET.ParseError, KeyError, ValueError, StopIteration) as error:
        print(f"Route import failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
