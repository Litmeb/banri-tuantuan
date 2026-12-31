"""Deterministic 48 kHz mono PCM. Original soft bell/chime sounds; no external assets."""
import math, wave, struct, random
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
SR=48000
def write(name, seconds, notes):
    samples=[0.0]*int(seconds*SR)
    for onset,freq,gain,length in notes:
        for i in range(min(int(length*SR),len(samples)-int(onset*SR))):
            t=i/SR
            envelope=min(1,t/.015)*math.exp(-t*5/max(.2,length)) * min(1,max(0,(length-t)/.06))
            value=(math.sin(2*math.pi*freq*t)+.22*math.sin(2*math.pi*freq*2.01*t)+.07*math.sin(2*math.pi*freq*3*t))*envelope*gain
            samples[int(onset*SR)+i]+=value
    maximum=max(.8,max(abs(s) for s in samples));payload=b''.join(struct.pack('<h',int(max(-1,min(1,s/maximum*.7))*32767)) for s in samples)
    for folder in [ROOT/'preview/audio',ROOT/'harmony/entry/src/main/resources/rawfile/audio']:
        folder.mkdir(parents=True,exist_ok=True)
        with wave.open(str(folder/(name+'.wav')),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(SR);f.writeframes(payload)
write('touch',.5,[(0,660,.25,.45)])
write('feed',.8,[(0,440,.22,.4),(.18,554.37,.22,.5)])
write('success',1.3,[(0,523.25,.22,.8),(.15,659.25,.2,.8),(.3,783.99,.18,.9)])
write('alarm',3.0,[(i*.4,f,.2,.95) for i,f in enumerate([523.25,659.25,783.99,659.25,523.25])])
write('room',16,[(i*1.7,f,.055,2.3) for i,f in enumerate([261.63,329.63,392,329.63,293.66,349.23,440,349.23])])
print('Synthesized 5 original 48 kHz mono resources, with silent-safe edges.')
