"""One shared track path for rendering, map, bogies and distance-based simulation."""

import bisect

from .gtfs import DataError


def resample(source, anchors, max_step_m=10):
    if len(source) < 2 or max_step_m <= 0:
        raise DataError("A source path and positive sampling interval are required")
    distances = [p["distance_m"] for p in source]
    if any(b <= a for a, b in zip(distances, distances[1:])):
        raise DataError("Source path distances must strictly increase")
    targets = set(distances)
    targets.update(a["distance_m"] for a in anchors if distances[0] <= a["distance_m"] <= distances[-1])
    targets.update(i * max_step_m for i in range(1, int(distances[-1] / max_step_m) + 1))
    exact = {p["distance_m"]: p for p in source}
    heights = [a["distance_m"] for a in anchors]
    result = []
    for distance in sorted(targets):
        index = max(0, min(len(source) - 2, bisect.bisect_right(distances, distance) - 1))
        a, b = source[index:index + 2]
        t = (distance - a["distance_m"]) / (b["distance_m"] - a["distance_m"])
        point = dict(exact[distance]) if distance in exact else {
            "id": f"sample:{distance:.9f}", "x": a["x"] + t * (b["x"] - a["x"]),
            "y": a["y"] + t * (b["y"] - a["y"]), "distance_m": distance,
            "connected_from_previous": b["connected_from_previous"], "z": None,
        }
        point["source_edge"] = [a["id"], b["id"]]
        point["source_fraction"] = t
        point["source_vertex"] = distance in exact
        if len(anchors) >= 2 and heights[0] <= distance <= heights[-1]:
            j = max(0, min(len(anchors) - 2, bisect.bisect_right(heights, distance) - 1))
            low, high = anchors[j:j + 2]
            point["z"] = low["z_m"] + (high["z_m"] - low["z_m"]) * (distance - low["distance_m"]) / (high["distance_m"] - low["distance_m"])
        result.append(point)
    for a, b in zip(result, result[1:]):
        a["grade"] = None if a["z"] is None or b["z"] is None else (b["z"] - a["z"]) / (b["distance_m"] - a["distance_m"])
    result[-1]["grade"] = result[-2]["grade"]
    return result
