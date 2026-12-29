# 웹용: 묶음별로 합치고 빛·그림자·색을 그림으로 굽는다. 사용: python bake.py <묶음> <크기> <샘플>
import sys;A=sys.argv[1:];sys.argv=['x']
from scene import *
import numpy as np,json
OUT=D+'../model/';os.makedirs(OUT,exist_ok=True)
def tree(o):return [o]+[q for c in o.children for q in tree(c)]
scr=bpy.data.objects['screen'];legs=[o for o in bpy.data.objects if o.name.startswith('leg')];floor=bpy.data.objects['floor']
bpy.context.view_layer.update()
G_={'head':tree(head),'base':tree(base)+tree(sw)+tree(ms)+[bpy.data.objects['cord'],bpy.data.objects['Sphere.001']],'arrow':tree(ar),'toggle':tree(tg)}
P={'head':head.matrix_world.copy(),'arrow':ar.matrix_world.copy(),'toggle':tg.matrix_world.copy()}
def join(n):
    L=[o for o in G_[n] if o.type in('MESH','CURVE') and o not in legs and o is not scr];bpy.ops.object.select_all(action='DESELECT')
    for o in L:o.select_set(True)
    bpy.context.view_layer.objects.active=[o for o in L if o.type=='MESH'][0];bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join();o=bpy.context.object;o.name='G_'+n;mw=o.matrix_world.copy();o.parent=None;o.matrix_world=mw
    M=P.get(n,Matrix());o.data.transform(M.inverted()@mw);o.matrix_world=M;return o
