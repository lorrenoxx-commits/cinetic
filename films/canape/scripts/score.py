#!/usr/bin/env python3
"""The film's music, cut from one piano piece so that its chords fall on the story.
The piece turns Bb - Cm - Bb/D - Gm, one chord every 3.43 s. Film times:
  9.30 Bb  « Au début »          19.60 Gm  « Pas ce soir »      47.02 Gm  last chord, left to die under the ten-metre shot
 56.95 Bb  the opening comes back 70.66 Bb  the sofa closes      73.25 Cm / 75.80 Bb  « C'est toi »"""
import subprocess,numpy as np,soundfile as sf
from scipy.signal import fftconvolve,butter,sosfiltfilt
SR=48000;DUR=2364/30;N=int(DUR*SR)
def dec(extra=''):
    r=subprocess.run(['ffmpeg','-v','error','-i','public/music/whispers-between-us.mp3','-map','0:a','-ac','2','-ar',str(SR),*(['-af',extra] if extra else []),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2).astype(float)
def build(m):
    o=np.zeros((N+3*SR,2))
    def lay(a,b,t,fi=.012,fo=.3,g=1.):
        s=m[int(a*SR):int(b*SR)].copy()*g;i=max(1,int(fi*SR));k=max(1,int(fo*SR));s[:i]*=np.sin(np.linspace(0,np.pi/2,i))[:,None];s[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]
        p=int(t*SR);s=s[:len(o)-p];o[p:p+len(s)]+=s
    lay(7.86,79.9,0,fi=1.6,fo=1.)                       # first part, to its own silence
    o[int(55.6*SR):int(57*SR)]*=np.linspace(1,0,int(57*SR)-int(55.6*SR))[:,None];o[int(57*SR):]=0
    lay(3.40,19.98,56.90,fi=.03,fo=.32,g=1.5)            # the opening again, up to the chord of the closing sofa and its ring
    lay(20.53,23.32,73.20,fo=.3,g=1.45)
    lay(30.82,34.28,75.75,fo=.5,g=1.25)
    return o
dry=build(dec());up=build(dec('rubberband=pitch=2:pitchq=quality:transients=smooth'))
r=np.random.default_rng(5);L=int(3.2*SR);e=np.exp(-np.arange(L)/SR/.62)*np.clip(np.arange(L)/(.03*SR),0,1);ir=r.normal(size=(L,2))*e[:,None];ir=sosfiltfilt(butter(2,[160,4200],'bp',fs=SR,output='sos'),ir,axis=0);ir/=np.sqrt((ir**2).sum(0))
wet=lambda x:np.stack([fftconvolve(x[:,c],ir[:,c])[:len(x)] for c in(0,1)],1)
sec=np.arange(len(dry))/SR
glow=np.interp(sec,[0,68.5,70.8,79,82],[0,0,1,1,1])[:,None]     # an octave of air opens when they are together again
out=dry+.16*wet(dry)+glow*(.34*wet(up)+.10*wet(dry))
sf.write('public/audio/music.wav',out[:N],SR,subtype='PCM_24')
for a,b in[(0,9),(9,17),(18,35),(36,47),(50,53),(54,56.8),(57,69),(70.7,75),(75.8,78.6)]: print(f'{a:5.1f}-{b:4.1f}s {20*np.log10(np.sqrt((out[int(a*SR):int(b*SR)]**2).mean())+1e-9):6.1f} dB')
