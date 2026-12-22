"""Blender construction helpers. Author in metres as (right, aft, up)."""
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / 'public/assets/models/brand'
RENDERS = ROOT / '.ai/renders'


def xyz(p):
    x, aft, up = p
    return Vector((x, -aft, up))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, roughness=.35, metal=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    color = [int(rgb[i:i+2], 16) / 255 for i in (0, 2, 4)]
    rgba = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in color] + [1]
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    if glow:
        shader.inputs['Emission Color'].default_value = rgba
        shader.inputs['Emission Strength'].default_value = glow
    return mat


class Part:
    """Collect solid pieces in one flat-shaded mesh with shared material slots."""
    def __init__(self, name, origin=(0, 0, 0)):
        self.mesh = bpy.data.meshes.new(name)
        self.origin = xyz(origin)
        self.bm = bmesh.new()

    def solid(self, points, faces, mat, bevel=0, *, closed=True):
        bm = self.bm
        vertices = [bm.verts.new(xyz(p) - self.origin) for p in points]
        surfaces = []
        for i, indices in enumerate(faces):
            face = bm.faces.new([vertices[j] for j in indices])
            m = mat[i] if isinstance(mat, list) else mat
            if m.name not in self.mesh.materials:
                self.mesh.materials.append(m)
            face.material_index = self.mesh.materials.find(m.name)
            surfaces.append(face)
        if closed:
            bmesh.ops.recalc_face_normals(bm, faces=surfaces)
        if bevel:
            edges = [e for v in vertices for e in v.link_edges if e.verts[0] == v]
            bmesh.ops.bevel(bm, geom=vertices + edges, offset=bevel, segments=1,
                            affect='EDGES', clamp_overlap=True, material=self.mesh.materials.find(mat.name))

    def loft(self, rings, mat, bevel=0):
        n = len(rings[0])
        faces = [list(range(n))]
        for k in range(len(rings)-1):
            for i in range(n):
                a, b = k*n+i, k*n+(i+1)%n
                faces.append([a, b, b+n, a+n])
        faces.append(list(range((len(rings)-1)*n, len(rings)*n)))
        self.solid([p for ring in rings for p in ring], faces, mat, bevel)

    def across(self, x0, x1, profile, mat, bevel=0):
        self.loft([[(x, s, h) for s, h in profile] for x in (x0, x1)], mat, bevel)

    def box(self, center, size, mat, bevel=0):
        x, s, h = center
        a, b, c = (v/2 for v in size)
        self.across(x-a, x+a, [(s-b,h-c), (s+b,h-c), (s+b,h+c), (s-b,h+c)], mat, bevel)

    def bar(self, start, end, width, depth, mat, bevel=0):
        a, b = Vector(start), Vector(end)
        along = (b-a).normalized()
        u = along.cross(Vector((0, 0, 1))).normalized() * (width/2)
        v = along.cross(u).normalized() * (depth/2)
        self.loft([[p-u-v, p+u-v, p+u+v, p-u+v] for p in (a,b)], mat, bevel)

    def finish(self):
        # The bevel operator can emit faces in different orders between processes.
        ordered = sorted(self.bm.faces, key=lambda f: sorted(tuple(v.co) for v in f.verts))
        for index, face in enumerate(ordered):
            face.index = index
        self.bm.faces.sort()
        self.bm.normal_update()
        self.bm.to_mesh(self.mesh)
        self.bm.free()
        self.mesh.update()
        obj = bpy.data.objects.new(self.mesh.name, self.mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = self.origin
        print(obj.name, len(self.mesh.loop_triangles), 'triangles')
        return obj


def export(name):
    MODELS.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(MODELS / (name + '.glb')), export_format='GLB',
                              export_yup=True, export_animations=False, export_texcoords=False,
                              export_apply=True, export_cameras=False, export_lights=False)


def studio(floor=0):
    RENDERS.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.42, .51, .68)
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.exposure = -1.1

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,floor-.001))
    bpy.context.object.data.materials.append(material('Floor', '6383a3', .52))
    for pos, watts, size, color in [
        ((4,-3,6), 1450, 2, (1,.84,.69)),
        ((-3,4,5), 1800, 2, (.74,.87,1)),
        ((-4,-4,3), 260, 3, (1,.96,.94)),
    ]:
        lamp = bpy.data.lights.new('Softbox', 'AREA')
        lamp.energy, lamp.size, lamp.color = watts, size, color
        obj = bpy.data.objects.new('Softbox', lamp)
        scene.collection.objects.link(obj)
        obj.location = xyz(pos)
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object


def preview(name, eye, target, lens=56, ortho=None, size=(960, 600)):
    scene = bpy.context.scene
    cam = scene.camera
    cam.location = xyz(eye)
    cam.rotation_euler = (xyz(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    cam.data.lens = lens
    if ortho:
        cam.data.ortho_scale = ortho
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = str(RENDERS / (name + '.png'))
    bpy.ops.render.render(write_still=True)
