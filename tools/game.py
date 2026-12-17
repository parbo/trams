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

def prepare():
    model = ROOT / 'web/public/models/line2.glb'
    script = ROOT / 'tools/model_tram.py'
    if not model.exists() or model.stat().st_mtime < script.stat().st_mtime:
        if shutil.which('blender'):
            run(['blender','--background','--factory-startup','--python-exit-code','1','--python',script])
        else:
            print('Blender unavailable. Using the existing model or a simplified tram.')
    data = ROOT / 'data/line2'
    for direction in ('outbound', 'inbound'):
        out = ROOT / 'build/game' / direction
        pack = build(data / (direction+'.json'), data/'snapshots/selected-trips-20261216.gtfs.zip', data/'snapshots/corridor-20261216-v2.osm.gz', out)
        if not pack['ready_for_scene']:
            raise ValueError('Route review has unresolved blockers: '+direction)
        dest = ROOT / 'web/public/routes' / direction
        dest.mkdir(parents=True, exist_ok=True)
        runtime = {k:pack[k] for k in ('id','title','trip','service_date','length_m','stops','path','approximations','ground_reference')}
        nodes = {p['id']:p for p in pack['source_path']}
        runtime['ground_reference'] = {'samples':[
            {**sample,'x':nodes[sample['node_id']]['x'],'y':nodes[sample['node_id']]['y']}
            for sample in pack['ground_reference']['samples']]}
        (dest/'route.json').write_text(json.dumps(runtime, ensure_ascii=False, separators=(',',':')),encoding='utf-8',newline='\n')
        shutil.copytree(out/'scenery', dest/'scenery', dirs_exist_ok=True)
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
