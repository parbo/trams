import json
from pathlib import Path
import tempfile
import unittest

from tools.game import central_terrain


class GroundTests(unittest.TestCase):
    def test_island_canal_and_adjacent_dry_ground(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dest = root/'outbound'
            dest.mkdir()
            (root/'scenery').mkdir()
            def put(path, obj):
                path.write_text(json.dumps(obj),encoding='utf8')
            put(dest/'route.json',dict(projection=dict(origin_easting=10,origin_northing=30)))
            put(root/'central-ground.json',dict(centimetres=[[200]*21]*21,
                spacing_m=2,easting=10,northing=30))
            put(root/'scenery/index.json',dict(chunks=[dict(url='tile.json')]))
            put(root/'tile.json',dict(features=[
                dict(id='river',kind='water',geometry='PolygonRings',coordinates=[
                    [[-8,4],[32,4],[32,32],[-8,32],[-8,4]],
                    [[8,8],[24,8],[24,24],[8,24],[8,8]]]),
                dict(id='canal',kind='water',geometry='PolygonRings',coordinates=[
                    [[35,0],[35.5,0],[35.5,40],[35,40],[35,0]]])]))
            central_terrain(root,root,dest)
            rows=json.loads((root/'terrain.json').read_bytes())['centimetres']
            self.assertEqual(rows[7][2],-35)
            self.assertEqual(rows[7][7],200)
            self.assertEqual(rows[8][17:19],[-35,-35])
            self.assertEqual(rows[19][2],200)
