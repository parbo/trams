"""Build the real-data browser game: python tools/game.py [prepare|build|dev]."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.bootstrap_web import npm, wasm_bindgen
from route_tools.build import build

def run(command, cwd=ROOT):
    subprocess.run([str(x) for x in command], cwd=cwd, check=True)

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


def traffic(data):
    root = ROOT/'web/public/routes'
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
        runs = []
        for trip in schedule[opposite]:
            stops = []
            for row in trip['stops']:
                marker = reverse['stops'][row['index']]
                if marker['stop_id']!=row['stop_id']:
                    raise ValueError('Traffic platform mismatch')
                stops.append([row['arrival'], row['departure'], marker['distance_m']])
            runs.append(dict(id=trip['trip_id'], stops=stops, line=trip['line'],
                             destination=trip['destination'], colour=trip['colour']))
        payload = dict(path=path, runs=runs, destination=reverse['trip']['trip_headsign'])
        (root/direction/'traffic.json').write_text(json.dumps(payload,separators=(',',':')),encoding='utf-8')


def prepare():
    model = ROOT / 'web/public/models/line2.glb'
    script = ROOT / 'tools/model_tram.py'
    if not model.exists() or model.stat().st_mtime < script.stat().st_mtime:
        if shutil.which('blender'):
            run(['blender','--background','--factory-startup','--python-exit-code','1','--python',script])
        else:
            print('Blender unavailable. Using the existing model or a simplified tram.')
    data = ROOT / 'data/line2'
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
        (dest/'route.json').write_text(json.dumps(runtime, ensure_ascii=False, separators=(',',':')),encoding='utf-8',newline='\n')
        if full:
            pack_scenery(out,dest)
        else:
            shutil.copytree(out/'scenery', dest/'scenery', dirs_exist_ok=True)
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
