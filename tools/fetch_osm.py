"""Download one small public OSM map extract, validating XML before keeping it.

This is a manual acquisition step, never part of the reproducible offline build.
"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET


def fetch(bbox, destination):
    west, south, east, north = bbox
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError("Invalid west,south,east,north bounding box")
    if (east - west) * (north - south) > 0.01:
        raise ValueError("Use a small corridor extract (at most 0.01 square degrees)")
    url = "https://api.openstreetmap.org/api/0.6/map?bbox=" + ",".join(map(str, bbox))
    return acquire(url, destination, {"bbox_west_south_east_north": bbox})


def fetch_relation(relation_id, destination):
    if not str(relation_id).isdigit() or int(relation_id) <= 0:
        raise ValueError("Relation ID must be a positive OSM integer")
    url = f"https://api.openstreetmap.org/api/0.6/relation/{relation_id}/full"
    return acquire(url, destination, {"relation_id": str(relation_id)})


def acquire(url, destination, selection):
    destination = Path(destination)
    metadata_path = destination.with_suffix(destination.suffix + ".source.json")
    if destination.exists() or metadata_path.exists():
        raise ValueError("Refusing to overwrite pinned source files; choose a new destination")
    request = urllib.request.Request(url, headers={
        "User-Agent": "trams-route-tools/0.1 (https://github.com/parbo/trams)",
        "Accept": "application/xml",
    })
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read(32 * 1024 * 1024 + 1)
    if len(data) > 32 * 1024 * 1024:
        raise ValueError("Extract exceeds 32 MiB; use a smaller area")
    root = ET.fromstring(data)
    if root.tag != "osm" or root.find("error") is not None or not root.findall("way"):
        raise ValueError("Response is not a usable OSM map snapshot")
    if selection.get("relation_id") and not any(r.get("id") == selection["relation_id"] for r in root.findall("relation")):
        raise ValueError("Response does not contain the requested OSM relation")
    metadata = {
        "url": url, **selection,
        "retrieved": datetime.now(timezone.utc).isoformat(),
        "sha256": hashlib.sha256(data).hexdigest(),
        "license": "ODbL-1.0", "license_url": "https://www.openstreetmap.org/copyright",
        "attribution": "© OpenStreetMap contributors",
        "redistribution_reviewed": False,
        "node_count": len(root.findall("node")), "way_count": len(root.findall("way")),
        "relation_count": len(root.findall("relation")),
    }
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("xb") as stream:
        stream.write(data)
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    return metadata


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument("--bbox", help="west,south,east,north in WGS84")
    selection.add_argument("--relation-id", help="Fetch one complete multipolygon relation and its members")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    try:
        if args.bbox:
            bounds = [float(value) for value in args.bbox.split(",")]
            if len(bounds) != 4:
                raise ValueError("bbox requires four numbers")
            metadata = fetch(bounds, args.out)
        else:
            metadata = fetch_relation(args.relation_id, args.out)
        print(json.dumps(metadata, ensure_ascii=False, indent=2))
    except (OSError, ValueError, ET.ParseError) as error:
        parser.exit(1, f"OSM download failed: {error}\n")
