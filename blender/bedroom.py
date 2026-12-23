"""Villa 512 | Blender 4.5 build. Working coordinates are east, south, height in metres."""
from pathlib import Path
from math import sin,cos,pi,exp,radians
from collections import defaultdict
import bpy as b, mathutils as mu, random, os, sys
root=Path(__file__).resolve().parents[1]
out=root.parent/'Onyx-Blender'
out.mkdir(exist_ok=True)
tex=root/'src/textures'
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.unit_settings.system='METRIC'
s.render.engine='CYCLES'
s.cycles.samples=64
s.cycles.use_denoising=True
s.cycles.max_bounces=8
s.cycles.transparent_max_bounces=14
s.cycles.transmission_bounces=6
s.cycles.sample_clamp_indirect=6
s.cycles.use_adaptive_sampling=True
s.cycles.adaptive_threshold=.024
s.render.resolution_percentage=100
s.render.resolution_x,s.render.resolution_y=3840,2160
s.view_settings.view_transform='AgX'
s.view_settings.exposure=-1.14
s.view_settings.look='AgX - Medium High Contrast'
s.render.image_settings.file_format='PNG'
s.world=b.data.worlds.new('Sky light')
s.world.color=(.5,.62,.78)
s.render.film_transparent=False
s.render.use_persistent_data=True
s.render.image_settings.color_mode='RGB'
b.context.preferences.filepaths.save_version=0
def vec(x,y,z):return mu.Vector((x,-y,z))
def rgb(c):return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
mats={}
def mat(key,c,r=.48,m=0,img=None,emit=0,bump=0):
    t=b.data.materials.new(key);mats[key]=t;t.diffuse_color=rgb(c);t.use_nodes=True
    n=t.node_tree.nodes;link=t.node_tree.links.new;bs=n['Principled BSDF'];bs.location=(50,180)
    def put(k,val):bs.inputs[k].default_value=val
    put('Base Color',rgb(c));put('Roughness',r);put('Metallic',m)
    if img:
        a=n.new('ShaderNodeTexImage');a.location=(-870,180);a.image=b.data.images.load(str(tex/(img+'.jpg')),check_existing=True)
        a.extension='MIRROR'
        mix=n.new('ShaderNodeMixRGB');mix.location=(-510,240);mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.inputs[2].default_value=rgb(c)
        link(a.outputs[0],mix.inputs[1]);link(mix.outputs[0],bs.inputs['Base Color'])
    if bump:
        bn=n.new('ShaderNodeBump');bn.location=(-230,-200);bn.inputs['Distance'].default_value=bump;bn.inputs['Strength'].default_value=.38
        if img:link(a.outputs[0],bn.inputs['Height'])
        else:
            noise=n.new('ShaderNodeTexNoise');noise.location=(-670,-190);noise.inputs['Scale'].default_value=190
            link(noise.outputs[0],bn.inputs['Height'])
        link(bn.outputs[0],bs.inputs['Normal'])
    if emit:
        put('Emission Color',rgb(c));put('Emission Strength',emit)
        if img: link(mix.outputs[0],bs.inputs['Emission Color'])
    return bs
