# 새 썸네일 시안 (사이트에는 아직 쓰지 않는다). pip install bpy 뒤: python3 render.py <hue|ntck|moodi|meets|samala|aqua> 800 1520 96 결과.png → grade.py로 색 보정
import bpy, bmesh, sys, math, random
from mathutils import Vector, noise
key, w, h, spp, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; col = sc.collection
def link(o): col.objects.link(o); return o
def hexc(s, a=1):
    v=[int(s[i:i+2],16)/255 for i in (0,2,4)]; return tuple((c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in v)+(a,)
def mat(c='FFFFFF', rough=.5, metal=0, trans=0, ior=1.45, sss=0, sssr=(1,.6,.4), ssss=.1, sheen=0, coat=0, emit=None, es=1, bump=None, var=None):
    m=bpy.data.materials.new('m'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=next(x for x in n if x.type=='BSDF_PRINCIPLED')
    c=hexc(c) if isinstance(c,str) else c
    for k,v in {'Base Color':c,'Roughness':rough,'Metallic':metal,'Transmission Weight':trans,'IOR':ior,'Subsurface Weight':sss,'Subsurface Radius':sssr,'Subsurface Scale':ssss,'Sheen Weight':sheen,'Coat Weight':coat}.items(): p.inputs[k].default_value=v
    if emit: p.inputs['Emission Color'].default_value=hexc(emit); p.inputs['Emission Strength'].default_value=es
    tc=n.new('ShaderNodeTexCoord')
    if bump:
        scale,st,dist=bump; t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=8; l.new(tc.outputs['Object'],t.inputs['Vector'])
        b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=st; b.inputs['Distance'].default_value=dist; l.new(t.outputs[0],b.inputs['Height']); l.new(b.outputs[0],p.inputs['Normal'])
    if var:
        c2,scale=var; t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=10; l.new(tc.outputs['Object'],t.inputs['Vector'])
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68; r.color_ramp.elements[0].color=c; r.color_ramp.elements[1].color=hexc(c2); l.new(t.outputs[0],r.inputs[0]); l.new(r.outputs[0],p.inputs['Base Color'])
    return m
def mesh(vs, fs, m=None, smooth=True, loc=(0,0,0), rot=(0,0,0)):
    me=bpy.data.meshes.new('x'); me.from_pydata(vs,[],fs); me.update(); o=link(bpy.data.objects.new('x',me)); o.location=loc; o.rotation_euler=rot
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def grid(nx,ny,sx,sy,f,m,**k):
    vs=[];fs=[]
    for j in range(ny+1):
        for i in range(nx+1):
            x=(i/nx-.5)*sx;y=(j/ny-.5)*sy; vs.append(f(x,y))
    for j in range(ny):
        for i in range(nx): a=j*(nx+1)+i; fs.append((a,a+1,a+nx+2,a+nx+1))
    return mesh(vs,fs,m,**k)
def box(sx,sy,sz,m,loc=(0,0,0),rot=(0,0,0),bev=.05,seg=6):
    o=mesh([(x*sx/2,y*sy/2,z*sz/2) for x in(-1,1) for y in(-1,1) for z in(-1,1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,loc=loc,rot=rot)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg
    return o
def lathe(pts,m,loc=(0,0,0),rot=(0,0,0),n=96):
    vs=[(r*math.cos(a*2*math.pi/n),r*math.sin(a*2*math.pi/n),z) for r,z in pts for a in range(n)]
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(pts)-1) for i in range(n)]
    o=mesh(vs,fs,m,loc=loc,rot=rot); return o
def rnd(pts,r=.06,k=6):   # 꺾이는 점을 둥글게
    out=[pts[0]]
    for a,b,c in zip(pts,pts[1:],pts[2:]):
        a,b,c=map(Vector,(a,b,c)); d1=min(r,(a-b).length*.45); d2=min(r,(c-b).length*.45); p=b+(a-b).normalized()*d1 if d1 else b; q=b+(c-b).normalized()*d2 if d2 else b
        for i in range(k+1): t=i/k; out.append(tuple(p*(1-t)**2+b*2*t*(1-t)+q*t*t))
    return out+[pts[-1]]
def tube(pts,r,m,cyc=False):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=6; s=cu.splines.new('NURBS'); s.points.add(len(pts)-1); s.order_u=4; s.use_endpoint_u=True; s.use_cyclic_u=cyc; cu.resolution_u=8
    for p,q in zip(s.points,pts): p.co=(*q,1)
    cu.materials.append(m); return link(bpy.data.objects.new('c',cu))
def text(s,size,m,loc,rot=(0,0,0),ext=.004,font=None,al='CENTER',sp=1):
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.size=size; cu.extrude=ext; cu.align_x=al; cu.align_y='CENTER'; cu.space_character=sp; cu.materials.append(m)
    if font: cu.font=bpy.data.fonts.load(font)
    o=link(bpy.data.objects.new('t',cu)); o.location=loc; o.rotation_euler=rot; return o
def aim(o,t): o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
def light(kind,loc,to,e,c='FFFFFF',size=1,**k):
    d=bpy.data.lights.new('l',kind); d.energy=e; d.color=hexc(c)[:3]
    if kind=='SUN': d.angle=size
    elif kind=='AREA': d.size=size
    else: d.shadow_soft_size=size
    for a,b in k.items(): setattr(d,a,b)
    o=link(bpy.data.objects.new('l',d)); o.location=loc; aim(o,to); return o
def cam(loc,to,lens,f=None,focus=None,roll=0):
    d=bpy.data.cameras.new('c'); d.lens=lens; d.sensor_fit='VERTICAL'; d.sensor_height=36; o=link(bpy.data.objects.new('c',d)); o.location=loc; aim(o,to); o.rotation_euler.rotate_axis('Z',roll); sc.camera=o; d.clip_start=.01
    if f: d.dof.use_dof=True; d.dof.aperture_fstop=f; d.dof.focus_distance=(Vector(focus or to)-Vector(loc)).length
def world(c,s):
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; b=next((n for n in wd.node_tree.nodes if n.type=='BACKGROUND'),None); b.inputs[0].default_value=hexc(c); b.inputs[1].default_value=s
def fb(x,y,z,o=5): return noise.fractal(Vector((x,y,z)),.9,2.1,o)
SERIF='/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'; SANS='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
import os
SERIF=SERIF if os.path.exists(SERIF) else None; SANS=SANS if os.path.exists(SANS) else None
look='AgX - Medium High Contrast'; expo=0

if key=='hue':      # 늦은 오후 햇빛이 드는 벽 앞의 향수병, 아주 가까이
    world('FFE2C4',.12)
    plaster=mat('E3D6C6',.95,bump=(6,.35,.05),var=('CDB498',1.5)); grid(4,4,30,30,lambda x,y:(x,3,y),plaster); stone=mat('C9B299',.8,bump=(14,.5,.04),var=('A98E72',3)); box(9,4,2,stone,(1.6,.6,-1),bev=.04)
    box(1.3,1.3,2.6,stone,(-1.75,1.5,1.3),bev=.05)
    glass=mat('FFFFFF',.0,trans=1,ior=1.5); liq=mat('F2B36A',.0,trans=1,ior=1.36); gold=mat('C99A5B',.22,metal=1); wood=mat('2A1710',.38,bump=(3,.3,.02),coat=.3)
    R=(0,0,.38); box(1.7,.85,2.1,glass,(0,0,1.06),R,bev=.14,seg=10); box(1.5,.65,1.55,liq,(0,0,.9),R,bev=.1,seg=8)
    lathe(rnd([(0,2.1),(.3,2.1),(.3,2.32),(0,2.32)],.03),gold); lathe(rnd([(0,2.32),(.4,2.32),(.4,3.02),(0,3.02)],.09),wood)
    dark=mat('2B1A10',.5); n=Vector((math.sin(.38),-math.cos(.38),0)); text('HUE',.34,dark,tuple(n*.432+Vector((0,0,1.2))),(math.pi/2,0,.38),font=SERIF,sp=1.25); text('EAU DE PARFUM',.075,dark,tuple(n*.432+Vector((0,0,.93))),(math.pi/2,0,.38),font=SERIF,sp=1.4)
    sun=light('SUN',(7,-3.2,5.2),(0,.6,1.2),8.5,'FFD9AE',.01); d=(Vector((0,.6,1.2))-Vector((7,-3.2,5.2))).normalized()
    leaf=mat('223311',.8); base=Vector((-.6,2.9,2.6))-d*7; rt=d.cross(Vector((0,0,1))).normalized(); up=rt.cross(d)
    for s in range(13):       # 나뭇잎 그림자
        a=random.uniform(-.5,.5)+(.9 if s%2 else -.4); st=base+rt*random.uniform(-3.6,2.0)+up*random.uniform(-2.2,2.6)
        for i in range(11):
            p=st+(rt*math.cos(a)+up*math.sin(a))*i*.27; an=a+(.9 if i%2 else -.9); ax=(rt*math.cos(an)+up*math.sin(an)); ay=d.cross(ax)
            L=.55*(1-i*.045); W=.13; mesh([tuple(p+ax*(L*t)+ay*(W*math.sin(math.pi*t)**.8*sg)) for sg in(1,-1) for t in [k/8 for k in range(9)]],[(k,k+1,k+10,k+9) for k in range(8)],leaf)
    light('AREA',(3.5,2.2,2.5),(0,0,1),60,'FFB36B',1.6); light('AREA',(-4,-4,3),(0,0,1),40,'FFE9D2',4)
    cam((-1.5,-7.0,1.2),(-.12,0,1.78),60,1.0,(0,-.4,1.2),-.03)
elif key=='ntck':   # 빈 객석의 뒤쪽. 조명이 한 자리만 비춘다
    world('20060A',.05); velvet=mat('8E0C18',.75,sheen=1,bump=(60,.15,.01)); wood=mat('3A1A0E',.35,bump=(5,.2,.02),coat=.4); brass=mat('B98B4A',.3,metal=1)
    def prof(x,y):   # 등받이
        return None
    def seat(x,y,z,ry):
        vs=[];nx,nz=14,14
        for j in range(nz+1):
            for i in range(nx+1):
                u=i/nx*2-1;v=j/nz; top=1.18+.14*math.sqrt(max(0,1-u*u*.92)); X=u*.46*(1-.04*v); Z=.28+v*(top-.28); Y=-.05*(1-u*u)-.1*v-.03*math.sin(v*math.pi); vs.append((X,Y,Z))
        fs=[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(nz) for i in range(nx)]
        o=mesh(vs,fs,velvet); m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.15; m.offset=0; b=o.modifiers.new('b','BEVEL'); b.width=.05; b.segments=4; b.limit_method='ANGLE'
        c=box(.84,.16,.72,velvet,(0,.3,.58),(.22,0,0),bev=.07); a=[box(.09,.6,.07,wood,(s*.52,.2,.82),bev=.03) for s in(-1,1)]; g=[box(.05,.3,.8,wood,(s*.52,.15,.4),bev=.02) for s in(-1,1)]
        e=link(bpy.data.objects.new('e',None)); e.location=(x,y,z); e.rotation_euler=(0,0,ry)
        for k in [o,c,*a,*g]: k.parent=e
    for r in range(9):
        R=15-r*1.25; z=-r*.3
        for i in range(-9,10):
            a=(i+(.5 if r%2 else 0))*1.1/R
            if abs(a)<.5: seat(R*math.sin(a),15-R*math.cos(a),z,a)
    carpet=mat('2A0508',.95)
    for r in range(9): R=15-r*1.25; box(30,1.25,.3,carpet,(0,15-R+.1,-r*.3-.15),bev=0)
    stage=mat('1E0F08',.3,bump=(3,.2,.02)); box(16,5,1.0,stage,(0,14.3,-2.2),bev=.02)
    cur=mat('7A0711',.8,sheen=1); grid(900,30,17,9,lambda x,z:(x,16+.28*math.sin(x*6.5+.5*math.sin(x*1.7))*(.8+.2*math.sin(x*2.1))+.05*fb(x*3,z*.4,0),z+2.4),cur)
    light('SPOT',(2.6,.6,9.5),(.42,2.75,.0),9000,'FFE3B8',.1,spot_size=.2,spot_blend=.3); light('SPOT',(-3,6,8),(-.6,15.9,1.4),9000,'FFD3A0',.2,spot_size=.6,spot_blend=.8)
    light('AREA',(0,12,7),(0,4,0),420,'FF6A55',5); light('AREA',(-5,-3,5),(0,3,0),130,'7A86FF',4)
    v=bpy.data.materials.new('v'); v.use_nodes=True; n=v.node_tree.nodes; n.clear(); o=n.new('ShaderNodeOutputMaterial'); s=n.new('ShaderNodeVolumeScatter'); s.inputs['Density'].default_value=.022; s.inputs['Anisotropy'].default_value=.3; v.node_tree.links.new(s.outputs[0],o.inputs['Volume']); box(22,24,16,v,(0,8,4),bev=0)
    cam((-.9,-3.4,3.1),(.35,5,.85),44,1.6,(.45,2.6,.5)); expo=.9
elif key=='moodi':  # 아침 침대 위의 구름 인형
    world('CDBEFA',.6)
    sheet=mat('E4DBFA',.85,sheen=.5,bump=(180,.08,.004)); 
    def cl(x,y):
        v=0
        for k,(a,f,am) in enumerate([(.5,.8,.34),(-.7,1.3,.2),(1.3,2.0,.09)]): u=x*math.cos(a)+y*math.sin(a); t=fb(x*.35*f+k*9,y*.35*f,k*3,1); v+=am*(.5+.5*math.sin(u*f*1.6+t*3))**2.2
        return (x,y,v-.25)
    grid(420,420,14,14,cl,sheet,loc=(0,2,0))
    def puff(c,loc,rz,sz,face,rx=0,den=1):
        bm=bmesh.new()
        for x,y,z,r in [(-.95,0,.55,.56),(.95,0,.52,.54),(0,0,.62,.8),(-.5,0,1.1,.62),(.42,0,1.22,.66),(0,.12,.5,.72),(-.55,0,.38,.44),(.55,0,.38,.44)]:
            t=bmesh.new(); bmesh.ops.create_icosphere(t,subdivisions=4,radius=r); bmesh.ops.scale(t,vec=(1,.78,1),verts=t.verts); bmesh.ops.translate(t,vec=(x,y,z),verts=t.verts); me=bpy.data.meshes.new('t'); t.to_mesh(me); bm.from_mesh(me)
        me=bpy.data.meshes.new('p'); bm.to_mesh(me); o=link(bpy.data.objects.new('p',me)); r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=.045; r.use_smooth_shade=True; s=o.modifiers.new('s','SMOOTH'); s.factor=.7; s.iterations=14
        dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me2=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); o=link(bpy.data.objects.new('p',me2)); o.location=loc; o.rotation_euler=(rx,0,rz); o.scale=(sz,)*3
        m=mat(c,.95,sss=.3,sssr=(.5,.35,.3),ssss=.12,sheen=.8,bump=(95,.35,.02)); me2.materials.clear(); me2.materials.append(m); me2.polygons.foreach_set('use_smooth',[True]*len(me2.polygons))
        blk=mat('1B1420',.12,coat=1); pk=mat('FF9DB0',.9)
        for s_ in(-1,1):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=1,location=(s_*.3,-.665,.86)); e=bpy.context.object; e.scale=(.075,.05,.1); e.data.materials.append(blk); e.parent=o; bpy.ops.object.shade_smooth()
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=1,location=(s_*.52,-.6,.68)); e=bpy.context.object; e.scale=(.13,.05,.08); e.data.materials.append(pk); e.parent=o; bpy.ops.object.shade_smooth()
        k=face; t=tube([(x*.15,-.69,.7+k*.09*(x*x)-.02*k) for x in(-1,-.6,-.2,.2,.6,1)],.02,blk); t.parent=o
    puff('FFCB3A',(.12,0,.06),.22,1.0,1); puff('8FD8BE',(-1.05,2.5,.5),-.2,1.1,1,den=.5); puff('F29CC0',(1.35,4.0,1.3),-.35,1.25,-1,den=.5)
    wall=mat('9C80EA',.9); grid(2,2,40,30,lambda x,y:(x,9,y),wall)
    light('SUN',(-6,-1.5,5),(0,0,.5),5.5,'FFE0C2',.03); light('AREA',(5,-4,4),(0,0,1),160,'A58BFF',4)
    # 창틀 그림자
    fr=mat('888888',.8); d=(Vector((0,0,.5))-Vector((-6,-1.5,5))).normalized(); c=Vector((0,.6,.8))-d*9; rt=d.cross(Vector((0,0,1))).normalized(); up=rt.cross(d)
    def bar(a,b,c2,e): 
        q=[c+rt*a+up*b,c+rt*c2+up*b,c+rt*c2+up*e,c+rt*a+up*e]; mesh([tuple(p) for p in q],[(0,1,2,3)],fr)
    for x in(-3.1,-.55,2.0): bar(x-.13,-6,x+.13,6)
    for y in(-1.9,1.5): bar(-7,y-.13,7,y+.13)
    bar(-12,-9,-3.2,9); bar(4.2,-9,12,9)
    cam((.5,-7.6,2.5),(.05,0,1.3),52,1.1,(0,-.7,1.0),.04)
