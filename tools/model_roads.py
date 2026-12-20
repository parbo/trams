"""Approach carriageways in the bridge's transverse/longitudinal metre grid."""
from bisect import bisect_right
from math import hypot, ceil
import math
from route_tools.osm import read
from route_tools.projection import Projection


def bridge_frame(route,snapshot):
    origin = route['projection']
    projection = Projection(origin['origin_lat'],origin['origin_lon'])
    osm = read(snapshot)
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
    return osm,node,x0,y0,u,v,rail


def approaches(rail):
    # Station, lane centre, paved half-width, roadway RH2000. Stations follow
    # the OSM road centre lines. Heights interpolate the city's kerb profiles.
    for side in (-1,1):
        south=[
            (-381,-7.3,4,2.52),(-371,-7.8,5.1,2.79),(-351,-6.8,5.1,3.8),
            (-333.5,-6.9,5.1,4.52),(-308.8,-9.3,5.1,5.22),
            (-285,-9.7,5.1,6.03),(-265,-9.9,4.9,7.02),
            (-245,-10,4.75,7.95),(-220,-10.1,4.6,9.0),(-200,-10.2,4.5,9.86),
            (-175,-9.7,4.18,10.94),(-150,-8.8,3.6,11.86),(-125,-8.42,3.58,rail(-125)-.17)
        ] if side<0 else [
            (-381,10.2,4,2.51),(-373.4,10.3,5.6,2.79),(-360.4,11.5,6.1,3.35),
            (-322.8,11.6,5.7,4.91),(-308.8,11.1,5.15,5.3),
            (-285,10.75,4.2,6.12),(-265,10.7,3.75,7.08),
            (-245,10.65,3.73,8.08),(-220,10.6,3.72,9.22),(-200,10.6,3.68,9.98),
            (-175,10.3,3.66,10.99),(-150,9.71,3.6,11.88),(-125,8.42,3.58,rail(-125)-.17)
        ]
        north=[
            (380,-8.42,3.58,rail(380)-.17),(404,-7.35,3.45,3.32),
            (424.7,-6.5,3.45,3.26),(446.5,-4.4,3.45,3.13),
            (455.7,-3.2,3.45,3.08),(469,-.2,3.45,3.04),
            (482.4,3.7,3.45,2.92),(496,5.4,3.25,2.78)
        ] if side<0 else [
            (380,8.42,3.58,rail(380)-.17),(412.2,8.7,3.35,3.24),
            (441.2,9.9,3.3,3.11),(459.1,13,3.3,3.04),(479.2,17.8,3.3,2.9),
            (501.1,24.5,3.3,2.69),(525.4,32.3,3.3,2.22),(542,37.4,3.3,1.98)
        ]
        # Slip lanes at Norra Sjöfarten, OSM ways 707347005 and 655070758.
        slip=[(-9.9,-271.6,6.67),(-15,-284.6,6.05),(-19.1,-291.7,5.81),
              (-23.3,-296.5,5.62),(-32.3,-304.2,5.34),(-39.6,-309.2,5.04)] if side<0 else [
              (10.7,-279.4,6.29),(16.4,-288,6.02),(23.1,-295.8,5.76),
              (27.5,-299.1,5.61),(34.3,-303.1,5.42),(49.3,-309.2,5.1)]
        yield side,south,north,slip


