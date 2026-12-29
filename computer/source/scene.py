import bpy,math,sys,os
from math import sin,cos,pi,radians as rad
from mathutils import Vector,Matrix
D=os.path.dirname(os.path.abspath(__file__))+'/'
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=bpy.context.collection
def lin(h):
    v=[int(h[i:i+2],16)/255 for i in(1,3,5)];return tuple((c/12.92 if c<=.04045 else((c+.055)/1.055)**2.4) for c in v)+(1,)
def mat(n,h,rough=.36,coat=.25,sss=.12,metal=0,bump=.02):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;p=t.nodes['Principled BSDF'];i=p.inputs
    i['Base Color'].default_value=lin(h);i['Roughness'].default_value=rough;i['Coat Weight'].default_value=coat;i['Coat Roughness'].default_value=.18;i['Metallic'].default_value=metal
    i['Subsurface Weight'].default_value=sss;i['Subsurface Scale'].default_value=.12;i['Subsurface Radius'].default_value=(1,.6,.4)
    if bump:
        z=t.nodes.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=260;c=t.nodes.new('ShaderNodeTexCoord');b=t.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump*2;b.inputs['Distance'].default_value=.004
        t.links.new(c.outputs['Object'],z.inputs['Vector']);t.links.new(z.outputs['Fac'],b.inputs['Height']);t.links.new(b.outputs['Normal'],i['Normal'])
    return m
Y=mat('yellow','#FFC93F');CR=mat('cream','#FFF8EA',.34,.25,.06);CO=mat('coral','#FF6B4F');G=mat('green','#23925E');DK=mat('dark','#1C3429',.55,.05,.0);LI=mat('lilac','#A48BF0');W=mat('white','#FFFFFF',.3);BL=mat('blue','#5FB8FF')
def obj(n,v,f,m,smooth=True,parent=None,uv=None):
    me=bpy.data.meshes.new(n);me.from_pydata(v,[],f);me.validate();me.update();o=bpy.data.objects.new(n,me);C.objects.link(o)
    import bmesh;b=bmesh.new();b.from_mesh(me);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(me);b.free()
    if m:me.materials.append(m)
    for p in me.polygons:p.use_smooth=smooth
    if smooth:o.modifiers.new('w','WEIGHTED_NORMAL').keep_sharp=True
    if parent:o.parent=parent
    return o
def rr(w,h,r,n=14):
    r=min(r,w/2-1e-4,h/2-1e-4);P=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for k in range(n+1):t=rad(a+90*k/n);P.append((cx+r*cos(t),cy+r*sin(t)))
    return P
def fil(P,n=7):
    "(depth, inset, radius) 꺾은선의 모서리를 둥글게"
    o=[]
    for i,(x,y,r) in enumerate(P):
        p=Vector((x,y))
        if i in(0,len(P)-1) or r==0:o.append((x,y));continue
        a=Vector(P[i-1][:2])-p;b=Vector(P[i+1][:2])-p;ang=a.angle(b);d=min(r/math.tan(ang/2),a.length*.49,b.length*.49);A=p+a.normalized()*d;B=p+b.normalized()*d
        for k in range(n+1):t=k/n;q=A*(1-t)**2+p*2*t*(1-t)+B*t*t;o.append((q.x,q.y))
    return o
def loft(n,w,h,r,path,m,parent=None,cap=(True,True),axis='y',N=14):
    "둥근 사각형 단면을 path=(깊이,안쪽으로 들어간 양)을 따라 쌓는다"
    v=[];f=[];L=4*(N+1)
    for d,i in path:
        for x,z in rr(w-2*i,h-2*i,max(r-i,.02),N):v.append((x,d,z) if axis=='y' else (x,z,d))
    for k in range(len(path)-1):
        for j in range(L):a=k*L+j;b=k*L+(j+1)%L;f.append((a,b,b+L,a+L))
    if cap[0]:f.append(tuple(range(L))[::-1])
    if cap[1]:f.append(tuple(range((len(path)-1)*L,len(path)*L)))
    return obj(n,v,f,m,parent=parent)
