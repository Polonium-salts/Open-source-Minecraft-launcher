from draw import *
def hook(t,L):
 if t>=2.6:txt(L[5],1280,700,234+130*(1-e(t-2.6,.32)));return
 txt(L[0][:1+int(t*10)],1280,700,224)
 for i in range(4):
  u=t-.55-.39*i
  if u<0:break
  c.save();c.translate([790,1750,855,1640][i], [400,430,980,1013][i]+300*(1-e(u,.31)));c.rotate([-8,6,4,-5][i]);tag(L[i+1],0,0,895,[lilac,mint,blue,white][i],120);c.restore()
def intro(t,L):
 if t<1.85:
  i=int(t/.37);n,r=[('versions',(250,60,630,280)),('home',(1000,60,350,235)),('dependencies',(1120,525,209,87)),('mods',(250,110,590,225)),('home',(1010,651,335,135))][i]
  shot(n,1200+400*(t% .37),814,1430,r,3-i);title(L[0],t,233,121)
 else:
  p=e(t-1.85,1.3);shot('home',1280,792+240*(1-p),1050+440*p+22*t,None,-9*(1-p));title(L[1],t-1.85,168,134,lilac)
def editions(t,L):
 c.clear(col(light))
 if t<2.2:
  for i in range(2):
   x=1280+(2*i-1)*(600+320*(1-e(t)) -590*e(t-1.64));txt(L[i],x,310,135,ink,a=1-e(t-1.64,.26))
   shot('versions',x,737,1100,(495,152+i*123,841,119),6*(2*i-1)*(1-e(t)))
  title(L[2],t,1090,117,ink)
 else:
  title(L[3],t-2.2,200,136,ink)
  if t<4.2:shot('versions',1280,735,1770+t*24,(235,55,1110,532),0,(378,541,233,83,t-2.93))
  else:shot('download',1280,755,1820+t*24,(237,50,1110,484),0,(362,455,199,36,t-4.7))
 txt(L[-1],1280,1244,46,ink)
def mods(t,L):
 if t<3.6:
  title(L[0] if t<1.25 else L[1],t if t<1.25 else t-1.25,182,123)
  if t<1.25:shot('dependencies',1280,715,1580+130*t,(240,120,1110,580))
  else:shot('dependencies',1280,730,2040+66*t,(246,374,1100,335),0,(1287,581,82,44,t-3))
 elif t<6:
  title(L[2],t-3.54,398,163);p=e(t-4.03,.8);line(1280,560,1280,560+280*p);c.drawCircle(1280,560+280*p,18,paint(mint));title(L[3],t-4.49,981,175,mint)
 else:
  i=min(3,int(t-6));title(L[4],t-6,439,108,white,517);title(L[5],t-6.13,598,122,mint,517)
  tag(L[6+i],512,880,512,lilac,71)
  shot('plan',1734+600*(1-e(t-6)),708,1350+19*(t-6),(405,285,556,330),0,[(538,351,232,30,-1),(682,406,503,62,-1),(682,440,506,132,-1),(891,570,95,45,t-9.55)][i])
 txt(L[-1],1280,1248,43,grey)
def checks(t,L):
 if t<3:
  title(L[0],t,493,130,white,570);title(L[1],t-.14,697,152,mint,570)
  for i in range(3):
   p=e(t-i);y=415+258*i
   if p:tag(L[2+i],1790+1300*(1-p),y,1010,[mint,blue,lilac][i],89)
  line(1260,285+t*257,2330,285+t*257,mint,4)
 else:
  i=int((t-3)/.75);u=(t-3)%.75;title(L[i+5],u*2,282,141,lilac)
  n,r=[('duplicates',(472,166,530,215)),('manage',(860,224,464,160)),('manage',(463,351,615,226)),('fail',(423,521,516,92))][i]
  shot(n,1280,765,1670+110*u,r)
