"""Sveahuset and the adjoining wings sharing one mapped city block."""
from math import cos, sin, pi, dist
from tools.model_parts import Part, create_materials


def build_svea(osm, coords):
    create_materials(dict(svea='a38e7e',plinth='776962',carving='c5b29d',
                          shadowglass='384553',plaster='ded9cd',verdigris='78948a'))
    block=Part('Sveahuset')
    nodes=osm.find("way[@id='73849934']").findall('nd')
    ring=[coords[nodes[i].get('ref')] for i in [0,2,4,9,11,12,13]]
    base=2.7
    cx,cy=[sum(q)/len(ring) for q in zip(*ring)]
    def level(z,f=1):
        return [(cx+(x-cx)*f,cy+(y-cy)*f,z+base) for x,y in ring]
    block.solid(level(-6),level(2),'plinth')
    block.solid(level(2),level(18),'plaster')
    block.solid(level(18,1.015),level(21,.86),'verdigris')

    for wall,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
        length=dist(a,b)
        u,v=(b[0]-a[0])/length,(b[1]-a[1])/length
        first=len(block.vertices)
        box=block.box

        def arch(x,z,w,h,mat='shadowglass',y=-.22):
            r=w/2
            outline=[(-r,0),(r,0)]+[(r*cos(i*pi/8),h-r+r*sin(i*pi/8)) for i in range(9)]
            block.solid(*[[(x+dx,d,z+dz) for dx,dz in outline] for d in [y+.09,y]],mat)

        def stone_front(width,count):
            mid=width/2
            pitch=width/count
            box('svea',mid,-.055,10,width,.14,16)
            for z in [2,7.3,12.4,17.8]:
                box('carving',mid,-.17,z,width,.48,.28)
                box('plinth',mid,-.19,z-.21,width,.44,.13)
            for i in range(count):
                x=(i+.5)*pitch
                if wall!=0 or i not in (2,3):
                    arch(x,.26,1.15,1.12)
                    arch(x,2.4,1.8,3.55)
                    if wall==0:
                        arch(x,4.6,1.88,1.36,'cream',-.44)
                arch(x,8,2.44,3.65,'carving')
                for dx in [-.5,.5]:
                    arch(x+dx,8,.88,2.96,y=-.29)
                box('plinth',x,-.32,9.3,.13,.17,2.6)
                arch(x,12.8,1.62,2.9)
                box('wood',x,-.27,14,.08,.12,2.4)
                box('wood',x,-.27,14.9,1.6,.12,.1)
                for dx in [-pitch/3,0,pitch/3]:
                    arch(x+dx,16.56,.86,.64,'plinth')
            if wall==0:
                arch(mid,0,4.44,6.65,'carving',-.42)
                arch(mid,0,3.48,6.13,'dark',-.48)
                for dx in [-1.84,1.84]:
                    block.rod('carving',(mid+dx,-.53,0),(mid+dx,-.53,4.5),.2,8)
                box('carving',mid,-.48,6.96,5.1,1.1,.38)
                # Seated figure and raised arm above the entrance.
                box('plinth',mid,.33,18.75,4.2,1.45,.82)
                block.rod('granite',(mid,.25,19),(mid,.43,20.65),.57,8)
                block.rod('granite',(mid,.43,20.6),(mid,.43,21.2),.3,8)
                block.rod('granite',(mid-.35,.4,20.4),(mid-1.1,.2,21.32),.14,6)
                for dx in [-.35,.35]:
                    block.rod('granite',(mid+dx,.26,19.65),(mid+dx,-.6,19.12),.29,6)

        start=0
        if wall==0:
            start=length*.44
            stone_front(start,6)
        elif wall==6:
            stone_front(length,1)
            box('navy',length/2,-.32,1,1.35,.16,2)
            start=length
        elif wall==5:
            start=length*.63
            # The stone wing runs back from the southeast corner.
            offset=len(block.vertices)
            stone_front(start,11)
            for j in range(offset,len(block.vertices)):
                x,y,z=block.vertices[j]
                block.vertices[j]=(x+length-start,y,z)
        span=length-start
        if wall==5:start=0
        if span>0:
            count=max(1,round(span/3.6))
            for i in range(count):
                x=start+(i+.5)*span/count
                arch(x,1,1.85,4)
                for z in [7,11,15]:
                    box('shadowglass',x,-.08,z,1.6,.21,2.5)
                    box('stone',x,-.19,z-1.3,1.96,.4,.15)
                if wall==0:
                    box('slate',x,1.26,18.55,1.74,2.1,1.25)
                    arch(x,18,1.55,1.4,y=.17)
        for j in range(first,len(block.vertices)):
            x,y,z=block.vertices[j]
            block.vertices[j]=(a[0]+u*x-v*y,a[1]+v*x+u*y,base+z)
    block.finish()
