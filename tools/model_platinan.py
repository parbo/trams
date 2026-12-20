"""Platinan's seven stepped roof sections, in the Hisingsbron metre grid."""
from math import dist
from tools.model_parts import Part, create_materials


def build_platinan(osm,node,x0,y0,u,v,finish):
    create_materials(dict(platinum='527587',spandrel='263f4c',aluminium='9eafb1',
                          terrace='6f7878',hedge='476447',leaf='688052',bark='675349'))
    body = Part('Platinan')
    base = 4
    points,edges = {},{}
    def face(vertices,material):
        i = len(body.vertices)
        body.vertices.extend(vertices)
        body.faces.append(list(range(i,i+len(vertices))))
        body.colors.append(material)

    for key in range(1589920142,1589920149):
        way = osm.find(f"way[@id='{key}']")
        top = base+float(way.find("tag[@k='height']").get('v'))
        ids = [ref.get('ref') for ref in way.findall('nd')[:-1]]
        for ref in ids:
            if ref not in points:
                x,y = node(ref)
                points[ref] = ((x-x0)*v-(y-y0)*u,(x-x0)*u+(y-y0)*v)
        ring = [points[i] for i in ids]
        if sum(x*b-y*a for (x,y),(a,b) in zip(ring,ring[1:]+ring[:1]))<0:
            ids.reverse()
        face([(*points[i],top) for i in ids],'terrace')
        for a,b in zip(ids,ids[1:]+ids[:1]):
            edges[a,b] = top

    # Emit only exposed portions of party walls. The same edge also
    # defines the parapet and mullion positions on every route.
    for (a,b),high in edges.items():
        low = edges.get((b,a),-5)
        if low>=high:continue
        x,y = points[a]
        r,s = points[b]
        length = dist((x,y),(r,s))
        def point(t,z,out=0):
            return (x+t*(r-x)+out*(s-y)/length,y+t*(s-y)-out*(r-x)/length,z)
        def panel(z,h,out,colour):
            face([point(0,z,out),point(1,z,out),point(1,h,out),point(0,h,out)],colour)
        if low<0:
            panel(low,base+.5,0,'spandrel')
            low=base+.5
        panel(low,high-.35,0,'platinum')
        panel(high-.35,high,0,'aluminium')
        if length>2:
            body.rod('aluminium',point(0,high+.85),point(1,high+.85),.055,5)
            n=round(length/2.5)
            for i in range(n):
                body.rod('aluminium',point(i/n,high),point(i/n,high+.85),.04,5)

    # Projecting glazed bays with recessed soffits, approximated from
    # the development's south and west exterior photographs.
    def bay(x,y,z,w,d,h):
        body.box('spandrel',x,y,z+.21,w,d,.42)
        body.box('platinum',x,y,z+h/2+.21,w,d,h-.42)
        body.box('aluminium',x,y,z+h+.1,w+.05,d+.05,.2)
    bay(27,-257,15.4,4.2,36,19)
    bay(27,-212,26.8,4.8,32,22.8)
    bay(27,-248,42,3.8,39,15.2)
    bay(60,-295,19.2,24,4.3,22.8)
    bay(82,-295,30.6,15,3.4,19)
    bay(51,-195,15.4,22,4.8,22.8)
    bay(76,-195,30.6,28,4,19)
    # Roof plant and service enclosure.
    body.box('spandrel',53,-244,73.75,16,12,3.5)
    for i in range(7):
        body.box('aluminium',53,-250.1,72.4+i*.44,15.6,.24,.13)
    for x,y,z in [(36,-281,25),(43,-287,25),(56,-271,25),(48,-219,25.5),
                  (56,-220,25.5),(48,-230,25.5),(52,-202,52.5),(68,-202,52.5),
                  (81,-205,52.5),(34,-201,61),(35,-218,67),(70,-238,61)]:
        body.box('terrace',x,y,z+.34,4.6,2.1,.68)
        body.box('hedge',x,y,z+.95,4.35,1.9,.65,.25)
        body.rod('bark',(x,y,z+.8),(x,y,z+3.1),.13,6)
        body.rod('leaf',(x,y,z+2.3),(x+.25,y,z+3.9),1.16,7)
        body.rod('hedge',(x,y,z+3.8),(x+.25,y,z+4.5),.87,7)
    finish(body)
