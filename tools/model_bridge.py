"""Original closed Hisingsbron model in the outbound route's local SWEREF grid."""
from bisect import bisect_right
import json
import math
from pathlib import Path
import sys
import bpy

root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from tools.model_parts import Part, create_materials
from route_tools.osm import read
from route_tools.projection import Projection

bpy.ops.wm.read_factory_settings(use_empty=True)
create_materials(dict(white='f3f5f4', panel='d2dade', edge='abbac2', concrete='89989b',
                      asphalt='505960', path='797d7f', cycle='996d60', paint='f2ecd8',
                      iron='425463', dark='293841', lamp='ffeabc', red='c84335', yellow='f9c64b'))
public = root/'web/public'
route = json.loads((public/'routes/outbound/route.json').read_bytes())
origin = route['projection']
projection = Projection(origin['origin_lat'],origin['origin_lon'])
osm = read(root/'data/line2/snapshots/line2-20261217.osm.gz')
def node(key):
    p = osm.find(f"node[@id='{key}']")
    return projection.xy(p.get('lat'),p.get('lon'))

# Midpoint of the two outer mapped paths, axis parallel to the running rails.
x0,y0 = [sum(v)/4 for v in zip(*(node(i) for i in range(10695964521,10695964525)))]
a,b = node(6139041481),node(6139041472)
u,v = [(j-i)/math.dist(a,b) for i,j in zip(a,b)]
profile = [((p['x']-x0)*u+(p['y']-y0)*v,p['z']) for p in route['path']
           if 1620<p['distance_m']<2370]
stations = [y for y,z in profile]
assert all(a<b for a,b in zip(stations,stations[1:]))

def rail(y):
    i = bisect_right(stations,y)
    a,z = profile[i-1]
    b,w = profile[i]
    return z+(w-z)*(y-a)/(b-a)

def finish(part, follow=False):
    part.vertices = [(x0+v*x+u*y, y0-u*x+v*y, z+(rail(y) if follow else 0))
                     for x,y,z in part.vertices]
    part.finish()

# Crown and recessed guide faces. The four mirrored castings extend from
# the fenders at water level to sloped housings above the lift machinery.
towers = Part('Hisingsbron')
towers.obj['originEasting'] = origin['origin_easting']
towers.obj['originNorthing'] = origin['origin_northing']
for side in [-1,1]:
    for end in [-1,1]:
        def ring(z, inner, outer, width):
            outline = [(19.65,inner),(19.65,outer-1.6),(21.2,outer),
                       (19.65+width,outer-.6),(19.65+width,inner+1),(21,inner)]
            points = [(side*x,end*y,z) for x,y in outline]
            return points[::-1] if side*end==1 else points
        layers = [ring(1,24.3,36,3.8),ring(13,24.3,39,5.6),
                  ring(40,24.3,33,4.7),ring(40.03,22.9,33,4.7),ring(53,24,30,3.9)]
        for bottom,top in zip(layers,layers[1:]):
            towers.solid(bottom,top,'white')
        towers.box('panel',side*21.85,end*27,53.05,3,4,.1,.25)
        towers.box('red',side*22,end*27,53.25,.4,.4,.34,.12)
        towers.box('concrete',side*21.6,end*30.6,.1,6.6,15,3,.8)
        towers.box('iron',side*21.7,end*24.24,27.8,1.1,.18,25)
        for off in [-.42,.42]:
            towers.rod('edge',(side*21.7+off,end*24.09,15.2),
                       (side*21.7+off,end*24.09,40),.095)
        towers.box('panel',side*20.8,end*23.2,14.4,3.8,1.55,2,.15)
        towers.box('dark',side*21.8,end*23.8,39.9,1.5,.9,.22)
        for j in range(4):
            towers.rod('iron',(side*(21.3+.32*j),end*23.65,15.3),
                       (side*(21.3+.32*j),end*23.65,40),.044)
        for offset in range(4):
            towers.box('panel',side*22,end*(25.25+offset*.57),34,.075,.08,18)
for y in [-270,-230,-190,-127,-69,-29,29,69,127,190,230,270,310]:
    z = rail(y)
    split=y< -125
    towers.box('concrete',0,y,z-3.1,9.5 if split else 33,4.5,1.6,.45)
    for x in ([0] if split else [-12,12]):
        towers.box('concrete',x,y,(z-5)/2,3.6,4.2,z-2,.72)
        towers.box('iron',x,y,z-2.28,3.9,4.3,.45,.28)
finish(towers)

# Continuous girders, roadway and paths. Sample every five metres to
# preserve the rail crest without running a mesh deformation in the browser.
deck = Part('Arpeggio')
box = deck.box
south,north = -285,380
for i in range(south,north,5):
    y = i+2.5
    if i< -125:
        # The tram remains elevated as the two roadways descend.
        box('edge',.8,y,-1.34,10.6,5,2.1)
        box('asphalt',.8,y,-.25,10.6,5,.16)
        for x in (-4.35,5.94):
            box('panel',x,y,.065,.22,5,.43)
            for h in [.42,.96]:box('white',x,y,h,.09,5,.085)
            box('edge',x,y,.55,.09,.09,.86)
        continue
    box('edge',0,y,-1.34,34,5,2.1)
    box('asphalt',0,y,-.25,24,5,.16)
    for side in (-1,1):
        box('panel',side*17,y,-.57,6,5,.6)
        box('white',side*19.86,y,-.32,.32,5,.66)
        box('path',side*15.95,y,-.135,7.58,5,.26)
        box('cycle',side*14.14,y,.002,3.33,5,.025)
        for edge in [4.27,11.38,15.85]:
            box('paint',side*edge,y,.022 if edge>12 else -.151,.115,5,.012)
        if i%10==0:
            box('paint',side*7.82,y,-.15,.135,3,.012)
        for x in [11.96,19.65]:
            box('concrete',side*x,y,.037,.39,5,.23)
            for h in [.46,.87,1.28]:
                box('edge' if h<1 else 'white',side*x,y,h,.075,5,.072)
            for dy in [-1.25,1.25]:
                box('panel',side*x,y+dy,.72,.105,.1,1.21)
        box('panel',side*4.85,y,.065,.37,5,.43)
        box('iron',side*4.85,y,.345,.115,5,.125)
        box('edge',side*4.85,y,.5,.08,.08,.42)
        box('white',side*4.85,y,.71,.12,5,.088)
