"""Settle the runner once in Blender. Export bed-local XYZ millimetres for the browser."""
import bpy as b, math, json, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
b.ops.wm.open_mainfile(filepath=str(Path(sys.argv[1]).resolve()))
s=b.context.scene
duvet=next(o for o in s.objects if o.type=='MESH' and o.parent and o.parent.name=='mattress' and len(o.data.vertices)==6497)
runner=next(o for o in s.objects if o.type=='MESH' and o.parent and o.parent.name=='throw' and len(o.data.vertices)==3219)
for ob in list(s.objects):
    if ob.type=='MESH' and ob not in [runner,duvet]:b.data.objects.remove(ob,do_unlink=True)
duvet.modifiers.new('Duvet','COLLISION')
duvet.collision.thickness_outer=.008
anchors=runner.vertex_groups.new(name='Tuck')
for v in runner.data.vertices:
    x,y,z=v.co
    v.co.x*=1.022
    v.co.y+=.019*math.sin(x*3.7+y*4)+.023*math.cos(x*2)+.034*math.sin(12*y)
    v.co.z+=.035+.012*math.cos(7*x-11*y)
    if abs(x)<.61 and abs(y+.32)<.06:anchors.add([v.index],.33,'REPLACE')
cloth=runner.modifiers.new('Wool','CLOTH')
cfg=cloth.settings
cfg.quality=6;cfg.mass=.27;cfg.air_damping=3;cfg.bending_stiffness=.36
cfg.vertex_group_mass=anchors.name
cloth.collision_settings.distance_min=.008
cloth.collision_settings.collision_quality=4
for f in range(1,29):
    s.frame_set(f)
    mesh=runner.evaluated_get(b.context.evaluated_depsgraph_get()).data
coords=[(round(v.co.x*1000),round(v.co.z*1000),round(-v.co.y*1000)) for v in mesh.vertices]
print('Bounds',[(min(a),max(a)) for a in zip(*coords)])
assert min(v[1] for v in coords)>20 and max(v[1] for v in coords)<900
(root/'src/furniture/runner.json').write_text(json.dumps(coords,separators=(',',':')))
