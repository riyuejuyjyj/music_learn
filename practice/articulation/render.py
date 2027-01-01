"""Render a 1080p instructional clip and two vowel stills."""
import subprocess
from functools import lru_cache
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw

from airway import ICE, WHITE, font, side_view
from folds import ribbons
from head import CACHE
from lesson import FPS, SECONDS, pose, voice
from studio import Studio

NAVY=(10,24,39)
LIGHT=(165,191,209)
LILAC=(207,206,255)
PEACH=(255,181,145)
PANEL=(19,44,62)
W,H=1920,1080
VIDEO=Path('vowels.mp4')


@lru_cache
def rounded(w: int,h: int,r: int) -> Image.Image:
    mask=Image.new('L',(w*2,h*2),0)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,w*2-1,h*2-1),r*2,255)
    return mask.resize((w,h),Image.Resampling.LANCZOS)


@lru_cache
def board() -> Image.Image:
    bg=Image.new('RGB',(W,H),NAVY)
    d=ImageDraw.Draw(bg)
    d.text((58,51),'音准私教    /    发音示范',ICE,font(24,True),anchor='lm')
    d.rounded_rectangle((1398,179,1862,839),32,PANEL)
    d.text((1630,242),'声带怎样发声？',WHITE,font(35,True),anchor='mm')
    d.text((1630,303),'俯视示意  ·  慢动作',LILAC,font(25),anchor='mm')
    d.ellipse((1443,339,1817,713),outline=(62,96,123),width=2)
    for x,label in [(58,'看嘴形'),(630,'看舌位和气流')]:
        d.text((x+6,891),label,WHITE,font(33,True),anchor='lm')
    d.text((1402,891),'跟着试一次',WHITE,font(33,True),anchor='lm')
    d.line((58,981,1862,981),(42,64,80),2)
    d.text((58,1025),'发音结构和气流为教学示意，声音为合成元音。',LIGHT,font(23),anchor='lm')
    return bg


def frame(s: Studio,t: float) -> Image.Image:
    u,a,v=map(float,pose(t))
    page=board().copy()
    d=ImageDraw.Draw(page)
    part=0 if t<4.5 else 1 if t<9 else 2
    title=['呜    轻轻拢圆双唇','啊    下巴自然放下','呜 → 啊    连起来试试'][part]
    d.text((56,112),title,WHITE,font(52,True),anchor='lm')
    for i,label in enumerate(('01   呜','02   啊','03   连读')):
        x=1326+i*184
        if i==part:
            d.rounded_rectangle((x,78,x+166,142),32,ICE)
        d.text((x+83,108),label,NAVY if i==part else LIGHT,font(28,True),anchor='mm')
    # Close framing makes even small changes of the lips visible on a phone.
    front=Image.new('RGB',(548,660),PANEL)
    shot=Image.fromarray(s.shot(u,a,False,-.055-.105*np.sin(2*np.pi*t/9)))
    front.paste(shot,(0,0),shot)
    page.paste(front,(58,179),rounded(548,660,32))
    page.paste(side_view(s,u,a,t,v),(630,179),rounded(744,660,32))
    bands=Image.fromarray(ribbons((2*t)%1,v))
    page.paste(bands,(1450,346),rounded(360,360,180))
    d.text((1630,767),'气流经过，声带振动' if v>.1 else '放松，准备发声',LILAC,font(28,True),anchor='mm')
    if .15<a<.85 and part==2:
        mouth,tongue='嘴唇慢慢展开，下巴跟着放下。','舌面逐渐降低，口腔空间变大。'
    elif part==1 or (part==2 and a>=.85):
        mouth,tongue='嘴唇放松，像说「啊」一样张口。','舌面较低，舌尖靠近下牙。'
    else:
        mouth,tongue='嘴唇稍向前，留一个小圆口。','舌面后部抬高，气流从口中出来。'
    d.text((64,946),mouth,PEACH,font(28),anchor='lm')
    d.text((636,946),tongue,ICE,font(28),anchor='lm')
    cue=['用平时说话的音量发「呜」。','发「啊」时不用刻意喊大声。','保持音高，慢慢改变嘴形。'][part]
    d.text((1402,946),cue,WHITE,font(28),anchor='lm')
    d.rounded_rectangle((1250,1022,1862,1030),4,(39,66,81))
    d.rounded_rectangle((1250,1022,1258+604*t/SECONDS,1030),4,ICE)
    d.text((1210,1024),f'{int(t):02d}  /  15 s',LIGHT,font(24),anchor='rm')
    return page


def render() -> None:
    s=Studio()
    wav=CACHE/'sample.wav'
    voice(wav)
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
         '-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-i',str(wav),'-c:v','libx264','-crf','16',
         '-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',str(VIDEO)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        assert proc.stdin
        for i in range(SECONDS*FPS):
            page=frame(s,i/FPS)
            if i in [FPS*2,FPS*7]:
                page.save('u.jpg' if i==FPS*2 else 'a.jpg',quality=95,subsampling=0)
            proc.stdin.write(page.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError('Encoding failed')


def split_examples() -> None:
    for label,start,length in [('u',0,4.5),('a',4.5,4.5),('ua',9,6)]:
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y',
                        '-ss',str(start),'-i',str(VIDEO),'-t',str(length),
                        '-c:v','libx264','-crf','16','-preset','fast',
                        '-c:a','aac','-b:a','160k','-movflags','+faststart',label+'.mp4'],check=True)


if __name__=='__main__':
    render()


    split_examples()
