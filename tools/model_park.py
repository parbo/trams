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

# Adjacent B and C tracks and the west junction. Only the player and
# opposing Line 2 centre lines are already drawn by the game.
rails=Part('Connecting tracks')
def junction_height(x,y):
    if x>=-70:return height(x)
    if x<-110:return max(2,2.32+.019*(x+110))
    return 2.19+.15*min(1,abs(x+96)/16)+.16*min(1,max(0,(y+23)/14))

for key in [112395158,124540196,25965162,124540205,207325285,207325288,
            207325289,207325290,207325291,207325292,207325293,207325294,
            207325296,207325297,207325298,207339518,1087521827]:
    path=way(key)
    for (a,y),(b,q) in zip(path,path[1:]):
        if max(y,q)>75 or min(y,q)<-92 or min(a,b)>105:continue
        length=((b-a)**2+(q-y)**2)**.5
        def corner(x,t,off,z):
            return (x+off*(q-y)/length,t-off*(b-a)/length,junction_height(x,t)+z)
        for off,w,z,col in [(0,3.2,-.16,'seam'),(-.7175,.07,.032,'silver'),(.7175,.07,.032,'silver')]:
            rails.solid(*[[corner(a,y,off+w/2,h),corner(b,q,off+w/2,h),
                           corner(b,q,off-w/2,h),corner(a,y,off-w/2,h)] for h in (z-.065,z)],col)
bake(rails,False)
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

# Suspension cables and contact wires along the two platform streets.
wire=Part('Overhead')
for rail_y,second_y,slope in [(0,3.53,0),(-52.99,-55.53,-.018)]:
    for x in [-67,-39,-9,21,51,81,106]:
        y=rail_y+slope*x
        a,b=(y-4.9,y+8.38) if not slope else (y-7.9,y+4.94)
        for t in [a,b]:
            taper(wire,'iron',x,t,-.2,.105,.069,7.23,7)
            taper(wire,'iron',x,t,.16,.17,.14,.76,7)
        wire.rod('dark',(x,a,6.83),(x,b,6.83),.025,5)
        for t in [y,second_y]:
            wire.rod('iron',(x,t,5.4),(x,t,6.83),.029,5)
    for x in range(-67,105,4):
        for y,tilt in [(rail_y,slope),(second_y,0)]:
            wire.rod('dark',(x,y+tilt*x,5.41),(x+4,y+tilt*(x+4),5.41),.025,5)
bake(wire)