def lathe(n,path,m,parent=None,seg=96):
    v=[(r*cos(2*pi*j/seg),r*sin(2*pi*j/seg),z) for z,r in path for j in range(seg)];f=[(k*seg+j,k*seg+(j+1)%seg,(k+1)*seg+(j+1)%seg,(k+1)*seg+j) for k in range(len(path)-1) for j in range(seg)]
    f+=[tuple(range(seg))[::-1],tuple(range((len(path)-1)*seg,len(path)*seg))];return obj(n,v,f,m,parent=parent)
def pill(n,L,r,m,parent=None):   # 양끝이 둥근 막대(x축)
    v=[];f=[];seg=32;R=[]
    for k in range(13):t=pi/2*k/12;R.append((-L/2+r-r*cos(t),max(r*sin(t),1e-3)))
    R+=[(-x,q) for x,q in R[::-1]]
    for x,q in R:
        for j in range(seg):v.append((x,q*cos(2*pi*j/seg),q*sin(2*pi*j/seg)))
    for k in range(len(R)-1):
        for j in range(seg):f.append((k*seg+j,k*seg+(j+1)%seg,(k+1)*seg+(j+1)%seg,(k+1)*seg+j))
    return obj(n,v,f,m,parent=parent)
def slab(n,P,t,bev,m,parent=None):  # 윤곽선 P를 두껍게(정면 -y), 모서리 둥글게
    k=len(P);v=[(x,-t/2,z) for x,z in P]+[(x,t/2,z) for x,z in P];f=[tuple(range(k)),tuple(range(k,2*k))[::-1]]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)]
    o=obj(n,v,f,m,parent=parent);b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=8;b.limit_method='ANGLE';b.angle_limit=rad(50);o.modifiers.move(1,0);return o
def smoothpoly(P,r,n=10):
    o=[]
    for i,p in enumerate(P):
        p=Vector(p);a=Vector(P[i-1])-p;b=Vector(P[(i+1)%len(P)])-p;d=min(r,a.length*.45,b.length*.45);A=p+a.normalized()*d;B=p+b.normalized()*d
        for k in range(n+1):t=k/n;q=A*(1-t)**2+p*2*t*(1-t)+B*t*t;o.append((q.x,q.y))
    return o
def empty(n,loc,rot=(0,0,0),parent=None,s=1):
    e=bpy.data.objects.new(n,None);C.objects.link(e);e.location=loc;e.rotation_euler=[rad(a) for a in rot];e.scale=(s,)*3;e.parent=parent;return e
