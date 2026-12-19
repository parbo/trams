"""Master Swedish stop names locally with Piper and FFmpeg after a route build."""
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
build = root / 'build'
public = root / 'web/public'
output = public / 'sv'
output.mkdir(exist_ok=True)
names = {stop['name'] for route in (public / 'routes').glob('*/route.json')
         for stop in json.loads(route.read_text(encoding='utf8'))['stops']}
assert len(names) == 27
for name in sorted(names):
    speech = name.replace(' Torg', ' torg').replace(' Trädgården', ' trädgården')
    wav = build / 'stop.wav'
    subprocess.run([build / 'voice/piper/piper.exe', '-m', build / 'sv_SE-nst-medium.onnx',
                    '-f', wav], input=(speech + '.\n').encode(), check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af',
                    'loudnorm=I=-17:TP=-2:LRA=7', '-ar', '22050', '-b:a', '64k',
                    output / (name + '.mp3')], check=True)
