from config import *
import skia as s, numpy as np, math as m
from functools import lru_cache as cache
if not (O/'b.ttf').exists():
 import fontTools.varLib.instancer as v
 v.instantiateVariableFont(v.TTFont(A/'font.ttf'),{'wght':820}).save(O/'b.ttf')
face=s.Typeface.MakeFromFile(str(O/'b.ttf'))
pixels=np.zeros((H,W,4),np.uint8)
surface=s.Surface.MakeRasterDirect(s.ImageInfo.Make(W,H,s.kBGRA_8888_ColorType,s.kPremul_AlphaType),pixels)
c=surface.getCanvas()
def col(h):return int('ff'+h,16)
def e(t,d=.55):return 1-(1-min(1,max(0,t/d)))**4
def paint(h,a=1,w=0):
 p=s.Paint(Color=col(h),AntiAlias=True);p.setAlphaf(a)
 if w:p.setStyle(s.Paint.kStroke_Style);p.setStrokeWidth(w)
 return p
def box(x,y,w,h,color=panel,r=28,a=1,b=0):
 c.drawRoundRect(s.Rect.MakeXYWH(x-w/2,y-h/2,w,h),r,r,paint(color,a,b))
def line(x,y,X,Y,color=mint,w=6):c.drawLine(x,y,X,Y,paint(color,1,w))
@cache(256)
def font(z):
 f=s.Font(face,z);f.setSubpixel(True);return f
def txt(l,x,y,z,color=white,limit=2320,a=1):
 f=font(round(z));w=f.measureText(l)
 if w>limit:f=font(int(z*limit/w));w=f.measureText(l)
 c.drawString(l,x-w/2,y+f.getSize()*.35,f,paint(color,a))
def title(l,t,y=680,z=166,color=white,x=1280,limit=2320):
 p=e(t,.42);c.save();c.clipRect(s.Rect.MakeXYWH(0,y-z,W,z*1.65));txt(l,x,y+(1-p)*z*1.4,z,color,limit);c.restore()
@cache(2)
def img(n):return s.Image.open(str(images[n]))
def shot(n,x,y,w,crop=None,rot=0,hit=None):
 im=img(n);u,v,d,h=crop or (0,0,im.width(),im.height());q=w/d;h2=h*q
 c.save();c.translate(x,y);c.rotate(rot)
 if n!='logo':
  box(0,19,w+12,h2+9,black,34,1)
 rect=s.Rect.MakeXYWH(-w/2,-h2/2,w,h2)
 c.clipRRect(s.RRect.MakeRectXY(rect,30,30),True)
 c.drawImageRect(im,s.Rect.MakeXYWH(u,v,d,h),rect,s.Paint(FilterQuality=s.kLow_FilterQuality) if not hasattr(s,"SamplingOptions") else s.SamplingOptions(s.FilterMode.kLinear))
 if n!='logo':box(0,0,w,h2,white,30,.27,4)
 if hit:
  X,Y,D,B,t=hit;X=(X-u)*q-w/2;Y=(Y-v)*q-h2/2
  box(X,Y,D*q,B*q,mint,18,.95,6)
  if 0<t<.45:c.drawCircle(X,Y,15+100*t,paint(white,1-t/.45,9))
 c.restore()
@cache(2)
def bg(color):
 sf=s.Surface(W,H);g=sf.getCanvas();g.clear(col(ink))
 g.drawPaint(s.Paint(Shader=s.GradientShader.MakeRadial((1900,550),1630,[col(color),col(ink)])))
 for i in range(0,W,104):g.drawLine(i,0,i,H,paint(white,.023))
 return sf.makeImageSnapshot()
def tag(l,x,y,w,color=lilac,z=60):
 box(x,y,w,z*1.85,panel,24);box(x,y,w,z*1.85,color,24,.45,3);txt(l,x,y,z,color,w-40)