mat('Plaster','ede3d4',.88,bump=.00024)
mat('Ceiling','faf4ec',.88)
mat('Oak','e1c8b2',.43,img='oak-floor',bump=.002)
mat('Joinery','c49b79',.38,img='walnut-wood',bump=.002)
mat('Carving','f5d2a1',.42,img='carved-walnut',bump=.008)
mat('Shadow','291b15',.66)
mat('Bronze','423931',.33,.83)
mat('Gold','deab65',.27,.86)
mat('Satin','c28644',.33,.76)
mat('Inlay','ffe3a1',.18,.91)
mat('Linen','fff9ed',.86,img='linen-drape',bump=.0009).inputs['Sheen Weight'].default_value=.26
mat('Seat','e3c9ac',.74,img='linen-drape',bump=.001)
mat('Piping','cab695',.71)
mat('Sheer','fffaf3',.8,img='linen-drape').inputs['Alpha'].default_value=.27
mat('Garden','fffefa',.88,img='garden-view',emit=1.65)
mat('Linear','ffdc99',.35,emit=3)
mat('Lamp','ffe3ac',.33,emit=3.5,bump=.0007)
mat('Glow','ffe2a3',.25,emit=14)
mat('Diffuser','ffd19b',.26,emit=1.8)
glass=mat('Crystal','fff5e5',.077,.04)
glass.inputs['Transmission Weight'].default_value=.89
glass.inputs['IOR'].default_value=1.55
mat('Stone','cda875',.36,img='onyx-wave',emit=1.05,bump=.00038)
n=mats['Stone'].node_tree; bs=n.nodes['Principled BSDF']
ramp=n.nodes.new('ShaderNodeValToRGB');ramp.location=(-460,-480)
ramp.color_ramp.elements[0].position=.12;ramp.color_ramp.elements[0].color=(.09,.038,.016,1)
ramp.color_ramp.elements[1].position=.88;ramp.color_ramp.elements[1].color=(3.5,1.84,.61,1)
e=ramp.color_ramp.elements.new(.5);e.color=(.65,.32,.095,1)
n.links.new(n.nodes.get('Image Texture').outputs[0],ramp.inputs[0]);n.links.new(ramp.outputs[0],bs.inputs['Emission Color'])
rng=random.Random(512)
groups=defaultdict(lambda:[[],[],[]])
def mesh(key,v,f,uv,rounding=0,smooth=False):
    vv,ff,tt=groups[(section,key,rounding,smooth)]
    start=len(vv);vv.extend(vec(*p) for p in v);ff.extend(tuple(start+j for j in reversed(face)) for face in f);tt.extend(tuple(reversed(t)) for t in uv)