elif key=='meets':  # 공연장 조명 앞, 서로 기대 선 티켓 두 장
    world('06102E',.25); fl=mat('05070F',.12,bump=(7,.12,.02)); grid(2,2,60,60,lambda x,y:(x,y,0),fl)
    def ticket(c,tc,loc,rot,flip,l1,l2,l3,cp):
        W,H=1.25,2.7; pts=[]; n=12
        for i in range(n*2+1): pts.append((-W/2+W*i/(n*2),H/2+(.045 if i%2 else -.045)+random.uniform(-.015,.015)))     # 뜯은 윗변
        for s_ in(1,-1):
            ys=.55; arc=[(s_*(W/2-.13*math.sin(math.pi*t/8)),ys-.13*math.cos(math.pi*t/8)*(-1 if s_<0 else 1)*-1) for t in range(9)]
            arc=sorted(arc,key=lambda p:-p[1]) if s_>0 else sorted(arc,key=lambda p:p[1]); 
            if s_>0: pts+=arc+[(W/2,-H/2)]
            else: pts+=[(-W/2,-H/2)]+arc
        bm=bmesh.new(); f=bm.faces.new([bm.verts.new((x,0,y+H/2)) for x,y in pts]); r=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,vec=(0,.022,0),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('t'); bm.to_mesh(me); o=link(bpy.data.objects.new('t',me)); me.materials.append(mat(c,.55,sss=.1,bump=(90,.12,.004),coat=.15)); o.location=loc; o.rotation_euler=rot
        ink=mat(tc,.5); q=(math.pi/2,0,0); hi=mat(cp,.5)
        for t_ in [text(l1,.5,ink,(0,-.006,1.35),q,font=SANS,ext=.002),text(l2,.1,ink,(0,-.006,1.0),q,font=SANS,ext=.002,sp=1.3),text(l3,.085,ink,(0,-.006,2.35),q,font=SANS,ext=.002,sp=1.3)]: t_.parent=o
        for k in range(15): b=box(random.choice([.014,.026,.04]),.004,.3,ink,(-.46+k*.066,-.003,.3),bev=0); b.parent=o
        for k in range(17): b=box(.03,.004,.012,ink,(-.5+k*.062,-.003,1.9),bev=0); b.parent=o
        b=box(W*.86,.004,.09,hi,(0,-.002,.76),bev=0); b.parent=o
    ticket('F4F1EA','14213F',(-.5,0,0),(-.1,.16,.34),0,'ME','ADMIT ONE','LIVE','2A66E8'); ticket('2458E6','FFFFFF',(.86,.3,0),(-.1,-.15,-.3),0,'ET','ADMIT ONE','LIVE','FFC93C')
    for i in range(150):    # 관객석 불빛
        x,y,z=random.uniform(-16,16),random.uniform(14,30),random.uniform(-.2,9)*random.random()+.1; c=random.choice(['5FA0FF','2E6BFF','9EC6FF','FFFFFF','7B5CFF','FFD36B'])
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,radius=random.uniform(.05,.11),location=(x,y,z)); bpy.context.object.data.materials.append(mat('000000',emit=c,es=random.uniform(12,50)))
    for x,c in((-5,'3D7BFF'),(-1.5,'8FB8FF'),(2.5,'5A49FF'),(6,'2E8BFF')): light('SPOT',(x,13,9),(x*.15,1,0),9000,c,.2,spot_size=.3,spot_blend=.6)
    light('AREA',(-3.2,-4,3.5),(0,0,1.4),420,'FFF1DF',1.3); light('AREA',(3.5,2.5,2.4),(0.3,0,1.4),260,'3D7BFF',1.2); light('AREA',(-3.2,2.6,2.6),(-.3,0,1.4),180,'9C7BFF',1.2)
    v=bpy.data.materials.new('v'); v.use_nodes=True; n=v.node_tree.nodes; n.clear(); o=n.new('ShaderNodeOutputMaterial'); s=n.new('ShaderNodeVolumeScatter'); s.inputs['Density'].default_value=.014; s.inputs['Anisotropy'].default_value=.5; v.node_tree.links.new(s.outputs[0],o.inputs['Volume']); box(40,26,14,v,(0,16.2,7),bev=0)
    cam((-.5,-7.6,1.0),(.2,0,1.62),54,.55,(-.1,-.1,1.4),.03)
