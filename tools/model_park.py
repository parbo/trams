"""Original Brunnsparken street scene, local X along Line 2 at platform B2."""
import json
from math import cos, sin, tau, radians, atan2
from pathlib import Path
import random
import sys
import bpy

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from tools.model_parts import Part, create_materials, materials
from route_tools.osm import read, tags
from route_tools.projection import Projection

bpy.ops.wm.read_factory_settings(use_empty=True)
create_materials(dict(granite='acaaa0',paving='c3bfb1',seam='858786',edge='e7dfc9',
    iron='284248',bronze='446e66',dark='24363b',brass='b98a4f',light='fff2bc',
    slate='626665',wood='ab7248',bark='675241',copper='915e41',pool='367882',
    leaf='638342',lime='88a556',pine='45683e',sage='849569',bed='445941',
    yellow='f9ca4b',navy='123955',silver='9caaaf',stone='d3c7b1',glass='547280',
    reflected='7595a2',shops='274452',red='d1203b',cream='fbf4df'))
public=root/'web/public'
route=json.loads((public/'routes/outbound/route.json').read_bytes())
origin=route['projection']
stop=next(s for s in route['stops'] if s['name']=='Brunnsparken')
x0,y0=stop['track_x'],stop['track_y']
proj=Projection(origin['origin_lat'],origin['origin_lon'])
osm=read(root/'data/line2/snapshots/line2-20261217.osm.gz')
coords={n.get('id'):proj.xy(n.get('lat'),n.get('lon')) for n in osm.findall('node')}
u,v=4/17**.5,1/17**.5
rng=random.Random(5088405546)

def local(key):
    a,b=coords[key]
    return (a-x0)*u+(b-y0)*v,(b-y0)*u-(a-x0)*v

def way(key):
    return [local(n.get('ref')) for n in osm.find(f"way[@id='{key}']").findall('nd')]

def height(x):
    return 1.95-.00555*min(0,max(-70,x))+.0058*max(0,x)

def world(x,y,z):
    return x0+x*u-y*v,y0+x*v+y*u,z

def bake(part,slope=True):
    part.vertices=[world(x,y,z+(height(x) if slope else 0)) for x,y,z in part.vertices]
    part.finish()

def label(text,x,y,z,size,color,reverse=False):
    font=bpy.data.curves.new(text,'FONT')
    font.body=text
    font.align_x='CENTER'
    font.align_y='CENTER'
    font.size=size
    font.extrude=.013
    font.resolution_u=4
    font.materials.append(materials[color])
    obj=bpy.data.objects.new(text,font)
    bpy.context.collection.objects.link(obj)
    obj.location=world(x,y,z+height(x))
    obj.rotation_euler=(tau/4,0,atan2(v,u)+(tau/2 if reverse else 0))
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)

def taper(part,color,x,y,z,r,top,h,n=12):
    part.solid(*[[(x+rad*cos(tau*i/n),y+rad*sin(tau*i/n),level)
                   for i in range(n)] for rad,level in [(r,z),(top,z+h)]],color)

def crown(part,color,x,y,z,w,h,n=8):
    rings=[]
    for level,radius in [(-.98,.16),(-.45,.84),(.17,1),(.73,.7),(1,.1)]:
        ring=[]
        for i in range(n):
            angle=tau*i/n
            r=radius*w*rng.uniform(.85,1.12)
            ring.append((x+cos(angle)*r,y+sin(angle)*r,z+h*level))
        rings.append(ring)
    for a,b in zip(rings,rings[1:]):
        part.solid(a,b,color)

# Canal walls and three crossings. Leave the water polygon open beneath them.
park=Part('Brunnsparken')
park.obj['originEasting']=origin['origin_easting']
park.obj['originNorthing']=origin['origin_northing']
box=park.box
for left,right in [(-75.6,7.5),(7.5,17.2),(17.2,123)]:
    for y in [-5.98,-18.45]:
        x=(left+right)/2
        box('slate',x,y,-1.45,right-left,.52,3.05)
        box('granite',x,y,.105,right-left,.64,.18)
for a,b in [(-117,-75.6),(-40.52,-36.42),(7.46,17.15)]:
    box('granite',(a+b)/2,-12.1,-.38,b-a,12.9,.68)
    if a>-75:
        box('paving',(a+b)/2,-12.1,.04,b-a,12.86,.19)
        for x in [a+.12,b-.12]:
            for h in [.55,1.14]:box('iron',x,-12.1,h,.065,11.8,.062)
            for i in range(10): box('iron',x,-17.85+i*1.27,.61,.062, .062,1.14)
for a,b in [(-75.6,-40.52),(-36.42,7.45),(17.2,120)]:
    for y in [-5.74,-18.68]:
        for h in [.52,.89,1.22]:box('iron',(a+b)/2,y,h,b-a,.065,.057)
        for i in range(round((b-a)/2)+1):
            box('iron',a+i*(b-a)/round((b-a)/2),y,.7,.082,.08,1.11)

# The actual platform edges are roughly twice the length of one vehicle.
for key,side,width in [(163986936,-1,4.0),(163986941,1,4.9),(166511768,1,4.12),(168734853,-1,4.2)]:
    edge=sorted(way(key),key=lambda p:p[0])
    a,b=edge[0][0],edge[-1][0]
    if key==163986936: y,slope=-1.74,0
    if key==163986941: y,slope=-50.14,-.018
    if key==166511768: y,slope=5.28,0
    if key==168734853: y,slope=-57.22,-.007
    def strip(col,offset,w,top,depth):
        x=[a,b,b,a]
        dy=[offset,offset,offset+w,offset+w]
        if side<0:x.reverse();dy.reverse()
        park.solid(*[[(i,y+slope*(i-a)+side*j,z) for i,j in zip(x,dy)] for z in [top-depth,top]],col)
    strip('granite',0,width,.181,.48)
    strip('edge',0,.26,.194,.023)
    strip('yellow',.42,.09,.195,.024)
    for i in range(1,round(b-a)):
        box('seam',a+i,y+slope*i+side*width*.5,.184,.023,width-.12,.005)

