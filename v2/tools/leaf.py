# three sprays of leaves on one picture: poplar, elm, juniper; drawn four times too large, then shrunk
import math,random
from PIL import Image,ImageDraw,ImageFilter
S=4;N=256;random.seed(4);out=Image.new('RGBA',(N*3,N))
def leaf(d,x,y,a,l,w,c):
    p=[];n=10
    for i in range(n+1):
        t=i/n;q=w*math.sin(math.pi*t**.75);p.append((t*l,q))
    for i in range(n,-1,-1):
        t=i/n;q=w*math.sin(math.pi*t**.75);p.append((t*l,-q))
    R=[(x+u*math.cos(a)-v*math.sin(a),y+u*math.sin(a)+v*math.cos(a)) for u,v in p];d.polygon(R,fill=c)
    k=tuple(min(255,int(e*1.22)) for e in c[:3])+(255,);d.line([(x,y),(x+l*.9*math.cos(a),y+l*.9*math.sin(a))],fill=k,width=max(1,S//2))
for t,(hue,L,W,n,tw) in enumerate([((86,112,48),17,7.5,230,11),((74,98,40),15,5.2,300,13),((48,70,42),9,1.5,1500,26)]):
    im=Image.new('RGBA',(N*S,N*S));d=ImageDraw.Draw(im);tips=[]
    def twig(x,y,a,l,w,k):
        m=7
        for i in range(m):
            x2=x+math.cos(a)*l/m;y2=y+math.sin(a)*l/m;d.line([(x,y),(x2,y2)],fill=(74,60,44,255),width=max(2,int(w*S*(1-i/m*.5))));x,y=x2,y2;a+=random.uniform(-.16,.16);tips.append((x,y,a))
            if k and i>0:
                for s in (-1,1): twig(x,y,a+s*random.uniform(.5,1.05),l*random.uniform(.42,.62)*(1-i/m*.45),w*.55,k-1)
    for b in range(5): twig(N*S/2,N*S/2,b/5*6.283+random.uniform(-.3,.3),N*S*.33,2.2,2 if t<2 else 2)
    for i in range(n*3 if t<2 else n*3):
        x,y,a=random.choice(tips);f=random.uniform(.5,1.15)*(.65+.35*i/(n*3));c=tuple(int(min(255,e*f*random.uniform(.92,1.08))) for e in hue)+(255,)
        x+=random.uniform(-5,5)*S*.6;y+=random.uniform(-5,5)*S*.6;r=math.hypot(x-N*S/2,y-N*S/2)
        if r>N*S*.47: continue
        leaf(d,x,y,a+random.uniform(-1.3,1.3),L*S*random.uniform(.7,1.15),W*S*.5*random.uniform(.8,1.2),c)
    im=im.resize((N,N),Image.LANCZOS)
    # colour runs on under the clear part, or small copies get dark rims
    bg=Image.new('RGBA',(N,N),tuple(int(e*.8) for e in hue)+(0,));px=im.load();q=bg.load()
    for y in range(N):
        for x in range(N):
            r,g,b,a=px[x,y]
            if a: q[x,y]=(r,g,b,a) if a>40 else q[x,y][:3]+(a,)
    out.paste(bg,(t*N,0))
out.save('v2/public/tex/leaf.webp',quality=80,alpha_quality=80,method=6,exact=True)

