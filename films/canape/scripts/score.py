#!/usr/bin/env python3
"""The film's music: « Tender Evening Glow », cut on its own bar lines so that its breath falls on the story.
One bar lasts 2.873 s. Film times:
   0.2 guitar alone, under the hook            8.8 the soft beat comes in with the memory of the small sofa
  19.0 every excuse puts the band further away  49.0 the break: « Et le plus triste ? »
  54.8 it comes back whole on « dix minutes »   66.27 a downbeat as the sofa closes    72.0 the last chord, after « C'est toi »"""
import json,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt
SR=48000;DUR=json.load(open('src/films/main/warp.json'))['frames']/30;N=int(DUR*SR)
r=subprocess.run(['ffmpeg','-v','error','-i','public/music/tender-evening-glow.mp3','-map','0:a','-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
m=np.frombuffer(r,np.float32).reshape(-1,2).astype(float)
BAR=4*60/83.55;SRC=2.62;HIT=66.27;T0=HIT-23*BAR
# (first bar in the source, number of bars): intro, theme, theme again, break, theme, end
PLAN=[(0,3),(5,8),(7,6),(13,2),(15,4),(19,2),(23,1)]
o=np.zeros((N+4*SR,2));k=0;pre=.012;x=.022
for i,(b,n) in enumerate(PLAN):
    a=SRC+b*BAR-pre;t=T0+k*BAR-pre
    if i==0: a-=min(a,t);t=max(0,t-(SRC-pre)) if t>SRC-pre else 0.
    e=len(m)/SR if i==len(PLAN)-1 else SRC+(b+n)*BAR-pre+x
    s=m[int(a*SR):int(e*SR)].copy();q=int(x*SR);w=np.sin(np.linspace(0,np.pi/2,q))[:,None]
    if i: s[:q]*=w
    if i<len(PLAN)-1: s[-q:]*=w[::-1]
    p=int(t*SR);s=s[:len(o)-p];o[p:p+len(s)]+=s;print(f'bars {b}-{b+n-1} at {t+pre:.2f}s');k+=n
o=o[:N];sec=np.arange(N)/SR
# distance: the further they sit apart, the more the band sounds as if from the next room
far=np.interp(sec,[0,7.2,8.7,18.9,19.4,21.4,21.9,23.9,24.4,33,34.5,40.3,43.6,49,54.5,54.74,DUR],[.35,.35,0,0,.3,.3,.52,.52,.7,.7,.9,.8,.95,.6,.6,0,0])[:,None]
lo=sosfilt(butter(2,620,'lp',fs=SR,output='sos'),o,axis=0)
wide=(o[:,:1]-o[:,1:])/2*np.array([[1,-1]])
out=o*(1-far)+lo*far*1.15+wide*.35*np.interp(sec,[65.9,66.3],[0,1])[:,None]
sf.write('public/audio/music.wav',out,SR,subtype='PCM_24')
for a,b in[(0,3),(3,8.7),(8.8,18.9),(19.5,24),(25,33),(35,48),(49,54.6),(54.8,66.2),(66.3,72),(72,74.8)]: print(f'{a:5.1f}-{b:4.1f}s {20*np.log10(np.sqrt((out[int(a*SR):int(b*SR)]**2).mean())+1e-9):6.1f} dB')
