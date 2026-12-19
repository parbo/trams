"""Lilla Bommen 1, in the same SWEREF grid as Hisingsbron."""
from math import cos, sin, tau, dist
from tools.model_parts import Part, create_materials


def build_lipstick(osm, node):
    create_materials(dict(vermilion='d32338', enamel='faf8ec', glass='20394d',
                          reflection='50687c', seam='a4a9ac', shadow='27303c'))
    body = Part('Lappstiftet')
    # Local X goes along the two wings. Local Y faces the bridge.
    u,v = .5, -(3**.5)/2
    refs = osm.find("way[@id='1589919338']").findall('nd')
    outline = []
    for ref in refs[:-1]:
        x,y = node(ref.get('ref'))
        outline.append(((x-204)*u+(y-1189)*v, (y-1189)*u-(x-204)*v))
    assert len(outline)==16

    def layer(low, high, z, top, finish):
        body.solid([(x,y,z) for x,y in low],[(x,y,top) for x,y in high],finish)

    def glazing(low, high, z, top, floor):
        for i,a in enumerate(low):
            b=low[(i+1)%len(low)]
            c,d=high[i],high[(i+1)%len(low)]
            length=dist(a,b)
            dx,dy=(b[1]-a[1])/length,(a[0]-b[0])/length
            count=max(1,round(length/1.82))
            for j in range(count):
                def pane(p,q,h):
                    return [(p[0]+(q[0]-p[0])*t+dx*.045,p[1]+(q[1]-p[1])*t+dy*.045,h)
                            for t in ((j+.026)/count,(j+.974)/count)]
                k=len(body.vertices)
                body.vertices.extend(pane(a,b,z)+pane(c,d,top))
                body.faces.append([k,k+1,k+3,k+2])
                body.colors.append('reflection' if (i+j*3+floor)%7<2 else 'glass')

    # The quay is close to +2 m RH2000. Carry the plinth below grade.
    layer(outline,outline,-7,0,'shadow')
    pitch=55/17
    for i in range(17):
        z=i*pitch
        finish='vermilion' if 4<=i<8 or i>=15 else 'enamel'
        layer(outline,outline,z,z+pitch,finish)
        glazing(outline,outline,z+.34,z+1.79,i)
    # Two raked roof faces frame the exposed central service core.
    for wing,tip in [
        ([outline[i] for i in [0,1,2,3,4]]+[(6,14),(6,-9)],(15,4)),
        ([(1,15)]+[outline[i] for i in [6,9,11,13,15]],(-14,1))
    ]:
        def section(h):
            t=(h-55)/15
            return [(x+(tip[0]-x)*t*.42,y+(tip[1]-y)*t*.64) for x,y in wing]
        for i in range(5):
            z=55+3*i
            layer(section(z),section(z+3),z,z+3,'vermilion')
            glazing(section(z+.28),section(z+1.78),z+.28,z+1.78,i)
    body.box('enamel',2,1,61,10,16,19,.65)
    for side in (-1,1):
        for i in range(4):
            body.box('glass',2,side*8.09+1,56.5+i*3.25,8,.21,1.4)
        body.box('seam',1.8,side*11+2,29,2.4,1.6,58)
    def roundel(x,y,z,r,h,color,n=16):
        body.rod(color,(x,y,z),(x,y,z+h),r,n)
    roundel(0,0,66,2.28,19,'enamel')
    roundel(1.6,0,74.9,6.45,3.8,'glass')
    for z in [74.6,76.8,78.7]:
        roundel(1.6,0,z,6.61,.24,'seam')
    for i in range(16):
        a=tau*i/16
        roundel(1.6+6.46*cos(a),6.46*sin(a),74.6,.083,4.35,'enamel',6)
    body.box('enamel',3.3,0,82.08,9.3,3.5,4.2,.26)
    body.box('shadow',3.3,0,82.6,9.4,3.6,.25,.25)
    roundel(0,0,85,2.29,1,'enamel')
    for x in [-12,13]:
        body.rod('enamel',(0,1,72.4),(x,1,72.4),.16)
        body.rod('enamel',(0,1,73.43),(x,1,72.4),.12)
    for i in range(6):
        roundel(-5,3,67+i*.82,1.47,.82,'vermilion' if i%2 else 'enamel')
    body.vertices=[(204+x*u-y*v,1189+x*v+y*u,z+2) for x,y,z in body.vertices]
    body.finish()
