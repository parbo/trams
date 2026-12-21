"""Pin RH2000 centimetres near the southern terminal and Änggården."""
import hashlib
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from route_tools.projection import Projection
from route_tools.terrain import Raster


def extract():
    p=Projection(57.672363,11.927974)
    sources={}
    tiles={}
    areas=[]
    for x0,y0 in [(0,0),(1100,950),(1627,1576)]:
        rows=[]
        for y in range(y0-288,y0+289,4):
            row=[]
            for x in range(x0-288,x0+289,4):
                e,n=p.to_projected(x,y,'EPSG:3007')
                name=f'{int(n//1000)}_{int(e//1000)}.tif'
                if name not in tiles:
                    path=ROOT/'data/private/elevation'/name
                    tile=tiles[name]=Raster(path)
                    source=json.loads(path.with_suffix('.tif.source.json').read_bytes())
                    if hashlib.sha256(tile.data).hexdigest()!=source['sha256']:
                        raise ValueError(name)
                    sources[name]={k:source[k] for k in ('url','archive_entry','sha256','license')}
                row.append(round(100*tiles[name].sample(e,n)))
            rows.append(row)
        areas.append(dict(east=p.origin_easting+x0,north=p.origin_northing+y0,cm=rows))
    (ROOT/'data/line2/southern-ground.json').write_text(json.dumps(dict(
        sources=sources,step=4,areas=areas),separators=(',',':'))+'\n',encoding='utf8',newline='\n')


if __name__=='__main__':
    extract()
