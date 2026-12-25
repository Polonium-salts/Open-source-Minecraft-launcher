from multiprocessing import Pool,shared_memory
from render import *
N=5
def work(task):
 global shm
 name,k=task
 if 'shm' not in globals():shm=shared_memory.SharedMemory(name=name)
 frame(k)
 np.ndarray(pixels.shape,np.uint8,shm.buf,offset=k%(2*N)*pixels.nbytes)[:]=pixels
if __name__=='__main__':
 mem=shared_memory.SharedMemory(create=True,size=2*N*pixels.nbytes)
 proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgra','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','h264_nvenc','-preset','p4','-cq','17','-b:v','18M','-pix_fmt','yuv420p',str(O/'silent.mp4')],stdin=subprocess.PIPE)
 with Pool(N) as pool:
  queue=[]
  for k in range(starts[-1]*FPS+2*N):
   if k>=2*N:
    queue.pop(0).get()
    off=k%(2*N)*pixels.nbytes
    proc.stdin.write(mem.buf[off:off+pixels.nbytes])
   if k<starts[-1]*FPS:queue.append(pool.apply_async(work,((mem.name,k),)))
   if k%120==0:print(k,flush=True)
 proc.stdin.close();mem.close();mem.unlink();sys.exit(proc.wait())
