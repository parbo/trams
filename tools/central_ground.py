"""Extract a shared CC0 height grid from the five pinned city rasters."""
import hashlib
import json
from pathlib import Path
import statistics
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from route_tools.projection import Projection
from route_tools.terrain import Raster


def extract():
    data = ROOT / 'data/line2'
    profile = json.loads((data / 'outbound.ground.json').read_bytes())
    origin = profile['projection']
    grid = Projection(origin['origin_lat'], origin['origin_lon'])
    sources = {}
    for source in profile['sources']:
        tile = Raster(ROOT / 'data/private/elevation' / source['filename'])
        if hashlib.sha256(tile.data).hexdigest() != source['sha256']:
            raise ValueError('Unexpected elevation tile ' + tile.path.name)
        sources[tile.path.name] = tile
    step = 8
    west, south = -640, -192
    rows = []
    for y in range(south, 2241, step):
        row = []
        for x in range(west, 961, step):
            e, n = grid.to_projected(x, y, 'EPSG:3007')
            tile = sources.get(f'{int(n//1000)}_{int(e//1000)}.tif')
            heights = []
            if tile:
                for dx,dy in [(0,0),(-2,-2),(-2,2),(2,-2),(2,2)]:
                    z = tile.sample(e+dx,n+dy)
                    if z is not None:
                        heights.append(z)
            row.append(round(100*statistics.median(heights)) if heights else None)
        rows.append(row)
    record = dict(source='outbound.ground.json', datum='RH2000', spacing_m=step,
                  easting=grid.origin_easting+west, northing=grid.origin_northing+south,
                  centimetres=rows)
    (data / 'central-ground.json').write_text(json.dumps(record,separators=(',',':'))+'\n',
                                               encoding='utf8',newline='\n')


if __name__ == '__main__':
    extract()
