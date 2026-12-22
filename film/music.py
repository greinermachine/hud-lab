"""Original 26-bar instrumental and timed cues for HUD Lab."""
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io.wavfile import write

sr=48000
length=sr*52
rng=np.random.default_rng(8837)
tau=2*np.pi
score=np.zeros((length,2))
drums=np.zeros_like(score)
effects=np.zeros_like(score)
send=np.zeros_like(score)

def seconds(duration):
    return np.arange(round(sr*duration))/sr

def hz(key):
    return 440*2**((key-69)/12)

def tone(key,t):
    return tau*hz(key)*t

def filter_audio(signal,cut,kind='lowpass'):
    return sosfilt(butter(2,cut,fs=sr,btype=kind,output='sos'),signal,axis=0)

def hit(bus,start,wave,gain,pan=0,reverb=0):
    s=round(sr*start)
    if s>=length:return
    out=wave[:length-s,None]*gain*np.sqrt(np.array([1-pan,1+pan]))[None,:]
    bus[s:s+len(out)] += out
    if reverb: send[s:s+len(out)] += reverb*out

def fade(t,rise,release):
    return np.minimum(1,t/rise)*np.minimum(1,(t[-1]-t)/release)

def key_note(start,note,gain,pan,decay=.53):
    t=seconds(2.8*decay+.18)
    a=tone(note,t)
    bell=np.sin(a+.95*np.sin(2.002*a)*np.exp(-12*t))+.39*np.sin(1.003*a)+.135*np.sin(3.005*a)*np.exp(-6*t)
    bell*=np.exp(-t/decay)*fade(t,.008,.2)
    hit(score,start,bell,gain,pan,.32)
    hit(score,start+.375,bell,.19*gain,-pan,.3)
    hit(score,start+.75,bell,.074*gain,pan,.2)

def bed(start,chord,duration,level):
    t=seconds(duration+1.1)
    env=fade(t,.34,1.13)
    for i,key in enumerate(chord):
        a=tone(key,t)
        for direction in (-1,1):
            phase=a*(1+direction*(.0018+.0003*i)) + .15*np.sin(tau*(.22+.022*i)*t)
            wave=np.sin(phase) + .28*np.sin(2*phase+.14) + .13*np.sin(3*phase+1.5) + .09*np.sin(4*phase)*np.exp(-1.5*t)
            wave*=env*(.9+.10*np.cos(tau*.5*t+i*.7))
            hit(score,start,wave,level*.047,direction*.64,.23)

def bass(start,key,duration,level):
    t=seconds(duration)
    a=tone(key,t)
    wave=np.tanh(1.5*np.sin(a) + .55*np.exp(-4*t)*np.sin(a*2)+.18*np.sin(a*3)*np.exp(-2*t))
    hit(score,start,wave*fade(t,.014,.075)*np.exp(-.77*t),level*.32)

t=seconds(.49)
kick=np.sin(tau*(52*t+2.1*(1-np.exp(-28*t))+.34*(1-np.exp(-160*t))))*np.exp(-9*t)
kick=1.14*np.tanh(kick*1.72)*fade(t,.0018,.07)
t=seconds(.3)
snare=filter_audio(rng.normal(size=t.size),[1300,8500],'bandpass')*.58
snare*=np.exp(-16*t)+.5*np.exp(-25*np.maximum(0,t-.019))
snare+=np.sin(tau*(182*t+.41*(1-np.exp(-82*t))))*np.exp(-28*t)
snare*=fade(t,.0015,.04)

def hat(at,level,openhat=False):
    t=seconds(.25 if openhat else .12)
    s=filter_audio(rng.normal(size=t.size),[7400,14100],'bandpass')
    s*=fade(t,.0007,.024)*np.exp((-20 if openhat else -54)*t)
    hit(drums,at,s,level,rng.uniform(-.58,.58),.1)

