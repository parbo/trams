"""Read the city's tiled Float32 GeoTIFFs and sample ground, never bridge rail heights.

Supports classic TIFF, one Float32 band, north-up pixel-is-area, predictor 1,
uncompressed/LZW/Deflate tiles and EPSG:3006/3007. Other formats fail explicitly.
"""

from collections import OrderedDict
import math
from pathlib import Path
import struct
import zlib

from .gtfs import DataError
from .projection import Projection


def lzw(data, expected):
    table, width, next_code = {}, 9, 258
    previous = None
    output = bytearray()
    buffer = bits = cursor = 0
    ended = False
    while True:
        while bits < width:
            if cursor >= len(data):
                raise DataError("Truncated TIFF LZW stream")
            buffer = (buffer << 8) | data[cursor]
            cursor += 1
            bits += 8
        bits -= width
        code = (buffer >> bits) & ((1 << width) - 1)
        buffer &= (1 << bits) - 1
        if code == 256:
            table, width, next_code, previous = {}, 9, 258, None
            continue
        if code == 257:
            ended = True
            break
        if code < 256:
            word = bytes([code])
        elif code in table:
            word = table[code]
        elif code == next_code and previous:
            word = previous + previous[:1]
        else:
            raise DataError("Invalid TIFF LZW code")
        output.extend(word)
        if len(output) > expected:
            raise DataError("TIFF LZW output exceeds expected tile size")
        if previous is not None and next_code < 4096:
            table[next_code] = previous + word[:1]
            next_code += 1
            # TIFF uses early-change code widths, unlike GIF LZW.
            if width < 12 and next_code == (1 << width) - 1:
                width += 1
        previous = word
    if not ended or len(output) != expected:
        raise DataError("Incorrect TIFF LZW tile size")
    return output