elif key=='samala': # 한낮의 벽, 쇼핑백 옆에 물음표 그림자
    world('9CC8FF',.3); wl=mat('1E63D6',.9,bump=(9,.12,.02)); grid(2,2,40,40,lambda x,y:(x,2.2,y),wl); grid(2,2,40,40,lambda x,y:(x,y,0),mat('2A72E2',.9,bump=(9,.12,.02)))
    pap=mat('FFB910',.7,bump=(35,.15,.01)); W,D,H=1.7,.85,2.3; nx,nz=60,70
    def side(f,n_): return grid(nx,nz,2,2,f,pap)
    def cr(x,y,z): return .022*fb(x*2.2,y*2.2,z*2.2,5)+.012*abs(noise.noise(Vector((x*5,y*5,z*4))))
    T=(-.35,-.1,0); RZ=.42
    parts=[side(lambda u,v:(u*W/2,-D/2+cr(u,0,v)*1.3*(1-abs(u)**6),(v+1)*H/2),0),side(lambda u,v:(u*W/2,D/2+cr(u,7,v),(v+1)*H/2),0)]
    for s_ in(-1,1): parts.append(side(lambda u,v,s_=s_:(s_*(W/2-.16*(1-abs(u))*((v+1)/2)**1.3)+cr(3*s_,u,v)*(1-abs(u)**6),u*D/2,(v+1)*H/2),0))
    rope=mat('FFF4D6',.8,bump=(120,.4,.01))
    for y in(-D/2-.02,D/2-.03): parts.append(tube([(-.34,y,H-.24),(-.35,y,H+.05),(-.3,y-.05,H+.5),(-.1,y-.1,H+.72),(.12,y-.1,H+.7),(.3,y-.05,H+.46),(.35,y,H+.05),(.34,y,H-.24)],.032,rope))
    tis=mat('FFFFFF',.8,sss=.4,ssss=.1)
    parts.append(grid(70,50,1.5,.72,lambda x,y:(x*.96,y+.05*math.sin(x*7),H-.1+.3*(.5+.5*math.sin(x*5.2+2.4*fb(x*.9,y*1.4,3,1)))*(1-abs(x/.76)**4)+.1*math.cos(y*5)*math.sin(x*11)*.5),tis)) 
    parts.append(text('살까 말까?' if False else '50%',.01,tis,(0,0,0)))
    e=link(bpy.data.objects.new('e',None)); e.location=T; e.rotation_euler=(0,0,RZ)
    for p in parts: p.parent=e
    # 가격표
    tag=box(.46,.02,.72,mat('FFFFFF',.6),(-.1,-.78,1.35),(.06,.24,.1),bev=.01); tube([(-.24,-.63,2.1),(-.22,-.72,1.95),(-.2,-.78,1.68)],.008,rope); q=text('?',.5,mat('E8402F',.5),(0,-.014,-.02),(math.pi/2,0,0),font=SANS,ext=.002); q.parent=tag
    S0=Vector((-5,-7,6.4)); P=Vector((1.05,2.2,2.55)); d=(Vector((0,2.2,1.6))-S0).normalized(); light('SUN',tuple(S0),(0,2.2,1.6),6.5,'FFF0D8',.006)
    qm=text('?',3.6,wl,tuple(P-d*5),font=SANS,ext=.02); qm.rotation_euler=(math.pi/2,0,0); qm.visible_camera=False
    light('AREA',(-3,-7,2),(0,0,1.2),260,'FFF3DC',4); expo=.45; cam((.9,-9.5,1.5),(.3,0,1.95),62,4,(-.5,-.5,1.5)); look='AgX - Punchy'
