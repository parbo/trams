"""GRS80 Transverse Mercator projections and a shared local rendering origin.

Original implementation of Krüger's fourth-order series as documented by Lantmäteriet:
https://www.lantmateriet.se/globalassets/geodata/gps-och-geodetisk-matning/gauss_conformal_projection.pdf
Parameters: EPSG:3006 (SWEREF 99 TM), EPSG:3007 (SWEREF 99 12 00).
Public functions normalize grid coordinates to (easting, northing), not EPSG axis order.
WGS84 input is treated as SWEREF99 geographic for mapping, without epoch corrections.
"""

import math

from .gtfs import DataError


F = 1 / 298.257222101
E = math.sqrt(F * (2 - F))
N = F / (2 - F)
RADIUS = 6378137 / (1 + N) * (1 + N ** 2 / 4 + N ** 4 / 64)
BETA = (N / 2 - 2 * N ** 2 / 3 + 5 * N ** 3 / 16 + 41 * N ** 4 / 180,
        13 * N ** 2 / 48 - 3 * N ** 3 / 5 + 557 * N ** 4 / 1440,
        61 * N ** 3 / 240 - 103 * N ** 4 / 140,
        49561 * N ** 4 / 161280)
DELTA = (N / 2 - 2 * N ** 2 / 3 + 37 * N ** 3 / 96 - N ** 4 / 360,
         N ** 2 / 48 + N ** 3 / 15 - 437 * N ** 4 / 1440,
         17 * N ** 3 / 480 - 37 * N ** 4 / 840,
         4397 * N ** 4 / 161280)
PARAMETERS = {"EPSG:3006": (15, 0.9996, 500000), "EPSG:3007": (12, 1, 150000)}


def parameters(crs):
    try:
        return PARAMETERS[crs]
    except KeyError:
        raise DataError(f"Unsupported projected CRS {crs!r}; use EPSG:3006 or EPSG:3007") from None


def geographic(lat, lon):
    lat, lon = float(lat), float(lon)
    if not math.isfinite(lat) or not math.isfinite(lon) or not 54 <= lat <= 71 or not 9 <= lon <= 26:
        raise DataError("Coordinate is outside the supported Swedish projection region")
    return lat, lon


def forward(lat, lon, crs="EPSG:3006"):
    lat, lon = geographic(lat, lon)
    central, scale, false_easting = parameters(crs)
    phi, difference = math.radians(lat), math.radians(lon - central)
    # Exact conformal latitude from the ellipsoid's isometric latitude.
    q = math.asinh(math.tan(phi)) - E * math.atanh(E * math.sin(phi))
    conformal = math.atan(math.sinh(q))
    xi = math.atan2(math.tan(conformal), math.cos(difference))
    eta = math.atanh(math.cos(conformal) * math.sin(difference))
    northing = scale * RADIUS * (xi + sum(b * math.sin(2 * j * xi) * math.cosh(2 * j * eta)
                                         for j, b in enumerate(BETA, 1)))
    easting = false_easting + scale * RADIUS * (eta + sum(b * math.cos(2 * j * xi) * math.sinh(2 * j * eta)
                                                        for j, b in enumerate(BETA, 1)))
    return easting, northing


def inverse(easting, northing, crs="EPSG:3006"):
    easting, northing = float(easting), float(northing)
    if not math.isfinite(easting) or not math.isfinite(northing):
        raise DataError("Projected coordinates must be finite")
    central, scale, false_easting = parameters(crs)
    # Broad Swedish grid limits also bound the hyperbolic functions for invalid input.
    if not -500000 <= easting <= 2000000 or not 5900000 <= northing <= 8000000:
        raise DataError("Projected coordinate is outside the supported Swedish grid region")
    xi, eta = northing / (scale * RADIUS), (easting - false_easting) / (scale * RADIUS)
    xi_prime = xi - sum(d * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, d in enumerate(DELTA, 1))
    eta_prime = eta - sum(d * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, d in enumerate(DELTA, 1))
    conformal = math.asin(math.sin(xi_prime) / math.cosh(eta_prime))
    difference = math.atan2(math.sinh(eta_prime), math.cos(xi_prime))
    q = math.asinh(math.tan(conformal))
    phi = conformal
    for _ in range(10):
        updated = math.atan(math.sinh(q + E * math.atanh(E * math.sin(phi))))
        if abs(updated - phi) < 1e-14:
            phi = updated
            break
        phi = updated
    return geographic(math.degrees(phi), central + math.degrees(difference))


class Projection:
    def __init__(self, lat, lon):
        self.lat, self.lon = geographic(lat, lon)
        self.origin_easting, self.origin_northing = forward(self.lat, self.lon)

    def xy(self, lat, lon):
        east, north = forward(lat, lon)
        return east - self.origin_easting, north - self.origin_northing

    def from_projected(self, easting, northing, crs="EPSG:3006"):
        if crs == "EPSG:3006":
            # Validate even when no geographic reprojection is required.
            inverse(easting, northing, crs)
            return float(easting) - self.origin_easting, float(northing) - self.origin_northing
        return self.xy(*inverse(easting, northing, crs))

    def to_projected(self, x, y, crs="EPSG:3006"):
        east, north = float(x) + self.origin_easting, float(y) + self.origin_northing
        if crs == "EPSG:3006":
            inverse(east, north, crs)
            return east, north
        return forward(*inverse(east, north), crs=crs)

    def metadata(self):
        return {"kind": "SWEREF 99 TM with local rendering origin", "crs": "EPSG:3006",
                "origin_lat": self.lat, "origin_lon": self.lon,
                "origin_easting": self.origin_easting, "origin_northing": self.origin_northing,
                "units": "metres", "axes": "x grid east, y grid north, z up",
                "grid_coordinate_order": "easting, northing (normalized from EPSG northing, easting)",
                "geographic_input": "WGS84 treated as SWEREF99 for mapping; no epoch/datum correction",
                "vertical_datum": "separate; never inferred from horizontal CRS"}