# The recessed portal faces Fredsbron. Use the two mapped corners of the
# opening rather than distributing a repeating shop texture across it.
mall=Part('Nordstan')
box=mall.box
front=[(x,y) for x,y in way(26251811) if 9<y<11]
west=max(x for x,y in front if x<12)
east=min(x for x,y in front if x>12)
centre=(east+west)*.5
span=east-west
for left,right in [(min(x for x,y in front),west),(east,max(x for x,y in front))]:
    mid=(left+right)*.5
    width=right-left
    count=round(width/3.45)
    bay=width/count
    box('stone',mid,9.87,18.93,width,1.05,35.04)
    box('dark',mid,9.29,4.87,width,.16,6.1)
    box('stone',mid,9.2,36.46,width+.22,.89,.41)
    for i in range(count):
        x=left+(i+.5)*bay
        # Shop glazing, reveals, recessed entry doors, canopy and soffit.
        box('shops',x,9.12,4.06,bay-.14,.18,4.37)
        box('glass',x,9.02,4.81,bay-.29,.06,2.4)
        box('silver',x,8.96,4.2,.06,.085,4.36)
        if i%4==1:
            box('dark',x,8.93,3.54,2.25,.12,3.1)
            for dx in [-.54,.54]:
                box('glass',x+dx,8.84,3.53,.99,.1,2.83)
                box('silver',x+dx*.27,8.76,3.34,.04,.055,.83)
        if i%3==0:
            box('stone',x-bay/2,9.09,4.82,.38,.54,6.14)
        for floor in range(7):
            z=9.95+floor*3.97
            colour=rng.choice(['reflected','glass','glass','shops'])
            box(colour,x,9.302,z,bay-.47,.135,3.29)
            box('iron',x,9.21,z,.079,.12,3.28)
            box('edge',x,9.19,z-1.65,bay-.37,.23,.087)
            if (i+floor)%4==0:box('silver',x,9.21,z+1.23,bay-.47,.1,.79)
    for z in [6.43,7.85,20,36.45]:
        box('iron',mid,9.06,z,width,.68,.18)
    for i in range(count//4):
        x=left+(i*4+2)*bay
        box('dark',x,8.82,6.52,bay*3.87,.88,.25)
        box('light',x,8.47,6.37,bay*3.75,.14,.05)

box('shops',centre,10.72,12.92,span+.11,.39,22)
box('dark',centre,10.3,4.1,span,.3,4.42)
for i in range(7):
    x=west+(i+.5)*span/7
    box('glass',x,10.04,3.88,span/7-.1,.21,3.55)
    box('silver',x+span/14,9.94,3.92,.1,.23,3.8)
box('silver',centre,9.91,5.92,span+.16,1.48,.21)
for i in range(13):
    x=west+i*span/12
    roof=23.92+1.7*sin(tau*i/24)
    box('iron',x,10.38,(roof+6)/2,.068,.25,roof-6)
    if i<12:
        box('glass' if i%3 else 'reflected',x+span/24,10.46,(roof+6)/2,span/12,.069,roof-6)
        mall.rod('edge',(x,10.35,roof),(x+span/12,10.35,23.92+1.7*sin(tau*(i+1)/24)),.124)
for i in range(7):
    box('dark',centre,10.26,6.2+2.89*i,span,.1,.09)
for i in range(8):
    def rib(j):
        z=6+j*.5
        return (west+(.5+i)*span/8+(-1)**i*.39*sin((z-6)*.91),10.02,z)
    for j in range(36):
        mall.rod('silver',rib(j),rib(j+1),.093,5)
# UVs follow the photographed arch. Keep the entrance, pavement and people
# below the canopy entirely in 3D. Pixel coordinates refer to the 960px image.
portal=Part('NordstanGlass')
uv=[]
for i,top in enumerate([324,315,307,302,300,301,305,312,321,334,348,366,383]):
    t=i/12
    x=west+t*span
    for z,py in [(6.04,922),(23.92+1.7*sin(tau*t/2),top)]:
        portal.vertices.append((x,9.84,z))
        uv.append(((246+452*t)/960,1-py/1327))
    if i:
        k=2*i
        portal.faces.append([k-2,k,k+1,k-1])
        portal.colors.append('glass')
bake(portal,False)
layer=portal.mesh.uv_layers.new()
for loop in portal.mesh.loops:
    layer.data[loop.index].uv=uv[loop.vertex_index]
for x in [west+.4,east-.4]:
    box('stone',x,10.2,13,.44,1.97,22.58)
    box('iron',x,9.19,13,.075,.22,22.58)
bake(mall,False)

# Canal-side block across from Nordstan. Use raised trim and window recesses
# along the mapped long face, leaving its other elevations to the tile mesh.
canal=Part('Canal frontage')
box=canal.box
wall=way(44500667)
lo,hi=min(x for x,y in wall),max(x for x,y in wall)
mid=(lo+hi)/2
width=hi-lo
box('stone',mid,-18.54,8.29,width,.59,13.8)
for z in [2.4,6.37,6.71,10.67,14.61,15.11]:
    box('cream',mid,-18.13,z,width+.13,.46,.21)
for i in range(20):
    x=lo+(i+.5)*width/20
    box('iron',x,-18.15,4.19,2.72,.23,3.82)
    box('glass',x,-18,4.18,2.48,.1,3.53)
    box('bronze',x,-17.85,5.95,2.93,1.12,.26)
    for z in [8.6,12.52]:
        box('cream',x,-18.18,z,1.92,.25,2.98)
        box('shops',x,-18.02,z,1.59,.135,2.75)
        for side in [-1,1]:
            box('glass',x+.37*side,-17.93,z,.66,.085,2.52)
        box('cream',x,-17.85,z+.55,1.49,.065,.078)
        box('edge',x,-17.95,z-1.48,2.22,.51,.19)
for i in range(11):
    x=lo+i*width/10
    box('edge',x,-18.11,8.54,.44,.44,12.02)
    box('cream',x,-18,14.35,.76,.53,.42)
box('bronze',mid,-18.85,15.59,width+.47,2,.81)
box('dark',mid,-18.68,15.22,width+.53,2.16,.19)
bake(canal,False)
from tools.model_eggers import build_eggers
build_eggers(osm,coords)
from tools.model_svea import build_svea
build_svea(osm,coords)
from tools.model_stations import build_stations
build_stations(origin)

output=public/'models/brunnsparken.glb'
output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_extras=True,export_yup=True)
