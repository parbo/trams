"""Pin selected complete GTFS trips in a small reproducible, offline source ZIP."""

import csv
import io
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from .gtfs import DataError, Feed


def subset(source_path, trip_ids, output):
    from .build import sha256, write_json

    output = Path(output)
    if output.exists() or output.with_suffix(output.suffix + ".source.json").exists():
        raise DataError("Refusing to overwrite pinned GTFS input")
    feed = Feed(source_path)
    requested = set(trip_ids)
    trips = [t for t in feed.rows("trips") if t["trip_id"] in requested]
    if {t["trip_id"] for t in trips} != requested:
        raise DataError("Requested trips are missing from the source GTFS")
    route_ids = {t["route_id"] for t in trips}
    service_ids = {t["service_id"] for t in trips}
    shape_ids = {t["shape_id"] for t in trips if t.get("shape_id")}
    routes = [r for r in feed.rows("routes") if r["route_id"] in route_ids]
    agency_ids = {r["agency_id"] for r in routes if r.get("agency_id")}
    stop_times = [s for s in feed.rows("stop_times") if s["trip_id"] in requested]
    stop_ids = {s["stop_id"] for s in stop_times}
    all_stops = {s["stop_id"]: s for s in feed.rows("stops")}
    pending = list(stop_ids)
    while pending:
        key = pending.pop()
        if key not in all_stops:
            raise DataError("Selected GTFS trips refer to missing stops or parent stations")
        parent = all_stops[key].get("parent_station")
        if parent and parent not in stop_ids:
            stop_ids.add(parent)
            pending.append(parent)
    if any(row["trip_id"] in requested for row in feed.rows("frequencies", optional=True)):
        raise DataError("Only scheduled trips can be pinned with this subset tool")
    tables = {
        "agency": (r for r in feed.rows("agency") if not r.get("agency_id") or r["agency_id"] in agency_ids),
        "routes": iter(routes), "trips": iter(trips), "stop_times": iter(stop_times),
        "stops": (all_stops[key] for key in sorted(stop_ids)),
        "calendar": (r for r in feed.rows("calendar", optional=True) if r["service_id"] in service_ids),
        "calendar_dates": (r for r in feed.rows("calendar_dates", optional=True) if r["service_id"] in service_ids),
        "shapes": (r for r in feed.rows("shapes", optional=True) if r["shape_id"] in shape_ids),
        "feed_info": feed.rows("feed_info", optional=True),
        "attributions": (r for r in feed.rows("attributions", optional=True)
                         if (not r.get("trip_id") or r["trip_id"] in requested)
                         and (not r.get("route_id") or r["route_id"] in route_ids)
                         and (not r.get("agency_id") or r["agency_id"] in agency_ids)),
    }
    booking_ids = {s[field] for s in stop_times for field in ("pickup_booking_rule_id", "drop_off_booking_rule_id") if s.get(field)}
    tables["booking_rules"] = (r for r in feed.rows("booking_rules", optional=True) if r["booking_rule_id"] in booking_ids)
    output.parent.mkdir(parents=True, exist_ok=True)
    counts = {}
    with output.open("xb") as stream, ZipFile(stream, "w", compression=ZIP_DEFLATED) as archive:
        for table, rows in tables.items():
            first = next(rows, None)
            if first is None:
                continue
            info = ZipInfo(table + ".txt", date_time=(2026, 12, 16, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            with archive.open(info, "w") as raw:
                with io.TextIOWrapper(raw, encoding="utf-8", newline="") as text:
                    writer = csv.DictWriter(text, fieldnames=list(first))
                    writer.writeheader()
                    writer.writerow(first)
                    count = 1
                    for row in rows:
                        writer.writerow(row)
                        count += 1
            counts[table] = count
    metadata = {"filename": output.name, "sha256": sha256(output), "selected_trip_ids": sorted(requested),
                "original_filename": Path(source_path).name, "original_sha256": sha256(source_path),
                "url": "https://opendata.samtrafiken.se/gtfs/vt/vt.zip",
                "license": "CC0-1.0", "attribution": "Samtrafiken / Västtrafik · GTFS Regional",
                "license_reference": "https://www.trafiklab.se/docs/using-trafiklab-data/frequently-asked-questions/",
                "counts": counts, "note": "Selected full trips and dependencies, not the complete regional feed. No API key retained."}
    write_json(output.with_suffix(output.suffix + ".source.json"), metadata)
    return metadata