def chat(t,L):
 if t>3.55:title(L[3],t-3.48,692,204);return
 for i in range(3):
  if t>=i*.8:tag(L[i],(1790 if i==1 else 880)+80*(1-e(t-i*.8)),361+i*253,670 if i<2 else 1260,mint if i==1 else white,83)
 if t>2.52:c.clear(col(ink))
 for i in range(40):
  u=t-2.15-i*.026
  if u>=0:tag(files[i%10]+'.jar',320+i%4*642,100+i//4*143+1450*(1-e(u,.39)),613,lilac if i%3 else mint,62)
def clone(t,L):
 title(L[0] if t<5 else L[8] if t<7 else L[9],t if t<5 else t-4.94 if t<7 else t-6.94,188,134,mint)
 if t<1.65:
  shot('room',1280,715,1830+95*t,(399,108,856,415))
 elif t<5:
  z=e(t-3.05,1.12)
  crop=(254+16*z,70+192*z,1083-539*z,375-203*z)
  hit=(374,349,176,37,-1) if t<4.18 else (341,387,111,36,t-4.62)
  shot('clone',1280,715+320*(1-e(t-1.65)),2150+15*t,crop,0,hit)
 else:
  for j,x in enumerate([535,2025]):
   box(x,712,762,889,panel,52);txt(L[1+j],x,386,76)
   for i in range(4):
    y=552+i*157
    box(x,y,615,123,grey,22,.09)
    if not j or t>=6.14+i*.14:txt(L[3+i],x,y,62,mint if t<7 else grey)
  if t<7:
   for i in range(4):
    y=552+i*157
    line(864,y,1696,y,grey,3)
    u=min(1,max(0,(t-5.08-i*.14)/1.06))
    line(864,y,864+832*u,y,mint,6)
    if 0<u<1:box(864+832*u,y,70,44,mint,12)
  else:
   for i in range(4):
    y=552+i*157
    if i!=1:
     txt('=',1280,y,85,grey)
    else:
     u=e(t-7.13,1.55)
     line(864,y,864+832*u,y,mint,7)
     box(864+832*u,y,80,47,mint,12)
     if u>.98:txt(L[4],2025,y,62,mint)
   title(L[10],t-7.24,1120,55,mint)
 txt(L[7] if t<5 else L[11],1280,1242,45,grey)
def net(t,L):
 i=int(t>=3);u=t%3;co=[blue,mint][i]
 txt(L[0],1280,183,99);title(L[i+1],u,420,151,co)
 line(555,743,555+1450*e(u,.92),743,co)
 for j in range(4):c.drawCircle(555+1450*((u*.45+j*.25)%1),743,13,paint(co))
 for j,x in enumerate([555,2005,1280][:2+i]):tag(L[3+j],x,743,430,co,82)
 shot('advanced',1280,1080,1410,(448,787,694,110),0,(601+322*i,865,310,42,u-.52))
def fast(t,L):
 if t<6.5:
  i=int(t/.65);u=t%.65;n,r=cuts[i];txt('%02d'%(i+1),404,290,145,mint);title(L[i],u*2.4,286,149,white,1380)
  shot(n,1280+70*(1-e(u)),859,min(1860,736*r[2]/r[3])*(1+.07*u),r,(i%3-1)*2*(1-e(u)))
 else:
  q=1+2*(1-e(t-6.5,1.22));c.save();c.translate(1280,722);c.scale(q,q);c.rotate(-6)
  for i,(n,_) in enumerate(cuts):shot(n,(i%5-2)*523+(i//5*150-75),(i//5-.5)*387,495,None if i!=6 else (0,0,355,230))
  c.restore()
def ext(t,L):
 if t<3:
  i=int(t>=1.15)+int(t>=2.08);title(L[i],t+.06-[0,1.15,2.08][i],691,207,lilac if i==2 else white)
 else:
  title(L[3],t-3,171,119);shot('ext',1280,678,1510+49*t,(236,45,1100,520))
  for j,x in enumerate([540,1280,1980]):
   if t>=3.3+j*.43:tag(L[4+j],x,1069+600*(1-e(t-3.3-j*.43)),[737,386,650][j],mint,61)
  txt(L[-1],1280,1240,46,grey)
def end(t,L):
 if t<3.25:
  title(L[0],t,500,99,white,540);title(L[1],t-.68,749,193,mint,540)
  shot('git',1748,674,1340+30*t,None,4*(1-e(t)));txt(L[2],1280,1230,56)
 else:
  p=e(t-3.25,.62);shot('logo',1280,374,298+166*p);txt(L[3],1280,721,104);txt(L[4],1280,934,60,mint);txt(L[5],1280,1140,61,grey)
scenes=[hook,intro,editions,mods,checks,chat,clone,net,fast,ext,end]

