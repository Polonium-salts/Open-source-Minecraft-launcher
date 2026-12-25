from render import *
import wave
def read(name):
 with wave.open(str(A/(name+'.wav'))) as f:
  assert f.getframerate()==48000 and f.getnchannels()==2
  return np.frombuffer(f.readframes(f.getnframes()),'<i2').reshape(-1,2).astype(float)
def clock(sec):
 ms=round(sec*1000)
 return f'00:{ms//60000:02}:{ms//1000%60:02},{ms%1000:03}'
def mix():
 a=read('music');fx=read('fx')
 rate=48000
 def add(t,x,gain,fade):
  i=round(t*rate);j=np.arange(len(x));a[i:i+len(x)]+=x*(gain*np.clip(np.minimum(j,len(x)-1-j)/(fade*rate),0,1))[:,None]
 add(48.6,a[rate*30:round(rate*39.5)].copy(),.95,.47)
 for i,t in enumerate(fxTimes):
  s=[.08,.59,1.12][i%3];add(t-.035,fx[round(rate*s):round(rate*(s+.43))],2.4,.015)
 with wave.open(str(O/'mix.wav'),'wb') as f:
  f.setparams((2,2,rate,0,'NONE',''));f.writeframes((a*29800/np.max(abs(a))).astype('<i2').tobytes())
def materials():
 lines=[];script=[]
 for i,(t,l) in enumerate(subs):
  end=subs[i+1][0] if i+1<len(subs) else starts[-1]
  lines.append(f'{i+1}\n{clock(t)} --> {clock(end)}\n{l}\n')
  script.append(f'{clock(t)[3:8]}  {l}')
 (O/'OSML.zh.srt').write_text('\n'.join(lines),encoding='utf-8-sig')
 (O/'script.txt').write_text('\n'.join(script),encoding='utf-8-sig')
 c.drawImage(bg(glows[9]),0,0)
 shot('home',1866,720,1295,None,5)
 shot('plan',1820,995,996,(405,285,556,330),-5)
 shot('logo',234,274,240);txt(copy[1][1],701,263,64,lilac)
 txt(cover[0],554,599,205);txt(cover[1],643,842,162,mint)
 txt(cover[2],628,1125,57,grey)
 snap().save(O/'cover.png')
def run(*args):subprocess.run(['ffmpeg','-loglevel','error','-y',*args],check=True)
if __name__=='__main__':
 materials();mix()
 run('-i',O/'silent.mp4','-i',O/'mix.wav','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',O/'OSML-1440p60.mp4')
 run('-i',O/'OSML-1440p60.mp4','-vf','fps=30,scale=1280:720','-c:v','libx264','-preset','veryfast','-crf','21','-c:a','aac','-movflags','+faststart',O/'preview.mp4')
