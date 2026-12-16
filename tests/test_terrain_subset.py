import math
from pathlib import Path
import struct
import tempfile
import unittest
import zlib

from route_tools.build import read_json, sha256, write_json
from route_tools.gtfs import DataError, Feed
from route_tools.projection import Projection, inverse
from route_tools.subset import subset
from route_tools.terrain import Raster, attach_ground, lzw, profile
from tools.make_demo import make_demo


def tiny_tiff(path, compression=1, predictor=1):
    # Original 4x4 Float32 fixture: four 2x2 tiles, north-up in EPSG:3007.
    pixels = [1., 2., 3., 4., 5., -9999., 7., 8., 9., 10., 11., 12., 13., 14., 15., 16.]
    tiles = []
    for tile_y in range(2):
        for tile_x in range(2):
            values = [pixels[(tile_y * 2 + row) * 4 + tile_x * 2 + column] for row in range(2) for column in range(2)]
            data = struct.pack("<4f", *values)
            if compression == 5:
                # Literal codes are valid LZW; this fixture does not implement a matching compressor.
                codes = [256, *data, 257]
                bits = ''.join(f'{code:09b}' for code in codes)
                data = int(bits.ljust(math.ceil(len(bits) / 8) * 8, '0'), 2).to_bytes(math.ceil(len(bits) / 8), 'big')
            elif compression == 8:
                data = zlib.compress(data)
            tiles.append(data)
    tags = {
        256: (4, [4]), 257: (4, [4]), 258: (3, [32]), 259: (3, [compression]),
        277: (3, [1]), 317: (3, [predictor]), 322: (4, [2]), 323: (4, [2]),
        324: (4, [0, 0, 0, 0]), 325: (4, [len(tile) for tile in tiles]), 339: (3, [3]),
        33550: (12, [0.5, 0.5, 0]), 33922: (12, [0, 0, 0, 148000, 6400000, 0]),
        34735: (3, [1, 1, 0, 3, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, 3007]),
        42113: (2, b'-9999\x00')
    }

    def header():
        entries, extra = [], bytearray()
        start = 8 + 2 + 12 * len(tags) + 4
        for key, (kind, values) in sorted(tags.items()):
            data = values if kind == 2 else struct.pack('<' + str(len(values)) + {3: 'H', 4: 'I', 12: 'd'}[kind], *values)
            value = data.ljust(4, b'\x00') if len(data) <= 4 else struct.pack('<I', start + len(extra))
            if len(data) > 4:
                extra.extend(data)
            entries.append(struct.pack('<HHI', key, kind, len(values)) + value)
        return b'II*\x00' + struct.pack('<I', 8) + struct.pack('<H', len(tags)) + b''.join(entries) + b'\x00' * 4 + extra

    offset = len(header())
    offsets = []
    for tile in tiles:
        offsets.append(offset)
        offset += len(tile)
    tags[324] = (4, offsets)
    path.write_bytes(header() + b''.join(tiles))
    write_json(path.with_suffix('.tif.source.json'), {"sha256": sha256(path), "crs": "EPSG:3007",
               "vertical_datum": "RH2000", "license": "CC0-1.0", "url": "https://example.invalid/original-test-data"})


class TerrainTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.path = self.root / "test.tif"
        tiny_tiff(self.path)

    def test_float_tiles_nodata_and_pixel_boundaries_for_all_supported_compressions(self):
        for compression in (1, 5, 8):
            tiny_tiff(self.path, compression)
            raster = Raster(self.path)
            self.assertEqual(raster.crs, 'EPSG:3007')
            self.assertEqual(raster.sample(148000.25, 6399999.75), 1.)
            self.assertEqual(raster.sample(148001.75, 6399998.25), 16.)
            self.assertIsNone(raster.sample(148000.75, 6399999.25))
            self.assertIsNone(raster.sample(148002, 6399999))
            self.assertIsNone(raster.sample(148001, 6399998))

    def test_lzw_dictionary_special_case_and_invalid_streams(self):
        bits = ''.join(f'{code:09b}' for code in [256, 65, 66, 258, 260, 257])
        encoded = int(bits.ljust(56, '0'), 2).to_bytes(7, 'big')
        self.assertEqual(lzw(encoded, 7), b'ABABABA')
        with self.assertRaises(DataError):
            lzw(encoded, 6)
        with self.assertRaises(DataError):
            lzw(encoded[:3], 7)

    def test_unsupported_predictor_and_truncated_tile_fail(self):
        tiny_tiff(self.path, predictor=3)
        with self.assertRaisesRegex(DataError, 'predictor'):
            Raster(self.path)
        tiny_tiff(self.path)
        self.path.write_bytes(self.path.read_bytes()[:-2])
        with self.assertRaisesRegex(DataError, 'Truncated TIFF tile'):
            Raster(self.path).sample(148001.75, 6399998.25)

    def pack(self):
        lat, lon = inverse(148000.25, 6399999.75, 'EPSG:3007')
        projection = Projection(lat, lon)
        x, y = projection.from_projected(148000.75, 6399999.75, 'EPSG:3007')
        return {"projection": projection.metadata(), "sources": {"osm": {"sha256": 'test-map'}},
                "graph": {"edges": [{"from": '1', "to": '2', "bridge": True, "layer": '1'}]},
                "path": [{"id": '1', "x": 0, "y": 0, "z": None, "distance_m": 0, "connected_from_previous": True},
                         {"id": '2', "x": x, "y": y, "z": None, "distance_m": math.hypot(x, y), "connected_from_previous": True}]}

    def test_ground_profile_preserves_unknown_bridge_rail_heights(self):
        pack = self.pack()
        write_json(self.root / 'survey.json', pack)
        result = profile(self.root / 'survey.json', [self.path], self.root / 'ground.json')
        self.assertEqual([s['ground_z_m'] for s in result['samples']], [1., 2.])
        self.assertTrue(all(s['elevated_track'] and s['rail_z_m'] is None for s in result['samples']))
        attach_ground(pack, self.root / 'ground.json')
        self.assertTrue(all(p['z'] is None for p in pack['path']))
        pack['path'][1]['id'] = 'another-node'
        with self.assertRaisesRegex(DataError, 'different path'):
            attach_ground(pack, self.root / 'ground.json')

    def test_modified_raster_or_broken_route_rejected(self):
        pack = self.pack()
        pack['path'][1]['connected_from_previous'] = False
        write_json(self.root / 'survey.json', pack)
        with self.assertRaisesRegex(DataError, 'broken route'):
            profile(self.root / 'survey.json', [self.path], self.root / 'ground.json')
        self.path.write_bytes(self.path.read_bytes() + b'changed')
        with self.assertRaisesRegex(DataError, 'provenance'):
            profile(self.root / 'survey.json', [self.path], self.root / 'ground.json')


class SubsetTests(unittest.TestCase):
    def test_subset_preserves_selected_trips_and_calendar_and_is_reproducible(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            make_demo(root)
            source = root / 'gtfs.zip'
            one, two = root / 'one.zip', root / 'two.zip'
            subset(source, ['outbound', 'inbound'], one)
            subset(source, ['outbound', 'inbound'], two)
            self.assertEqual(one.read_bytes(), two.read_bytes())
            for key in ('outbound', 'inbound'):
                self.assertEqual(Feed(source).trip(key, '2026-12-16'), Feed(one).trip(key, '2026-12-16'))
            self.assertEqual(len(list(Feed(one).rows('trips'))), 2)
            self.assertEqual(Feed(source).services('2026-12-17') & {'weekday'}, Feed(one).services('2026-12-17'))
            with self.assertRaises(DataError):
                subset(source, ['missing'], root / 'missing.zip')
            with self.assertRaises(DataError):
                subset(source, ['outbound'], one)

    def test_pinned_real_trips_match_reviewed_public_timing_points_and_parent_stops(self):
        root = Path(__file__).resolve().parents[1] / 'data/line2'
        archive = root / 'snapshots/selected-trips-20261216.gtfs.zip'
        self.assertEqual(sha256(archive), read_json(archive.with_suffix('.zip.source.json'))['sha256'])
        feed = Feed(archive)
        review = read_json(root / 'timetable-review.json')
        stops = {s['stop_id']: s for s in feed.rows('stops')}
        self.assertTrue(all(not s['parent_station'] or s['parent_station'] in stops for s in stops.values()))
        for direction in ('outbound', 'inbound'):
            config = read_json(root / (direction + '.json'))
            trip = feed.trip(config['trip_id'], review['service_date'])
            expected = review[direction]
            self.assertEqual(trip['direction_id'], expected['gtfs_direction_id'])
            for name, departure in expected['timing_points']:
                self.assertEqual([s['departure_time'] for s in trip['stops'] if s['stop_name'] == name], [departure])
            self.assertFalse(any(s['stop_name'] == 'Drottningtorget' for s in trip['stops']))
            ground = read_json(root / config['ground_reference'])
            self.assertEqual([s['node_id'] for s in ground['samples']], config['path_nodes'])
            self.assertTrue(all(s['ground_z_m'] is not None and s['rail_z_m'] is None for s in ground['samples']))


if __name__ == '__main__':
    unittest.main()
