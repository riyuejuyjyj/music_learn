"""Timeline and synthesized Mandarin vowel examples. No audio recordings."""
from pathlib import Path

import numpy as np
from scipy.io.wavfile import write

SECONDS=15
FPS=24
RATE=48000


def ease(x: float | np.ndarray, left: float, right: float) -> float | np.ndarray:
    p=np.clip((x-left)/(right-left),0,1)
    return p*p*(3-2*p)


def pose(t: float | np.ndarray) -> tuple:
    # Prepare lips before voicing, release a little after each example.
    def window(start: float,end: float) -> float | np.ndarray:
        return ease(t,start-.14,start+.09)*(1-ease(t,end-.12,end+.12))
    sound=window(.86,3.62)+window(5.28,8.07)+window(9.91,14.34)
    first=1-ease(t,3.76,4.34)
    second=ease(t,4.51,5.19)*(1-ease(t,8.18,8.83))
    last=ease(t,9.03,9.79)
    blend=ease(t,11.18,12.96)
    return first+last*(1-blend),second+last*blend,sound


def voice(path: Path) -> None:
    t=np.arange(SECONDS*RATE)/RATE
    u,a,gain=pose(t)
    f0=191+1.5*np.sin(4*t)+.65*np.cos(29*t)-5*(1-gain)
    phase=np.cumsum(f0)*2*np.pi/RATE
    signal=np.zeros_like(t)
    power=np.zeros_like(t)
    # Smooth resonance envelope, with the two low resonances moving between vowels.
    bands=[(345,795,101,1.),(840,1250,137,.62),(2610,2760,185,.18),(3500,3650,260,.09)]
    for k in range(1,26):
        amp=.013/k
        for low,high,bw,peak in bands:
            f=low+(high-low)*a
            amp=amp+peak/(1+((k*f0-f)/bw)**2)
        amp=amp/k**.69
        signal+=np.cos(phase*k+.55*k**.63)*amp
        power+=amp**2
    noise=np.random.default_rng(36).normal(0,.008,len(t))
    signal=(signal/np.sqrt(power)+noise)*gain*(.98+.016*np.sin(t*11))
    write(path,RATE,np.int16(signal/np.max(abs(signal))*23900))
