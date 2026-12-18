import unittest
from pathlib import Path

from route_tools.build import read_json
from route_tools.geometry import graph
from route_tools.osm import read
from route_tools.projection import Projection
from tools.game import line_five_branch


class SharedTrackTests(unittest.TestCase):
    def test_line_five_uses_the_correct_bridge_branch_and_stop(self):
        data = Path(__file__).resolve().parents[1] / 'data/line2'
        schedule = read_json(data/'traffic-20261216.json')
        source = data/'snapshots/line2-20261217.osm.gz'
        osm = read(source)
        tracks = graph(source, Projection(57.71,11.97))
        for inbound, direction, fork, stop, count in [
                (True,'inbound','6139041988','9022014004380001',10),
                (False,'outbound','6139041994','9022014004380002',9)]:
            anchor = dict(id=fork,x=13,y=-22,z=11,distance_m=1234)
            branch = line_five_branch(osm,tracks,dict(path=[anchor]),inbound)
            path = branch['path']
            self.assertEqual(path[0 if inbound else -1],[1234,13,11,22])
            self.assertTrue(400 < path[-1][0]-path[0][0] < 420)
            self.assertTrue(all(b[0]>a[0] for a,b in zip(path,path[1:])))
            runs = [r for r in schedule[direction] if 'lilla_bommen' in r]
            self.assertEqual(len(runs),count)
            for run in runs:
                self.assertEqual(run['line'],'5')
                self.assertEqual(run['relation'],branch['relation'])
                self.assertEqual(run['lilla_bommen']['stop_id'],stop)
                delta = run['lilla_bommen']['arrival']-run['stops'][-1 if inbound else 0]['arrival']
                self.assertTrue(200 < (delta if inbound else -delta) < 330)