def write(n,o,cull=None):
    me=o.data;me.calc_loop_triangles();k=len(me.loop_triangles);lt=np.zeros(k*3,np.int32);me.loop_triangles.foreach_get('loops',lt);vi=np.zeros(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',vi)
    co=np.zeros(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);nn=np.zeros(len(me.loops)*3,np.float32);me.corner_normals.foreach_get('vector',nn);nn=nn.reshape(-1,3);uv=np.zeros(len(me.loops)*2,np.float32);me.uv_layers.active.data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
    if cull is not None:                                                  # 어느 각도에서도 안 보이는 뒷면은 뺀다
        t=co[vi[lt]].reshape(-1,3,3);fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-9;c=t.mean(1)
        e=np.array(o.matrix_world.inverted()@co_.location)-c;e/=np.linalg.norm(e,axis=1,keepdims=True);lt=lt.reshape(-1,3)[(fn*e).sum(1)>cull].ravel()
    s=float(np.abs(co).max());p=np.round(co[vi[lt]]/s*32767).astype(np.int16);q=np.round(nn[lt]*127).astype(np.int8);u=np.round(np.clip(uv[lt],0,1)*65535).astype(np.uint16)
    rec=np.zeros(len(lt),[('p','<i2',3),('_','<i2'),('n','i1',4),('u','<u2',2)]);rec['p']=p;rec['n'][:,:3]=q;rec['u']=u
    un,ix=np.unique(rec,return_inverse=True);wide=len(un)>65535;b=un.tobytes()+ix.ravel().astype('<u4' if wide else '<u2').tobytes();open(OUT+n+'.bin','wb').write(b)
    json.dump({'v':len(un),'i':len(ix.ravel()),'wide':wide,'scale':s,'m':[list(r) for r in o.matrix_world]},open(OUT+n+'.json','w'));print(n,'verts',len(un),'tris',len(ix.ravel())//3,'KB',len(b)//1024)
co_=co
def bake(o,n,size,sm):
    I=bpy.data.images.new('b',size,size,float_buffer=True,alpha=True);I.colorspace_settings.name='Linear Rec.709'
    for m in {s.material for s in o.material_slots}:
        t=m.node_tree;q=t.nodes.new('ShaderNodeTexImage');q.image=I;t.nodes.active=q;[setattr(z,'select',z==q) for z in t.nodes]
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    S.cycles.samples=sm;b=S.render.bake;b.use_pass_glossy=b.use_pass_transmission=False;b.use_pass_diffuse=b.use_pass_emit=b.use_pass_direct=b.use_pass_indirect=b.use_pass_color=True;b.margin=10;b.use_clear=True
    bpy.ops.object.bake(type='COMBINED');a=np.zeros(size*size*4,np.float32);I.pixels.foreach_get(a);np.save(D+'../model/'+n+'.npy',a.reshape(size,size,4)[::-1]);print('baked',n,a.max())
def albedo(o,n,size):   # 빛을 뺀 재질 색: pack.py가 맞닿은 곳의 검은 칸을 메울 때 쓴다
    b=S.render.bake;I=bpy.data.images.new('a',size,size,float_buffer=True,alpha=True);I.colorspace_settings.name='Linear Rec.709'
    for m in {s.material for s in o.material_slots}:
        t=m.node_tree;q=t.nodes.new('ShaderNodeTexImage');q.image=I;t.nodes.active=q;[setattr(z,'select',z==q) for z in t.nodes]
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    S.cycles.samples=1;b.use_pass_direct=b.use_pass_indirect=False;b.use_pass_color=True;b.margin=10;bpy.ops.object.bake(type='DIFFUSE');a=np.zeros(size*size*4,np.float32);I.pixels.foreach_get(a);np.save(OUT+n+'_a.npy',a.reshape(size,size,4)[::-1])
n,size,sm=A[0],int(A[1]),int(A[2])
if n=='floor':
    # 가운데(그림자)에 해상도를 몰아준 바닥·벽
    bpy.data.objects.remove(floor);NX,NY=96,96;v=[];uv=[];f=[];g=lambda t,k:math.copysign((math.exp(abs(t)*k)-1)/(math.exp(k)-1),t)
    Ls=[(-14,-.06)]+[]
    def prof(d):   # 바닥을 따라 잰 거리 → (y,z)
        if d<6:return d,-.06
        r=4;a=(d-6)/r
        if a<pi/2:return 6+r*sin(a),r-r*cos(a)-.06
        return 10,4+(d-6-r*pi/2)-.06
    for j in range(NY+1):
        for i in range(NX+1):
            x=g(2*i/NX-1,3.2)*46;d=g(2*j/NY-1,3.0)*(16 if j<NY/2 else 44)-.3;y,z=prof(d);v.append((x,y,z));uv.append((i/NX,j/NY))
    f=[(j*(NX+1)+i,j*(NX+1)+i+1,(j+1)*(NX+1)+i+1,(j+1)*(NX+1)+i) for j in range(NY) for i in range(NX)];o=obj('floor',v,f,fl)
    if sum(p.normal.z for p in o.data.polygons)<0:o.data.flip_normals()
    u=o.data.uv_layers.new()
    for l in o.data.loops:u.data[l.index].uv=uv[l.vertex_index]
    write(n,o);bake(o,n,size,sm)
else:
    o=join(n);[o.data.uv_layers.remove(u) for u in list(o.data.uv_layers)];o.data.uv_layers.new(name='b')
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=rad(60),island_margin=.0025,area_weight=.0);bpy.ops.object.mode_set(mode='OBJECT')
    write(n,o,-.5)
    if n=='head':
        for q in legs[1:]:pass
        inv=P['head'].inverted();scr.data.transform(inv@scr.matrix_world);scr.parent=None;scr.matrix_world=P['head'];write('screen',scr)
    if n=='base':
        bpy.ops.object.select_all(action='DESELECT');[q.select_set(True) for q in legs];bpy.context.view_layer.objects.active=legs[0];bpy.ops.object.join();q=bpy.context.object;mw=q.matrix_world.copy();q.parent=None;q.data.transform(mw);q.matrix_world=Matrix();write('leg',q)
    if sm:bake(o,n,size,sm)
    albedo(o,n,size)
