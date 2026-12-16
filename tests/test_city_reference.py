from pathlib import Path
import struct
import tempfile
import unittest

from route_tools.build import read_json
from route_tools.gtfs import DataError
from route_tools.review import align_city, nearest_platform, point_at
from route_tools.projection import Projection
from route_tools.shapefile import dbf, lines


def make_files(directory):
    # Original UTF-8 test data with two 3D line records and matching DBF rows.
    paths = []
    for index in range(2):
        x, y = 148000. + 10 * index, 6400000.
        content = (struct.pack('<I4d2II', 13, x, y, x + 2, y + 3, 1, 2, 0)
                   + struct.pack('<4d', x, y, x + 2, y + 3)
                   + struct.pack('<4d', 12.5, 13., 12.5, 13.))
        paths.append(struct.pack('>II', index + 1, len(content) // 2) + content)
    header = bytearray(100)
    struct.pack_into('>I', header, 0, 9994)
    struct.pack_into('>I', header, 24, (100 + sum(map(len, paths))) // 2)
    struct.pack_into('<II', header, 28, 1000, 13)
    shp = directory / 'transport.shp'
    shp.write_bytes(header + b''.join(paths))
    fields = [('idnr', 'N', 11), ('typ', 'C', 40), ('obkod', 'C', 9)]
    header_length = 32 + 32 * len(fields) + 1
    table_header = bytearray(32)
    table_header[0] = 3
    struct.pack_into('<IHH', table_header, 4, 2, header_length, 61)
    descriptors = bytearray()
    for name, kind, width in fields:
        field = bytearray(32)
        field[:len(name)] = name.encode()
        field[11], field[16] = ord(kind), width
        descriptors.extend(field)
    rows = []
    for index, label in enumerate(('Spårbunden trafik', 'Perrong')):
        rows.append(b' ' + str(index + 1).encode().rjust(11) + label.encode('utf-8').ljust(40) + b'315120020')
    table = directory / 'transport.dbf'
    table.write_bytes(table_header + descriptors + b'\r' + b''.join(rows) + b'\x1a')
    return shp, table


class CityReferenceTests(unittest.TestCase):
    def test_dbf_utf8_row_alignment_and_polyline_z_heights(self):
        with tempfile.TemporaryDirectory() as temporary:
            shp, table = make_files(Path(temporary))
            rows = list(dbf(table))
            self.assertEqual(rows[0][1]['typ'], 'Spårbunden trafik')
            features = list(lines(shp, table, [147999, 6399999, 148005, 6400010], {'Spårbunden trafik', 'Perrong'}))
            self.assertEqual(len(features), 1)
            self.assertEqual(features[0]['record_number'], 1)
            self.assertEqual(features[0]['parts'], [[[148000., 6400000., 12.5], [148002., 6400003., 13.]]])

    def test_deleted_attributes_do_not_shift_geometry_and_truncation_fails(self):
        with tempfile.TemporaryDirectory() as temporary:
            shp, table = make_files(Path(temporary))
            data = bytearray(table.read_bytes())
            header_length = struct.unpack_from('<H', data, 8)[0]
            data[header_length] = 42
            table.write_bytes(data)
            features = list(lines(shp, table, [147999, 6399999, 148020, 6400010], {'Spårbunden trafik', 'Perrong'}))
            self.assertEqual([f['record_number'] for f in features], [2])
            shp.write_bytes(shp.read_bytes()[:-2])
            with self.assertRaisesRegex(DataError, 'declared length'):
                list(lines(shp, table, [0, 0, 1e7, 1e7], {'Perrong'}))

    def test_platform_side_is_relative_to_direction_and_projection_origins_align(self):
        features = [('platform', [[[0, -2, 0], [10, -2, 0]]])]
        self.assertEqual(nearest_platform((5, 0), (1, 0), features)[0]['side'], 'right')
        self.assertEqual(nearest_platform((5, 0), (-1, 0), features)[0]['side'], 'left')
        a, b = Projection(57.7, 11.96), Projection(57.71, 11.97)
        city = {'projection': a.metadata(), 'features': [{'parts': [[[0, 0, 12], [10, 0, 13]]]}]}
        moved = align_city(city, b)[0]['parts'][0][0]
        self.assertAlmostEqual(moved[0] + b.origin_easting, a.origin_easting)
        self.assertAlmostEqual(moved[1] + b.origin_northing, a.origin_northing)
        self.assertEqual(moved[2], 12)

    def test_real_platform_sources_agree_and_bridge_reference_has_a_raised_deck(self):
        root = Path(__file__).resolve().parents[1] / 'data/line2'
        for direction in ('outbound', 'inbound'):
            record = read_json(root / (direction + '.route-review.json'))
            self.assertTrue(record['summary']['platform_sources_agree'])
            self.assertEqual(record['summary']['missing_rail_matches'], 0)
            self.assertEqual(record['summary']['ambiguous_heights'], 0)
            self.assertLess(record['summary']['max_grade'], 0.08)
            self.assertGreater(max(a['z_m'] for a in record['anchors']), 15)
            config = read_json(root / (direction + '.json'))
            self.assertTrue(all(p['side'] == 'right' and p['confidence'] == 'verified' for p in config['platforms'].values()))
            self.assertEqual(len(record['platforms']), 5)


if __name__ == '__main__':
    unittest.main()
