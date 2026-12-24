"""Bake diffuse daylight bounce only. Direct sun remains a real-time shadow caster."""
import sys
from pathlib import Path
import bpy as b
import numpy as np
from PIL import Image, ImageFilter

root=Path(__file__).resolve().parents[1]
b.ops.wm.open_mainfile(filepath=str(root/'blender/Villa-512.blend'))
s=b.context.scene
s.cycles.samples=24
s.cycles.device='CPU'
s.cycles.sample_clamp_indirect=5
for obj in s.objects:
    if obj.type=='LIGHT' and obj.name not in ('North window','Morning'):
        obj.hide_render=True
for mat in b.data.materials:
    if mat.use_nodes:
        for node in mat.node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':
                node.inputs['Emission Strength'].default_value=0

def bake(obj,name,w,h):
    b.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    b.context.view_layer.objects.active=obj
    im=b.data.images.new(name,w,h,float_buffer=True)
    im.colorspace_settings.name='Non-Color'
    nodes=obj.active_material.node_tree.nodes
    target=nodes.new('ShaderNodeTexImage')
    target.image=im
    nodes.active=target
    b.ops.object.bake(type='DIFFUSE',pass_filter={'INDIRECT'},margin=3)
    pixels=np.asarray(im.pixels[:]).reshape(h,w,4)[::-1,:,:3]
    print(name,np.percentile(pixels,[5,25,50,80,99]),flush=True)
    assert np.max(pixels)>0
    img=Image.fromarray(np.clip(pixels*100,0,255).astype('uint8'))
    img.filter(ImageFilter.GaussianBlur(2)).save(root/f'src/textures/daylight/{name}-bounce.jpg',quality=94)
    nodes.remove(target)

def bake_shell():
    # Oriented receivers just inside the finishes, one at a time. Blender
    # coordinates are (east, -south, up). UV origins match src/daylight.js.
    for name,origin,u,v in [
        ('ceiling',(0,0,3.23),(4.5,0,0),(0,-6.10,0)),
        ('west',(.052,0,0),(0,-6.10,0),(0,0,3.25)),
        ('south',(0,-6.05,0),(4.5,0,0),(0,0,3.25)),
        ('east',(4.37,0,0),(0,-4.52,0),(0,0,3.25)),
    ]:
        uv=[(0,0),(1,0),(1,1),(0,1)]
        mesh=b.data.meshes.new(name)
        verts=[np.array(origin)+x*np.array(u)+y*np.array(v) for x,y in uv]
        mesh.from_pydata(verts,[],[(0,3,2,1) if name in ('west','south') else (0,1,2,3)])
        layer=mesh.uv_layers.new()
        for loop in mesh.loops:
            layer.data[loop.index].uv=uv[loop.vertex_index]
        receiver=b.data.objects.new(name,mesh)
        s.collection.objects.link(receiver)
        mat=b.data.materials.new(name)
        mat.use_nodes=True
        mesh.materials.append(mat)
        bake(receiver,name,round(np.linalg.norm(u)*64),round(np.linalg.norm(v)*64))
        b.data.objects.remove(receiver,do_unlink=True)

if '--shell' in sys.argv:
    bake_shell()
else:
    for count,name in [(6497,'duvet'),(3219,'runner')]:
        obj=next(o for o in s.objects if o.type=='MESH' and len(o.data.vertices)==count)
        bake(obj,name,256,256 if name=='duvet' else 96)
    s.objects['Floor_Oak'].hide_render=True
    s.objects['Bed_Rug'].hide_render=True
    b.ops.mesh.primitive_plane_add(size=2,location=(2.25,-3.05,.002))
    plane=b.context.object
    plane.scale=(2.26,3.06,1)
    mat=b.data.materials.new('Ground')
    mat.use_nodes=True
    plane.data.materials.append(mat)
    bake(plane,'floor',448,608)
