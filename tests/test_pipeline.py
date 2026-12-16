import copy
import json
import math
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from route_tools.build import build, survey, write_json
from route_tools.geometry import Projection, graph
from route_tools.gtfs import DataError, Feed, seconds
from route_tools.inspection import render
from route_tools.__main__ import main
from tools.make_demo import make_demo


class RoutePipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.config = make_demo(self.root)
        self.feed = Feed(self.root / "gtfs.zip")

    def compile(self, config=None, out="output"):
        if config is not None:
            write_json(self.root / "selection.json", config)
        return build(self.root / "selection.json", self.root / "gtfs.zip",
                     self.root / "tracks.osm", self.root / out)

    def codes(self, pack):
        return {issue["code"] for issue in pack["issues"]}

    def change_table(self, name, transform):
        path = self.root / "gtfs.zip"
        with ZipFile(path) as archive:
            tables = {n: archive.read(n) for n in archive.namelist()}
        tables[name + ".txt"] = transform(tables[name + ".txt"].decode()).encode()
        with ZipFile(path, "w") as archive:
            for name, content in tables.items():
                archive.writestr(name, content)

    def test_calendar_exceptions_and_weekday(self):
        self.assertEqual(self.feed.services("2026-12-16"), {"weekday", "added"})
        self.assertEqual(self.feed.services("2026-12-19"), set())
        self.assertEqual(self.feed.services("2027-07-01"), set())
        self.assertEqual({row["trip_id"] for row in self.feed.candidates("2026-12-16")},
                         {"outbound", "inbound", "extra"})

    def test_calendar_dates_only_feed(self):
        with ZipFile(self.root / "gtfs.zip") as archive:
            tables = {n: archive.read(n) for n in archive.namelist() if n != "calendar.txt"}
        with ZipFile(self.root / "gtfs.zip", "w") as archive:
            for name, content in tables.items():
                archive.writestr(name, content)
        self.assertEqual(self.feed.services("2026-12-16"), {"added"})

    def test_after_midnight_stays_on_service_day(self):
        self.assertEqual(seconds("25:02:03"), 90123)
        trip = self.feed.trip("outbound", "2026-12-16")
        self.assertEqual(trip["stops"][0]["arrival_s"], 86400)
        for invalid in ("12:60:00", "-1:00:00", "", "10:00"):
            with self.assertRaises(DataError):
                seconds(invalid)

    def test_cancelled_trip_cannot_build(self):
        with self.assertRaisesRegex(DataError, "does not run"):
            self.feed.trip("cancelled-trip", "2026-12-16")

    def test_frequency_instance_is_not_silently_selected(self):
        with ZipFile(self.root / "gtfs.zip", "a") as archive:
            archive.writestr("frequencies.txt", "trip_id,start_time,end_time,headway_secs\noutbound,24:00:00,25:00:00,600\n")
        with self.assertRaisesRegex(DataError, "Frequency"):
            self.feed.trip("outbound", "2026-12-16")

    def test_non_monotonic_schedule_fails(self):
        self.change_table("stop_times", lambda text: text.replace("24:02:00", "23:02:00"))
        with self.assertRaisesRegex(DataError, "non-monotonic"):
            self.compile()

    def test_projection_is_metric_and_local(self):
        projection = Projection(57.7, 11.96)
        self.assertEqual(projection.xy(57.7, 11.96), (0, 0))
        x, y = projection.xy(57.701, 11.961)
        self.assertAlmostEqual(math.hypot(x, y), 126.3, delta=0.5)
        self.assertEqual(projection.metadata()["crs"], "EPSG:3006")

    def test_direction_and_agency_are_pinned(self):
        for field in ("direction_id", "agency_id", "route_id"):
            config = copy.deepcopy(self.config)
            config[field] = "wrong"
            with self.assertRaises(DataError):
                self.compile(config)

    def test_missing_source_nodes_fail(self):
        osm = self.root / "tracks.osm"
        osm.write_text(osm.read_text().replace('<nd ref="5"/>', '<nd ref="99"/>'))
        with self.assertRaisesRegex(DataError, "missing nodes"):
            self.compile()

    def test_reverse_oneway_is_broken_even_with_shared_geometry(self):
        config = copy.deepcopy(self.config)
        config["path_nodes"] = ["5", "4", "3", "2", "1"]
        self.assertIn("broken_connection", self.codes(self.compile(config)))

    def test_disconnected_path_is_flagged_and_not_marked_connected(self):
        self.config["path_nodes"] = ["1", "2", "7", "4", "5"]
        pack = self.compile(self.config)
        self.assertIn("broken_connection", self.codes(pack))
        self.assertFalse(pack["source_path"][2]["connected_from_previous"])
        self.assertTrue(any(not point["connected_from_previous"] for point in pack["path"]))

    def test_platform_must_be_assigned_to_selected_track(self):
        self.config["platforms"]["middle"]["edge"] = ["6", "7"]
        self.assertIn("platform_track", self.codes(self.compile(self.config)))

    def test_platform_offset_and_stop_order_are_checked(self):
        self.config["platforms"]["south"]["edge"] = ["4", "5"]
        codes = self.codes(self.compile(self.config))
        self.assertIn("platform_offset", codes)
        self.assertIn("platform_order", codes)
        self.config["expected_stop_names"] = ["wrong"]
        self.assertIn("stop_order", self.codes(self.compile(self.config)))

    def test_bridge_profile_and_unknown_elevations(self):
        pack = self.compile()
        self.assertGreater(max(point["z"] for point in pack["path"]), pack["path"][0]["z"])
        self.assertTrue(any(edge["bridge"] for edge in pack["graph"]["edges"]))
        self.config["elevation"] = {}
        pack = self.compile(self.config)
        self.assertIn("missing_elevation", self.codes(pack))
        self.assertTrue(all(node["z"] is None for node in pack["path"]))

    def test_steep_profile_and_partial_coverage_flagged(self):
        self.config["elevation"]["anchors"][-1]["distance_m"] = 310
        self.config["elevation"]["anchors"][-1]["z_m"] = 200
        codes = self.codes(self.compile(self.config))
        self.assertIn("grade", codes)
        self.assertIn("profile_coverage", codes)

    def test_input_hash_mismatch_fails(self):
        self.config["sources"]["gtfs"]["sha256"] = "0" * 64
        with self.assertRaisesRegex(DataError, "SHA-256"):
            self.compile(self.config)

    def test_pinned_review_evidence_cannot_change_silently(self):
        (self.root / "review.txt").write_text("reviewed source")
        self.config["timetable_review"] = {"source": "review.txt", "date": "2026-12-16",
                                           "confidence": "verified", "file": "review.txt", "sha256": "0" * 64}
        with self.assertRaisesRegex(DataError, "review evidence SHA-256"):
            self.compile(self.config)

    def test_exports_are_deterministic_and_synthetic_never_passes(self):
        pack = self.compile()
        self.assertFalse(pack["ready_for_scene"])
        self.assertIn("synthetic", self.codes(pack))
        self.assertAlmostEqual(pack["length_m"], 445.5, delta=1)
        self.assertEqual([stop["platform_code"] for stop in pack["stops"]], ["A", "B2", "B"])
        self.compile(out="again")
        for name in ("route.json", "inspection.html", "validation.json"):
            self.assertNotIn(b'\r\n', (self.root / "output" / name).read_bytes())
            self.assertEqual((self.root / "output" / name).read_bytes(),
                             (self.root / "again" / name).read_bytes())

    def test_all_review_gates_required(self):
        self.config["synthetic"] = False
        self.config["timetable_review"]["confidence"] = "verified"
        # make_demo intentionally shares review values; copy gives independent JSON objects.
        self.config = json.loads(json.dumps(self.config))
        self.config["track_review"]["confidence"] = "verified"
        for assignment in self.config["platforms"].values():
            assignment["confidence"] = "verified"
        for anchor in self.config["elevation"]["anchors"]:
            anchor["confidence"] = "verified"
        self.assertTrue(self.compile(self.config)["ready_for_scene"])
        self.config["sources"]["osm"]["redistribution_reviewed"] = False
        self.assertIn("source_terms", self.codes(self.compile(self.config)))

    def test_survey_without_gtfs_exports_node_ids_and_never_passes(self):
        pack = survey(self.root / "tracks.osm", 57.7, 11.96, self.root / "survey")
        self.assertIn("1", pack["graph"]["nodes"])
        self.assertFalse(pack["ready_for_scene"])
        self.assertTrue((self.root / "survey" / "inspection.html").exists())

    def test_invalid_review_date_does_not_pass(self):
        self.config["track_review"] = {"confidence": "verified", "date": "yesterday", "source": "notes"}
        self.assertIn("track_review", self.codes(self.compile(self.config)))

    def test_html_embedded_data_cannot_close_script(self):
        pack = self.compile()
        pack["title"] = '</script><img src=x onerror="alert(1)">'
        html = render(pack)
        self.assertNotIn(pack["title"], html)
        self.assertIn('\\u003c/script>', html)

    def test_strict_cli_reports_blockers(self):
        args = ["build", "--config", str(self.root / "selection.json"), "--gtfs", str(self.root / "gtfs.zip"),
                "--osm", str(self.root / "tracks.osm"), "--out", str(self.root / "output"), "--strict"]
        self.assertEqual(main(args), 2)


if __name__ == "__main__":
    unittest.main()
