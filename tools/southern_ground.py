"""Pin RH2000 ground for the full corridor, with finer southern hill grids."""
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
    def cm(x,y):
        e,n=p.to_projected(x,y,'EPSG:3007')
        name=f'{int(n//1000)}_{int(e//1000)}.tif'
        if name not in tiles:
            path=ROOT/'data/private/elevation'/name
            tile=tiles[name]=Raster(path)
            source=json.loads(path.with_suffix('.tif.source.json').read_bytes())
            if (hashlib.sha256(tile.data).hexdigest()!=source['sha256']
                    or source['vertical_datum']!='RH2000' or source['crs']!='EPSG:3007'):
                raise ValueError(name)
            sources[name]={k:source[k] for k in ('url','archive_entry','sha256','license')}
        value=tiles[name].sample(e,n)
        if value is None:
            raise ValueError((name,x,y))
        return round(100*value)

    route=json.loads((ROOT/'web/public/routes/outbound-full/route.json').read_bytes())
    # 128 m blocks around both the line and the entire Slottsskogen hillside.
    blocks={(i,j) for i in range(-4,14) for j in range(3,19)}
    for q in route['path'][::4]:
        i,j=round(q['x']/128),round(q['y']/128)
        blocks.update((i+a,j+b) for a in range(-4,5) for b in range(-4,5) if a*a+b*b<=22)
    corridor=[[i,j,[cm(i*128+x,j*128+y) for y in range(0,129,16) for x in range(0,129,16)]]
              for i,j in sorted(blocks)]
    for x0,y0 in [(0,0),(1100,950),(1627,1576)]:
        rows=[]
        for y in range(y0-288,y0+289,4):
            row=[]
            for x in range(x0-288,x0+289,4):
                row.append(cm(x,y))
            rows.append(row)
        areas.append(dict(east=p.origin_easting+x0,north=p.origin_northing+y0,cm=rows))
    (ROOT/'data/line2/southern-ground.json').write_text(json.dumps(dict(
        sources=sources,step=4,areas=areas,east=p.origin_easting,north=p.origin_northing,
        corridor=corridor),separators=(',',':'))+'\n',encoding='utf8',newline='\n')


if __name__=='__main__':
    extract()
