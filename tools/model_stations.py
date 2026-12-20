"""Station buildings in metres along the station grid, from the pinned OSM outlines."""
from math import atan2, cos, sin, pi
import bpy
from tools.model_parts import Part, create_materials, materials


def build_stations(origin):
    create_materials(dict(ochre='d2a35d',brick='ab6347',lintel='df9a72',
                          copperroof='477669',steelblue='365561',oak='ad7745',
                          skyglass='7399a7',railglass='2a4150',clockface='fff8cb'))
    # Offset to the full route grid where the station was measured.
    x0=316796.964132+2800-origin['origin_easting']
    y0=6396385.980401+3900-origin['origin_northing']
    angle=atan2(1,4)
    u,v=cos(angle),sin(angle)
    def world(x,y,z):
        return x0+x*u-y*v,y0+x*v+y*u,z+2.7
    def finish(part):
        part.vertices=[world(*p) for p in part.vertices]
        part.finish()
    def sign(name,x,y,z,size,west=False):
        font=bpy.data.curves.new(name,'FONT')
        font.body=name
        font.align_x=font.align_y='CENTER'
        font.size=size
        font.extrude=.035
        font.resolution_u=3
        font.materials.append(materials['cream'])
        obj=bpy.data.objects.new(name,font)
        bpy.context.collection.objects.link(obj)
        obj.location=world(x,y,z)
        obj.rotation_euler=(pi/2,0,angle-pi/2 if west else angle)
        bpy.context.view_layer.objects.active=obj
        obj.select_set(True)
        bpy.ops.object.convert(target='MESH')
        obj.select_set(False)

    def arch(part,x,y,r,spring,trim,west=False):
        def point(dx,dy,z):
            return (x+dy,y-dx,z) if west else (x+dx,y+dy,z)
        def box(mat,dx,dy,z,w,d,h):
            part.box(mat,*point(dx,dy,z),*((d,w) if west else (w,d)),h)
        pts=[(-r,.15),(r,.15)]+[(r*cos(i*pi/16),spring+r*sin(i*pi/16)) for i in range(17)]
        part.solid(*[[point(a,b,h) for a,h in pts] for b in (.04,-.06)],'railglass')
        for i in range(16):
            a,b=pts[i+2:i+4]
            part.rod(trim,point(a[0],-.15,a[1]),point(b[0],-.15,b[1]),.11*r,6)
        for side in (-1,1):
            box(trim,r*side,-.16,spring/2,.22*r,.35,spring)
        for j in range(-2,3):
            h=spring+r*(1-(j/3)**2)**.5
            box('silver',j*r/3,-.13,h/2,.075,.08,h)
        box('silver',0,-.14,spring,2*r,.08,.105)

    old=Part('Centralstationen')
    old.box('ochre',80,3,5,92,38,16)
    old.box('ochre',80,-19.5,4.7,60,7,15.4)
    old.box('slate',80,3,13.2,93,39,.45)
    old.box('copperroof',80,-19.5,12.65,61,8,.55)
    for i in range(13):
        x=53+i*4.5
        arch(old,x,-23,1.35,5,'stone')
        old.box('railglass',x,-23.1,9.3,1.75,.22,2.4)
        old.box('cream',x,-23.26,9.3,.085,.12,2.4)
    for z in [7.2,11.7,12.25]:
        old.box('stone',80,-23.2,z,60,.58,.24)
    for i in range(6):
        arch(old,34,-12.7+i*5.7,2,7.2,'stone',True)
    for x in [51,109]:
        old.box('ochre',x,-21.5,8,4,5,16)
        old.box('stone',x,-21.5,15.8,4.5,5.5,.5)
        old.solid(*[[(x+dx*w,-21.5+dy*w,h) for dx,dy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                    for w,h in [(2.6,16),(.13,22)]],'copperroof')
    old.box('ochre',80,-21,13.5,12,5,4)
    old.rod('iron',(80,-23.45,13.6),(80,-23.8,13.6),1.69,32)
    old.rod('clockface',(80,-23.8,13.6),(80,-23.85,13.6),1.48,32)
    for dx,dz in [(.84,.6),(-1.1,.69)]:
        old.rod('iron',(80,-23.91,13.6),(80+dx,-23.91,13.6+dz),.07,6)
    old.box('steelblue',80,-23.6,7.5,21,.5,1.42)
    sign('GÖTEBORG CENTRAL',80,-23.93,7.5,1.28)
    finish(old)

    hall=Part('Nils Ericson Terminalen')
    hall.box('railglass',74,179,1.25,19.5,135,8.5)
    hall.box('steelblue',88,170,4.2,7.8,116,.45)
    for i in range(20):
        y=114.5+i*6.7
        hall.box('oak',64.15,y,2.22,.42,5.95,4.45)
        hall.box('skyglass',63.9,y,2.45,.16,4.35,3.8)
        for side in [-1,1]:
            hall.box('granite',63.69,y+side*2.35,2.18,.52,.45,4.4)
        hall.box('silver',63.5,y,4.45,1.85,6.6,.19)
        hall.box('iron',84,y,3,.3,.28,6)
    # Asymmetric glazed vault with exposed transverse steel ribs.
    section=[(63.7,4.6),(64.8,8),(67,10.15),(70,11.1),(74,10.6),(79,8.95),(84,6)]
    for y in [112,246]:
        outline=[(63.7,4.1),(84,4.1),*reversed(section)]
        hall.solid(*[[(x,y+dy,z) for x,z in outline] for dy in [.075,-.075]],'skyglass')
    for (x,z),(r,h) in zip(section,section[1:]):
        hall.solid(*[[(x,112,z+dz),(r,112,h+dz),(r,246,h+dz),(x,246,z+dz)]
                     for dz in [-.15,0]],'skyglass')
        hall.rod('steelblue',(x,112,z),(x,246,z),.11,6)
        for i in range(41):
            y=112+i*3.35
            hall.rod('silver',(x,y,z),(r,y,h),.116,6)
    hall.box('railglass',48,121,2.15,34,4,6.7)
    hall.box('silver',48,121,5.65,35,6,.35)
    hall.box('steelblue',48,118.7,4.8,34,.65,1.6)
    sign('NILS ERICSON TERMINALEN',48,118.3,4.8,1.47)
    for x in range(32,64,3):
        hall.box('silver',x,118.88,2,.14,.4,4)
    finish(hall)

    grand=Part('Grand Central')
    for i in range(6):
        x=17+i*20
        north=272+i*5.6
        grand.box('brick',x,(247+north)/2,9,20,north-247,24)
        grand.box('slate',x,(247+north)/2,21.2,20,north-247,.45)
        for y,side in [(247,-1),(north,1)]:
            for j in range(5):
                for z in [10.55,14.55,18.55]:
                    grand.box('railglass',x-8+j*4,y+side*.09,z,2.57,.22,3.02)
                    grand.box('bronze',x-8+j*4,y+side*.23,z,.11,.13,3.08)
            grand.box('lintel',x,y+side*.16,8.48,20,.38,.28)
        for dx in [-5,5]:
            arch(grand,x+dx,246.93,4.12,3.94,'lintel')
    for i in range(6):
        for z in [10.55,14.55,18.55]:
            if z<17 and 0<i<5:continue
            grand.box('railglass',6.9,249.5+i*4,z,.24,2.8,3.04)
            grand.box('bronze',6.73,249.5+i*4,z,.14,.12,3.08)
    arch(grand,6.93,259.5,9.95,5,'lintel',True)
    for j in range(24):
        def glow(k):
            return (5.66,259.5+8.8*cos(k*pi/24),5+8.8*sin(k*pi/24))
        grand.rod('light',glow(j),glow(j+1),.072,6)
    grand.box('steelblue',6.1,259.5,4.9,.56,18,1.42)
    sign('GRAND CENTRAL',5.75,259.5,4.9,1.4,True)
    finish(grand)
