"""Master Swedish stop names locally with Piper and FFmpeg after a route build."""
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
build = root / 'build'
public = root / 'web/public'
output = public / 'sv'
output.mkdir(exist_ok=True)
names = {stop['name'] for route in (public / 'routes').glob('*/route.json')
         for stop in json.loads(route.read_text(encoding='utf8'))['stops']}
sounds = json.loads((root / 'tools/swedish-phonemes.json').read_bytes())
if set(sounds) != names | {'next'}:
    raise ValueError('Build all routes and supply a pronunciation for every stop')
# The C++ Piper text frontend maps each input codepoint to a model symbol.
# Bypass automatic spelling rules and keep the original model config intact.
config = json.loads((build / 'sv_SE-nst-medium.onnx.json').read_bytes())
config['phoneme_type'] = 'text'
raw = build / 'sv-phonemes.json'
raw.write_text(json.dumps(config), encoding='utf8')
for name in sys.argv[1:] or sorted(sounds):
    speech = sounds[name]
    unknown = set(speech) - set(config['phoneme_id_map'])
    if unknown:
        raise ValueError(f'{name} has unsupported phonemes {unknown}')
    wav = build / 'stop.wav'
    subprocess.run([build / 'voice/piper/piper.exe', '-m', build / 'sv_SE-nst-medium.onnx',
                    '-c', raw, '--noise_scale', '0.46', '--noise_w', '0.45',
                    '-q', '-f', wav], input=(speech + '\n').encode(), check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af',
                    'loudnorm=I=-17:TP=-2:LRA=7', '-ar', '22050', '-b:a', '64k',
                    output / (name + '.mp3')], check=True)