chords=[
    (38,[54,57,61,64,69]),
    (40,[56,59,62,66,71]),
    (33,[52,56,59,61,64]),
    (42,[52,57,61,64,68]),
]
# One chord per bar, a pulsing offbeat bass and a sparse high melody.
order=[0,1,3,2,0,1,3,3,0,0,1,1,2,2,1,3,0,1,3,3,0,1,3,0,1,2]
for bar,idx in enumerate(order):
    start=bar*2
    root,voicing=chords[idx]
    bed(start,voicing,2,.9 if bar in [8,9,10,11,18,19] else 1)
    active=bar in [*range(2,8),*range(12,18),*range(20,23)]
    if active:
        for step in [0,1,2,3]:
            if step==3 and bar in (7,17,22):continue
            hit(drums,start+.5*step,kick,.69)
            if step%2:hit(drums,start+.5*step+.004,snare,.21,.07,.19)
            hat(start+.25+.5*step,.105,step%2==1)
            hat(start+.125+.5*step,.040)
            hat(start+.383+.5*step,.045)
        for beat,note,dur,vol in [(0,root,.395,1),(.5,root,.195,.85),(.75,root+12,.199,.48),(1,root,.33,.95),(1.375,root,.18,.64),(1.75,root+7,.215,.65)]:
            bass(start+beat,note,dur,vol)
    else:
        bass(start,root,1.85,.65)
        if bar in (0,1,8,10,23,25):hit(drums,start,kick,.42)
    if bar<23:
        half=[0,2,3,4,1,2,4,3]
        for i,j in enumerate(half):
            if not active and i%2==1:continue
            if bar in (18,19):continue
            key_note(start+.25*i,voicing[j]+12,.039 if active else .031,(-1)**i*.5,.24)
    if bar in (1,7,11,15,22):
        for i in range(4):hat(start+1.5+.125*i,.03+.018*i)

melody=[(0,76),(1,73),(1.5,69),(2.75,71),(3.5,68),
        (4.25,69),(5,73),(5.75,76),(6.5,73),(7.25,71),
        (8,69),(9,66),(9.75,69),(10.5,71),(11,73),(12,76),(13.5,73),(14.25,68),(15,69),
        (16.25,64),(17.5,66),(19,69),(20.25,71),(21.5,68),(23,64),
        (24,73),(25,76),(25.5,81),(26.75,80),(27.5,76),(28.25,71),(29.5,68),(30,69),(31.25,73),
        (32,76),(33,73),(33.5,69),(34.25,71),(35,68),
        (39,73),(39.25,76),(40,78),(41,76),(41.5,73),(42.5,71),(43,68),(44,69),(45,64),
        (46.25,66),(47,69),(48,71),(48.75,68),(49.5,64),(50,69)]
for time,note in melody:
    key_note(time,note,.111 if time<46 else .103,.16*np.sin(time*2),.62 if time<46 else .81)

# Smoothly duck harmony on the kick, leaving the timing cues upfront.
t=seconds(52)
duck=np.ones_like(t)
for bar in [*range(2,8),*range(12,18),*range(20,23)]:
    u=seconds(2)%.5
    duck[2*bar*sr:(2*bar+2)*sr]=1-.44*np.exp(-10*u)*np.minimum(1,u/.0025)
score*=duck[:,None]
for cut in [4,10,16,24,32,36,39,42,46]:
    t=seconds(1.3)
    air=filter_audio(rng.standard_normal(t.size),[370,4800],'bandpass')
    env=np.exp(-np.abs(t-.84)*6.5)*fade(t,.23,.3)
    hit(effects,cut-.84,air*env,.135 if cut in [24,32,46] else .07,0,.3)
    for pan in [-1,1]:
        osc=np.sin(tau*(170*t+49*t**2))
        hit(effects,cut-.85+.018*pan,osc*env,.029,pan,.29)
for time in [36,37,38,39]:
    t=seconds(.35)
    a=tone(88 if time==39 else 81,t)
    note=(np.sin(a)+.3*np.sin(2*a))*fade(t,.002,.1)*np.exp(-t*24)
    hit(effects,time,note,.15,0,.18)
for channel in range(2):
    t=seconds(2.45)
    impulse=filter_audio(rng.standard_normal(t.size),[190,5900],'bandpass')*np.exp(-3*t)
    impulse[:int(sr*.028)]=0
    impulse/=np.linalg.norm(impulse)
    effects[:,channel]+=fftconvolve(send[:,channel],impulse)[:length]*.79
mix=score+drums+effects
mix=filter_audio(mix,30,'highpass')
mix=np.tanh(mix*1.28)
mix/=np.max(np.abs(mix))
mix*=.90*fade(seconds(52),.08,1.37)[:,None]
print('Peak',np.max(np.abs(mix)),'rms dB',20*np.log10(np.mean(mix**2)**.5),'seconds',len(mix)/sr)
write(Path(__file__).parent/'score.wav',sr,np.int16(mix*32767))
