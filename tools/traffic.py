"""Extract service-day times on consecutive shared platforms of the pinned Line 2 trips."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from route_tools.build import read_json, sha256, write_json
from route_tools.gtfs import Feed, seconds


def segments(rows, platforms):
    indices = {key:i for i,key in enumerate(platforms)}
    run = []
    for row in rows:
        index = indices.get(row['stop_id'])
        if run and index != run[-1]['index']+1:
            if len(run)>=3:
                yield run
            run = []
        if index is not None:
            run.append(dict(index=index,stop_id=row['stop_id'],arrival=seconds(row['arrival_time']),
                            departure=seconds(row['departure_time'])))
    if len(run)>=3:
        yield run


def extract(source):
    data = ROOT / 'data/line2'
    date = '2026-12-16'
    route = '9011014500200000'
    trips = Feed(source).candidates(date,route_id=route)
    result = dict(service_date=date,route_id=route,source_sha256=sha256(source),
                  attribution='Samtrafiken / Västtrafik · GTFS Regional',license='CC0-1.0')
    for direction in ('outbound','inbound'):
        config = read_json(data/(direction+'-full.json'))
        reference = next(t for t in trips if t['trip_id']==config['trip_id'])
        platforms = [s['stop_id'] for s in reference['stops']]
        runs = []
        for trip in trips:
            if trip['direction_id']!=config['direction_id']:
                continue
            for stops in segments(trip['stops'], platforms):
                if stops[-1]['arrival']>=seconds('05:56:00') and stops[0]['departure']<=seconds('07:20:00'):
                    runs.append(dict(trip_id=trip['trip_id'],stops=stops))
        result[direction] = runs
        print(direction,len(runs))
    write_json(data/'traffic-20261216.json',result)


if __name__=='__main__':
    extract(ROOT/'vt.zip')