def box(key,center,size,rad=0):
    x,y,z=center;dx,dy,dz=size
    v=[(x+dx*(i%2-.5),y+dy*((i//2)%2-.5),z+dz*(i//4-.5)) for i in range(8)]
    f=[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)]
    uv=[];shift=rng.random() if key=='Joinery' else 0
    for idx,face in enumerate(f):
        t=[]
        for j in face:
            X,Y,Z=v[j]
            U,V=[(X-x)/dx+.5,(Y-y)/dy+.5,(Z-z)/dz+.5],None
            u,w=[(U[0],1-U[1]),(U[0],U[2]),(U[1],U[2])][idx//2]
            if key=='Joinery':u,w=(Z*.39+shift,(Y+X)*1.25)
            if key=='Carving':w*=5
            if key=='Oak':u,w=X*.51,-Y*.50
            if key=='Garden':u,w=U[0],U[2]
            t.append((u,w))
        uv.append(t)
    mesh(key,v,f,uv,rad)
def grid(key,n,m,fn,uv=lambda u,v:(u,v),flip=False):
    v=[];f=[];t=[];coords=[]
    for j in range(m+1):
        for i in range(n+1):
            u=i/n;w=j/m;v.append(fn(u,w));coords.append(uv(u,w))
            if i*j:
                k=j*(n+1)+i;q=(k-n-2,k-n-1,k,k-1)
                if flip:q=q[::-1]
                f.append(q);t.append([coords[a] for a in q])
    mesh(key,v,f,t,0,True)
def lathe(key,c,profile,N=40,ratio=(1,1),smooth=True,phase=0):
    x,y,z=c;v=[];f=[];t=[]
    for j,(r,h) in enumerate(profile):
        for i in range(N):
            a=2*pi*i/N+phase;v.append((x+r*cos(a)*ratio[0],y+r*sin(a)*ratio[1],z+h))
            if j:
                k=(j-1)*N+i;l=(j-1)*N+(i+1)%N
                f.append((k,l,l+N,k+N));t.append([(i/N,j-1),((i+1)/N,j-1),((i+1)/N,j),(i/N,j)])
    mesh(key,v,f,t,0,smooth)
def rod(key,x,y,a,h,r,N=24):
    lathe(key,(x,y,a),[(.00001,0),(r,0),(r,h),(.00001,h)],N,smooth=False)
def room(x,y,z,w,d,h,k='Plaster',r=.002):box(k,(x,y,z),(w,d,h),r)
section='Structure'
room(-.09,3.05,1.625,.18,6.1,3.25)
room(4.59,2.26,1.625,.18,4.52,3.25)
room(4.59,5.31,2.91,.18,1.58,.68)
room(2.25,6.19,1.625,4.5,.18,3.25)
room(.31,-.095,1.625,.62,.19,3.25)
room(3.98,-.095,1.625,1.04,.19,3.25)
room(2.04,-.095,.28,2.84,.19,.56)
room(2.04,-.095,3.045,2.84,.19,.41)
room(.77,6.072,1.21,1.01,.054,2.42,'Joinery',.006)
for x in [.245,1.295]:room(x,6.041,1.228,.056,.08,2.456,'Joinery',.004)
room(.77,6.041,2.447,1.1,.08,.055,'Joinery')
for x in [.51,1.03]:room(x,6.043,1.2,.009,.005,2.39,'Gold')
room(1.148,6.012,1.08,.032,.058,.31,'Gold',.008)
for a in [.0,.08]:
    for x in [1.56+a,4.24-a]:room(x,6.08,1.55,.022,.027,2.64-2*a,'Gold' if a else 'Plaster',.004)
    for z in [.23+a,2.87-a]:room(2.90,6.08,z,2.68-2*a,.027,.022,'Gold' if a else 'Plaster',.004)
room(2.9,6.07,.05,3.18,.04,.1,'Joinery')
room(.017,3.05,.05,.034,6.1,.1,'Joinery')
room(4.474,2.26,.05,.052,4.52,.10,'Joinery')
section='Floor'
room(2.25,3.05,-.03,4.5,6.10,.06,'Oak',0)
section='Portal'
for d in [4.545,6.065]:room(4.48,d,1.24,.23,.056,2.48,'Joinery')
room(4.49,5.3,2.51,.23,1.58,.105,'Joinery')
room(6.12,5.91,1.55,3.21,.36,3.1,'Joinery')
room(6.2,5.06,-.04,3.4,2.1,.08,'Plaster')
room(6.2,4.18,1.625,3.4,.15,3.25)
room(7.76,5.13,1.625,.12,2.3,3.25,'Joinery')
room(6.2,5.15,3.29,3.4,2.1,.08,'Ceiling')
section='Feature'
room(4.475,2.26,1.672,.045,4.51,3.145,'Shadow')
grid('Stone',64,64,lambda u,v:(4.426,.888+2.744*u,.104+3.13*v),lambda u,v:(u,v-.128*sin(v*pi)),True)
for sign in [-1,1]:
    y=2.26+sign*1.81
    room(4.452,y,1.667,.073,.874,3.13,'Joinery',.005)
    for i in range(17):
        d=2.26+sign*(1.406+.0355*i)
        room(4.403,d,1.67,.031,.029,3.133,'Joinery',.009)
    room(4.406,2.26+sign*2.111,1.67,.041,.193,3.128,'Carving',.004)
    for off in [1.379,2.005,2.218]:
        room(4.402,2.26+sign*off,1.67,.04,.010,3.138,'Gold',.002)
    room(4.414,2.26+sign*1.365,1.67,.008,.006,3.12,'Linear',.001)
for h in [.105,3.229]:room(4.412,2.26,h,.031,2.75,.012,'Satin')
section='Window'
for x in [.636,1.556,2.525,3.444]:
    room(x,-.055,1.70,.052,.116,2.28,'Bronze',.005)
    for dx in [-.03,.03]:room(x+dx,-.053,1.70,.009,.032,2.24,'Bronze')
for h in [.584,2.44,2.816]:room(2.04,-.055,h,2.84,.11,.046,'Bronze',.004)
for x in [1.511,2.57]:
    room(x,.015,1.54,.022,.022,.156,'Bronze')
    room(x,.043,1.492,.015,.045,.112,'Gold',.004)
room(2.04,.208,.24,2.85,.417,.45,'Shadow')
for j in range(4):
    x=.968+j*.714
    room(x,.423,.246,.71,.036,.38,'Seat',.005)
    room(x,.443,.412,.21,.009,.011,'Satin')
room(2.04,.229,.461,2.87,.462,.037,'Seat',.008)
for x in [1.323,2.757]:
    room(x,.235,.521,1.428,.452,.099,'Seat',.034)
    room(x,.462,.511,1.39,.004,.005,'Piping')
room(2.04,.39,3.169,4.07,.11,.162,'Ceiling')
room(2.04,.309,3.146,4.04,.029,.016,'Linear')
section='Drapery'
for side in [-1,1]:
    for sheer in [False,True]:
        def fold(u,v):
            bottom=.574 if sheer else .012
            phase=u*pi*(9 if sheer else 12)+.34*sin(13*u+2*v)+.16*sin(6*u-3*v)
            a=.033 if sheer else .062
            x=2.04+side*((1.045 if sheer else 1.44)+u*(.417 if sheer else .59)*(.99+.085*(1-v))+.013*sin(v*5+u*6))
            y=(.152 if sheer else .237)+a*(sin(phase)+.18*cos(phase*2.1)+.13*sin(v*11+u*5)*(1-v))*(1.05-.28*v)
            z=bottom+(3.21-bottom)*v+.009*cos(phase)*(1-v)**12
            return x,y,z
        grid('Sheer' if sheer else 'Linen',86,22,fold,lambda u,v:(u*.9,v*3.5),side>0)
section='Garden'
grid('Garden',16,4,lambda u,v:(-6.8+18*u,-4.65, -3.98+10.1*v),flip=True)
section='Ceiling'
room(2.25,3.05,3.33,4.54,6.14,.16,'Ceiling')
for x,y in [(.52,.86),(3.98,.87),(.52,3.68),(3.98,3.69),(.83,5.37),(2.25,5.37),(3.67,5.37)]:
    rod('Satin',x,y,3.237,.016,.048,36)
    rod('Bronze',x,y,3.235,.003,.038,36)
    rod('Linear',x,y,3.234,.002,.025,36)
for x,y,w,d in [(.1,3.05,.2,6.1),(2.33,6,4.32,.2)]:
    room(x,y,3.206,w,d,.088,'Ceiling')
    room(x+.10 if w<1 else x,y-.105 if w>1 else y,3.192,.018 if w<1 else w,d if w<1 else .018,.014,'Linear')
section='Pendants'
for y in [.56,3.96]:
    x=4.096
    rod('Satin',x,y,3.22,.03,.052)
    rod('Gold',x,y,2.233,.99,.006)
    for h in [1.528,2.168]:
        rod('Satin',x,y,h,.065,.082,48)
        for dz in [.003,.058]:rod('Inlay',x,y,h+dz,.004,.084,48)
    rod('Lamp',x,y,1.593,.575,.077,64)
    for k in range(32):
        q=k*pi/16
        rod('Crystal',x+.077*cos(q),y+.077*sin(q),1.593,.575,.0042,6)
    rod('Gold',x,y,1.032,.496,.0038,12)
    rod('Satin',x,y,1.023,.019,.009)
section='Chandelier'
C=(3.30,2.26,3.25);ratio=(.56,1.188)
lathe('Satin',C,[(.897,-.082),(.984,-.082),(1,-.068),(1,-.009),(.99,-.001),(.896,-.001),(.897,-.082)],128,ratio)
for h in [-.071,-.013]:lathe('Inlay',C,[(.998,h-.002),(1.002,h),(1.002,h+.003),(.998,h+.004)],128,ratio)
lathe('Gold',C,[(0,-.048),(.925,-.048),(.925,-.007),(0,-.007)],112,ratio)
for k,(r,count) in enumerate([(.914,132),(.799,112),(.676,96),(.55,76),(.425,58),(.29,38),(.146,18)]):
    for j in range(count):
        a=2*pi*j/count+k*.055
        x=C[0]+cos(a)*r*ratio[0];y=C[1]+sin(a)*r*ratio[1]
        length=.394+.061*sin(6.32*sin(a)*r+.28*k-.45)+.109*(1-r)+.007*sin(j*4)
        bottom=3.183-length
        rod('Gold',x,y,3.144,.056,.009,8)
        lathe('Crystal',(x,y,bottom),[(.0003,-.009),(.010,0),(.013,.016),(.013,length-.02),(.009,length),(.0003,length)],8,smooth=False,phase=a)
        if j%2==0:rod('Glow',x,y,bottom+.042,.016,.0048,6)
    lathe('Diffuser',C,[(r-.032,-.06),(r+.026,-.06),(r+.026,-.054),(r-.032,-.054)],112,ratio)
section='West'
for y in [.79,3.73]:
    room(.02,y,1.65,.04,.66,3.1,'Joinery')
    for j in range(19):room(.048,y-.306+j*.034,1.655,.026,.027,3.1,'Joinery',.008)
    rod('Lamp',.125,y,1.4,.56,.044)
    for h in [1.376,1.96]:rod('Gold',.125,y,h,.024,.049)
    room(.078,y,1.68,.08,.026,.31,'Satin')
for y in [1.133,3.386]:room(.036,y,1.65,.044,.014,3.10,'Gold')
for y in [1.23,3.29]:room(.009,y,1.643,.018,.022,2.93,'Seat',.004)
for h in [.19,3.095]:room(.009,2.26,h,.018,2.06,.022,'Seat',.004)
section='Portal'
for j in range(5):
    x=4.94+.597*j
    room(x,5.71,1.42,.591,.035,2.69,'Joinery',.003)
    room(x,5.685,1.42,.55,.018,2.64,'Bronze',.004)
    rod('Satin',x+.224,5.64,.81,1.15,.009)
    for h in [.84,1.93]:room(x+.224,5.66,h,.014,.05,.014,'Satin')
exec((root/'blender/furnishings.py').read_text())
collections={}
def coll(name):
    if name not in collections:
        c=b.data.collections.new(name);s.collection.children.link(c);collections[name]=c
    return collections[name]
web=[]
for (part,key,r,smooth),(v,f,uvs) in groups.items():
    name=part+'_'+key
    data=b.data.meshes.new(name);data.from_pydata(v,[],f);data.update()
    ob=b.data.objects.new(name,data);coll(part).objects.link(ob);data.materials.append(mats[key])
    layer=data.uv_layers.new(name='Finish')
    for poly,t in zip(data.polygons,uvs):
        poly.use_smooth=smooth
        for ix,uv in zip(poly.loop_indices,t):layer.data[ix].uv=uv
    if r:
        mod=ob.modifiers.new('Edge radius','BEVEL');mod.width=r;mod.segments=4 if r>.006 else 2;mod.harden_normals=True
        ob.modifiers.new('Face normals','WEIGHTED_NORMAL')
    if part=='Garden':ob.visible_shadow=False;ob.visible_diffuse=False
    if part in ['Window','Feature','Drapery','Chandelier','Ceiling','Pendants','Bed','WindowPillows']:web.append(ob)
    if key=='Crystal':ob.visible_shadow=False
def aim(o,target):
    o.rotation_euler=(vec(*target)-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,target,power,col,w,h):
    d=b.data.lights.new(name,'AREA');d.energy=power;d.shape='RECTANGLE';d.size=w;d.size_y=h;d.color=col
    o=b.data.objects.new(name,d);coll('Lighting').objects.link(o);o.location=vec(*pos);aim(o,target)
def cam(name,pos,target,lens):
    c=b.data.cameras.new(name);c.lens=lens;c.clip_start=.025
    o=b.data.objects.new(name,c);coll('Photography').objects.link(o);o.location=vec(*pos);aim(o,target);return o
light('North window',(2.04,-.27,1.84),(2.24,3.6,.83),365,(1,.951,.869),2.72,2.16)
light('Ceiling bounce',(2.44,2.5,2.65),(2.45,2.4,3.25),120,(1,.802,.57),2.5,3)
light('Crystal wash',(3.27,2.26,2.72),(3.27,2.26,0),86,(1,.746,.46),.91,2.08)
light('Walk-in',(5.85,5.25,2.91),(6,5,0),65,(1,.75,.55),1.56,.88)
light('Entrance fill',(.91,5.7,2.67),(3.86,1.1,.98),48,(1,.85,.68),1.45,1.7)
for y in [.56,3.96]:
    light('Pendant bounce',(4.22,y,1.87),(4.44,y,1.83),4,(1,.62,.32),.135,.57)
    light('Wall wash',(.18,y+.215,1.69),(.05,y+.215,1.55),1.7,(1,.69,.44),.1,.55)
sun=b.data.lights.new('Morning','SUN');sun.energy=3.3;sun.angle=.13;sun.color=(1,.83,.62)
o=b.data.objects.new('Morning',sun);coll('Lighting').objects.link(o);o.location=vec(5,-4,5.15);aim(o,(.5,2.5,0))
hero=cam('01 Onyx',(.315,2.18,1.27),(4.46,2.18,.978),13.65)
wide=cam('02 Suite',(1.015,5.80,1.415),(3.20,1.79,1.355),17.25)
cam('03 Crystals',(2.23,3.57,1.86),(3.31,2.26,2.96),42)
cam('04 Dresser',(2.99,3.42,1.26),(.36,2.26,.77),29)
s.camera=wide
if '--web' in sys.argv:
    # GLB contains the architectural meshes. The viewer binds the existing switchable finishes.
    for ob in web:ob.select_set(True)
    b.context.view_layer.objects.active=web[0]
    b.ops.export_scene.gltf(filepath=str(root/'src/textures/architecture.glb'),use_selection=True,export_format='GLB',export_materials='NONE',export_apply=True,export_yup=True,export_texcoords=True)
for name,file,x,y,z,angle in [
    ('Dresser','04-wave-dresser-mirror',.37,2.26,.001,pi/2),
    ('Ensemble','23-bedside-ensemble',3.15,2.26,.017,-pi/2),
    ('Vanity','05-sculptural-vanity',.347,4.914,.003,pi/2),
    ('Stool','06-curved-vanity-stool',.985,4.658,.005,pi/2)]:
    asset=root.parent/'Walnut-Suite/Models'/(file+'.glb')
    if not asset.exists():
        with b.data.libraries.load(str(root/'blender/Villa-512.blend')) as (src,dst):
            dst.collections=[name]
        s.collection.children.link(dst.collections[0])
        continue
    b.ops.object.select_all(action='DESELECT')
    b.ops.import_scene.gltf(filepath=str(asset))
    anchor=b.data.objects.new(name,None)
    coll(name).objects.link(anchor)
    anchor.location=vec(x,y,z);anchor.rotation_euler.z=angle
    for ob in list(b.context.selected_objects):
        if ob.parent is None:ob.parent=anchor
        if ob.name=='throw':ob.location.z+=.016
        for c in list(ob.users_collection):c.objects.unlink(ob)
        coll(name).objects.link(ob)
for m in b.data.materials:
    if not m.use_nodes:continue
    bs=m.node_tree.nodes.get('Principled BSDF')
    if not bs:continue
    if 'mirrorGlass' in m.name:
        for l in list(bs.inputs['Base Color'].links):m.node_tree.links.remove(l)
        bs.inputs['Base Color'].default_value=(.88,.86,.81,1)
        bs.inputs['Metallic'].default_value=1
        bs.inputs['Roughness'].default_value=.036
    if 'warmBulb' in m.name:
        bs.inputs['Emission Color'].default_value=(1,.71,.38,1)
        bs.inputs['Emission Strength'].default_value=8
    if 'amberGlass' in m.name:
        bs.inputs['Transmission Weight'].default_value=.86
        bs.inputs['Alpha'].default_value=.37
cam('05 Vanity',(3.17,5.565,1.25),(.43,4.88,.78),24)
if '--save' in sys.argv:
    b.ops.file.pack_all()
    b.ops.wm.save_as_mainfile(filepath=str(out/'Villa-512.blend'),compress=True)