def grade_approaches(grid,route,snapshot):
    """Keep the rendered ground and street ribbons below the baked asphalt."""
    _,_,x0,y0,u,v,rail = bridge_frame(route,snapshot)
    x0 += route['projection']['origin_easting']-grid['easting']
    y0 += route['projection']['origin_northing']-grid['northing']
    step = grid['spacing_m']
    rows = grid['centimetres']
    # Allow for both corners of a sampled cell and half a street ribbon.
    margin = math.sqrt(2)*step+3
    for _,south,north,slip in approaches(rail):
        for line in (south,north,[(y,x,2,z+.04) for x,y,z in slip]):
            nearest = {}
            for (a,x,w,z),(b,r,s,h) in zip(line,line[1:]):
                length = hypot(b-a,r-x)
                radius = margin+max(w,s)
                cx,cy = x0+v*x+u*a,y0-u*x+v*a
                span = ceil((length+radius)/step)
                for j in range(round(cy/step)-span,round(cy/step)+span+1):
                    if not 0<=j<len(rows):continue
                    for i in range(round(cx/step)-span,round(cx/step)+span+1):
                        if not 0<=i<len(rows[j]) or rows[j][i] is None:continue
                        dx,dy = i*step-cx,j*step-cy
                        across,along = v*dx-u*dy,u*dx+v*dy
                        projection = (along*(b-a)+across*(r-x))/length**2
                        t = max(0,min(1,projection))
                        distance = hypot(across-t*(r-x),along-t*(b-a))
                        if distance>radius or ((i,j) in nearest and nearest[i,j][0]<=distance):continue
                        # The main lanes have level transverse sections. Slip
                        # lanes slope along their own diverging centre lines.
                        fraction = projection if line is not south and line is not north else along/(b-a)
                        nearest[i,j] = distance,z+(h-z)*fraction
            for (i,j),(_,grade) in nearest.items():
                rows[j][i] = min(rows[j][i],math.floor((grade-.05)*100))


def build_roads(rail, finish):
    from tools.model_parts import Part
    road=Part('Road approaches')
    for side,south,north,slip in approaches(rail):
        for profile in (south,north):
            samples=[]
            for a,b in zip(profile,profile[1:]):
                n=ceil((b[0]-a[0])/4)
                samples.extend(tuple(p+(q-p)*i/n for p,q in zip(a,b)) for i in range(n))
            samples.append(profile[-1])
            def at(i,frac,out,dz):
                y,x,w,z=samples[i]
                return (x+side*(frac*w+out),y,z+dz)
            for i,(y,x,w,z) in enumerate(samples[:-1]):
                def band(material,left,right,top,depth):
                    corners=[(i,left),(i,right),(i+1,right),(i+1,left)]
                    if side<0:corners.reverse()
                    road.solid(*[[at(j,*edge,h) for j,edge in corners] for h in (top-depth,top)],material)
                elevated=-285<=y<0
                band('concrete',(-1,0),(1,0),-.16,1.28 if elevated else .64)
                band('asphalt',(-1,0),(1,0),0,.16)
                for f in [-1,1]:
                    band('paint',(f,-f*.48),(f,-f*.37),.012,.01)
                if i%3==0:band('paint',(0,-.064),(0,.064),.013,.01)
                # The outer footway and cycle lane continue down to the junction.
                if y>=-271 and y<482:
                    band('edge',(1,0),(1,7.95),-.04,.6)
                    band('path',(1,0),(1,7.95),.14,.18)
                    band('cycle',(1,.35),(1,3.63),.163,.023)
                    band('paint',(1,3.6),(1,3.71),.179,.012)
                    for edge in [0,7.68]:
                        band('concrete',(1,edge),(1,edge+.23),.3,.21)
                        for h in [.66,1.32]:
                            band('white',(1,edge+.04),(1,edge+.13),h,.075)
                        road.rod('edge',at(i,1,edge+.08,.25),at(i,1,edge+.08,1.31),.057,6)
                    if i%8==2:
                        road.rod('iron',at(i,1,.1,.25),at(i,1,.1,8.4),.088)
                        road.rod('iron',at(i,1,.1,8.1),at(i,1,-1.7,8.66),.06)
                        road.box('lamp',*at(i,1,-1.7,8.66),1.2,.36,.13)
                if elevated:
                    band('panel',(-1,0),(-1,.22),.48,.5)
                    band('iron',(-1,.04),(-1,.15),.75,.09)
                    road.rod('edge',at(i,-1,.1,.45),at(i,-1,.1,.76),.05)
                    if i%9==3:
                        road.box('concrete',x+side*2.7,y,(z-3)/2,3.1,2.9,z,.42)
                        road.box('edge',x+side*3.1,y,z-1.6,11.8,2.9,.8,.25)
        for i,(a,b) in enumerate(zip(slip,slip[1:])):
            dx,dy=b[0]-a[0],b[1]-a[1]
            length=hypot(dx,dy)
            corners=[(a,-2),(a,2),(b,2),(b,-2)]
            road.solid(*[[(p[0]+dy*w/length,p[1]-dx*w/length,p[2]+h)
                          for p,w in corners] for h in (-.58,.04)],'asphalt')
    finish(road)
