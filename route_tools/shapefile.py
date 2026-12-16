"""Read the city's documented UTF-8 DBF and PolyLineZ transport layer offline."""

import math
from pathlib import Path
import re
import struct

from .gtfs import DataError
from .projection import Projection


def dbf(path):
    with open(path, "rb") as stream:
        header = stream.read(32)
        if len(header) != 32:
            raise DataError("Truncated DBF header")
        count, header_length, record_length = struct.unpack_from("<IHH", header, 4)
        if not 33 <= header_length <= 65535 or record_length < 2:
            raise DataError("Invalid DBF record/header lengths")
        description = stream.read(header_length - 32)
        fields = []
        cursor = 0
        while cursor < len(description) and description[cursor] != 13:
            if cursor + 32 > len(description):
                raise DataError("Truncated DBF field descriptor")
            field = description[cursor:cursor + 32]
            fields.append((field[:11].split(b"\0")[0].decode("ascii"), chr(field[11]), field[16], field[17]))
            cursor += 32
        if cursor >= len(description) or sum(f[2] for f in fields) + 1 != record_length:
            raise DataError("Invalid DBF field layout")
        for index in range(count):
            raw = stream.read(record_length)
            if len(raw) != record_length:
                raise DataError("Truncated DBF record")
            values, cursor = {}, 1
            for name, kind, width, decimals in fields:
                value = raw[cursor:cursor + width].strip(b" \0").decode("utf-8")
                if kind in {"N", "F"} and value:
                    value = float(value) if decimals or kind == "F" else int(value)
                values[name] = value
                cursor += width
            yield index + 1, None if raw[0] == 42 else values


def lines(shp_path, dbf_path, bounds, types):
    size = Path(shp_path).stat().st_size
    with open(shp_path, "rb") as stream:
        header = stream.read(100)
        if len(header) != 100 or struct.unpack_from(">I", header, 0)[0] != 9994 or struct.unpack_from("<II", header, 28) != (1000, 13):
            raise DataError("Expected an ESRI PolyLineZ shapefile")
        if struct.unpack_from(">I", header, 24)[0] * 2 != size:
            raise DataError("Shapefile declared length differs from the source file")
        for index, properties in dbf(dbf_path):
            raw_header = stream.read(8)
            if len(raw_header) != 8:
                raise DataError("Shapefile and DBF record counts differ")
            record, words = struct.unpack(">II", raw_header)
            length = words * 2
            if record != index or length < 4 or stream.tell() + length > size:
                raise DataError("Invalid shapefile record bounds/order")
            if properties is None or properties.get("typ") not in types:
                stream.seek(length, 1)
                continue
            raw = stream.read(length)
            shape = struct.unpack_from("<I", raw)[0]
            if shape == 0:
                continue
            if shape != 13 or length < 60:
                raise DataError("Unsupported or truncated PolyLineZ record")
            extent = struct.unpack_from("<4d", raw, 4)
            if not all(math.isfinite(v) for v in extent):
                raise DataError("Nonfinite shapefile bounding box")
            if extent[0] > bounds[2] or extent[2] < bounds[0] or extent[1] > bounds[3] or extent[3] < bounds[1]:
                continue
            part_count, point_count = struct.unpack_from("<II", raw, 36)
            xy_start = 44 + 4 * part_count
            z_start = xy_start + 16 * point_count + 16
            if not part_count or not point_count or z_start + 8 * point_count > length:
                raise DataError("Invalid PolyLineZ arrays")
            starts = struct.unpack_from("<" + str(part_count) + "I", raw, 44)
            if starts[0] != 0 or list(starts) != sorted(set(starts)) or starts[-1] >= point_count:
                raise DataError("Invalid PolyLineZ part indices")
            parts = []
            for a, b in zip(starts, (*starts[1:], point_count)):
                if b - a < 2:
                    raise DataError("Polyline part has fewer than two points")
                points = []
                for i in range(a, b):
                    x, y = struct.unpack_from("<2d", raw, xy_start + i * 16)
                    z = struct.unpack_from("<d", raw, z_start + i * 8)[0]
                    if not math.isfinite(x) or not math.isfinite(y):
                        raise DataError("Nonfinite PolyLineZ coordinate")
                    points.append([x, y, z if math.isfinite(z) and z > -1e38 else None])
                parts.append(points)
            yield {"record_number": record, "properties": properties, "parts": parts}
        if stream.tell() != size:
            raise DataError("Shapefile and DBF record counts differ")


def import_transport(shp_path, route_path, output):
    from .build import read_json, sha256, write_json

    shp_path = Path(shp_path)
    pack = read_json(route_path)
    projection = Projection(pack["projection"]["origin_lat"], pack["projection"]["origin_lon"])
    if projection.metadata() != pack["projection"]:
        raise DataError("Rebuild the route with the current projected coordinate system")
    prj = shp_path.with_suffix(".prj")
    if not re.search(r'AUTHORITY\["EPSG",\s*3007\]', prj.read_text(encoding="utf-8")):
        raise DataError("Expected the city's documented EPSG:3007 source projection")
    source_files = [shp_path, shp_path.with_suffix(".dbf"), prj]
    sources = []
    for path in source_files:
        meta = read_json(path.with_suffix(path.suffix + ".source.json"))
        if sha256(path) != meta.get("sha256") or meta.get("crs") != "EPSG:3007" or meta.get("vertical_datum") != "RH2000":
            raise DataError("City transport source hash, CRS or vertical datum does not match provenance")
        sources.append({"filename": path.name, **meta})
    absolute = [projection.to_projected(p["x"], p["y"], "EPSG:3007") for p in pack["path"]]
    if not absolute:
        raise DataError("Select a route path before importing its transport context")
    bounds = [min(p[0] for p in absolute) - 200, min(p[1] for p in absolute) - 200,
              max(p[0] for p in absolute) + 200, max(p[1] for p in absolute) + 200]
    selected = {"Spårbunden trafik", "Spårkonstruktion under mark", "Perrong", "Brofäste"}
    features = []
    for feature in lines(shp_path, shp_path.with_suffix(".dbf"), bounds, selected):
        features.append({**feature, "id": "kommunikation/" + str(feature["record_number"]),
                         "parts": [[[ *projection.from_projected(x, y, "EPSG:3007"), z] for x, y, z in part]
                                   for part in feature["parts"]]})
    result = {"schema_version": 1, "kind": "city-transport-reference", "projection": pack["projection"],
              "source_crs": "EPSG:3007", "vertical_datum": "RH2000", "sources": sources,
              "features": features, "license": "CC0-1.0", "attribution": "Göteborgs Stad · Baskarta SHP v2",
              "interpretation": "Source 3D transport linework; verify feature type, track association and height meaning before using it as a rail profile."}
    write_json(output, result)
    return result
