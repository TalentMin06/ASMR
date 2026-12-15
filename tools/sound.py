"""Render an original, deterministic 72-second stereo onsen loop. No samples."""
import numpy as np
from scipy.signal import butter, sosfilt
import subprocess
from pathlib import Path
rng=np.random.default_rng(924)
rate=32000
n=rate*72
out=np.zeros((n,2))
def place(mono,start,pan):
    data=mono[:,None]*np.sqrt([1-pan,1+pan])
    i=int(rate*start)%n
    length=min(n-i,len(data))
    out[i:i+length]+=data[:length]
    out[:len(data)-length]+=data[length:]
def time(sec):return np.arange(round(rate*sec))/rate
t=time(72)
# Circulating filtered noise beds. Start filters on the loop tail for continuity.
for pan in [-.81,.81]:
    for lo,hi,level,speed in [(80,380,.105,4),(370,1650,.05,17),(1100,5800,.033,27),(4800,9200,.009,53)]:
        a=rng.standard_normal(n)
        a=sosfilt(butter(2,[lo,hi],fs=rate,btype='band',output='sos'),np.r_[a[-rate:],a])[rate:]
        place(a/a.std()*level*(1+.1*np.sin(t*2*np.pi*speed/72)+.08*np.cos(t*2*np.pi*7/72+pan)),rng.uniform(0,72),pan)
# Fine streams and larger, occasional rising droplets with a quiet diffuse echo.
for i in range(20500):
    f=rng.lognormal(7.16,.68)
    if f<250 or f>6200:continue
    d=rng.uniform(4,22)/f
    a=time(min(.28,d*6))
    wet=(1-np.exp(-a*7/d))*np.exp(-a/d)*np.sin(2*np.pi*f*a*(1+a*.055/d))
    p=rng.uniform(-1,1)
    s=rng.uniform(0,72)
    level=rng.uniform(.01,.092)*(1200/f)**.18*(1+.22*np.sin(2*np.pi*18*s/72))
    place(wet*level,s,p)
    place(wet*level*.18,s+.113,-p)
# A written, sparse felt-key score. Bell partials decay faster than the fundamental.
chords=[[48,55,62,64],[43,50,59,62],[45,52,60,64],[41,48,55,60],
        [48,55,59,62],[40,47,55,62],[41,48,57,60],[43,50,57,62]]
melody=[(1,67),(3.6,72),(5,74),(7,76),(11,71),(13,67),(16,62),(20,64),(22.6,67),(24,72),
        (29,69),(31,67),(33,64),(38,62),(41,67),(42,71),(44,72),(48,71),(51,67),(55,69),
        (58,64),(60,60),(65,62),(67,64),(69,62)]
def key(s,midi,vol,pad=False):
    x=time(14)
    f=440*2**((midi-69)/12)
    note=0
    for j,g in enumerate([1,.34,.12,.055,.022]):
        wave=np.sin(2*np.pi*x*f*(j+1)*(1+.00022*j*j))
        note+=g*wave*np.exp(-x*(.44+.28*j if not pad else .25+.15*j))
    note*=vol*(1-np.exp(-x*(1 if pad else 38)))*np.minimum(1,(14-x)/4)
    place(note,s,(midi-60)*.025)
    for k in range(13):
        place(note*.16*np.exp(-k/6),s+.086+k*.152+rng.uniform(0,.029),rng.uniform(-1,1))
for i,chord in enumerate(chords):
    for j,m in enumerate(chord):key(9*i+j*.42,m,.053,True)
for s,m in melody:key(s,m,.108)
out*=.74/np.abs(out).max()
print('Loop RMS',np.sqrt((out**2).mean()),'seam',out[0]-out[-1])
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(rate),'-ac','2','-i','-','-c:a','libmp3lame','-b:a','160k',str(Path(__file__).resolve().parents[1]/'public/onsen.mp3')],input=out.astype('<f4').tobytes(),check=True)
