import unittest

from route_tools.gtfs import DataError
from route_tools.projection import Projection, forward, inverse


class ProjectionTests(unittest.TestCase):
    # Lantmäteriet, Kontrollpunkter för SWEREF 99 TM, 2007-11-20.
    # https://www.lantmateriet.se/contentassets/a7ddfc3b7821498da8b55cd3f71b5150/kontrollpunkter_sweref99tm.pdf
    # Geographic lat/lon and published grid N/E. Tests normalize to E/N explicitly.
    CONTROL_POINTS = [
        (55, 12.75, 6097106.672, 356083.438), (55, 14.25, 6095048.642, 452024.069),
        (57, 12.75, 6319636.937, 363331.554), (57, 19.5, 6326392.707, 773251.054),
        (59, 11.25, 6546096.724, 284626.066), (59, 19.5, 6548757.206, 758410.519),
        (61, 12.75, 6764877.311, 378323.440), (61, 18.75, 6768593.345, 702745.127),
        (63, 12, 6989134.048, 348083.148), (63, 19.5, 6993565.630, 727798.671),
        (65, 13.5, 7209293.753, 429270.201), (65, 21.75, 7225449.115, 817833.405),
        (67, 16.5, 7432168.174, 565398.458), (67, 24, 7459745.672, 891298.142),
        (69, 21, 7666089.698, 739639.195),
    ]

    def test_forward_matches_all_published_control_points_to_one_millimetre(self):
        for lat, lon, north, east in self.CONTROL_POINTS:
            with self.subTest(lat=lat, lon=lon):
                actual_east, actual_north = forward(lat, lon)
                self.assertAlmostEqual(actual_east, east, delta=0.001)
                self.assertAlmostEqual(actual_north, north, delta=0.001)

    def test_inverse_matches_published_control_points(self):
        for lat, lon, north, east in self.CONTROL_POINTS:
            actual_lat, actual_lon = inverse(east, north)
            self.assertAlmostEqual(actual_lat, lat, delta=2e-8)
            self.assertAlmostEqual(actual_lon, lon, delta=2e-8)

    def test_city_projection_central_meridian_and_round_trip(self):
        east, north = forward(57.7, 12, "EPSG:3007")
        self.assertAlmostEqual(east, 150000, delta=1e-6)
        lat, lon = inverse(east, north, "EPSG:3007")
        self.assertAlmostEqual(lat, 57.7, delta=1e-9)
        self.assertAlmostEqual(lon, 12, delta=1e-9)

    def test_different_rendering_origins_share_one_metric_grid(self):
        outbound, inbound = Projection(57.7025402, 11.9648784), Projection(57.7202963, 11.9600926)
        point = (57.71, 11.97)
        for projection in (outbound, inbound):
            x, y = projection.xy(*point)
            east, north = projection.to_projected(x, y)
            expected_east, expected_north = forward(*point)
            self.assertAlmostEqual(east, expected_east, delta=1e-8)
            self.assertAlmostEqual(north, expected_north, delta=1e-8)
            city_east, city_north = projection.to_projected(x, y, "EPSG:3007")
            local = projection.from_projected(city_east, city_north, "EPSG:3007")
            self.assertAlmostEqual(local[0], x, delta=0.001)
            self.assertAlmostEqual(local[1], y, delta=0.001)

    def test_invalid_regions_nonfinite_coordinates_and_unknown_crs_fail(self):
        for lat, lon in ((0, 0), (90, 12), (57.7, float("nan")), (float("inf"), 12)):
            with self.assertRaises(DataError):
                Projection(lat, lon)
        with self.assertRaises(DataError):
            forward(57.7, 12, "EPSG:4326")
        with self.assertRaises(DataError):
            inverse(float("nan"), 6400000)
        with self.assertRaises(DataError):
            inverse(1e30, 6400000)


if __name__ == "__main__":
    unittest.main()
