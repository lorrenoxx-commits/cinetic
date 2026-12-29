#!/usr/bin/env python3
"""The mix: voice in front, music that gives way to it, a few dry recorded effects placed on the picture's own times.
usage: mix.py <music file|-> <out.wav> [music offset s] [music gain dB]"""
import json,subprocess,sys,numpy as np,soundfile as sf,pyloudnorm as pyln
from scipy.signal import butter,sosfiltfilt,fftconvolve
from scipy.interpolate import PchipInterpolator
SR=48000;W=json.load(open('src/films/main/warp.json'));DUR=W['frames']/30;N=int(DUR*SR);A='public/'
def load(f,rate=1.0,ch=1):
    af=f'asetrate=44100*{rate},aresample={SR}' if rate!=1 else f'aresample={SR}'
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac',str(ch),*(['-ar','44100'] if rate!=1 else []),'-af',af,'-f','f32le','-'],capture_output=True).stdout
    y=np.frombuffer(r,np.float32).astype(float);return y.reshape(-1,ch) if ch>1 else y
def raw(f,rate=1.0):
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(int(SR/rate)),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).astype(float)     # played back at SR: rate > 1 is quicker and higher
db=lambda x:10**(x/20)
_x=np.linspace(0,DUR,20000);_z=PchipInterpolator(W['film'],W['draft'])(_x);film=lambda t:float(np.interp(t,_z,_x))     # effect times are written in first-edit time, like timeline.ts
fx=np.zeros((N,2));log=[]
def put(n,t,a=0.,d=None,g=-18.,rate=1.0,pan=0.,fi=.004,fo=.05,lo=None,hi=None,rev=False):
    """peak of the taken slice at g dBFS; its first sample lands on t"""
    y=raw(f'{A}sfx/{n}.mp3',rate);y=y[int(a/rate*SR):(int((a+d)/rate*SR) if d else None)].copy()
    if rev: y=y[::-1]
    if hi: y=sosfiltfilt(butter(2,hi,'lp',fs=SR,output='sos'),y)
    if lo: y=sosfiltfilt(butter(2,lo,'hp',fs=SR,output='sos'),y)
    y*=db(g)/max(1e-6,np.abs(y).max());i=int(fi*SR);o=min(len(y)//2,int(fo*SR));y[:i]*=np.linspace(0,1,i);y[-o:]*=np.linspace(1,0,o)**1.5
    t=film(t);s=int(t*SR);y=y[:max(0,N-s)];th=(pan+1)*np.pi/4;fx[s:s+len(y),0]+=y*np.cos(th)*1.3;fx[s:s+len(y),1]+=y*np.sin(th)*1.3;log.append((round(t,2),n,g))
def stretch(t,g=-17,rate=1.0,wood=True,pan=0.):
    g+=3
    put('501015',t-.02,.40,.86,g,rate,pan,lo=90);put('472373',t+.05,.22,.56,g-9,rate*.8,pan+.2,lo=120,hi=3800)
    if wood: put('506665',t+.1,.03,.5,g-6,rate*.82,pan-.25,hi=5200)
stretch(.12,-16.5,1.02);stretch(7.78,-16,1.0);put('320144',8.84,.1,.85,-19,1.05,fo=.2);put('728541',9.33,.05,.5,-23,.85)
put('173562',17.60,.0,.56,-21,1.0,-.35,lo=110,hi=4200)
stretch(20.34,-16,.97);stretch(23.14,-15.5,1.04);stretch(25.88,-14.5,.9)
for k,(t,a,d) in enumerate([(29.05,.0,.75),(29.72,.1,.75),(30.38,.0,.62)]): put('565501',t,a,d,-27+k*.5,1.12,.35-.35*k,fi=.05,fo=.14,lo=500,hi=9000)
put('565501',31.26,1.86,.2,-23,1.0,-.35,lo=300)
put('501015',35.8,.40,.86,-23,.62,.1,fi=.12,fo=.4,lo=70);put('506665',36.5,.03,.5,-27,.7,-.2,hi=4000)
t=37.57;k=0
while t<42.0:
    v=-17 if t<38.9 else -21;v-=max(0,(t-41.2))*9
    put('323714',t,.03,.42,v,1.0,hi=2500);put('872227',t+.0,.05,.2,v-7,.62,hi=900);t+=.86;k+=1
stretch(43.42,-21,1.0,False,.1);stretch(44.52,-21.5,.94,False,-.1);stretch(45.98,-22,.87,False)
put('506665',48.3,.03,.6,-29,.66,-.4,hi=3500)
for k in range(8): put('211203',57.18+k*.5,.0,.09,-29+(3 if k in(5,6) else 0),[1.0,.93][k%2],-.3,lo=300)
put('551921',61.61,.345,.4,-13,1.0,-.1);put('320144',61.0,.3,.5,-27,.9,-.2)
put('320144',62.95,.1,.9,-25,.95,-.1,fo=.3)
put('501015',69.1,.40,.86,-24,.7,.4,fi=.25,fo=.3,lo=90);put('391946',69.62,.25,.98,-23,1.0,.25,fi=.3,fo=.1,lo=150,hi=6500);put('320144',69.75,.1,.85,-21,1.0,.1,fi=.2,fo=.08)
put('728541',70.6,.05,.55,-12,.92);put('872227',70.61,.06,.3,-13,.8,hi=1500);put('728541',70.93,.05,.4,-22,1.1,.1)
put('320144',75.15,.1,.95,-24,.86,.1,fi=.08,fo=.35)
# the same small room around every effect
r=np.random.default_rng(3);L=int(.22*SR);ir=r.normal(size=(L,2))*np.exp(-np.arange(L)/SR/.05)[:,None];ir=sosfiltfilt(butter(2,[250,5200],'bp',fs=SR,output='sos'),ir,axis=0);ir/=np.sqrt((ir**2).sum(0))
wet=np.stack([fftconvolve(fx[:,c],ir[:,c])[:N] for c in(0,1)],1);fx=fx+.22*wet
v=load(A+'audio/voix.wav');v=np.pad(v,(0,max(0,N-len(v))))[:N]
am=load(A+'sfx/550313.mp3',ch=2);am=am[int(4*SR):int(4*SR)+N];am=np.pad(am,((0,N-len(am)),(0,0)));met=pyln.Meter(SR);am*=db(-47-met.integrated_loudness(am))
sec=np.arange(N)/SR;ed=np.clip(sec/.4,0,1)*np.clip((DUR-sec)/1.6,0,1);am*=ed[:,None]
mus=np.zeros((N,2))
if sys.argv[1]!='-':
    m=load(sys.argv[1],ch=2);off=float(sys.argv[3]) if len(sys.argv)>3 else 0.;g=float(sys.argv[4]) if len(sys.argv)>4 else -23.
    m=m[int(off*SR):];m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N];m*=db(g-met.integrated_loudness(m))
    m=m-.45*sosfiltfilt(butter(1,[900,3400],'bp',fs=SR,output='sos'),m,axis=0)      # room for the voice
    e=np.sqrt(np.maximum(0,fftconvolve(v**2,np.ones(4800)/4800,'same')));tgt=np.where(e>db(-38),1.,0.);k=np.hanning(int(.7*SR));tgt=fftconvolve(tgt,k/k.sum(),'same')
    lift=np.interp(sec,[0,8,8.8,18.9,19.4,24,34,48.8,49.4,54.5,54.78,64.8,65.4,66.2,66.27,67,71.4,72.0,DUR],[2.5,2.5,1.5,1.5,0,-1,-1.5,-1,2,2,2,2,3.5,3.5,5.5,2.5,2.5,5,5])
    fade=np.clip(sec/.15,0,1)*np.clip((DUR-sec)/1.5,0,1)**1.2
    mus=m*(db(-6.0*tgt+lift)*fade)[:,None]
