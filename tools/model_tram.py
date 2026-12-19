"""Original low-poly tram. Run via blender -b --factory-startup --python tools/model_tram.py."""
import sys
from pathlib import Path
import bpy

sys.path.insert(0,str(Path(__file__).parent))
from model_parts import Part, create_materials

bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {
    'cream': 'ede9d6', 'blue': '176db0', 'trim': '164568', 'glass': '1b3444',
    'sky': '416075', 'metal': '707c84', 'rubber': '252d32', 'light': 'fff3ba',
    'red': 'cb3523', 'step': 'e2ae42',
}
create_materials(palette)


def coach(name, length, entrances, end):
    part = Part(name)
    box = part.box
    half = length/2
    box('rubber',0,0,.51,2.34,length-.22,.24,.14)
    box('blue',0,0,.98,2.62,length,.86,.22)
    box('cream',0,0,2.18,2.62,length,1.56,.22)
    box('blue',0,0,1.49,2.635,length+.01,.055,.22)
    box('trim',0,0,2.98,2.63,length,.065,.22)
    box('cream',0,0,3.105,2.6,length,.2,.24)
    box('metal',0,0,3.26,2.32,length-.18,.13,.28)
    for y in (-2.4,2.4):
        box('metal',0,y,3.4,1.36,1.47,.16,.09)
        for i in range(8):
            box('rubber',0,y-.53+i*.15,3.49,1.12,.055,.015)
    for side in (-1,1):
        spans = entrances if side==1 else []
        edges = [-half+.28]+[v for door in spans for v in (door-.71,door+.71)]+[half-.28]
        for left,right in zip(edges[::2],edges[1::2]):
            count = max(1,round((right-left)/1.38))
            step = (right-left)/count
            if step<.26:
                continue
            for i in range(count):
                y = left+(i+.5)*step
                box('rubber',side*1.314,y,2.27,.022,step-.07,1.17)
                box('glass',side*1.328,y,2.24,.015,step-.135,1.02)
                box('sky',side*1.338,y,2.62,.01,step-.145,.2)
                box('metal',side*1.339,y,2.48,.01,step-.14,.025)
        box('trim',side*1.311,0,.665,.025,length-.55,.09)
    for i,y in enumerate(entrances):
        box('rubber',1.33,y,1.69,.06,1.42,2.34)
        for step in range(3):
            box('step',1.367,y,.59+step*.13,.02,1.31,.032)
        for sign in (-1,1):
            leaf = Part(f'Leaf_{name}_{i}_{int(sign>0)}',part.obj)
            leaf.obj['slide'] = sign
            mid = y+sign*.342
            leaf.box('cream',1.39,mid,1.72,.05,.657,2.24)
            leaf.box('blue',1.421,mid,1.01,.018,.65,.82)
            leaf.box('glass',1.425,mid,2.19,.024,.52,1.13)
            leaf.box('step',1.44,mid-sign*.23,1.53,.022,.052,.23)
            leaf.finish()
    if end:
        box('glass',0,end*(half+.014),2.21,2.16,.045,1.34,.01)
        box('rubber',0,end*(half+.04),2.22,.058,.02,1.32)
        box('trim',0,end*(half+.06),.66,2.47,.14,.21,.06)
        box('rubber',0,end*(half+.15),.53,.44,.28,.19)
        for side in (-1,1):
            x=side*.87
            box('rubber',x,end*(half+.03),1,.41,.075,.29)
            box('light' if end>0 else 'red',x,end*(half+.078),1,.31,.035,.18)
            part.rod('rubber',(side*.13,end*(half+.07),1.6),(side*.82,end*(half+.07),2.2),.022)
            if end>0:
                part.rod('trim',(side*1.13,half-.23,2.78),(side*1.52,half+.15,2.75),.032)
                box('rubber',side*1.52,half+.15,2.56,.18,.13,.39,.04)
    if end==1:
        for x in (-.38,.38):
            part.rod('trim',(x,-1,3.35),(x,1.15,4.35),.055)
            part.rod('rubber',(x,1.15,4.35),(x,-.75,5.4),.04)
        part.rod('rubber',(-.96,-.75,5.4),(.96,-.75,5.4),.042)
    part.finish()


coach('Front',10.48,[-3.73,3.14],1)
coach('Centre',8.10,[0],0)
coach('Rear',10.48,[-3.65,3.65],-1)
for name,axles in [('Motor',[-.9,.9]),('Trailer',[0])]:
    part=Part(name)
    part.box('rubber',0,0,.37,1.82,2.48 if name=='Motor' else .86,.32,.12)
    for y in axles:
        for side in (-1,1):
            part.rod('rubber',(side*.65,y,.34),(side*.79,y,.34),.34,20)
            part.rod('metal',(side*.79,y,.34),(side*.82,y,.34),.235,16)
    part.finish()
joint=Part('Bellows')
joint.box('rubber',0,0,1.87,2.28,1,2.58,.08)
for i in range(9):
    joint.box('metal',0,(i-4)*.11,1.87,2.39,.041,2.68,.016)
joint.finish()
from model_cab import cab
cab()
output=Path(__file__).resolve().parents[1]/'web/public/models/line2.glb'
output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_extras=True,export_yup=True)