for end in (-1,1):
    box('iron',0,end*24,-.11,39,.32,.11)
    for side in (-1,1):
        box('paint',side*8.15,end*67,-.15,6.58,.44,.02)
finish(deck,True)

equipment = Part('Contact and lighting')
box,rod = equipment.box,equipment.rod
for y in range(-120,north,30):
    for side in (-1,1):
        x=side*11.94
        rod('iron',(x,y,.17),(x,y,9.3),.096)
        rod('iron',(x,y,8.94),(x-side*1.72,y,9.38),.055)
        box('iron',x-side*1.84,y,9.39,1.25,.41,.13)
        box('lamp',x-side*1.84,y,9.31,1.13,.37,.036)
        box('iron',x,y,.6,.35,.35,1.16,.045)
for y in [-280,-248,-216,-184,-152,-120,-88,-56,-25,-9,9,25,56,88,120,152,184,216,248,280,312,344,376]:
    for x in [-4.84,4.84]:
        rod('iron',(x,y,.18),(x,y,7.44),.087)
        rod('edge',(x,y,5.96),(x*.59,y,7.06),.046)
        box('dark',x,y,1,.21,.23,1.3)
    for z in [6.8,7.1]:
        box('iron',0,y,z,9.77,.075,.066)
    for i in range(16):
        rod('edge',(-4.8+i*.6,y,6.8+.3*(i%2)),(-4.2+i*.6,y,7.1-.3*(i%2)),.022,4)
    for x in [-1.7,2.06]:
        rod('dark',(x,y,5.42),(x,y,6.84),.026)
        box('edge',x,y,6.58,.15,.13,.32)
for y in range(south,north,5):
    for x in [-1.7,2.06]:
        box('dark',x,y+2.5,5.42,.034,5,.032)
        box('iron',x,y+2.5,6.22,.025,5,.024)
        if y%10==0:
            box('dark',x,y,5.82,.019,.019,.8)
for end in (-1,1):
    for side in (-1,1):
        x,y = side*4.9,end*66
        box('dark',x,y,1.2,.53,.58,2,.055)
        for i in range(9):
            box('red' if i%2 else 'white',x,y,2.36+i*.54,.135,.16,.54)
        box('yellow',x,y,1.51,.59,.63,.36)
finish(equipment,True)

# The separate tram viaduct curves away from the straight road deck.
# Keep both directions on a common slab using the embedded busway centre.
approach = Part('City tram viaduct')
path = [p for p in route['path'] if 1290<=p['distance_m']<=1670]
def point(i,offset,height):
    p = path[i]
    prev,after = path[max(i-1,0)],path[min(i+1,len(path)-1)]
    dx,dy = after['x']-prev['x'],after['y']-prev['y']
    length = math.hypot(dx,dy)
    return (p['x']+offset*dy/length,p['y']-offset*dx/length,p['z']+height)

def strip(i,left,right,z,h,color):
    approach.solid(*[[point(i,left,k),point(i,right,k),point(i+1,right,k),point(i+1,left,k)]
                     for k in (z,z+h)],color)

last_pier,last_post = 1280,1280
for i,p in enumerate(path[:-1]):
    d = p['distance_m']
    strip(i,-7.2,3.4,-1.47,1.26,'edge')
    if d-last_pier>=31:
        x,y,z = point(i,-1.9,-1.47)
        approach.box('concrete',x,y,(z-1)/2,2.4,2.4,z+1,.5)
        last_pier = d
    for side in (-1,1):
        x = -1.9+side*5.09
        # Leave space for the Lilla Bommen branch to join.
        if side==-1 and 1500<=d<=1580:
            continue
        strip(i,x-.14,x+.14,-.24,.49,'panel')
        for z in [.53,.95]:
            strip(i,x-.045,x+.045,z,.08,'iron')
        approach.rod('edge',point(i,x,.22),point(i,x,.95),.051,6)
    if d-last_post>=23:
        for x in [-6.96,3.16]:
            approach.rod('iron',point(i,x,.12),point(i,x,6.69),.087)
        approach.rod('iron',point(i,-6.96,6.65),point(i,3.16,6.65),.073)
        for x in [0,-4]:
            approach.rod('iron',point(i,x,5.42),point(i,x,6.65),.032)
        last_post=d
    for x in [0,-4]:
        approach.rod('dark',point(i,x,5.42),point(i+1,x,5.42),.019,5)
approach.finish()
from tools.model_roads import build_roads
build_roads(rail,finish)
from tools.model_lipstick import build_lipstick
build_lipstick(osm,node)
output = public/'models/hisingsbron.glb'
output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',export_extras=True,export_yup=True)
