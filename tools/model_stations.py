"""Station buildings in metres along the station grid, from the pinned OSM outlines."""
from math import atan2, cos, sin, pi
import bpy
from tools.model_parts import Part, create_materials, materials


def build_stations(origin):
    create_materials(dict(ochre='b89b72',brick='876954',lintel='bb9061',
                          zinc='79848b',postyellow='ffbf24',steelblue='365561',oak='ad7745',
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
        font.body=name.replace('|',chr(10))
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
    old.box('slate',80,3,13.2,93,39,.45)
    for i in range(6):
        arch(old,34,-12.7+i*5.7,2,7.2,'stone',True)

    # Seven entrance bays, recessed links and paired end windows.
    def pavilion(x,y,width,eaves,ridge,count,shades):
        depth=-12-y
        old.box('ochre',x,y+depth/2,(eaves-3)/2,width,depth,eaves+3)
        old.box('stone',x,y-.16,eaves-.35,width,.42,.32)
        old.solid(*[[(x+dx*w,y+depth/2+dy*d,z)
                     for dx,dy in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                    for w,d,z in [(width/2+.5,depth/2+.5,eaves),
                                  (max(.15,(width-depth)/2),.15,ridge)]],'zinc')
        for i in range(count):
            cx=x+(i-(count-1)/2)*width/count
            arch(old,cx,y,1.15,3.55,'stone')
            top=eaves-3.8
            old.box('railglass',cx,y-.09,top,2.25,.2,3.4)
            old.box('iron',cx,y-.22,top,.09,.12,3.4)
            old.box('iron',cx,y-.22,top+.4,2.3,.12,.1)
            for z in ([4,top+1] if shades else []):
                if z==4 and abs(cx-80)<5:continue
                profile=[(-1.28,0),(1.28,0)]+[(1.28*cos(j*pi/10),1.18*sin(j*pi/10)) for j in range(1,10)]
                old.solid(*[[(cx+dx,y-d,z+h) for dx,h in profile] for d in [.12,1.38]],'cream')
        if not shades:
            old.box('steelblue',x,y-1,4.6,width,2,.22)
            old.box('steelblue',x,y-2,4,width,.16,1.25)
    pavilion(80,-23,24,14,18,7,True)
    for side in (-1,1):
        pavilion(80+side*21,-18,18,11,14,6,False)
        pavilion(80+side*34,-21,8,14,19,2,True)
    old.box('ochre',80,-23,14,3.4,1,3)
    old.box('zinc',80,-23,15.6,4,1.6,.32)
    old.rod('iron',(80,-23.45,13.6),(80,-23.8,13.6),.95,32)
    old.rod('clockface',(80,-23.8,13.6),(80,-23.85,13.6),.83,32)
    for dx,dz in [(.48,.35),(-.57,.39)]:
        old.rod('iron',(80,-23.91,13.6),(80+dx,-23.91,13.6+dz),.055,6)
    old.box('steelblue',80,-24.4,5.25,12,3,.32)
    sign('CENTRALSTATION',80,-25.8,5.99,1.1)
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
    for x in range(32,64,3):
        hall.rod('steelblue',(x,117,0),(x,119,5.6),.105,6)
        hall.solid(*[[(x,117+d,0),(x+3,117+d,0),(x+3,119+d,5.6),(x,119+d,5.6)]
                     for d in [.12,0]],'skyglass')
    hall.box('iron',48,117.35,2.7,6,.22,2.1)
    sign('NILS ERICSON|TERMINALEN',48,117.19,2.7,.8)
    for x in [45.4,50.6]:
        hall.box('silver',x,117.35,.86,.12,.12,1.72)
    for x in [52,52.85]:
        hall.box('silver',x,116.9,.55,.3,.3,1.1)
        hall.box('postyellow',x,116.9,1.55,.68,.65,1)
        hall.box('iron',x,116.55,1.8,.46,.05,.09)
    finish(hall)

    grand=Part('Grand Central')
    for i in range(6):
        x=17+i*20
        north=272+i*5.6
        grand.box('brick',x,(247+north)/2,9,20,north-247,24)
        grand.box('slate',x,(247+north)/2,21.2,20,north-247,.45)
        for y,side in [(247,-1),(north,1)]:
            for j in range(10):
                for z in [2.55,7.55,12.55,17.55]:
                    grand.box('railglass',x-9+j*2,y+side*.06,z,1.35,.16,4.6)
            grand.box('lintel',x,y+side*.16,20.56,20,.38,.42)
    # Closely spaced brick fins frame a low semicircular glass entrance.
    for i in range(16):
        y=247+(i+.5)*25/16
        for z in [2.55,7.55,12.55,17.55]:
            for mat,cx,cy,w,d,h in [('railglass',6.93,y,.16,1.05,4.6),
                                    ('brick',6.75,y+.75,.54,.48,5)]:
                # Trim each pane and its pier independently to follow the arch.
                near=max(0,abs(cy-259.5)-d/2)
                sill=max(z-h/2,.35+max(0,8.35**2-near**2)**.5)
                head=z+h/2
                if head>sill:
                    grand.box(mat,cx,cy,(sill+head)/2,w,d,head-sill)
    grand.box('lintel',6.78,259.5,20.56,.52,25,.42)
    arch(grand,6.93,259.5,7.6,.35,'lintel',True)
    for j in range(24):
        def glow(k):
            return (6.02,259.5+7.7*cos(k*pi/24),.35+7.7*sin(k*pi/24))
        grand.rod('light',glow(j),glow(j+1),.072,6)
    grand.box('iron',6.5,259.5,2.85,.56,13,.13)
    for y in range(254,266,2):
        grand.box('iron',6.5,y,1.42,.4,.09,2.84)
    sign('CENTRALSTATION',6.15,259.5,3.35,.64,True)
    finish(grand)
