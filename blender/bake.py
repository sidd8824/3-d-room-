"""Bake short-range contact shadows for the switchable bedroom floor."""
import bpy as b
import numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
scene_file=Path(__file__).resolve().parents[2]/'Onyx-Blender/Villa-512.blend'
if not scene_file.exists():scene_file=Path(__file__).with_name('Villa-512.blend')
b.ops.wm.open_mainfile(filepath=str(scene_file))
s=b.context.scene
s.cycles.samples=2
s.cycles.device='CPU'
s.objects['Floor_Oak'].hide_render=True
s.objects['Bed_Rug'].hide_render=True
b.ops.object.select_all(action='DESELECT')
b.ops.mesh.primitive_plane_add(size=2,location=(2.25,-3.05,.002))
plane=b.context.object
plane.scale=(2.26,3.06,1)
mat=b.data.materials.new('Ground contact')
mat.use_nodes=True
plane.data.materials.append(mat)
n=mat.node_tree.nodes
link=mat.node_tree.links.new
ao=n.new('ShaderNodeAmbientOcclusion')
ao.inputs['Distance'].default_value=.76
ao.samples=32
emit=n.new('ShaderNodeEmission')
link(ao.outputs['Color'],emit.inputs[0])
link(emit.outputs[0],n['Material Output'].inputs['Surface'])
target=n.new('ShaderNodeTexImage')
w,h=448,608
im=b.data.images.new('Floor AO',w,h,float_buffer=True)
im.colorspace_settings.name='Non-Color'
target.image=im
n.active=target
b.ops.object.bake(type='EMIT',margin=0)
pixels=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,4)
for _ in range(4):
    for axis in (0,1):
        pad=np.pad(pixels,((1,1),(0,0),(0,0)) if axis==0 else ((0,0),(1,1),(0,0)),mode='edge')
        pixels=(2*pixels+np.take(pad,range(pixels.shape[axis]),axis)+np.take(pad,range(2,pixels.shape[axis]+2),axis))*.25
pixels[:,:,:3]=.12+.88*pixels[:,:,:3]
im.pixels.foreach_set(pixels.ravel())
im.file_format='PNG'
im.filepath_raw=str(root/'src/textures/floor-contact.png')
im.save()
