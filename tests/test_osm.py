from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from route_tools.build import read_json, sha256, survey, write_json
from route_tools.geometry import Projection
from route_tools.gtfs import DataError
from route_tools.osm import merge, propose_path, read
from route_tools.scenery import export, extract, stitch
from tools.fetch_osm import fetch
from tools.make_demo import make_demo


class OSMTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        make_demo(self.root)
        self.osm = self.root / "tracks.osm"
        root = read(self.osm)
        relation = ET.SubElement(root, "relation", {"id": "100"})
        for node in ("1", "2", "5"):
            ET.SubElement(relation, "member", {"type": "node", "ref": node, "role": "stop"})
        for way in ("10", "11"):
            ET.SubElement(relation, "member", {"type": "way", "ref": way, "role": ""})
        for key, value in {"type": "route", "route": "tram", "ref": "2"}.items():
            ET.SubElement(relation, "tag", {"k": key, "v": value})
        ET.ElementTree(root).write(self.osm, encoding="utf-8")

    def test_ordered_relation_proposes_directed_path_and_does_not_assign_gtfs(self):
        proposal = propose_path(self.osm, "100", "1", "5")
        self.assertEqual(proposal["path_nodes"], ["1", "2", "3", "4", "5"])
        self.assertEqual([s["node_id"] for s in proposal["osm_stops"]], ["1", "2", "5"])
        self.assertNotIn("trip_id", proposal)
        self.assertIn("unverified", proposal["status"])
        pack = survey(self.osm, 57.7, 11.96, self.root / "survey", proposal)
        self.assertFalse(pack["ready_for_scene"])
        self.assertEqual([n["id"] for n in pack["path"]], proposal["path_nodes"])

    def test_missing_relation_way_never_fills_a_gap(self):
        root = read(self.osm)
        relation = root.find("relation")
        index = list(relation).index(next(m for m in relation.findall("member") if m.get("ref") == "11"))
        relation.insert(index, ET.Element("member", {"type": "way", "ref": "999", "role": ""}))
        ET.ElementTree(root).write(self.osm, encoding="utf-8")
        with self.assertRaisesRegex(DataError, "No unique continuous"):
            propose_path(self.osm, "100", "1", "5")

    def test_proposal_cannot_run_against_oneway(self):
        with self.assertRaises(DataError):
            propose_path(self.osm, "100", "5", "1")

    def test_stale_proposal_rejected(self):
        proposal = propose_path(self.osm, "100", "1", "5")
        proposal["source_sha256"] = "0" * 64
        with self.assertRaisesRegex(DataError, "different OSM snapshot"):
            survey(self.osm, 57.7, 11.96, self.root / "survey", proposal)

    def test_merge_removes_account_metadata_and_compression_is_deterministic(self):
        root = read(self.osm)
        root.find("node").set("user", "public-osm-account")
        root.find("node").set("uid", "123")
        ET.ElementTree(root).write(self.osm, encoding="utf-8")
        one = self.root / "one.osm.gz"
        two = self.root / "two.osm.gz"
        merge([self.osm, self.osm], one)
        merge([self.osm], two)
        self.assertEqual(one.read_bytes(), two.read_bytes())
        self.assertEqual(len(read(one).findall("way")), 3)
        self.assertNotIn("user", read(one).find("node").attrib)
        self.assertNotIn("uid", read(one).find("node").attrib)
        with self.assertRaisesRegex(DataError, "overwrite"):
            merge([self.osm], one)

    def test_conflicting_snapshot_geometry_or_sidecar_hash_fails(self):
        other = self.root / "changed.osm"
        other.write_text(self.osm.read_text().replace('lat="57.7000"', 'lat="57.7001"'))
        with self.assertRaisesRegex(DataError, "Conflicting"):
            merge([self.osm, other], self.root / "conflict.osm")
        write_json(self.osm.with_suffix(".osm.source.json"), {"sha256": "0" * 64})
        with self.assertRaisesRegex(DataError, "hash mismatch"):
            merge([self.osm], self.root / "bad-sidecar.osm")

    def test_source_error_pages_are_not_saved(self):
        class Response:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self, size):
                return b"<html><body>upstream error</body></html>"

        output = self.root / "download.osm"
        with patch("urllib.request.urlopen", return_value=Response()):
            with self.assertRaisesRegex(ValueError, "usable OSM"):
                fetch([11.95, 57.70, 11.96, 57.71], output)
        self.assertFalse(output.exists())


class SceneryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.osm = self.root / "context.osm"
        self.osm.write_text('''<osm version="0.6">
<node id="1" lat="57.700" lon="11.960"/><node id="2" lat="57.700" lon="11.970"/>
<node id="3" lat="57.706" lon="11.970"/><node id="4" lat="57.706" lon="11.960"/>
<node id="5" lat="57.702" lon="11.962"/><node id="6" lat="57.702" lon="11.963"/>
<node id="7" lat="57.703" lon="11.963"/><node id="8" lat="57.703" lon="11.962"/>
<way id="10"><nd ref="1"/><nd ref="2"/><nd ref="3"/></way>
<way id="11"><nd ref="1"/><nd ref="4"/><nd ref="3"/></way>
<way id="12"><nd ref="5"/><nd ref="6"/><nd ref="7"/><nd ref="8"/><nd ref="5"/></way>
<way id="13"><nd ref="1"/><nd ref="3"/><tag k="highway" v="residential"/></way>
<way id="14"><nd ref="5"/><nd ref="6"/><nd ref="7"/><nd ref="8"/><nd ref="5"/>
<tag k="building" v="yes"/><tag k="height" v="12 m"/></way>
<relation id="20"><member type="way" ref="10" role="outer"/>
<member type="way" ref="11" role="outer"/><member type="way" ref="12" role="inner"/>
<tag k="type" v="multipolygon"/><tag k="natural" v="water"/></relation>
</osm>''', encoding="utf-8")
        self.projection = Projection(57.7, 11.96)
        self.bounds = [-5, -5, 700, 700]

    def test_polygon_parts_reverse_and_holes_are_retained(self):
        context = extract(self.osm, self.projection, self.bounds)
        self.assertEqual(context["issues"], [])
        water = next(f for f in context["features"] if f["id"] == "relation/20")
        self.assertEqual(len(water["coordinates"]), 2)
        self.assertTrue(all(ring[0] == ring[-1] for ring in water["coordinates"]))
        building = next(f for f in context["features"] if f["kind"] == "building")
        self.assertEqual(building["height_m"], 12)
        self.assertIsNone(building["elevation_m"])

    def test_missing_polygon_members_and_open_buildings_are_reported(self):
        self.osm.write_text(self.osm.read_text().replace('ref="11" role="outer"', 'ref="99" role="outer"')
                            .replace('<nd ref="8"/><nd ref="5"/>\n<tag k="building"', '<nd ref="8"/>\n<tag k="building"'))
        context = extract(self.osm, self.projection, self.bounds)
        self.assertEqual(len(context["issues"]), 2)
        self.assertFalse(any(f["kind"] in {"water", "building"} for f in context["features"]))

    def test_unknown_heights_are_never_inferred_from_levels(self):
        self.osm.write_text(self.osm.read_text().replace('<tag k="height" v="12 m"/>', '<tag k="building:levels" v="4"/>'))
        building = next(f for f in extract(self.osm, self.projection, self.bounds)["features"] if f["kind"] == "building")
        self.assertIsNone(building["height_m"])

    def test_chunks_cover_crossing_features_and_have_verifiable_hashes(self):
        context = extract(self.osm, self.projection, self.bounds)
        index = export(context, self.root / "scenery", self.projection, sha256(self.osm))
        middle = next(c for c in index["chunks"] if c["id"] == "1_1")
        self.assertTrue(any(f["id"] == "way/13" for f in read_json(self.root / middle["url"])["features"]))
        for chunk in index["chunks"]:
            self.assertEqual(sha256(self.root / chunk["url"]), chunk["sha256"])
        again = export(context, self.root / "repeat", self.projection, sha256(self.osm))
        self.assertEqual(index, again)
        self.assertEqual(index["projection"], self.projection.metadata())

    def test_ring_gaps_do_not_close_by_proximity(self):
        with self.assertRaises(DataError):
            stitch([["1", "2", "3"], ["4", "1"]])


class PinnedCorridorTests(unittest.TestCase):
    def test_both_real_corridor_proposals_rebuild_from_the_bundled_snapshot(self):
        root = Path(__file__).resolve().parents[1]
        snapshot = root / "data/line2/snapshots/corridor-20261216-v2.osm.gz"
        metadata = read_json(snapshot.with_suffix(".gz.source.json"))
        self.assertEqual(sha256(snapshot), metadata["sha256"])
        proposals = []
        for direction in ("outbound", "inbound"):
            saved = read_json(root / f"data/line2/{direction}.proposal.json")
            rebuilt = propose_path(snapshot, saved["relation_id"], saved["from_node"], saved["to_node"], saved.get("padding_m", 0))
            self.assertEqual(rebuilt, saved)
            self.assertGreater(len(rebuilt["path_nodes"]), 100)
            self.assertEqual(rebuilt["osm_stops"][0]["node_id"], saved["from_node"])
            self.assertEqual(rebuilt["osm_stops"][-1]["node_id"], saved["to_node"])
            proposals.append(rebuilt)
        self.assertNotEqual(proposals[0]["path_nodes"], list(reversed(proposals[1]["path_nodes"])))


if __name__ == "__main__":
    unittest.main()
