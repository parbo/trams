"""Build the real-data browser game: python tools/game.py [prepare|build|dev]."""
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.bootstrap_web import npm, wasm_bindgen
from route_tools.build import build
from route_tools.osm import read

def run(command, cwd=ROOT):
    subprocess.run([str(x) for x in command], cwd=cwd, check=True)

def district_scenery(data, out, pack):
    """Combine scenery only, leaving the reviewed track graph unchanged."""
    from route_tools.build import sha256
    from route_tools.projection import Projection
    from route_tools.scenery import extract, export
    p=pack['projection']
    grid=Projection(p['origin_lat'],p['origin_lon'])
    index=pack['scenery']
    features={f['id']:f for tile in index['chunks']
              for f in json.loads((out/tile['url']).read_bytes())['features']}
    context=dict(bounds=index['bounds'],issues=list(index['issues']))
    digests=[index['source_sha256']]
    trees=[]
    for node_id,lat,lon in json.loads((data/'vasa-trees.json').read_bytes())['trees']:
        x,y=grid.xy(lat,lon)
        trees.append([round(x,2),round(y,2),node_id%997])
    # Sample the path at roughly 25 m intervals to avoid loading whole districts.
    samples=[]
    for q in pack['path']:
        if not samples or q['distance_m']-samples[-1]['distance_m']>=25:
            samples.append(q)
    for region in ('south','hisingen'):
        source=data/f'snapshots/{region}-20261220.osm.gz'
        digest=sha256(source)
        if digest!=json.loads(source.with_suffix('.gz.source.json').read_bytes())['sha256']:
            raise ValueError(f'{region} scenery snapshot has changed')
        digests.append(digest)
        if region=='south':
            for node in read(source).findall("node[tag]"):
                if node.find("tag[@k='natural'][@v='tree']") is None:
                    continue
                x,y=grid.xy(node.get('lat'),node.get('lon'))
                u=x+p['origin_easting']-316796.964132
                v=y+p['origin_northing']-6396385.980401
                if min(math.hypot(u,v),math.hypot(u-1100,v-950))<245:
                    trees.append([round(x,2),round(y,2),int(node.get('id'))%997])
        district=extract(source,grid,index['bounds'])
        context['issues'].extend(district['issues'])
        for f in district['features']:
            x,y,a,b=f['bounds']
            if f['kind'] not in ('building','street') or max(a-x,b-y)>600:
                continue
            if any(x-210<=q['x']<=a+210 and y-210<=q['y']<=b+210 for q in samples):
                features.setdefault(f['id'],f)
    context['features']=list(features.values())
    combined=out/'combined'
    from hashlib import sha256 as hash_bytes
    key=hash_bytes(''.join(digests).encode()).hexdigest()
    export(context,combined/'scenery',grid,key)
    return combined,trees


def hidden_buildings(out):
    """Keep the enclosing shell when OSM also maps its internal sections.

    Compare edges in consistent winding so adjacent buildings sharing a
    party wall stay separate. Resolve across tile boundaries before streaming.
    """
    index = json.loads((out/'scenery/index.json').read_bytes())
    buildings = {f['id']: f for chunk in index['chunks']
                 for f in json.loads((out/chunk['url']).read_bytes())['features']
                 if f['kind'] == 'building'}
    shells, walls, hidden = [], set(), []
    def part(f):
        return f['tags'].get('building:part','no') != 'no'
    def priority(f):
        x,y,a,b = f['bounds']
        return part(f), -(a-x)*(b-y), f['id']
    for f in sorted(buildings.values(), key=priority):
        x,y,a,b = f['bounds']
        ring = f['coordinates'][0]
        if sum(u*j-v*i for (u,v),(i,j) in zip(ring,ring[1:])) < 0:
            ring = ring[::-1]
        edges = {(tuple(p),tuple(q)) for p,q in zip(ring,ring[1:]) if p != q}
        enclosed = any(left<=x and bottom<=y and right>=a and top>=b
                       for left,bottom,right,top in shells)
        shared = not walls.isdisjoint(edges)
        if (part(f) and (enclosed or shared)) or (shared and enclosed):
            hidden.append(f['id'])
            continue
        walls.update(edges)
        if not part(f):
            shells.append(f['bounds'])
    return sorted(hidden)


