"""Pin public geometry only. Original OSM downloads stay in data/private."""
import gzip
import json
from hashlib import sha256
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
FIELDS={'building','building:part','building:levels','height','highway','area',
        'lanes','width','bridge','tunnel','indoor','type','layer','covered'}


def pin():
    sources=[]
    nodes,ways,relations={},{},{}
    for district in ('axel','botaniska','linne'):
        path=ROOT/f'data/private/{district}-20261220.osm'
        meta=json.loads(path.with_suffix('.osm.source.json').read_bytes())
        raw=path.read_bytes()
        if sha256(raw).hexdigest()!=meta['sha256']:
            raise ValueError(f'Changed source {district}')
        sources.append({k:meta[k] for k in ('url','retrieved','sha256')})
        root=ET.fromstring(raw)
        for tag,items in [('node',nodes),('way',ways),('relation',relations)]:
            for element in root.findall(tag):
                items[element.get('id')]=element

    def relevant(e):
        tags={t.get('k'):t.get('v') for t in e.findall('tag')}
        return any(k in tags for k in ('building','building:part','highway'))

    selected=[r for r in relations.values() if relevant(r) and
              r.find("tag[@k='type'][@v='multipolygon']") is not None and
              all(m.get('ref') in ways for m in r.findall("member[@type='way']"))]
    members={m.get('ref') for r in selected for m in r.findall("member[@type='way']")}
    edges=[w for key,w in ways.items() if key in members or relevant(w)]
    used={n.get('ref') for w in edges for n in w.findall('nd')}
    output=ET.Element('osm',version='0.6')
    for key in sorted(used,key=int):
        ET.SubElement(output,'node',{k:nodes[key].attrib[k] for k in ('id','lat','lon')})
    for src in edges+selected:
        dest=ET.SubElement(output,src.tag,id=src.get('id'))
        for e in src:
            if e.tag=='nd' or (e.tag=='member' and e.get('type')=='way') or (
                    e.tag=='tag' and e.get('k') in FIELDS):
                dest.append(e)
    target=ROOT/'data/line2/snapshots/south-20261220.osm.gz'
    data=gzip.compress(ET.tostring(output,encoding='utf-8'),mtime=0)
    target.write_bytes(data)
    record=dict(attribution='© OpenStreetMap contributors',license='ODbL-1.0',
                license_url='https://www.openstreetmap.org/copyright',sources=sources,
                sha256=sha256(data).hexdigest(),nodes=len(used),ways=len(edges),relations=len(selected))
    target.with_suffix('.gz.source.json').write_text(json.dumps(record,indent=2)+'\n',encoding='utf8',newline='\n')


if __name__=='__main__':
    pin()
