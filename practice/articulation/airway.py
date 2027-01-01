"""Translucent sagittal view and schematic exhalation particles."""
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import CubicSpline

from studio import Studio

ICE=(103,240,237)
INK=(19,44,62)
WHITE=(235,245,255)


@lru_cache
def font(px: int,bold: bool=False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if bold else '')+'.ttc',px)


def curve(points: list,closed: bool=True,samples: int=192) -> np.ndarray:
    pts=np.array(points,dtype=float)
    if closed:
        pts=np.vstack((pts,pts[0]))
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    cs=CubicSpline(t,pts,bc_type='periodic' if closed else 'natural')
    return cs(np.linspace(0,t[-1],samples,endpoint=not closed))


def side_view(s: Studio,u: float,a: float,time: float,voice: float) -> Image.Image:
    back=Image.new('RGB',(744,660),INK)
    shot=Image.fromarray(s.shot(u,a,True))
    back.paste(shot,(0,0),shot)
    arr=np.array(back)
    def fill(points: list, color: tuple) -> None:
        cv2.fillPoly(arr,[curve(points).astype('i')],color,lineType=cv2.LINE_AA)
    # The cutaway follows the opening between the lips and follows the moving chin.
    y=191+18*u+35*a
    x=163-26*u+24*a
    j=52*a+13*u
    top=y-3-8*u-33*a
    floor=y+3+8*u+33*a
    airway=[(x,top),(191,182),(225,151),(292,123),(385,120),(477,130),
            (527,170),(539,242),(542,343),(549,438),(580,630),(503,630),
            (480,459),(447,353),(387,305+j*.7),(295,287+j),(237,252+j),
            (210+13*a,floor+10),(x+10,floor)]
    fill(airway,(15,40,56))
    line=curve(airway).astype('i')
    cv2.polylines(arr,[line],True,(123,175,183),2,cv2.LINE_AA)
    # Pale palate and incisors give scale without exposing anatomical tissue.
    fill([(200,174),(226,149),(319,123),(425,123),(495,135),(521,154),
          (481,149),(447,156),(383,145),(294,149),(249,162),(216,184)],(157,181,194))
    fill([(195,168),(205,157),(218,160),(218,187),(207,194),(197,192)],(232,239,234))
    d=12*a
    fill([(207+d,209+j),(222+d,207+j),(232+d,232+j),(219+d,242+j),(207+d,231+j)],(218,234,230))
    # Tongue root remains attached as the dorsum raises posteriorly for /u/.
    contour=[(230+d,216+j),(260+d,209+48*a),(310,205+31*a-1*u),
             (364,199+38*a-14*u),(417,208+48*a-24*u),(453,235+42*a-22*u),
             (464,289+28*a-20*u),(446,328+14*a),(414,313+19*a),
             (375,293+41*a),(302,278+51*a),(252+d,255+j)]
    tongue=Image.fromarray(s.tongue(curve(contour)))
    out=Image.fromarray(arr)
    out.paste(tongue,(0,0),tongue)
    arr=np.array(out)
    for sign in (-1,1):
        cx=511+sign*round(24-voice*(7+5*np.cos(4*np.pi*time)))
        cv2.ellipse(arr,(cx,452),(9,6),0,0,360,(204,208,255),-1,cv2.LINE_AA)
    if voice>.001:
        path=curve([(544,633),(527,534),(511,451),(493,357),(502,263),
                    (481,200+21*a-21*u),(405,175+22*a-12*u),(298,180+23*a),
                    (217,204+23*a),(x-8,y),(36,y+3)],False,720)
        normal=np.gradient(path,axis=0)[:,::-1]*[-1,1]
        normal/=np.linalg.norm(normal,axis=1,keepdims=True)
        layer=arr.copy()
        for k in range(3):
            width=np.interp(np.arange(720),[0,185,310,450,550,620,719],[13,8,11,5+10*a,5+12*a,4+10*a,12+11*a])
            track=path+(k-1)*normal*width[:,None]
            cv2.polylines(layer,[track.astype('i')],False,(52,155,179),1,cv2.LINE_AA)
            for n in range(8):
                idx=int((time*302+90*n+k*29)%720)
                cv2.polylines(layer,[track[max(idx-17,0):idx+1].astype('i')],False,(72,212,228),3,cv2.LINE_AA)
                cv2.circle(layer,tuple(track[idx].astype('i')),4,ICE,-1,cv2.LINE_AA)
        arr=cv2.addWeighted(layer,voice,arr,1-voice,0)
    out=Image.fromarray(arr)
    dr=ImageDraw.Draw(out)
    px,py=round(373+27*u-35*a),round(223+40*a-15*u)
    dr.line([(px,py),(568,py),(595,py-27)],WHITE,2)
    dr.ellipse((px-5,py-5,px+5,py+5),WHITE)
    for xx,yy,label in [(588,py-50,'舌面'),(580,430,'声带')]:
        dr.rounded_rectangle((xx,yy,xx+84,yy+44),15,INK)
        dr.text((xx+42,yy+20),label,WHITE,font(23,True),anchor='mm')
    dr.line([(537,452),(580,452)],WHITE,2)
    dr.line([(388,560),(445,560),(502,526)],ICE,2)
    dr.text((375,558),'呼出气流',ICE,font(24,True),anchor='rm')
    return out
