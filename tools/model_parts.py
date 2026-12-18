"""Shared Blender mesh primitives for the original vehicle and city models."""
from math import cos, sin, tau
import bpy
from mathutils import Vector

materials = {}


def create_materials(palette):
    for key, value in palette.items():
        material = bpy.data.materials.new(key)
        material.diffuse_color = [pow(int(value[i:i+2],16)/255,2.2) for i in (0,2,4)] + [1]
        material.roughness = .2 if key == 'glass' else .68
        shader = material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = material.diffuse_color
        shader.inputs['Roughness'].default_value = material.roughness
        materials[key] = material


class Part:
    def __init__(self, name, parent=None):
        self.vertices, self.faces, self.colors = [], [], []
        self.mesh = bpy.data.meshes.new(name)
        self.obj = bpy.data.objects.new(name, self.mesh)
        bpy.context.collection.objects.link(self.obj)
        self.obj.parent = parent

    def solid(self, bottom, top, color):
        offset, n = len(self.vertices), len(bottom)
        self.vertices.extend(bottom + top)
        low = list(range(offset, offset+n))
        high = [v+n for v in low]
        self.faces.extend([low[::-1], high])
        self.faces.extend([[low[i-1], low[i], high[i], high[i-1]] for i in range(n)])
        self.colors.extend([color]*(n+2))

    def box(self, color, x,y,z, w,l,h, bevel=0, tilt=0):
        a,b = w/2,l/2
        k = min(bevel,a*.9,b*.9)
        points = [(-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k)] if k else [(-a,-b),(a,-b),(a,b),(-a,b)]
        self.solid(*[[(x+dx,y+dy+sign*tilt/2,z+sign*h/2) for dx,dy in points] for sign in (-1,1)],color)

    def rod(self, color, start, end, radius, sides=8):
        axis = (Vector(end)-Vector(start)).normalized()
        u = axis.orthogonal().normalized()*radius
        v = axis.cross(u)
        ring = [u*cos(tau*i/sides)+v*sin(tau*i/sides) for i in range(sides)]
        self.solid(*[[tuple(Vector(p)+r) for r in ring] for p in (start,end)],color)

    def finish(self):
        self.mesh.from_pydata(self.vertices, [], self.faces)
        keys = sorted(set(self.colors))
        for key in keys:
            self.mesh.materials.append(materials[key])
        for face, color in zip(self.mesh.polygons,self.colors,strict=True):
            face.material_index = keys.index(color)
        self.mesh.update()
