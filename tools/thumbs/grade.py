import sys,os,numpy as np
from PIL import Image,ImageFilter,ImageDraw
D='/tmp/claude-0/s/744066454796/scratchpad/th3/'; K=['hue','ntck','moodi','meets','samala','aqua']
SAT=dict(hue=.92,ntck=1.15,moodi=1.25,meets=1.2,samala=1.35,aqua=1.3); CON=dict(hue=.2,ntck=.3,moodi=.3,meets=.45,samala=.4,aqua=.45)
rng=np.random.default_rng(1); out={}
for k in K:
    if not os.path.exists(D+k+'_f.png'): continue
    im=Image.open(D+k+'_f.png').convert('RGB'); a=np.asarray(im)/255.
    b=np.asarray(im.filter(ImageFilter.GaussianBlur(22)))/255.; a=1-(1-a)*(1-np.clip(b-.62,0,1)*.45)      # 은은한 번짐
    s=a*a*(3-2*a); a=a*(1-CON[k])+s*CON[k]; g=(a@[.2126,.7152,.0722])[...,None]; a=g+(a-g)*SAT[k]
    n=rng.normal(0,1,a.shape[:2]); n=np.asarray(Image.fromarray((n*40+128).clip(0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6)))/255.-.5; a=a+n[...,None]*.05*(1-abs(2*g-1)*.6)
    out[k]=Image.fromarray((a.clip(0,1)*255).astype('uint8')); out[k].save(D+k+'_g.png'); out[k].save(D+k+'.webp',quality=90)
if len(out)==6:   # 첫 화면의 카드 줄처럼 늘어놓은 모습
    W,H=2400,1180; bg=Image.new('RGB',(W,H)); d=ImageDraw.Draw(bg)
    for y in range(H): t=y/H; d.line([(0,y),(W,y)],fill=tuple(int(p+(q-p)*t) for p,q in zip((236,233,251),(253,246,245))))
    cw,ch=350,665; g=26; x0=(W-6*cw-5*g)//2
    for i,k in enumerate(K):
        x=x0+i*(cw+g); y=int(215+ (abs(i-2.5)/2.5)**2*70); sh=Image.new('L',(W,H),0); ImageDraw.Draw(sh).rectangle([x+6,y+34,x+cw-6,y+ch+26],fill=95); sh=sh.filter(ImageFilter.GaussianBlur(30)); bg.paste((70,60,120),(0,0),sh); bg.paste(out[k].resize((cw,ch),Image.LANCZOS),(x,y))
    bg.save(D+'row.png')
print(list(out))