# The two parallel tram tracks on the far sides of the B and C platforms.
for key in [112395158,124540196]:
    path=sorted(way(key))
    for (a,y),(b,q) in zip(path,path[1:]):
        if b<-80 or a>105:continue
        for off,w,z,col in [(0,3.2,-.12,'seam'),(-.7175,.066,.023,'silver'),(.7175,.066,.023,'silver')]:
            park.solid(*[[(a,y+off-w/2,h),(b,q+off-w/2,h),(b,q+off+w/2,h),(a,y+off+w/2,h)]
                         for h in (z-.065,z)],col)
box('paving',-29,-32.56,-.052,91,28,.32)
for y in range(-46,-18,2):
    box('granite',-29,y,.115,91,.032,.02)
for i in range(-74,16,3):
    box('granite',i,-32.5,.115,.038,27.7,.02)
for x in [-57,-17]:
    box('wood',x,-19.44,.55,29,.72,.14)
    for i in range(-14,15,2):box('iron',x+i,-19.44,.32,.11,.58,.42)
    for dy in [-.22,0,.22]:box('copper',x,-19.44+dy,.626,29,.024,.016)
bake(park)

# Johanna fountain, stylized bronze figure and fluted column.
fountain=Part('Johanna')
x,y=local('5088405546')
def stack(col,z,r,t,h,sides=20):
    taper(fountain,col,x,y,z,r,t,h,sides)
for layer in [
    ('slate',.1,3.86,3.86,.2,8),('granite',.3,3.64,3.64,.42,8),('pool',.72,3.37,3.37,.02,8),
    ('slate',.74,1.1,.77,1.05),('bronze',1.79,.78,1.98,.55),('brass',2.34,2,2,.14),
    ('bronze',2.48,.77,.44,.74),('slate',3.22,.47,.35,1.76),('brass',4.98,.37,.61,.16),
    ('bronze',5.14,.6,.44,.32),('bronze',5.46,.4,.4,.12)]:
    stack(*layer)
for i in range(8):
    a=tau*i/8
    fountain.rod('bronze',(x+.99*cos(a),y+.99*sin(a),.77),(x+.5*cos(a),y+.5*sin(a),1.88),.12)
for side in [-1,1]:
    fountain.rod('bronze',(x+.16*side,y+.18*side,5.57),(x+.08*side,y,6.42),.1)
    fountain.rod('bronze',(x+.2*side,y,7.15),(x+.63*side,y-.16,6.7+.17*side),.085)
stack('bronze',6.01,.36,.19,.65)
stack('bronze',6.66,.19,.285,.49)
stack('bronze',7.15,.28,.1,.18)
crown(fountain,'bronze',x,y,7.47,.172,.216)
bake(fountain)

# Mapped trees and lamp standards. Keep colours deterministic across builds.
garden=Part('Planting and lanterns')
for n in osm.findall('node'):
    t=tags(n)
    if t.get('natural')!='tree' and t.get('highway')!='street_lamp':continue
    x,y=local(n.get('id'))
    if not (-80<x<20 and -50<y<-3.7):continue
    if t.get('natural')=='tree':
        h=rng.uniform(6.7,10)
        taper(garden,'bark',x,y,-.2,.27,.11,h*.68,8)
        for i in range(5):
            a=tau*i/5
            dx,dy=cos(a)*1.6,sin(a)*1.6
            garden.rod('bark',(x,y,h*.33),(x+dx,y+dy,h*.75),.084,6)
            crown(garden,rng.choice(['leaf','lime','pine']),x+dx,y+dy,h*.78,1.95,h*.242)
        crown(garden,'leaf',x,y,h,2.1,h*.28)
    else:
        high=t.get('lamp_mount')=='angled_mast'
        ornate=not t.get('lamp_mount')
        h=6.6 if high else 4.22
        taper(garden,'iron',x,y,0,.13,.06,h,8)
        taper(garden,'iron',x,y,.04,.235,.155,.75,8)
        for i in ([-1,0,1] if ornate else [0]):
            dx=i*.78
            level=h-abs(i)*.53
            if i:garden.rod('iron',(x,y,h-1.08),(x+dx,y,level),.046,6)
            taper(garden,'iron',x+dx,y,level-.08,.1,.22,.11,8)
            taper(garden,'light',x+dx,y,level,.157,.18,.55,8)
            taper(garden,'iron',x+dx,y,level+.55,.247,.043,.15,8)
for x,y,w,d in [(-53,-23,18,4),(-24,-23,27,4),(-20,-31,17,5),(-47,-38,15,4),(-23,-39,19,4)]:
    garden.box('copper',x,y,.355,w,d,.53,.9)
    garden.box('bed',x,y,.63,w-.21,d-.21,.06,.85)
    for i in range(int(w*1.5)):
        crown(garden,rng.choice(['sage','lime','leaf']),x+rng.uniform(-w/2+.63,w/2-.63),
              y+rng.uniform(-d/2+.67,d/2-.67),.87,.69,rng.uniform(.4,.8),5)
bake(garden)

output=public/'models/brunnsparken.glb'
output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_extras=True,export_yup=True)
