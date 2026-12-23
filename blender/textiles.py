"""Generate the woven floral and bordered textile maps with Pillow."""
from PIL import Image,ImageDraw
from pathlib import Path
from math import sin,cos,pi
import numpy as np
out=Path(__file__).resolve().parents[1]/'src/textures'
rng=np.random.default_rng(512)
for name,bg,ink,accent,n in [('Rug','#e0c5a3','#b88965','#947159',10)]:
    s=1536
    im=Image.new('RGB',(s,s),bg);d=ImageDraw.Draw(im)
    def leaf(x,y,a,l,w,col):
        d.polygon([(x+l*cos(a)*t/16-w*sin(a)*sin(t*pi/16),y+l*sin(a)*t/16+w*cos(a)*sin(t*pi/16)) for t in range(17)]+[(x+l*cos(a)*t/16+w*sin(a)*sin(t*pi/16),y+l*sin(a)*t/16-w*cos(a)*sin(t*pi/16)) for t in reversed(range(17))],col)
    def bloom(x,y,r):
        for i in range(12):
            a=i*pi/6
            leaf(x,y,a,r*(.72 if i%2 else 1),r*.13,ink if i%2 else accent)
            leaf(x,y,a,r*.58,r*.062,bg)
        d.ellipse((x-r*.17,y-r*.17,x+r*.17,y+r*.17),ink)
    h=s/n
    for j in range(n):
        for i in range(n):
            x,y=(i+.5)*h,(j+.5)*h
            r=h*(.19 if n==1 else .44)
            for side in [-1,1]:
                for flip in [-1,1]:
                    def pt(t):return x+side*r*(.08+.68*sin(t*pi)**1.6),y+r*flip*t
                    d.line([pt(t/40) for t in range(41)],ink,max(1,int(r*.014)))
                    for k in range(6):
                        t=.19+k*.115
                        leaf(*pt(t),flip*(pi/2-side*cos(3*t)-side*.65*(-1)**k),r*.23,r*.055,accent)
                bloom(x,y+side*r*.72,r*.19)
            bloom(x,y,r*.38)
    if name in ('Rug','Runner'):
        for i in range(4):
            d.rectangle((0,0,s,105),bg)
            for k in [4,18,78,90,103]:d.line((0,k,s,k),ink,5)
            for k in range(32):bloom(24+k*48,48,22)
            im=im.transpose(Image.Transpose.ROTATE_90);d=ImageDraw.Draw(im)
    a=np.array(im,dtype=float)
    a+=rng.normal(0,10,(s,s,1))+rng.normal(0,4,(s,1,1))
    a[::2]*=.93
    Image.fromarray(np.uint8(a.clip(0,255))).resize((1024,1024)).save(out/(name+'.jpg'),quality=88)
