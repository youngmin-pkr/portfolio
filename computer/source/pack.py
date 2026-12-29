# 구운 결과(.npy)의 잡티를 줄이고 웹용 webp로 바꾼다. 밝기는 절반으로 저장한다
import numpy as np,cv2,sys,os
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__))+'/';M=D+'../model/'
enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
for n in sys.argv[1:] or ['floor','base','head','arrow','toggle']:
    a=np.load(M+n+'.npy');c=np.clip(a[...,:3]/2,0,1);e=enc(c).astype(np.float32)
    m=(a[...,3]>.5).astype(np.uint8)
    if n!='floor':                                                        # 빈 칸과 맞닿아 새까매진 칸은 가장 가까운 정상 색으로 채운다
        from scipy.ndimage import distance_transform_edt as edt
        al=np.maximum(np.load(M+n+'_a.npy')[...,:3],1e-3);lt=(c*2/al).astype(np.float32);bad=(m==0)|(cv2.dilate((lt.max(-1)<.09).astype(np.uint8),np.ones((5,5)))>0);ix=edt(bad,return_distances=False,return_indices=True)
        e=enc(np.clip(np.where(bad[...,None],al*np.minimum(lt[ix[0],ix[1]],3),c*2)/2,0,1)).astype(np.float32)
    else:                                                                # 가장자리로 갈수록 더 매끈하게
        h,w=e.shape[:2];y,x=np.mgrid[0:h,0:w];r=np.clip((np.maximum(abs(x/w-.5),abs(y/h-.5))-.27)/.08,0,1)[...,None];e=cv2.GaussianBlur(e,(0,0),1.6)*(1-r)+cv2.GaussianBlur(e,(0,0),14)*r;e+=np.random.default_rng(0).random(e.shape[:2])[...,None]/255-.5/255
    if n!='floor':
        for _ in range(2):e=cv2.bilateralFilter(e.astype(np.float32),7,.05,3)
    Image.fromarray((e*255).round().clip(0,255).astype(np.uint8)).save(M+n+'.webp',quality=93,method=6,lossless=n=='floor');print(n,os.path.getsize(M+n+'.webp')//1024,'KB')
Image.open(D+'screen.png').convert('RGB').save(M+'screen.webp',quality=92);Image.open(D+'keys.png').save(M+'keys.webp',quality=92)
