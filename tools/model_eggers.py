"""Drottningtorget, in the outbound park model's projected grid."""
from math import atan2, cos, dist, pi, sin
import bpy
from tools.model_parts import Part, create_materials, materials


def build_eggers(osm,coords):
    create_materials(dict(stucco='eddbb6',eggersstone='b9a17f',awning='a12531',
                          patina='508678',recess='3a4b51'))
    hotel=Part('Hotel Eggers')
    outer=[coords[n.get('ref')] for n in osm.find("way[@id='73850869']").findall('nd')]
    # Keep the jog at the northwest corner. Simplify shallow projections
    # along the walls so window frames can sit in continuous planes.
    ring=[outer[i] for i in [18,13,3,0,20,19]]
    base=2.7
    def level(h,f=1):
        return [(462+(x-462)*f,598+(y-598)*f,h+base) for x,y in ring]
    hotel.solid(level(-6),level(4.6),'eggersstone')
    hotel.solid(level(4.6),level(12.9),'stucco')
    hotel.solid(level(12.9,1.02),level(16.6,.93),'patina')
    hotel.solid(level(16.6,.93),level(18.35,.72),'bronze')

    for wall,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
        width=dist(a,b)
        u,v=(b[0]-a[0])/width,(b[1]-a[1])/width
        def world(x,y,z):
            return (a[0]+u*x-v*y,a[1]+v*x+u*y,base+z)
        first=len(hotel.vertices)
        box=hotel.box
        count=max(1,round(width/3.05))
        pitch=width/count
        mid=width/2
        front=wall==0
        for z,h,d in [( .39,.72,.24),(4.5,.42,.55),(8.64,.2,.24),(12.62,.18,.38),
                      (12.94,.37,.75),(13.2,.12,.87)]:
            box('cream' if z>1 else 'slate',mid,0,z,width+.2,d,h)
        for x in [.24,width-.24]:
            box('stone',x,-.06,8.5,.48,.27,8.1)
            for z in [4.9,8.5,12.3]:
                box('cream',x,-.16,z,.71,.39,.33)

        def balcony(x,w,z):
            box('cream',x,-.64,z,w,1.4,.22)
            box('iron',x,-1.23,z+1.06,w,.065,.09)
            box('iron',x,-1.23,z+.34,w,.05,.055)
            n=round(w/.26)
            for k in range(n+1):
                box('iron',x-w/2+w*k/n,-1.23,z+.58,.038,.045,.95)
            for edge in [x-w/2,x+w/2]:
                box('iron',edge,-.63,z+1.06,.07,1.2,.07)
                box('stone',edge+.12*(1 if edge<x else -1),-.39,z-.34,.28,.8,.55)

        for i in range(count):
            x=(i+.5)*pitch
            box('recess',x,-.05,2.4,2.1,.15,3.55)
            box('shops',x,-.15,2.35,1.87,.08,3.3)
            box('brass',x,-.22,3.27,1.95,.065,.09)
            box('brass',x,-.22,1.94,.06,.065,2.55)
            if wall==5 and i%2==0:
                # Sconces and stone joints along the trackside elevation.
                lamp=x+pitch*.45
                box('iron',lamp,-.36,3.54,.075,.68,.09)
                box('light',lamp,-.65,3.27,.23,.23,.44)
                box('iron',lamp,-.65,3.51,.35,.35,.1)
                box('iron',lamp,-.65,3.03,.29,.29,.075)
            if wall==5 and i==count//2:
                box('awning',x,-.92,3.47,3.8,1.94,.22,tilt=.46)
                box('awning',x,-1.85,3.12,3.8,.12,.27)
                box('brass',x,-.29,1.7,.12,.1,3.04)
            if wall in (4,5):
                for j in range(7):
                    box('stone',x,0,.91+j*.485,pitch,.065,.045)
            for z in (6.6,10.63,14.57):
                dormer=z>13
                w=1.19 if dormer else 1.56
                box('cream',x,.56 if dormer else -.05,z,w+.45,1.48 if dormer else .24,2.72)
                box('recess',x,-.19,z,w+.08,.11,2.4)
                box('glass' if i%4 else 'shops',x,-.26,z,w,.055,2.25)
                box('cream',x,-.3,z,.065,.04,2.3)
                box('cream',x,-.3,z+.41,w,.055,.07)
                box('cream',x,-.16,z-1.29,w+.55,.52,.15)
                box('stone',x,-.18,z+1.34,w+.54,.47,.16)
                if front and abs(x-mid)<pitch*2.5 and z==10.63:
                    for j in range(10):
                        def arch(t):
                            return (x+1.06*cos(t),-.34,z+.98+.73*sin(t))
                        hotel.rod('cream',arch(j*pi/10),arch((j+1)*pi/10),.12,5)
                elif wall!=2 or i%3==0:
                    box('awning',x,-.61,z+1.05,w+.37,.985,.09,tilt=.43)
                    box('awning',x,-1.08,z+.72,w+.37,.07,.22)
            if i%4==1 and (not front or abs(x-mid)>pitch*3):
                balcony(x,2.44,9.17)
        if width>8:balcony(mid,width-.64,4.77)
        if front:
            balcony(mid,pitch*5,9.17)
            box('shops',mid,-1.72,2.02,width*.72,3.46,3.9)
            box('stone',mid,-1.8,4.08,width*.73,3.84,.22)
            for k in range(17):
                x=mid+width*.72*(k/16-.5)
                box('cream',x,-3.49,2.13,.09,.16,3.79)
                box('pine',x,-3.87,.64,1.63,.65,.52)
        if wall in (0,5):
            box('cream',mid,-.03,16.98,16.1,1.03,1.86)
            box('stone',mid,-.08,17.92,16.45,1.28,.2)
            for k in range(6):
                x=mid-7.9+3.16*k
                box('cream',x,-.03,18.19,.44,.68,.52)
                hotel.rod('bronze',(x,-.03,18.4),(x,-.03,19.1),.105,6)
            text=bpy.data.curves.new('Eggers lettering','FONT')
            text.body='HOTEL EGGERS'
            text.align_x=text.align_y='CENTER'
            text.size=1.6
            text.space_character=1.16
            text.extrude=.07
            text.resolution_u=4
            text.materials.append(materials['bronze'])
            sign=bpy.data.objects.new('Eggers lettering',text)
            bpy.context.collection.objects.link(sign)
            sign.location=world(mid,-.63,16.93)
            sign.rotation_euler=(pi/2,0,atan2(v,u))
            bpy.context.view_layer.objects.active=sign
            sign.select_set(True)
            bpy.ops.object.convert(target='MESH')
            sign.select_set(False)
        hotel.vertices[first:]=[world(*p) for p in hotel.vertices[first:]]
    hotel.finish()
