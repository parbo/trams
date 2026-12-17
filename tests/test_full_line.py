import tempfile
import unittest
from pathlib import Path

from route_tools.build import build, read_json, sha256
from route_tools.osm import read


class FullLineTests(unittest.TestCase):
    def test_terminal_coverage_and_platform_evidence(self):
        data = Path(__file__).resolve().parents[1] / 'data/line2'
        osm = data / 'snapshots/line2-20261217.osm.gz'
        root = read(osm)
        names = []
        with tempfile.TemporaryDirectory() as output:
            for d, relation in [('outbound','53646'), ('inbound','2413519')]:
                pack = build(data / (d+'-full.json'), data / 'snapshots/selected-trips-20261216.gtfs.zip',
                             osm, Path(output) / d)
                self.assertTrue(pack['ready_for_scene'])
                self.assertEqual(len(pack['stops']), 27)
                self.assertGreater(pack['stops'][0]['distance_m'], 31)
                self.assertGreater(pack['length_m'] - pack['stops'][-1]['distance_m'], 8)
                names.append([s['name'] for s in pack['stops']])
                platforms = {m.get('ref') for m in root.find(f"relation[@id='{relation}']").findall('member')
                             if m.get('role').startswith('platform')}
                review = pack['city_review']
                self.assertEqual(review['city_reference_sha256'],sha256(data/'network-transport-20261217.json.gz'))
                for stop, evidence in zip(pack['stops'],review['platforms'],strict=True):
                    self.assertEqual(stop['stop_id'],evidence['stop_id'])
                    edge = evidence['osm'][0]
                    self.assertIn(edge['id'].removeprefix('way/'),platforms)
                    self.assertLess(edge['offset_m'],15)
                    self.assertEqual(stop['side'],edge['side'])
                self.assertLess(max(abs(v['grade']) for v in pack['path']),.08)
                self.assertLessEqual(max(b['distance_m']-a['distance_m'] for a,b in
                                         zip(pack['elevation']['anchors'],pack['elevation']['anchors'][1:])),50)
        self.assertEqual(names[0],names[1][::-1])