def pack_scenery(out, dest):
    # Store every footprint once. Expand each tile's loading bounds to include
    # every feature assigned to it, including water crossing tile boundaries.
    index = json.loads((out/'scenery/index.json').read_text(encoding='utf-8'))
    seen, chunks = set(), []
    (dest/'scenery').mkdir(exist_ok=True)
    for tile in index['chunks']:
        features = []
        bounds = tile['bounds'].copy()
        for feature in json.loads((out/tile['url']).read_text(encoding='utf-8'))['features']:
            if feature['id'] in seen:
                continue
            seen.add(feature['id'])
            for i, value in enumerate(feature['bounds']):
                bounds[i] = (min if i<2 else max)(bounds[i],value)
            features.append(feature)
        if features:
            chunks.append(dict(id=tile['id'],url=tile['url'],bounds=bounds))
            (dest/tile['url']).write_text(json.dumps({'features':features},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    if len(seen)!=index['feature_count']:
        raise ValueError('Scenery feature count changed during packing')
    (dest/'scenery/index.json').write_text(json.dumps(dict(chunks=chunks,attribution=index['attribution'],license=index['license'])),encoding='utf-8')


def line_five_branch(osm, graph, current, inbound):
    """Follow directed OSM relation members between the fork and Lilla Bommen."""
    relation, fork, stop = (('2184933','6139041988','1517531575') if inbound else
                            ('2181885','6139041994','283253430'))
    first, last = (fork, stop) if inbound else (stop, fork)
    ways = {w['id']:w['nodes'] for w in graph['ways']}
    edges = {(e['way_id'],e['from'],e['to']) for e in graph['edges']}
    nodes = []
    for member in osm.find(f"relation[@id='{relation}']").findall('member'):
        if member.get('type')!='way' or member.get('role'):
            continue
        key = member.get('ref')
        way = ways.get(key, [])
        if not nodes:
            if first not in way or first==way[-1]:
                continue
            way = way[way.index(first):]
            nodes.append(first)
        if not way or way[0]!=nodes[-1]:
            raise ValueError('Gap on Line 5 branch')
        for a,b in zip(way,way[1:]):
            if (key,a,b) not in edges:
                raise ValueError('Invalid Line 5 travel direction')
            nodes.append(b)
            if b==last:
                break
        if nodes[-1]==last:
            break
    if not nodes or nodes[-1]!=last or graph['nodes'][stop]['tags']['name']!='Lilla Bommen':
        raise ValueError('Missing Line 5 branch')
    anchor = next(p for p in current['path'] if p['id']==fork)
    origin = graph['nodes'][fork]
    points = []
    distance = 0
    for key in nodes:
        p = graph['nodes'][key]
        x,y = p['x']-origin['x']+anchor['x'], p['y']-origin['y']+anchor['y']
        if points:
            distance += math.hypot(x-points[-1][1],y+points[-1][3])
        points.append([distance,x,0,-y])
    # Interpolate from the bridge deck to an approximate street elevation.
    for p in points:
        fraction = p[0]/distance if inbound else 1-p[0]/distance
        p[2] = anchor['z']+(2.2-anchor['z'])*fraction
        p[0] += anchor['distance_m']-(0 if inbound else distance)
    return dict(path=points, junction=anchor['distance_m'], exit=inbound, relation=relation)


def services(trips, route, offset=0, exclude=None, branch=None):
    runs = []
    for trip in trips:
        if trip['trip_id']==exclude:
            continue
        stops = []
        for row in trip['stops']:
            marker = route['stops'][row['index']]
            if marker['stop_id']!=row['stop_id']:
                raise ValueError('Traffic platform mismatch')
            stops.append([row['arrival'], row['departure'], marker['distance_m']-offset])
        run = dict(id=trip['trip_id'], stops=stops, line=trip['line'],
                   destination=trip['destination'], colour=trip['colour'])
        if branch and 'lilla_bommen' in trip:
            if trip['relation']!=branch['relation']:
                raise ValueError('Line 5 branch relation mismatch')
            row = trip['lilla_bommen']
            point = branch['path'][-1 if branch['exit'] else 0]
            stops.insert(len(stops) if branch['exit'] else 0,[row['arrival'],row['departure'],point[0]])
            run['branch'] = True
        runs.append(run)
    return runs


def traffic(data):
    from tools.model_roads import bridge_traffic
    root = ROOT/'web/public/routes'
    model = json.loads((root/'outbound/route.json').read_text(encoding='utf-8'))
    lanes = list(bridge_traffic(model,data/'snapshots/line2-20261217.osm.gz'))
    osm = read(data/'snapshots/line2-20261217.osm.gz')
    graph = json.loads((ROOT/'build/game/inbound-full/route.json').read_text(encoding='utf-8'))['graph']
    schedule = json.loads((data/'traffic-20261216.json').read_text(encoding='utf-8'))
    for direction in ('outbound','inbound','outbound-full','inbound-full'):
        opposite = 'inbound' if direction.startswith('outbound') else 'outbound'
        current = json.loads((root/direction/'route.json').read_text(encoding='utf-8'))
        reverse = json.loads((root/(opposite+'-full')/'route.json').read_text(encoding='utf-8'))
        if current['service_date']!=schedule['service_date'] or current['trip']['route_id']!=schedule['route_id']:
            raise ValueError('Traffic timetable does not match the player trip')
        dx = reverse['projection']['origin_easting']-current['projection']['origin_easting']
        dy = reverse['projection']['origin_northing']-current['projection']['origin_northing']
        path = [[p['distance_m'],p['x']+dx,p['z'],-p['y']-dy] for p in reverse['path']]
        name = direction.removesuffix('-full')
        full = json.loads((root/(name+'-full')/'route.json').read_text(encoding='utf-8'))
        start = current['stops'][0]
        offset = next(s['distance_m'] for s in full['stops'] if s['stop_id']==start['stop_id'])-start['distance_m']
        branch = line_five_branch(osm,graph,current,name=='inbound')
        shared = services(schedule[name],full,offset,current['trip']['trip_id'],branch)
        shared = [r for r in shared if r['stops'][-1][2]>0 and r['stops'][0][2]<current['length_m']]
        east = model['projection']['origin_easting']-current['projection']['origin_easting']
        north = model['projection']['origin_northing']-current['projection']['origin_northing']
        roads = [[[round(x+east,3),round(y,3),round(z-north,3)] for x,y,z in lane] for lane in lanes]
        payload = dict(path=path, runs=services(schedule[opposite],reverse), branch=branch, bridgeRoads=roads,
                       shared=shared, destination=reverse['trip']['trip_headsign'])
        (root/direction/'traffic.json').write_text(json.dumps(payload,separators=(',',':')),encoding='utf-8')


def model_asset(name, filename, dependencies=()):
    model = ROOT/'web/public/models'/filename
    script = ROOT/'tools'/f'model_{name}.py'
    inputs = [script, ROOT/'tools/model_parts.py', *dependencies]
    if not model.exists() or model.stat().st_mtime < max(path.stat().st_mtime for path in inputs):
        if shutil.which('blender'):
            run(['blender','--background','--factory-startup','--python-exit-code','1','--python',script])
        else:
            print(f'Blender unavailable. Using the existing model or a simplified {name}.')


def central_terrain(data, out, dest, bridge_snapshot=None):
    """Keep the original CC0 observations separate from the OSM shoreline cut."""
    grid = json.loads((data/'central-ground.json').read_bytes())
    route = json.loads((dest/'route.json').read_bytes())
    if bridge_snapshot is not None:
        from tools.model_roads import grade_approaches
        grade_approaches(grid,route,bridge_snapshot)
    index = json.loads((out/'scenery/index.json').read_bytes())
    water = {f['id']: f['coordinates'] for chunk in index['chunks']
             for f in json.loads((out/chunk['url']).read_bytes())['features']
             if f['kind']=='water' and f['geometry']=='PolygonRings'}
    rows = grid['centimetres']
    step = grid['spacing_m']
    west = grid['easting'] - route['projection']['origin_easting']
    south = grid['northing'] - route['projection']['origin_northing']
    grid['water'] = [[[[round(x-west,3),round(y-south,3)] for x,y in ring]
                       for ring in rings] for rings in water.values()]
    wet = set()
    for rings in water.values():
        # Even-odd scanlines retain islands inside multipolygons. Cut all
        # four corners of cells touched by a bank, including narrow canals.
        crossings = [[] for _ in rows]
        for ring in rings:
            for (x,y),(a,b) in zip(ring,ring[1:]):
                u,v = (x-west)/step,(y-south)/step
                du,dv = (a-x)/step,(b-y)/step
                count = max(1,math.ceil(max(abs(du),abs(dv))*2))
                for k in range(count):
                    i,j = math.floor(u+du*k/count),math.floor(v+dv*k/count)
                    if -1<=i<len(rows[0]) and -1<=j<len(rows):
                        wet.update(((i,j),(i+1,j),(i,j+1),(i+1,j+1)))
                for j in range(max(0,math.ceil(min(v,v+dv))),min(len(rows),math.ceil(max(v,v+dv)))):
                    crossings[j].append(u+du*(j-v)/dv)
        for j,hits in enumerate(crossings):
            hits.sort()
            for left,right in zip(hits[::2],hits[1::2],strict=True):
                wet.update((i,j) for i in range(max(0,math.ceil(left)),min(len(rows[0]),math.ceil(right))))
    for i,j in wet:
        if 0<=j<len(rows) and 0<=i<len(rows[0]):
            rows[j][i]=-35
    (dest.parent/'terrain.json').write_text(json.dumps(grid,separators=(',',':')),encoding='utf8')


def prepare():
    from route_tools.projection import Projection
    model_asset('tram','line2.glb',[ROOT/'tools/model_cab.py'])
    data = ROOT / 'data/line2'
    parks=json.loads((data/'park-trees.json').read_bytes())
    for direction in ('outbound', 'inbound', 'outbound-full', 'inbound-full'):
        full = direction.endswith('-full')
        osm = 'line2-20261217.osm.gz' if full else 'corridor-20261216-v2.osm.gz'
        out = ROOT / 'build/game' / direction
        pack = build(data / (direction+'.json'), data/'snapshots/selected-trips-20261216.gtfs.zip', data/'snapshots'/osm, out)
        if not pack['ready_for_scene']:
            raise ValueError('Route review has unresolved blockers: '+direction)
        dest = ROOT / 'web/public/routes' / direction
        dest.mkdir(parents=True, exist_ok=True)
        runtime = {k:pack[k] for k in ('id','title','trip','service_date','length_m','stops','path','approximations')}
        nodes = {p['id']:p for p in pack['source_path']}
        if full:
            out,runtime['trees']=district_scenery(data,out,pack)

            # Keep the terminal loop and both boarding faces on the same datum.
            origin=pack['projection']
            previous=None
            for point in runtime['path']:
                radius=math.hypot(point['x']+origin['origin_easting']-316796.964132,
                                  point['y']+origin['origin_northing']-6396385.980401)
                if radius<82:
                    blend=max(0,(radius-51)/31)
                    point['z']=35.96+(point['z']-35.96)*blend
                if radius<96 and previous and point['distance_m']>previous['distance_m']:
                    point['grade']=(point['z']-previous['z'])/(point['distance_m']-previous['distance_m'])
                previous=point
            short = json.loads((dest.parent/direction.removesuffix('-full')/'route.json').read_text(encoding='utf-8'))
            source = short['projection']
            dx = source['origin_easting']-pack['projection']['origin_easting']
            dy = source['origin_northing']-pack['projection']['origin_northing']
            runtime['ground_reference'] = {'samples':[dict(x=s['x']+dx,y=s['y']+dy,ground_z_m=s['ground_z_m']) for s in short['ground_reference']['samples']]}
        else:
            runtime['ground_reference'] = {'samples':[
            {**sample,'x':nodes[sample['node_id']]['x'],'y':nodes[sample['node_id']]['y']}
            for sample in pack['ground_reference']['samples']]}
        runtime['projection']=pack['projection']
        grid=Projection(pack['projection']['origin_lat'],pack['projection']['origin_lon'])
        planted={(x,y) for x,y,_ in runtime.get('trees',[])}
        runtime['parks']=[]
        for park in (('kungs','slott') if full else ('kungs',)):
            for ref,lat,lon in parks[park]['trees']:
                x,y=(round(v,2) for v in grid.xy(lat,lon))
                if (x,y) not in planted:
                    runtime['parks'].append([x,y,ref%997])
        runtime['hidden_buildings']=hidden_buildings(out)
        (dest/'route.json').write_text(json.dumps(runtime, ensure_ascii=False, separators=(',',':')),encoding='utf-8',newline='\n')
        if direction=='outbound':
            central_terrain(data,out,dest,data/'snapshots/line2-20261217.osm.gz')
        if full:
            pack_scenery(out,dest)
        else:
            shutil.copytree(out/'scenery', dest/'scenery', dirs_exist_ok=True)
    sources = [data/'snapshots/line2-20261217.osm.gz',data/'outbound.json',
               data/'outbound.route-review.json',ROOT/'route_tools/projection.py']
    model_asset('bridge','hisingsbron.glb',sources+[ROOT/'tools/model_lipstick.py',ROOT/'tools/model_roads.py',
                                                  ROOT/'tools/model_platinan.py'])
    model_asset('park','brunnsparken.glb',sources+[ROOT/'tools/model_eggers.py',ROOT/'tools/model_svea.py',ROOT/'tools/model_stations.py'])
    traffic(data)
    for name in ('NOTICE.md',):
        source = data / name
        if not source.exists(): source = ROOT / name
        if source.exists(): shutil.copy2(source, ROOT/'web/public/routes'/name)
    # Ship the editable source database and all adopted associations with map products.
    sources = ROOT/'web/public/routes/sources'
    sources.mkdir(exist_ok=True)
    for source in data.iterdir():
        if source.is_file() and source.suffix in ('.json','.gz','.md'):
            shutil.copy2(source,sources/source.name)
    shutil.copytree(data/'snapshots',sources/'snapshots',dirs_exist_ok=True)
    run(['cargo','build','--manifest-path','sim/Cargo.toml','--release','--target','wasm32-unknown-unknown','--features','web','--locked'])
    run([wasm_bindgen(),ROOT/'sim/target/wasm32-unknown-unknown/release/trams_sim.wasm','--target','web','--out-dir',ROOT/'web/src/generated'])

if __name__ == '__main__':
    action = sys.argv[1] if len(sys.argv)>1 else 'build'
    prepare()
    if action != 'prepare':
        if not (ROOT/'web/node_modules/vite').exists(): run(npm()+['install','--no-audit','--no-fund'],ROOT/'web')
        run(npm()+['run','dev' if action=='dev' else 'build'], ROOT/'web')
