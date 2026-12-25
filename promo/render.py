from scenes import *
import sys,subprocess,bisect
from PIL import Image
def frame(k):
 t=k/FPS;i=bisect.bisect_right(starts,t)-1
 if i==0:c.clear(col(black))
 else:c.drawImage(bg(glows[i]),0,0)
 scenes[i](t-starts[i],copy[i])
 if i and i!=10 and i!=5:
  txt(mark,243,69,35,ink if i==2 else grey)
  line(0,1436,W*t/starts[-1],1436,mint,8)
 if 4<=t<67.25:
  u,l=subs[bisect.bisect_right([r[0] for r in subs],t)-1]
  y=1351+17*(1-e(t-u,.23));box(1280,y,font(47).measureText(l)+110,95,black,37,.86);txt(l,1280,y,47)
def snap():return Image.frombytes('RGB',(W,H),pixels,'raw','BGRX')
if __name__=='__main__':
 if 'check' in sys.argv:
  sheet=Image.new('RGB',(1600,2250))
  for j,t in enumerate([.4,2,3,4.5,7,9,11,13,15,16,19,21.4,23.6,26.4,27.3,28,28.8,29.5,32,33.4,35.8,38,41,45,48]+[50.4+i*.65 for i in range(10)]+[57.8,62.6,66,69,60.7]):
   frame(round(t*FPS));sheet.paste(snap().resize((400,225)),(j%4*400,j//4*225))
  sheet.save(O/'review.jpg',quality=92)
 else:
  enc=['h264_nvenc','-preset','p4','-cq','17','-b:v','18M'] if 'cpu' not in sys.argv else ['libx264','-crf','17']
  proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgra','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v',*enc,'-pix_fmt','yuv420p',str(O/'silent.mp4')],stdin=subprocess.PIPE)
  for k in range(FPS*starts[-1]):
   frame(k);proc.stdin.write(pixels)
   if k%300==0:print(k,flush=True)
  proc.stdin.close();sys.exit(proc.wait())
