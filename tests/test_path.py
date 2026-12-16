from pathlib import Path
import tempfile
import unittest

from route_tools.build import build, read_json
from route_tools.path import resample


class SharedPathTests(unittest.TestCase):
    def test_vertical_peak_inside_a_sparse_edge_is_preserved(self):
        source = [{"id": "a", "x": 0, "y": 0, "distance_m": 0, "z": None, "connected_from_previous": True},
                  {"id": "b", "x": 400, "y": 0, "distance_m": 400, "z": None, "connected_from_previous": True}]
        anchors = [{"distance_m": 0, "z_m": 0}, {"distance_m": 200, "z_m": 16}, {"distance_m": 400, "z_m": 0}]
        path = resample(source, anchors)
        self.assertEqual(max(p["z"] for p in path), 16)
        self.assertEqual([p["id"] for p in path if p["source_vertex"]], ["a", "b"])
        self.assertEqual(path[0]["grade"], 0.08)
        self.assertAlmostEqual(path[-1]["grade"], -0.08)
        self.assertTrue(all(b["distance_m"] - a["distance_m"] <= 10 for a, b in zip(path, path[1:])))
        self.assertTrue(all(p["z"] is None for p in source))

    def test_real_both_directions_keep_bridge_peak_stops_and_original_evidence(self):
        root = Path(__file__).resolve().parents[1] / 'data/line2'
        with tempfile.TemporaryDirectory() as temporary:
            for direction in ('outbound', 'inbound'):
                pack = build(root / (direction + '.json'), root / 'snapshots/selected-trips-20261216.gtfs.zip',
                             root / 'snapshots/corridor-20261216-v2.osm.gz', Path(temporary) / direction)
                self.assertTrue(pack['ready_for_scene'])
                self.assertFalse(any(i['severity'] == 'error' for i in pack['issues']))
                self.assertGreater(max(p['z'] for p in pack['path']), 15)
                self.assertLess(max(p['z'] for p in pack['source_path']), 15)
                self.assertEqual([p['id'] for p in pack['path'] if p['source_vertex']],
                                 [p['id'] for p in pack['source_path']])
                self.assertEqual(len(pack['ground_reference']['samples']), len(pack['source_path']))
                self.assertTrue(all(abs(p['grade']) < 0.08 for p in pack['path']))
                self.assertEqual([s['name'] for s in pack['stops']], read_json(root / (direction + '.json'))['expected_stop_names'])


if __name__ == '__main__':
    unittest.main()