class Raster:
    def __init__(self, path):
        self.path = Path(path)
        self.data = self.path.read_bytes()
        self.cache = OrderedDict()
        if self.data[:4] not in {b"II*\x00", b"MM\x00*"}:
            raise DataError("Expected a classic TIFF")
        self.order = "<" if self.data[:2] == b"II" else ">"
        offset = self.unpack("I", 4)[0]
        count = self.unpack("H", offset)[0]
        self.tags = {}
        formats = {1: "B", 2: "c", 3: "H", 4: "I", 11: "f", 12: "d"}
        for index in range(count):
            entry = offset + 2 + index * 12
            tag, kind, size, value = self.unpack("HHII", entry)
            if kind not in formats:
                continue
            fmt = formats[kind]
            byte_count = struct.calcsize(fmt) * size
            start = entry + 8 if byte_count <= 4 else value
            if size > 1000000 or start + byte_count > len(self.data):
                raise DataError("Invalid TIFF tag bounds")
            self.tags[tag] = self.unpack(str(size) + fmt, start)
        required = {256, 257, 258, 259, 277, 322, 323, 324, 325, 339, 33550, 33922, 34735}
        if required - self.tags.keys():
            raise DataError("Raster lacks required tiled Float32 GeoTIFF tags")
        if self.first(258) != 32 or self.first(339) != 3 or self.first(277) != 1:
            raise DataError("Expected a single Float32 elevation band")
        if self.first(317, 1) != 1 or self.first(274, 1) != 1 or 34264 in self.tags:
            raise DataError("Unsupported TIFF predictor, orientation or rotated georeferencing")
        self.compression = self.first(259)
        if self.compression not in {1, 5, 8, 32946}:
            raise DataError("Unsupported TIFF compression")
        self.width, self.height = self.first(256), self.first(257)
        self.tile_width, self.tile_height = self.first(322), self.first(323)
        if not (0 < self.width <= 100000 and 0 < self.height <= 100000
                and 0 < self.tile_width <= 4096 and 0 < self.tile_height <= 4096):
            raise DataError("Invalid or oversized raster/tile dimensions")
        self.columns = math.ceil(self.width / self.tile_width)
        tiles = self.columns * math.ceil(self.height / self.tile_height)
        if len(self.tags[324]) != tiles or len(self.tags[325]) != tiles:
            raise DataError("Incorrect TIFF tile directory size")
        self.scale_x, self.scale_y, _ = self.tags[33550]
        raster_x, raster_y, _, grid_x, grid_y, _ = self.tags[33922]
        if self.scale_x <= 0 or self.scale_y <= 0:
            raise DataError("Invalid GeoTIFF pixel scale")
        self.origin_x, self.origin_y = grid_x - raster_x * self.scale_x, grid_y + raster_y * self.scale_y
        keys = self.tags[34735]
        if len(keys) < 4 or len(keys) != 4 + keys[3] * 4:
            raise DataError("Invalid GeoTIFF key directory")
        direct = {keys[i]: keys[i + 3] for i in range(4, len(keys), 4) if keys[i + 1] == 0 and keys[i + 2] == 1}
        if direct.get(1024) != 1 or direct.get(1025, 1) != 1 or direct.get(3072) not in {3006, 3007}:
            raise DataError("Expected projected pixel-is-area data in EPSG:3006 or EPSG:3007")
        self.crs = "EPSG:" + str(direct[3072])
        nodata = b"".join(self.tags.get(42113, ())).rstrip(b"\x00").decode("ascii")
        self.nodata = float(nodata) if nodata else None

    def unpack(self, fmt, offset):
        try:
            return struct.unpack_from(self.order + fmt, self.data, offset)
        except struct.error:
            raise DataError("Truncated TIFF structure") from None

    def first(self, tag, default=None):
        return self.tags.get(tag, (default,))[0]

    def tile(self, index):
        if index in self.cache:
            self.cache.move_to_end(index)
            return self.cache[index]
        start, size = self.tags[324][index], self.tags[325][index]
        if start + size > len(self.data):
            raise DataError("Truncated TIFF tile")
        compressed = self.data[start:start + size]
        expected = self.tile_width * self.tile_height * 4
        if self.compression == 5:
            data = lzw(compressed, expected)
        elif self.compression in {8, 32946}:
            decoder = zlib.decompressobj()
            data = decoder.decompress(compressed, expected + 1)
            if not decoder.eof or decoder.unconsumed_tail:
                raise DataError("Oversized or truncated Deflate TIFF tile")
        else:
            data = compressed
        if len(data) != expected:
            raise DataError("Incorrect uncompressed TIFF tile size")
        self.cache[index] = data
        if len(self.cache) > 8:
            self.cache.popitem(last=False)
        return data

    def sample(self, easting, northing):
        column = math.floor((easting - self.origin_x) / self.scale_x)
        row = math.floor((self.origin_y - northing) / self.scale_y)
        if not (0 <= column < self.width and 0 <= row < self.height):
            return None
        index = (row // self.tile_height) * self.columns + column // self.tile_width
        pixel = (row % self.tile_height) * self.tile_width + column % self.tile_width
        value = struct.unpack_from(self.order + "f", self.tile(index), pixel * 4)[0]
        return value if math.isfinite(value) and value != self.nodata else None


def profile(survey_path, raster_paths, output):
    from .build import read_json, sha256, write_json

    pack = read_json(survey_path)
    path = pack.get("source_path", pack["path"])
    if not pack["path"]:
        raise DataError("Select a continuous path before sampling ground heights")
    projection = Projection(pack["projection"]["origin_lat"], pack["projection"]["origin_lon"])
    if projection.metadata() != pack["projection"]:
        raise DataError("Rebuild this survey using the current shared projected coordinate system")
    rasters = [Raster(path) for path in raster_paths]
    sources = []
    for raster in rasters:
        metadata_path = raster.path.with_suffix(raster.path.suffix + ".source.json")
        meta = read_json(metadata_path)
        if sha256(raster.path) != meta.get("sha256") or meta.get("crs") != raster.crs or meta.get("vertical_datum") != "RH2000":
            raise DataError("Raster source hash, CRS or vertical datum does not match its provenance")
        sources.append({"filename": raster.path.name, **meta})
    edges = {(e["from"], e["to"]): e for e in pack["graph"]["edges"]}
    elevated = set()
    for a, b in zip(path, path[1:]):
        if not b["connected_from_previous"]:
            raise DataError("Cannot sample a broken route path")
        edge = edges[(a["id"], b["id"])]
        if edge["bridge"] or int(edge["layer"]) != 0:
            elevated.update((a["id"], b["id"]))
    samples = []
    for point in path:
        values = []
        for raster in rasters:
            east, north = projection.to_projected(point["x"], point["y"], raster.crs)
            value = raster.sample(east, north)
            if value is not None:
                values.append((value, raster.path.name))
        if len(values) > 1:
            raise DataError("Overlapping raster coverage; select one source per location")
        value, source = values[0] if values else (None, None)
        samples.append({"node_id": point["id"], "distance_m": point["distance_m"], "ground_z_m": value,
                        "rail_z_m": None, "elevated_track": point["id"] in elevated,
                        "source_tile": source})
    result = {"schema_version": 1, "kind": "ground-reference-only", "vertical_datum": "RH2000",
              "sampling": "containing source pixel; no interpolation", "projection": pack["projection"],
              "osm_sha256": pack["sources"]["osm"]["sha256"], "sources": sources, "samples": samples,
              "warning": "Ground is not rail top. Bridge/raised-track rail elevations require separate dated evidence."}
    write_json(output, result)
    return result


def attach_ground(pack, reference_path):
    from .build import read_json, sha256

    reference = read_json(reference_path)
    path = pack.get("source_path", pack["path"])
    if reference.get("kind") != "ground-reference-only" or reference.get("vertical_datum") != "RH2000":
        raise DataError("Expected an RH2000 ground-only reference profile")
    if reference["projection"] != pack["projection"] or reference["osm_sha256"] != pack["sources"]["osm"]["sha256"]:
        raise DataError("Ground profile coordinate system or map snapshot differs from the selected route")
    if len(reference["samples"]) != len(path) or any(
        sample["node_id"] != point["id"] or abs(sample["distance_m"] - point["distance_m"]) > 1e-4
        for sample, point in zip(reference["samples"], path)
    ):
        raise DataError("Ground reference was sampled along a different path")
    if any(sample["rail_z_m"] is not None for sample in reference["samples"]):
        raise DataError("A ground reference must not assign rail heights")
    pack["ground_reference"] = {**reference, "filename": Path(reference_path).name, "sha256": sha256(reference_path)}