def img(n,f,emit=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;p=t.nodes['Principled BSDF'];i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(D+f);i.extension='EXTEND';return m,t,p,i

# ---------- 모니터 머리: 이 묶음만 움직인다. 원점은 목 관절 ----------
head=empty('HEAD',(0,.55,1.72),(-3,0,-14))
sh=empty('shell',(0,0,2.01),parent=head);WW,HH=4.52,3.82
loft('shell',WW,HH,.74,fil([(1.62,1.2,0),(1.62,.72,.28),(.95,.34,.35),(.35,.10,.25),(-.55,.10,.0)]),Y,sh)
loft('front',WW,HH,.74,fil([(-.50,.4,0),(-.50,.02,.05),(-.60,0,.05),(-1.28,0,.20),(-1.28,.27,.12),(-1.13,.36,.04),(-1.10,.6,0)]),Y,sh)
loft('groove',WW,HH,.74,[(-.35,.075),(-.56,.075)],DK,sh,cap=(False,False))
# 화면 테두리와 볼록한 유리
SW,SH,SZ=3.36,2.36,.17;fr=empty('fr',(0,0,SZ),parent=sh)
loft('bezel',SW+.42,SH+.36,.46,fil([(-1.0,0,0),(-1.25,0,.06),(-1.25,.09,.05),(-1.15,.20,.04),(-1.12,.26,0)]),DK,fr,cap=(True,False))
loft('plate',SW+.3,SH+.26,.4,[(-1.0,0),(-1.112,0)],DK,fr)
def screen(n,off,m):
    nx,nz=64,48;v=[];uv=[]
    for j in range(nz+1):
        for i in range(nx+1):
            a,b=2*i/nx-1,2*j/nz-1;p=6.5;l=(abs(a)**p+abs(b)**p)**(1/p) or 1;q=max(abs(a),abs(b))/l;x,z=a*q,b*q          # 모서리가 둥근 브라운관 모양
            v.append((x*SW/2,-1.125-.085*(1-.5*x*x-.5*z*z)+off,z*SH/2));uv.append((x*.5+.5,z*.5+.5))
    f=[(j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i) for j in range(nz) for i in range(nx)];o=obj(n,v,f,m,parent=fr);u=o.data.uv_layers.new()
    for l in o.data.loops:u.data[l.index].uv=uv[l.vertex_index]
    return o
m,t,p,i=img('screen','screen.png');t.links.new(i.outputs[0],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=.93;p.inputs['Base Color'].default_value=(.01,.015,.012,1);p.inputs['Roughness'].default_value=.10;p.inputs['Specular IOR Level'].default_value=.22;screen('screen',0,m)
# 턱: 손잡이, 스피커 구멍, 전원 불빛
def knob(x,z,r,m):
    k=empty('k',(x,-1.13,z),(90,0,0),parent=sh);lathe('ring',fil([(-.02,r*1.22,0),(.045,r*1.22,.02),(.045,r*1.05,.02),(0,r*1.0,0)]),Y,k);lathe('knob',fil([(0,r*.94,0),(.21,r*.88,.05),(.21,r*.6,.02),(.19,.001,0)]),m,k)
    pill('mark',r*.62,.022,W,k).location=(r*.42*cos(2.2),r*.42*sin(2.2),.203);k.children[-1].rotation_euler[2]=2.2
knob(1.56,-1.385,.125,CO);knob(1.17,-1.385,.125,G)
for a in range(9):
    for b in range(2):
        h=empty('h',(-1.66+a*.115,-1.125,-1.335-b*.1),(90,0,0),parent=sh);lathe('hole',[(-.01,.033),(.013,.033)],DK,h,seg=24)
led=bpy.data.materials.new('led');led.use_nodes=True;q=led.node_tree.nodes['Principled BSDF'].inputs;q['Base Color'].default_value=lin('#7DFFB2');q['Emission Color'].default_value=lin('#5CFF9D');q['Emission Strength'].default_value=2.2
bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.045);o=bpy.context.object;o.parent=sh;o.location=(.72,-1.12,-1.385);o.data.materials.append(led);[setattr(p_,'use_smooth',True) for p_ in o.data.polygons]
for a in range(7):                                                                     # 옆면과 윗면 통풍구
    for sx in(-1,1):
        o=pill('vent',1.15,.034,DK,sh);o.rotation_euler=(0,rad(90),0);o.location=(sx*(WW/2-.122),-.44+a*.11,.25)
    o=pill('ventT',1.5,.034,DK,sh);o.location=(0,-.44+a*.11,HH/2-.122)
# ---------- 고정된 받침 ----------
base=empty('BASE',(0,0,0))
lathe('neck',fil([(.62,1.0,0),(.93,1.0,.10),(.93,.74,.05),(1.08,.70,.06),(1.08,.50,.05),(1.34,.46,.07),(1.34,.36,.03),(1.28,.30,0)]),CR,empty('n',(0,.55,0),parent=base))
bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=.37,location=(0,.55,1.52));o=bpy.context.object;o.data.materials.append(CO);[setattr(p_,'use_smooth',True) for p_ in o.data.polygons]
lathe('cup',fil([(-.02,.25,0),(-.02,.44,.04),(.16,.62,.06),(.30,.62,0)]),Y,empty('n3',(0,0,0),parent=head))
BW,BD=5.5,3.5
def zt(y):return .50+.075*(y+1.75)/1*1.0
def basebox():
    path=fil([(0,.10,0),(0,.02,.05),(.12,0,.05),(.72,.10,.17),(.72,.6,0)]);o=loft('base',BW,BD,.5,path,CR,base,axis='z')
    for v in o.data.vertices:
        if v.co.z>.14:v.co.z*=(.70+.70*(v.co.y+BD/2)/BD)
    return o
