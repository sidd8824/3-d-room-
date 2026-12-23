import bpy as b,sys,os
from pathlib import Path
folder=Path(__file__).resolve().parents[2]/'Onyx-Blender'
scene_file=Path(__file__).resolve().parents[2]/'Onyx-Blender/Villa-512.blend'
if not scene_file.exists():scene_file=Path(__file__).with_name('Villa-512.blend')
b.ops.wm.open_mainfile(filepath=str(scene_file))
s=b.context.scene
if os.getenv('GPU'):
    p=b.context.preferences.addons['cycles'].preferences
    p.compute_device_type='METAL';p.refresh_devices()
    for d in p.devices:d.use=d.type=='METAL'
    s.cycles.device='GPU';s.cycles.use_denoising_gpu=True;s.cycles.use_auto_tile=False
s.cycles.samples=int(sys.argv[2]);s.render.resolution_x=int(sys.argv[1]);s.render.resolution_y=round(s.render.resolution_x*.5625)
for name in sys.argv[3:]:
    s.camera=next(o for o in s.objects if o.type=='CAMERA' and o.name.startswith(name))
    s.render.resolution_y=round(s.render.resolution_x*(.75 if name=="01" else .5625))
    s.render.filepath=str(folder/(s.camera.name.replace(' ','-')+'-'+sys.argv[1]+'.png'))
    b.ops.render.render(write_still=True)
