"""Extract only tree locations within mapped park boundaries."""
import json
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import hashlib
from route_tools.osm import read,tags
from route_tools.projection import Projection
p=Projection(57.672363,11.927974)

def inside(x,y,ring):
    return sum((b>y)!=(d>y) and x<a+(c-a)*(y-b)/(d-b)
               for (a,b),(c,d) in zip(ring,ring[1:]))%2

result={}
for name,rid,files in [('kungs',2108732,['data/line2/snapshots/line2-20261217.osm.gz']),('slott',15023830,['data/private/slott-'+part+'-20261221.osm' for part in ('east','west')])]:
    sources=[]
    ways={}
    nodes={}
    for file in files:
        path=ROOT/file
        meta=json.loads(Path(str(path)+'.source.json').read_bytes())
        if hashlib.sha256(path.read_bytes()).hexdigest()!=meta['sha256']:
            raise ValueError(file)
        sources.append({k:meta[k] for k in ('url','sha256','license') if k in meta})
        o=read(path)
        nodes.update({n.get('id'):n for n in o.findall('node')})
        ways.update({w.get('id'):w for w in o.findall('way')})
        members=o.find(f"relation[@id='{rid}']").findall('member')
    def coords(ref):
        n=nodes[ref]
        return p.xy(n.get('lat'),n.get('lon'))
    rings=[]
    for m in members:
        pts=[coords(n.get('ref')) for n in ways[m.get('ref')].findall('nd')]
        rings.append(pts)

    if name=='slott':
        assert rings[0][-1]==rings[1][0]
        rings=[rings[0]+rings[1][1:],rings[2]]
    assert all(r[0]==r[-1] for r in rings)
    trees=[]
    for ref,n in nodes.items():
        if tags(n).get('natural')!='tree':
            continue
        x,y=coords(ref)
        if sum(inside(x,y,r) for r in rings)%2:
            trees.append([int(ref),float(n.get('lat')),float(n.get('lon'))])
    result[name]=dict(relation=rid,sources=sources,trees=sorted(trees))
    print(name,len(trees))
(ROOT/'data/line2/park-trees.json').write_text(json.dumps(result,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