elif key=='aqua':   # 얕은 물에 누운 앰플, 위에서
    world('DDF6FF',.9)
    fl=mat('6CCDE6',.5); n=fl.node_tree.nodes; l=fl.node_tree.links; p=next(x for x in n if x.type=='BSDF_PRINCIPLED'); tc=n.new('ShaderNodeTexCoord'); nz=n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.9; mx=n.new('ShaderNodeMix'); mx.data_type='VECTOR'; mx.inputs['Factor'].default_value=.55
    l.new(tc.outputs['Object'],nz.inputs['Vector']); l.new(tc.outputs['Object'],mx.inputs[4]); l.new(nz.outputs['Color'],mx.inputs[5]); vo=n.new('ShaderNodeTexVoronoi'); vo.feature='DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value=1.15; l.new(mx.outputs[1],vo.inputs['Vector']); pw=n.new('ShaderNodeMapRange'); pw.interpolation_type='SMOOTHERSTEP'; [setattr(pw.inputs[i],'default_value',v) for i,v in((1,0),(2,.085),(3,1),(4,0))]; l.new(vo.outputs['Distance'],pw.inputs[0]); mu=n.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=.7; l.new(pw.outputs[0],mu.inputs[0]); p.inputs['Emission Color'].default_value=hexc('E8FBFF'); l.new(mu.outputs[0],p.inputs['Emission Strength'])
    grid(2,2,30,30,lambda x,y:(x,y,-.5),fl)
    def rip(x,y):
        z=.035*fb(x*.8,y*.8,1,3)
        for cx,cy,a in((1.7,2.9,.05),(-1.9,-2.6,.045)): r=math.hypot(x-cx,y-cy); z+=a*math.sin(r*7)*math.exp(-r*.55)
        return (x,y,z)
    grid(500,500,14,14,rip,mat('E4FAFF',.0,trans=1,ior=1.33)).visible_shadow=False
    gl=mat('D6F5FC',.02,trans=1,ior=1.45); se=mat('7FD9F0',.0,trans=1,ior=1.34); chrome=mat('E9EEF2',.12,metal=1); wh=mat('FAFDFF',.35,sss=.2,ssss=.1,coat=.4)
    B=[lathe(rnd([(0,-1.75),(.68,-1.75),(.68,.95),(.34,1.2),(.34,1.4),(0,1.4)],.12),gl),lathe(rnd([(0,-1.55),(.56,-1.55),(.56,.6),(0,.6)],.1),se),lathe(rnd([(0,1.28),(.44,1.28),(.44,1.78),(0,1.78)],.03),chrome),lathe(rnd([(.28,1.78),(.28,1.95),(.24,2.3),(.2,2.62),(0,2.68)],.1),wh),lathe([(0,-1.1),(.05,-1.1),(.06,1.3)],gl)]
    ink=mat('0B5A86',.4); dg=bpy.context.evaluated_depsgraph_get()
    def wrap(s_,size,z0,a0,sp=1.1,f=SERIF):    # 병을 따라 둥글게 감기는 글자
        t=text(s_,size,ink,(0,0,0),font=f,ext=0,sp=sp); dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me=bpy.data.meshes.new_from_object(t.evaluated_get(dg)); bpy.data.objects.remove(t)
        for v in me.vertices: a=a0-v.co.y/.69; v.co=(.69*math.sin(a),-.69*math.cos(a),z0+v.co.x)
        B.append(link(bpy.data.objects.new('t',me)))
    wrap('AQUAVEIL',.4,-.35,.0); wrap('HYDRATING AMPOULE 30ml',.1,-.35,.42,1.2)
    e=link(bpy.data.objects.new('e',None)); e.location=(.05,-.1,.16); e.rotation_euler=(0,0,0)
    from mathutils import Matrix
    e.rotation_mode='QUATERNION'; e.rotation_quaternion=(Matrix.Rotation(-.42,3,'Z')@Matrix.Rotation(-math.pi/2,3,'X')).to_quaternion()
    for b in B: b.parent=e
    for i_ in(0,1,4): B[i_].visible_shadow=False
    for i in range(70):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=random.choice([.02,.025,.03,.04,.05,.09]),location=(random.uniform(-2.4,2.4),random.uniform(-3.8,3.8),.05)); o=bpy.context.object; o.scale.z=.6; o.data.materials.append(mat('FFFFFF',0,trans=1,ior=1.2)); bpy.ops.object.shade_smooth()
    light('SUN',(4,5,7),(0,0,0),4.5,'FFF6E4',.02); light('AREA',(-4,3,5),(0,0,0),200,'CFF2FF',3)
    cam((0,-2.2,9.6),(0,0,0),58,2.2,(0,0,.5)); expo=-.2

sc.render.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=14; c.transmission_bounces=12; c.transparent_max_bounces=12; c.volume_bounces=0; c.sample_clamp_indirect=6; c.caustics_refractive=key in('hue',); c.blur_glossy=.5
sc.view_settings.view_transform='AgX'; sc.view_settings.look=look; sc.view_settings.exposure=expo
sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.threads_mode='FIXED'; sc.render.threads=int(os.environ.get('T','4')); sc.render.filepath=out; sc.render.image_settings.file_format='PNG'
bpy.ops.render.render(write_still=True)