mix=v[:,None]*np.array([1,1])*.98+fx+am+mus
l=met.integrated_loudness(mix);mix*=db(-14.6-l);pk=np.abs(mix).max();c=db(-1.6)
if pk>c:
    a=np.abs(mix).max(1);need=np.minimum(1,c/np.maximum(a,1e-9));w=int(.004*SR);from_=np.lib.stride_tricks.sliding_window_view(np.pad(need,(w,w),constant_values=1),2*w+1).min(1);h=np.hanning(2*w+1);gr=fftconvolve(np.pad(from_,(w,w),mode='edge'),h/h.sum(),'valid');mix*=gr[:,None];print('limited by',round(20*np.log10(gr.min()),1),'dB')
sf.write(sys.argv[2],mix,SR,subtype='PCM_24')
if len(sys.argv)>5:
    for n,x in(('voix',np.stack([v,v],1)),('musique',mus),('effets',fx+am)): sf.write(sys.argv[5]+n+'.wav',x,SR,subtype='PCM_24')
for n,x in(('fx',fx),('music',mus),('room',am)):
    if np.abs(x).max()>0: print(n,'LUFS',round(met.integrated_loudness(x),1),'peak',round(20*np.log10(np.abs(x).max()),1))
print('mix LUFS',round(met.integrated_loudness(mix),1),'peak',round(20*np.log10(np.abs(mix).max()),1),len(log),'effects')