basebox();loft('foot',BW-.3,BD-.3,.4,[(-.06,0),(.05,0)],DK,base,axis='z')
sl=math.atan(.72*.70/BD);top=lambda y:.72*(.70+.70*(y+BD/2)/BD)
kb=empty('kb',(0,-1.0,top(-1.0)),(math.degrees(sl),0,0),parent=base)
loft('well',4.72,1.22,.16,fil([(-.02,-.05,0),(.035,-.05,.02),(.035,.0,.02),(-.004,.03,.01),(-.004,.3,0)]),CR,kb,axis='z');loft('wellD',4.68,1.18,.13,[(-.03,0),(.004,0)],DK,kb,axis='z')
KM=bpy.data.materials.new('kt')
def key(x,y,w,m,d=.345):
    kp=fil([(.02,0,0),(.05,0,.02),(.235,.045,.05),(.225,.12,.02),(.215,.16,0)],5);o=loft('key',w,d,.06,kp,m,kb,axis='z',N=6);o.location=(x,y,0);return o
U=.38;y0=.38
for r,row in enumerate([[1]*12,[1]*12,[1.5,1,1,6,1,1.5]]):
    x=-6*U
    for n,w in enumerate(row):
        c=W
        if r==0 and n==0:c=CO
        if r==0 and n==11:c=G
        if r==1 and n in(4,5,6):c=(CO,G,LI)[n-4]
        if r==2 and n==3:c=Y
        if r==2 and n==5:c=BL
        o=key(x+w*U/2,y0-r*U,w*U-.035,c);x+=w*U
        if r==1 and n in(4,5,6):
            if n==4:
                km,t,p,i=img('leg','keys.png');t.links.new(i.outputs[1],p.inputs['Alpha']);p.inputs['Base Color'].default_value=(1,1,1,1);p.inputs['Roughness'].default_value=.5
            q=.125;e_=.15;L=obj('leg',[(-q,-e_,.2385),(q,-e_,.2385),(q,e_,.2385),(-q,e_,.2385)],[(0,1,2,3)],km,False,kb);L.location=o.location;u=L.data.uv_layers.new()
            for l in L.data.loops:cx,cy,_=L.data.vertices[l.vertex_index].co;u.data[l.index].uv=((n-4+cx/q*.5+.5)/3,cy/e_*.5+.5)
o=pill('slot',1.25,.03,DK,base);o.location=(1.75,-1.735,.28)
# ---------- 소품: UI 요소 ----------
ar=empty('arrow',(-3.2,-.55,3.35),(8,-14,24),s=1.15);slab('arrow',smoothpoly([(-.42,.62),(-.42,-.52),(-.13,-.27),(.07,-.70),(.29,-.60),(.10,-.18),(.48,-.15)],.09),.30,.10,CO,ar)
tg=empty('toggle',(3.25,-.35,3.0),(-6,12,-28),s=1.0);loft('track',1.42,.74,.37,fil([(.17,.10,0),(.17,0,.08),(-.17,0,.09),(-.17,.10,.05),(-.09,.13,.02),(-.09,.3,0)]),G,tg);k=empty('tk',(.33,-.02,0),(90,0,0),parent=tg);lathe('tknob',fil([(-.1,.2,0),(-.1,.27,.05),(.24,.27,.09),(.24,.001,0)]),W,k)
sw=empty('chips',(-3.55,.35,0),(0,0,18))
for n,c in enumerate((LI,BL,CO)):lathe('chip',fil([(n*.27,.01,0),(n*.27,.56,.05),(n*.27+.25,.56,.06),(n*.27+.25,.42,.03),(n*.27+.225,.40,.02),(n*.27+.225,.001,0)]),c,sw).location=((0,.06,-.05)[n],(0,-.05,.03)[n],0)
ms=empty('mouse',(3.62,-1.25,0),(0,0,14))
def mouse():
    v=[];f=[];a,b=40,18
    for j in range(b+1):
        t=pi/2*j/b
        for i in range(a):
            u=2*pi*i/a;x=abs(cos(u))**.8*math.copysign(1,cos(u));y=abs(sin(u))**.8*math.copysign(1,sin(u));k=cos(t)**.55;v.append((x*.40*k,y*.62*k,.05+.40*sin(t)**.9*(1+.12*-y*0)))
    for j in range(b):
        for i in range(a):f.append((j*a+i,j*a+(i+1)%a,(j+1)*a+(i+1)%a,(j+1)*a+i))
    f.append(tuple(range(a))[::-1]);return obj('mouse',v,f,CR,parent=ms)
