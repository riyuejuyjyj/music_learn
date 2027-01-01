"""Simplified vocal fold motion, viewed from above. No endoscopic imagery."""
import cv2
import numpy as np


def ribbons(phase: float, voiced: float, size: int=360) -> np.ndarray:
    y,x=np.mgrid[:size,:size].astype('f')/(size-1)
    z=(y-.128)/.73
    t=z.clip(0,1)
    open_ratio=max(0.,.39-.61*np.cos(phase*2*np.pi))
    gap=(1-voiced)*.16*t+voiced*open_ratio*.065*np.maximum(0,np.sin(t*np.pi))**1.1
    w=.06+.028*np.sin(t*np.pi)
    d=np.abs(x-.5)-gap-w
    end=(z-t)*.73
    dist=np.sqrt(d*d+end*end)/w
    shade=np.sqrt((1-dist**2).clip(0,1))
    bg=np.array([20,50,70],np.float32)+(1-np.hypot(x-.48,y-.4)*2)[...,None]*[12,24,34]
    bg*=1-.49*np.exp(-((dist-1)/.48)**2)[...,None]
    tint=np.array([181,199,249])+(shade*54-19*t-12*d/w)[...,None]
    mask=((1-dist)*24).clip(0,1)[...,None]
    img=(bg*(1-mask)+tint*mask).clip(0,255).astype('uint8')
    for side in [-1,1]:
        px=.5+side*(gap[:,0]+2*w[:,0]+.02+.12*np.sin(t[:,0]*np.pi))
        sel=(z[:,0]>0)&(z[:,0]<1)
        pts=np.column_stack((px[sel]*size,y[:,0][sel]*size)).astype('int32')
        cv2.polylines(img,[pts],False,(79,122,152),2,cv2.LINE_AA)
    return img
