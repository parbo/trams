"""Extract service-day times on consecutive shared platforms of the pinned Line 2 trips."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from route_tools.build import read_json, sha256, write_json
from route_tools.gtfs import Feed, seconds
from route_tools.osm import read, tags


def lilla_bommen(trip, direction, stops):
    """Only extend services that actually call at the adjacent platform."""
    inbound = direction == 'inbound'
    end = stops[-1 if inbound else 0]
    if end['index'] != (12 if inbound else 14):
        return {}
    rows = trip['stops']
    at = next(i for i, row in enumerate(rows) if row['stop_id'] == end['stop_id'])
    adjacent = at + (1 if inbound else -1)
    if not 0 <= adjacent < len(rows):
        return {}
    row = rows[adjacent]
    if row['stop_id'] != ('9022014004380001' if inbound else '9022014004380002'):
        return {}
    return dict(lilla_bommen=dict(stop_id=row['stop_id'], arrival=seconds(row['arrival_time']),
                                 departure=seconds(row['departure_time'])))


def segments(rows, platforms, allowed=None):
    indices = {key:i for i,key in enumerate(platforms)}
    run = []
    for row in rows:
        index = indices.get(row['stop_id'])
        if run and (index != run[-1]['index']+1 or (allowed is not None and index not in allowed)):
            if len(run)>=2:
                yield run
            run = []
        if index is not None:
            run.append(dict(index=index,stop_id=row['stop_id'],arrival=seconds(row['arrival_time']),
                            departure=seconds(row['departure_time'])))
    if len(run)>=2:
        yield run


def extract(source):
    data = ROOT / 'data/line2'
    date = '2026-12-16'
    route = '9011014500200000'
    feed=Feed(source)
    services=feed.services(date)
    lines={r['route_id']:r['route_short_name'] for r in feed.rows('routes')
           if r['agency_id']=='141010000000001418' and r['route_short_name'] in {'1','2','5','6','7','12','13'}
           and r['route_type'] in {'0','900','901'}}
    trips={t['trip_id']:{**t,'stops':[]} for t in feed.rows('trips')
           if t['route_id'] in lines and t['service_id'] in services}
    for row in feed.rows('stop_times'):
        if row['trip_id'] in trips:
            trips[row['trip_id']]['stops'].append(row)
    for t in trips.values():
        t['stops'].sort(key=lambda s:int(s['stop_sequence']))
    osm=read(data/'snapshots/line2-20261217.osm.gz')
    result = dict(service_date=date,route_id=route,source_sha256=sha256(source),
                  attribution='Samtrafiken / Västtrafik · GTFS Regional',license='CC0-1.0')
    for direction in ('outbound','inbound'):
        config = read_json(data/(direction+'-full.json'))
        reference = trips[config['trip_id']]
        platforms = [s['stop_id'] for s in reference['stops']]
        pack=read_json(ROOT/'build/game'/(direction+'-full')/'route.json')
        edges={(e['from'],e['to']):e['way_id'] for e in pack['graph']['edges']}
        path=config['path_nodes']
        indices=[path.index(config['platforms'][key]['osm_stop_node']) for key in platforms]
        legs=[]
        for a,b in zip(indices,indices[1:]):
            legs.append(list(dict.fromkeys(edges[path[i],path[i+1]] for i in range(a,b))))
        runs = []
        for rel in osm.findall('relation'):
            props=tags(rel)
            line=props.get('ref')
            if props.get('route')!='tram' or line not in lines.values():
                continue
            if line=='2' and rel.get('id')!=('53646' if direction=='outbound' else '2413519'):
                continue
            ways=[m.get('ref') for m in rel.findall('member') if m.get('type')=='way' and not m.get('role')]
            allowed={i for i,leg in enumerate(legs,1) if any(ways[k:k+len(leg)]==leg for k in range(len(ways)))}
            if not allowed:
                continue
            for trip in trips.values():
                if lines[trip['route_id']]!=line:
                    continue
                for stops in segments(trip['stops'], platforms, allowed):
                    if stops[-1]['arrival']>=seconds('05:56:00') and stops[0]['departure']<=seconds('07:20:00'):
                        head=next(s for s in trip['stops'] if s['stop_id']==stops[0]['stop_id'])
                        runs.append(dict(trip_id=trip['trip_id'],line=line,relation=rel.get('id'),
                                         colour=props.get('colour','#f7d433'),
                                         destination=head.get('stop_headsign') or trip.get('trip_headsign') or props['to'],
                                         stops=stops, **(lilla_bommen(trip,direction,stops) if line=='5' else {})))
        result[direction] = runs
        print(direction,len(runs))
    write_json(data/'traffic-20261216.json',result)


if __name__=='__main__':
    extract(ROOT/'vt.zip')