mouse();o=pill('wheel',.24,.055,CO,ms);o.rotation_euler=(0,0,rad(90));o.location=(0,-.30,.40);loft('mfoot',.72,1.14,.34,[(0,0),(.07,0)],DK,ms,axis='z')
cu=bpy.data.curves.new('cord','CURVE');cu.dimensions='3D';cu.bevel_depth=.035;cu.bevel_resolution=6;sp=cu.splines.new('BEZIER');pts=[((3.77,-.66,.09),(0,.3,0)),((3.95,.35,.04),(-.05,.4,0)),((3.2,1.35,.04),(-.5,.1,0)),((2.5,1.2,.25),(-.3,-.1,.1))]
sp.bezier_points.add(3)
for q,(c,h) in zip(sp.bezier_points,pts):q.co=c;q.handle_right=Vector(c)+Vector(h);q.handle_left=Vector(c)-Vector(h)
o=bpy.data.objects.new('cord',cu);C.objects.link(o);cu.materials.append(DK)
# ---------- 바닥, 조명, 카메라 ----------
BG='#B4E6C4'
fl=mat('floor',BG,.6,0,0,0,0);v=[];f=[];pr=[(-12,0)]+[(6+4*sin(t*pi/2/16),4-4*cos(t*pi/2/16)) for t in range(17)]+[(10,30)]
for y,z in pr:v+=[(-40,y,z-.06),(40,y,z-.06)]
obj('floor',v,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(len(pr)-1)],fl)
def area(n,loc,to,size,e,col):
    l=bpy.data.lights.new(n,'AREA');l.size=size;l.energy=e;l.color=lin(col)[:3];o=bpy.data.objects.new(n,l);C.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
area('key',(-5.5,-6.5,8),(0,0,1.8),4.0,820,'#FFF4E2');area('fill',(6.5,-6,3.5),(0,0,1.8),5,190,'#FFD9E6');area('rimR',(6.5,3.0,5.0),(0,0,2.4),2.6,560,'#C3A6FF');area('rimL',(-6,3.8,4.5),(0,0,2.4),2.4,330,'#8FE8FF');area('top',(0,1,9.5),(0,0,0),5,420,'#FFFFFF')
wd=bpy.data.worlds.new('w');S.world=wd;wd.use_nodes=True;wd.node_tree.nodes['Background'].inputs[0].default_value=lin('#DDF3E4');wd.node_tree.nodes['Background'].inputs[1].default_value=.42
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('cam',cam);C.objects.link(co);S.camera=co;cam.lens=62;co.location=(0,-17.6,5.3);co.rotation_euler=(Vector((0,0,2.52))-co.location).to_track_quat('-Z','Y').to_euler()
S.render.engine='CYCLES';c=S.cycles;c.device='CPU';c.use_denoising=True;c.max_bounces=7;c.use_adaptive_sampling=True;c.adaptive_threshold=.03
for vt in('Khronos PBR Neutral','Standard'):
    try:S.view_settings.view_transform=vt;break
    except TypeError:pass
print('view',S.view_settings.view_transform)
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    w,h,sm,out=int(a[0]),int(a[1]),int(a[2]),a[3];S.render.resolution_x=w;S.render.resolution_y=h;c.samples=sm;S.render.filepath=out
    if len(a)>4:bpy.ops.wm.save_as_mainfile(filepath=a[4])
    bpy.ops.render.render(write_still=True)
