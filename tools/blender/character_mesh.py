"""Closed lofts in thousandths of standing height, with one painted UV atlas."""
from math import cos, sin, pi
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common_pipeline as cp


def blend(a, b, t):
    t = max(0, min(1, t))
    return {a: 1 - t, b: t}


class Figure:
    def __init__(self, name):
        self.name = name
        self.verts, self.weights, self.faces, self.uvs = [], [], [], []
        self.tiles = []
        self.paint = np.ones((1024, 1024, 4), dtype=np.float32)
        self.slots = [(x, y) for y in range(960, 448, -64) for x in range(960, -1, -64)]
        self.small = []
        self.bone = "spine.006"

    def loft(self, rows, color, n=12, *, size=64, shape=None, ink=None):
        """Each row contains a ring of vertices ordered counterclockwise up the path."""
        if size == 32:
            if not self.small:
                x, y = self.slots.pop()
                self.small = [(x+i, y+j) for i in (0, 32) for j in (0, 32)]
            x, y = self.small.pop()
            w = h = size
        elif size == 64:
            x, y = self.slots.pop()
            w = h = size
        else:
            x, y, w, h = size
        first = len(self.verts)
        last = len(rows) - 1
        for j, ring in enumerate(rows):
            for i, p in enumerate(ring):
                p = Vector(p)
                if shape:
                    shape(p, i, j)
                self.verts.append(p * 0.00174)
                weights = self.bone(p) if callable(self.bone) else self.bone
                self.weights.append({weights: 1} if isinstance(weights, str) else weights)

        def uv(u, v):
            return ((x+4.37+u*(w-8))/1024, (y+4.61+v*(h-8))/1024)

        for j in range(last):
            for i in range(n):
                a = first+j*n+i
                b = first+j*n+(i+1)%n
                self.faces.append((a, b, b+n, a+n))
                self.uvs.extend([uv(i/n, j/last), uv((i+1)/n, j/last),
                                 uv((i+1)/n, (j+1)/last), uv(i/n, (j+1)/last)])
        # Cap fans have their own paired swatches. Avoid thin triangles at the poles.
        k = len(self.tiles)
        for j, step in ((0,-1), (last,1)):
            left = 512 + k%16*32 + (16 if j else 0)
            bottom = 256 + k//16*32
            self.paint[bottom:bottom+32,left:left+16,:3] = np.array(bytes_to_rgb(color))/270
            center = len(self.verts)
            ring = first+j*n
            self.verts.append(sum(self.verts[ring:ring+n], Vector())/n)
            self.weights.append(self.weights[ring])
            for i in range(n):
                self.faces.append((center,ring+i,ring+(i+step)%n))
                self.uvs.append(((left+8)/1024,(bottom+16)/1024))
                for t in (i,i+step):
                    self.uvs.append(((left+8+6*sin(2*pi*t/n))/1024,
                                     (bottom+16-step*13*cos(2*pi*t/n))/1024))
        self.tiles.append((first, n, last, x, y, w, h, color, ink))

    def body(self, profile, color, n=16, **kw):
        # Profile rings ascend from bottom to top. Seam runs down the back.
        rows = []
        for z, width, depth, cy, cx in profile:
            rows.append([(cx-width*sin(i*2*pi/n), cy+depth*cos(i*2*pi/n), z) for i in range(n)])
        self.loft(rows, color, n, **kw)

    def oval(self, p, radii, color, n=10, **kw):
        x, y, z = p
        a, b, c = radii
        self.body([(z+c*sin(t), a*cos(t), b*cos(t), y, x)
                   for t in (-1.31, -.72, 0, .72, 1.31)], color, n, **kw)

    def tube(self, path, color, n=8, **kw):
        pts = [Vector(p[:3]) for p in path]
        rows = []
        axis = Vector((0, -1, 0))
        for j, p in enumerate(pts):
            d = (pts[min(len(pts)-1, j+1)]-pts[max(0, j-1)]).normalized()
            if abs(axis.dot(d)) > .98:
                axis = d.orthogonal().normalized()
            side = d.cross(axis).normalized()
            axis = side.cross(d)
            r = path[j][3]
            depth = path[j][4] if len(path[j]) == 5 else r
            rows.append([p+axis*(depth*cos(2*pi*i/n))+side*(r*sin(2*pi*i/n)) for i in range(n)])
        self.loft(rows, color, n, **kw)

    def bake(self, mesh):
        # Bake short range contact shadows at the rings, then interpolate inside each UV island.
        tree = BVHTree.FromPolygons(self.verts, self.faces)
        rays = [Vector(d).normalized() for d in ((1,1,1),(-1,1,1),(1,-1,1),(-1,-1,1),
                                                (1,1,-1),(-1,1,-1),(1,-1,-1),(-1,-1,-1))]
        ao = []
        for v in mesh.vertices:
            p, normal = v.co, v.normal
            blocked = sum(tree.ray_cast(p+normal*.001, d, .054)[0] is not None
                          for d in rays if normal.dot(d) > 0)
            ao.append(1 - .058*blocked)

        for start, n, last, x, y, w, h, color, ink in self.tiles:
            v, u = np.mgrid[:h, :w]
            u = np.clip((u-3.5)/(w-8), 0, 1)
            v = np.clip((v-3.5)/(h-8), 0, 1)
            a, b = u*n, v*last
            i, j = a.astype(int)%n, np.minimum(b.astype(int), last-1)
            f, g = a%1, b-j
            grid = np.array(ao[start:start+n*(last+1)]).reshape(last+1,n)
            shade = sum(grid[j+k, (i+l)%n] * sy * sx
                        for k, sy in enumerate((1-g, g)) for l, sx in enumerate((1-f, f)))
            rgb = np.array(bytes_to_rgb(color)) * np.ones((h,w,3))
            if ink:
                rgb = ink(rgb, u, v)
            shade *= .98 + .04*np.cos(4*pi*u) - .11*(v < .055) + .05*(v > .92)
            self.paint[y:y+h,x:x+w,:3] = np.clip(rgb*shade[...,None]/255, 0, 1)
        img = bpy.data.images.new(self.name+" Ink", 1024, 1024, alpha=False)
        img.pixels.foreach_set(self.paint.ravel())
        folder = Path(cp.ROOT)/"work"/"textures"/self.name
        folder.mkdir(parents=True, exist_ok=True)
        img.filepath_raw = str(folder/"paint.png")
        img.file_format = "PNG"
        img.save()
        return img.filepath_raw

    def finish(self, rig):
        name = self.name.title()+"_Mesh"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces, shade_flat=False)
        assert not mesh.validate(), "Invalid character mesh"
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.asarray(self.uvs, dtype=np.float32).ravel())
        path = self.bake(mesh)
        cp.ensure_principled_material(ob, "M_"+self.name, base_color_path=path, roughness=.86)
        for node in ob.active_material.node_tree.nodes:
            if node.type == "TEX_IMAGE":
                node.image.pack()
        cp.apply_smooth_outline_normals(ob)
        # glTF rotates positions into Y-up space but treats COLOR_0 as plain data.
        for c in mesh.color_attributes.active_color.data:
            x, y, z, a = c.color
            c.color = (x, z, 1-y, a)
        groups = {b.name: ob.vertex_groups.new(name=b.name) for b in rig.data.bones}
        for i, weights in enumerate(self.weights):
            assert abs(sum(weights.values()) - 1) < .0001 and len(weights) <= 4
            for bone, weight in weights.items():
                if weight > 0:
                    groups[bone].add([i], weight, "REPLACE")
        ob.parent = rig
        ob.modifiers.new("Rig", "ARMATURE").object = rig
        return ob


def bytes_to_rgb(color):
    return list(bytes.fromhex(color))
