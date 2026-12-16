"""Fetch selected GeoTIFF members from a city ZIP using validated HTTPS byte ranges.

Windows acquisition helper: uses PowerShell/.NET's normal HTTPS trust store. The
offline importer does not require PowerShell. ZIP entry CRCs are verified by zipfile.
"""

import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import struct
import subprocess
import tempfile
from zipfile import ZipFile


class CityArchive:
    def __init__(self, url):
        elevation = url.startswith("https://opengeodata.goteborg.se/downloads/hojdmodell/2022/") and url.endswith(".zip")
        basemap = url == "https://opengeodata.goteborg.se/downloads/baskarta/baskarta_shp_v2.zip"
        if not elevation and not basemap:
            raise ValueError("Select a public city elevation 2022 or Baskarta SHP v2 archive")
        self.product = "elevation" if elevation else "basemap"
        self.url = url
        self.etag = ""
        tail, metadata = self.range(tail=65557)
        self.etag, self.metadata = metadata["etag"], metadata
        if not self.etag or self.etag.startswith("W/"):
            raise ValueError("A stable strong archive ETag is required for partial downloads")
        offset = tail.rfind(b"PK\x05\x06")
        if offset < 0 or offset + 22 > len(tail):
            raise ValueError("ZIP end record not found")
        end = struct.unpack_from("<4s4H2IH", tail, offset)
        _, disk, directory_disk, disk_count, count, size, start, comment_length = end
        if disk or directory_disk or disk_count != count or count == 65535 or start == 0xffffffff:
            raise ValueError("Split/ZIP64 archives are not supported by this small acquisition tool")
        if offset + 22 + comment_length != len(tail) or size > 8 * 1024 * 1024:
            raise ValueError("Invalid or oversized ZIP directory")
        directory, _ = self.range(start=start, end=start + size - 1)
        self.entries = []
        cursor = 0
        for _ in range(count):
            if directory[cursor:cursor + 4] != b"PK\x01\x02":
                raise ValueError("Invalid ZIP directory entry")
            flags, compression = struct.unpack_from("<2H", directory, cursor + 8)
            crc, compressed, uncompressed = struct.unpack_from("<3I", directory, cursor + 16)
            name_length, extra_length, comment_length = struct.unpack_from("<3H", directory, cursor + 28)
            header_offset = struct.unpack_from("<I", directory, cursor + 42)[0]
            length = 46 + name_length + extra_length + comment_length
            record = directory[cursor:cursor + length]
            name = record[46:46 + name_length].decode("utf-8" if flags & 0x800 else "cp437")
            if len(record) != length or compressed == 0xffffffff or uncompressed == 0xffffffff or flags & 1:
                raise ValueError("Encrypted/ZIP64/truncated ZIP entry is not supported")
            self.entries.append({"name": name, "compressed_size": compressed, "size": uncompressed,
                                 "crc32": f"{crc:08x}", "offset": header_offset, "record": record})
            cursor += length
        if cursor != len(directory):
            raise ValueError("Unexpected trailing ZIP directory data")

    def range(self, start=None, end=None, tail=None):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary) / "range.bin"
            command = ["pwsh", "-NoProfile", "-File", str(Path(__file__).with_name("https_range.ps1")),
                       "-Uri", self.url, "-Out", str(output)]
            command += ["-Tail", str(tail)] if tail is not None else ["-Start", str(start), "-End", str(end)]
            if self.etag:
                command += ["-ExpectedETag", self.etag]
            result = subprocess.run(command, capture_output=True, text=True, timeout=90)
            if result.returncode:
                raise ValueError("HTTPS range acquisition failed: " + result.stderr.strip())
            metadata = json.loads(output.with_suffix(".bin.http.json").read_text(encoding="utf-8-sig"))
            return output.read_bytes(), metadata

    def fetch(self, name, output_directory):
        matching = [entry for entry in self.entries if entry["name"] == name]
        if len(matching) != 1:
            raise ValueError("Select one exact ZIP entry name from --list")
        entry = matching[0]
        filename = name.replace("\\", "/").split("/")[-1]
        allowed = (".tif", ".tiff") if self.product == "elevation" else (".shp", ".shx", ".dbf", ".prj", ".cpg")
        if not filename.lower().endswith(allowed) or not all(c.isalnum() or c in "_.-" for c in filename):
            raise ValueError("Only safely named files from the selected product can be acquired")
        if entry["size"] > 256 * 1024 * 1024 or entry["compressed_size"] > 128 * 1024 * 1024:
            raise ValueError("Selected tile is too large for this acquisition helper")
        output = Path(output_directory) / filename
        metadata_path = output.with_suffix(output.suffix + ".source.json")
        if output.exists() or metadata_path.exists():
            raise ValueError("Refusing to overwrite pinned raster input")
        local, _ = self.range(start=entry["offset"], end=entry["offset"] + 29)
        if local[:4] != b"PK\x03\x04":
            raise ValueError("Invalid local ZIP header")
        name_length, extra_length = struct.unpack_from("<2H", local, 26)
        size = 30 + name_length + extra_length + entry["compressed_size"]
        pieces = []
        for offset in range(0, size, 16 * 1024 * 1024):
            piece, _ = self.range(start=entry["offset"] + offset,
                                  end=entry["offset"] + min(size, offset + 16 * 1024 * 1024) - 1)
            pieces.append(piece)
        body = b"".join(pieces)
        # Reconstruct a one-entry ZIP so the standard library verifies decompression and CRC.
        directory_record = bytearray(entry["record"])
        struct.pack_into("<I", directory_record, 42, 0)
        end = struct.pack("<4s4H2IH", b"PK\x05\x06", 0, 0, 1, 1, len(directory_record), len(body), 0)
        with ZipFile(io.BytesIO(body + directory_record + end)) as archive:
            data = archive.read(name)
        if self.product == "elevation" and data[:4] not in {b"II*\x00", b"MM\x00*"}:
            raise ValueError("Selected entry is not a classic TIFF")
        metadata = {"url": self.url, "archive_entry": name, "archive_etag": self.etag,
                    "archive_last_modified": self.metadata["last_modified"],
                    "archive_size_bytes": self.metadata["total"], "entry_crc32": entry["crc32"],
                    "retrieved": datetime.now(timezone.utc).isoformat(),
                    "sha256": hashlib.sha256(data).hexdigest(), "license": "CC0-1.0",
                    "attribution": "Göteborgs Stad · Höjdmodell 2022",
                    "product_description": "https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022_en.pdf",
                    "crs": "EPSG:3007", "vertical_datum": "RH2000", "surface": "ground; not bridge rail decks"}
        if self.product == "basemap":
            metadata.update({"attribution": "Göteborgs Stad · Baskarta SHP v2",
                             "product_description": "https://catalog.goteborg.se/store/6/resource/6501",
                             "surface": "3D base-map feature; interpret the layer and attributes before use"})
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as stream:
            stream.write(data)
        metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        return metadata


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--list", action="store_true", help="List TIFF entry names without reading raster data")
    parser.add_argument("--entry", action="append", default=[])
    parser.add_argument("--out", default="data/private/elevation")
    args = parser.parse_args()
    try:
        archive = CityArchive(args.url)
        if args.list:
            print(json.dumps([{k: e[k] for k in ("name", "size", "compressed_size")} for e in archive.entries
                              if e["name"].lower().endswith((".tif", ".tiff", ".shp", ".dbf", ".prj"))], indent=2))
        for name in args.entry:
            print(json.dumps(archive.fetch(name, args.out), ensure_ascii=False, indent=2))
        if not args.list and not args.entry:
            parser.error("Use --list or one or more --entry values")
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        parser.exit(1, f"Height acquisition failed: {error}\n")
