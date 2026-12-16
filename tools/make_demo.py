"""Generate small original test data, never a substitute for the real Line 2 feed."""

import csv
import io
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo


def make_demo(directory):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    tables = {
        "agency": [("agency_id", "agency_name", "agency_url", "agency_timezone"),
                   ("test", "Synthetic Tram Operator", "https://example.invalid", "Europe/Stockholm")],
        "routes": [("route_id", "agency_id", "route_short_name", "route_long_name", "route_type"),
                   ("test-2", "test", "2", "Synthetic corridor", "0")],
        "trips": [("route_id", "service_id", "trip_id", "direction_id", "trip_headsign", "shape_id"),
                  ("test-2", "weekday", "outbound", "0", "Test North", "shape-out"),
                  ("test-2", "weekday", "inbound", "1", "Test South", ""),
                  ("test-2", "added", "extra", "0", "Test North", "shape-out"),
                  ("test-2", "cancelled", "cancelled-trip", "0", "Test North", "")],
        "calendar": [("service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"),
                     ("weekday", 1, 1, 1, 1, 1, 0, 0, "20261213", "20270613"),
                     ("cancelled", 1, 1, 1, 1, 1, 0, 0, "20261213", "20270613")],
        "calendar_dates": [("service_id", "date", "exception_type"),
                           ("added", "20261216", "1"), ("cancelled", "20261216", "2")],
        "stops": [("stop_id", "stop_name", "stop_lat", "stop_lon", "platform_code", "location_type", "parent_station"),
                  ("south", "Test South", 57.7000, 11.96005, "A", "0", ""),
                  ("middle", "Test Junction", 57.7010, 11.96005, "B2", "0", ""),
                  ("north", "Test North", 57.7040, 11.96005, "B", "0", "")],
        "stop_times": [("trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence")],
        "shapes": [("shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence"),
                   ("shape-out", 57.7000, 11.9600, 1), ("shape-out", 57.7040, 11.9600, 2)],
    }
    for trip, ids in (("outbound", ["south", "middle", "north"]),
                      ("inbound", ["north", "middle", "south"]),
                      ("extra", ["south", "middle", "north"]),
                      ("cancelled-trip", ["south", "middle", "north"])):
        for i, stop in enumerate(ids):
            tables["stop_times"].append((trip, f"24:0{i * 2}:00", f"24:0{i * 2}:20", stop, i + 1))
    with ZipFile(directory / "gtfs.zip", "w") as archive:
        for name, rows in tables.items():
            stream = io.StringIO(newline="")
            csv.writer(stream).writerows(rows)
            info = ZipInfo(name + ".txt", date_time=(2026, 12, 16, 0, 0, 0))
            archive.writestr(info, stream.getvalue().encode("utf-8"))
    (directory / "tracks.osm").write_text('''<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6" generator="trams synthetic fixture">
 <node id="1" lat="57.7000" lon="11.9600"/><node id="2" lat="57.7010" lon="11.9600"/>
 <node id="3" lat="57.7020" lon="11.9600"/><node id="4" lat="57.7030" lon="11.9600"/>
 <node id="5" lat="57.7040" lon="11.9600"/>
 <node id="6" lat="57.7010" lon="11.9610"/><node id="7" lat="57.7020" lon="11.9610"/>
 <way id="10"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="railway" v="tram"/><tag k="oneway" v="yes"/></way>
 <way id="11"><nd ref="3"/><nd ref="4"/><nd ref="5"/><tag k="railway" v="tram"/><tag k="oneway" v="yes"/><tag k="bridge" v="yes"/><tag k="layer" v="1"/></way>
 <way id="12"><nd ref="2"/><nd ref="6"/><nd ref="7"/><tag k="railway" v="tram"/></way>
</osm>
''', encoding="utf-8", newline="\n")
    review = {"confidence": "approximate", "source": "Original synthetic fixture", "date": "2026-12-16"}
    config = {
        "id": "synthetic-outbound", "title": "Synthetic corridor — importer demonstration",
        "synthetic": True, "service_date": "2026-12-16", "route_id": "test-2", "agency_id": "test",
        "trip_id": "outbound", "direction_id": "0", "from_stop_id": "south", "to_stop_id": "north",
        "expected_stop_names": ["Test South", "Test Junction", "Test North"],
        "path_nodes": ["1", "2", "3", "4", "5"],
        "timetable_review": review, "track_review": review,
        "platforms": {
            "south": {**review, "edge": ["1", "2"], "side": "right"},
            "middle": {**review, "edge": ["2", "3"], "side": "right"},
            "north": {**review, "edge": ["4", "5"], "side": "right"},
        },
        "elevation": {"datum": "Synthetic rail-top datum (not RH2000)", "anchors": [
            {**review, "distance_m": 0, "z_m": 2}, {**review, "distance_m": 110, "z_m": 2},
            {**review, "distance_m": 300, "z_m": 12}, {**review, "distance_m": 450, "z_m": 4},
        ]},
        "sources": {kind: {"url": "https://example.invalid/synthetic", "retrieved": "2026-12-16",
                    "license": "Original test fixture; CC0-1.0", "attribution": "Trams synthetic test data",
                    "redistribution_reviewed": True} for kind in ("gtfs", "osm")},
    }
    (directory / "selection.json").write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8", newline="\n")
    return config


if __name__ == "__main__":
    make_demo(sys.argv[1] if len(sys.argv) > 1 else "build/demo-input")
