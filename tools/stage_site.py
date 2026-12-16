"""Stage a sanitized, reproducible snapshot for the existing ChatGPT Site checkout.

Run the Sites source helper from site/ afterward. Credentials never enter this script.
"""
from pathlib import Path
import shutil

ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'site'
if not (DEST/'.openai/hosting.json').exists():
    raise SystemExit('Register/open the Site and persist its identity in site/ first.')
for name in ('route_tools','tools','tests','data/line2','web'):
    shutil.copytree(ROOT/name,DEST/name,dirs_exist_ok=True,
        ignore=shutil.ignore_patterns('node_modules','dist','__pycache__','*.pyc'))
shutil.copytree(ROOT/'web/dist',DEST/'dist',dirs_exist_ok=True)
shutil.copytree(ROOT/'sim/src',DEST/'sim/src',dirs_exist_ok=True)
for name in ('sim/Cargo.toml','sim/Cargo.lock','AGENTS.md','DEVELOPMENT_PLAN.md'):
    target=DEST/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/name,target)
(DEST/'.gitignore').write_text('node_modules/\ntarget/\nbuild/\n__pycache__/\n*.pyc\nweb/dist/\n',encoding='utf-8')
(DEST/'README.md').write_text('# Göteborg Line 2 prototype\n\nStatic build: `dist/`. Browser source: `web/`; Rust simulation: `sim/`.\n\nRebuild: `python tools/game.py build`, then copy `web/dist/` to `dist/`.\nThe data snapshot is included under `data/line2/`, with licences and source hashes.\n',encoding='utf-8')
print('Staged Site snapshot at',DEST)
