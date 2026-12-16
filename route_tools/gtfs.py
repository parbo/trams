"""Stream large GTFS tables without unpacking or retaining the entire regional feed."""

import csv
from datetime import date
import io
from pathlib import Path
from zipfile import ZipFile


class DataError(ValueError):
    pass


def seconds(value):
    try:
        h, m, s = map(int, value.split(":"))
        if h < 0 or not 0 <= m < 60 or not 0 <= s < 60:
            raise ValueError()
        return h * 3600 + m * 60 + s
    except (ValueError, AttributeError):
        raise DataError(f"Invalid GTFS time: {value!r}") from None


class Feed:
    def __init__(self, path):
        self.path = Path(path)

    def rows(self, table, optional=False):
        with ZipFile(self.path) as archive:
            name = f"{table}.txt"
            if name not in archive.namelist():
                if optional:
                    return
                raise DataError(f"GTFS ZIP is missing {name}")
            with archive.open(name) as raw:
                yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))

    def services(self, day):
        parsed = date.fromisoformat(day)
        compact = parsed.strftime("%Y%m%d")
        weekday = parsed.strftime("%A").lower()
        active = {
            row["service_id"]
            for row in self.rows("calendar", optional=True)
            if row["start_date"] <= compact <= row["end_date"] and row[weekday] == "1"
        }
        for row in self.rows("calendar_dates", optional=True):
            if row["date"] == compact:
                if row["exception_type"] == "1":
                    active.add(row["service_id"])
                elif row["exception_type"] == "2":
                    active.discard(row["service_id"])
                else:
                    raise DataError("Unknown calendar_dates exception_type")
        return active

    def candidates(self, day, route_name="2", agency_id=None, route_id=None):
        routes = {
            row["route_id"]: row for row in self.rows("routes")
            if row.get("route_short_name") == route_name
            and (agency_id is None or row.get("agency_id") == agency_id)
            and (route_id is None or row["route_id"] == route_id)
            and row.get("route_type") in {"0", "900", "901"}
        }
        active = self.services(day)
        trips = {
            row["trip_id"]: {**row, "route": routes[row["route_id"]]}
            for row in self.rows("trips")
            if row["route_id"] in routes and row["service_id"] in active
        }
        times = {key: [] for key in trips}
        for row in self.rows("stop_times"):
            if row["trip_id"] in trips:
                times[row["trip_id"]].append(row)
        stop_ids = {row["stop_id"] for rows in times.values() for row in rows}
        stops = {row["stop_id"]: row for row in self.rows("stops") if row["stop_id"] in stop_ids}
        result = []
        for key in sorted(trips):
            ordered = sorted(times[key], key=lambda row: int(row["stop_sequence"]))
            result.append({**trips[key], "stops": [
                {**stops[row["stop_id"]], **row} for row in ordered
            ]})
        return result

    def trip(self, trip_id, day):
        trip = next((row for row in self.rows("trips") if row["trip_id"] == trip_id), None)
        if trip is None:
            raise DataError(f"Trip {trip_id!r} is absent from the pinned feed")
        if trip["service_id"] not in self.services(day):
            raise DataError(f"Trip {trip_id!r} does not run on {day}")
        route = next(row for row in self.rows("routes") if row["route_id"] == trip["route_id"])
        if route.get("route_type") not in {"0", "900", "901"}:
            raise DataError("Selected trip is not a tram route")
        if any(row["trip_id"] == trip_id for row in self.rows("frequencies", optional=True)):
            raise DataError("Frequency-based trips need an explicit instance; select a scheduled trip")
        times = sorted(
            (row for row in self.rows("stop_times") if row["trip_id"] == trip_id),
            key=lambda row: int(row["stop_sequence"]),
        )
        if len({row["stop_sequence"] for row in times}) != len(times):
            raise DataError("Duplicate stop_sequence in selected trip")
        ids = {row["stop_id"] for row in times}
        stops = {row["stop_id"]: row for row in self.rows("stops") if row["stop_id"] in ids}
        if ids - stops.keys():
            raise DataError("Selected trip refers to missing stops")
        previous = -1
        ordered = []
        for row in times:
            arrival, departure = seconds(row["arrival_time"]), seconds(row["departure_time"])
            if arrival < previous or departure < arrival:
                raise DataError("Selected trip has non-monotonic stop times")
            previous = departure
            ordered.append({**stops[row["stop_id"]], **row,
                            "arrival_s": arrival, "departure_s": departure})
        shape = sorted(
            (row for row in self.rows("shapes", optional=True)
             if trip.get("shape_id") and row["shape_id"] == trip["shape_id"]),
            key=lambda row: int(row["shape_pt_sequence"]),
        )
        return {**trip, "route": route, "stops": ordered, "shape": shape}
