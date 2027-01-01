"""Twenty-second guided transfer from steady exhalation to a soft vowel."""
import subprocess
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

from airway import ICE, WHITE, font
from lesson import FPS, RATE, ease, voice
from torso import Torso

WIDTH, HEIGHT = 1440, 1080
PEACH = (255, 194, 143)
DIM = (168, 199, 211)
BACKGROUND = (10, 24, 39)
PANEL = (19, 44, 62)
# Time, stage, action, two observations.
STEPS = [
    (0, '准备', '双手轻放', '一手放在肋骨下缘', '另一手放肚脐上方'),
    (4, '第一轮', '轻轻吸气', '肩膀放松', '感受双手微微向外'),
    (6, '第一轮', '嘶——', '听「嘶」声是否均匀', '手下慢慢回落'),
    (9, '换气', '先松一松', '自然呼吸', '不用把气吐尽'),
    (11, '第二轮', '轻轻吸气', '像刚才一样', '吸到舒服就好'),
    (13, '第二轮', '呜——', '嘴唇拢圆，轻声唱', '试着让声音一样稳'),
    (16, '自查', '放松了吗？', '声音轻松、连贯', '肩膀和肚子都不僵'),
]
LENGTH = 20


def movement(t: float) -> float:
    return float(sum(ease(t, start, start+2)*(1-ease(t, start+2, start+5))
                     for start in [4, 11]))


def guide_audio(folder: Path) -> Path:
    voice(folder/'voice.wav')
    _, vowel = wavfile.read(folder/'voice.wav')
    signal = np.zeros(RATE*LENGTH)
    t = np.arange(3*RATE)/RATE
    fade = ease(t, .025, .19)*(1-ease(t, 2.76, 2.97))
    rng = np.random.default_rng(82)
    hiss = sosfilt(butter(4, [3600, 8200], 'bandpass', fs=RATE, output='sos'), rng.normal(size=len(t)))
    signal[6*RATE:9*RATE] = hiss*fade*3900
    signal[13*RATE:16*RATE] = vowel[round(.72*RATE):round(3.72*RATE)]*.73*fade
    path = folder/'breathing.wav'
    wavfile.write(path, RATE, signal.astype(np.int16))
    return path


@lru_cache
def backdrop() -> Image.Image:
    image = Image.new('RGB', (WIDTH, HEIGHT), BACKGROUND)
    dr = ImageDraw.Draw(image)
    dr.text((60, 72), '音准私教   /   呼吸练习', ICE, font(37, True), anchor='lm')
    dr.text((1380, 72), '跟练  ·  20 秒', DIM, font(34), anchor='rm')
    dr.rounded_rectangle((52, 145, 746, 926), 44, PANEL)
    dr.line((54, 968, 1386, 968), (46, 70, 84), 2)
    dr.text((720, 1014), '动作幅度仅供示意。不用鼓肚或猛收腹，气不够就停。', DIM, font(36), anchor='mm')
    return image


def hands(image: Image.Image, air: float, step: int) -> None:
    marks = [(1.16, 30.5, ICE, '下肋', 560, 296), (-.12, 41., PEACH, '肚脐上方', 112, 803)]
    layer = Image.new('RGBA', image.size)
    dr = ImageDraw.Draw(layer)
    for theta, h, color, label, left, top in marks:
        x,y = Torso.marker(theta, h, air)
        x,y=x+10,y+64
        for r, alpha in [(74,31),(52,65),(28,180)]:
            dr.ellipse((x-r,y-r,x+r,y+r), (*color,alpha), (*color,195), 2)
        dr.ellipse((x-10,y-10,x+10,y+10), 'white')
        w = 40+38*len(label)
        dr.line([(x,y),(left+w//2,top+33)],color,4)
        dr.rounded_rectangle((left,top,left+w,top+66),21,BACKGROUND)
        dr.text((left+w/2,top+30),label,color,font(38, True),anchor='mm')
        if step in (1,2,4,5):
            direction=1 if theta>0 else -1
            start,end=60,60+46+int(27*air)
            if step in (2,5):
                start,end=end,start
            tail,tip=x+direction*start,x+direction*end
            back=tip-20*np.sign(tip-tail)
            dr.line((tail,y,tip,y),color,8)
            dr.line([(back,y-18),(tip,y),(back,y+18)],color,8,joint='curve')
    image.paste(layer,(0,0),layer)


def frame(model: Torso, t: float) -> Image.Image:
    i = max(idx for idx,row in enumerate(STEPS) if t>=row[0])
    start,stage,action,cue,check = STEPS[i]
    end=STEPS[i+1][0] if i+1<len(STEPS) else LENGTH
    air=movement(t)
    page=backdrop().copy()
    view=model.render(air).crop((42,81,736,862))
    page.paste(view,(52,145),view)
    hands(page, air, i)
    dr=ImageDraw.Draw(page)
    color=PEACH if i in (2,5) else ICE
    dr.text((822,240),stage,color,font(41,True),anchor='lm')
    dr.text((814,367),action,WHITE,font(91,True),anchor='lm')
    dr.text((820,507),cue,WHITE,font(50),anchor='lm')
    dr.text((820,592),check,WHITE,font(50),anchor='lm')
    dr.rounded_rectangle((825,735,1360,755),10,(50,70,85))
    dr.rounded_rectangle((825,735,845+515*(t-start)/(end-start),755),10,color)
    next_label = '接下来  ·  '+STEPS[i+1][2] if i+1<len(STEPS) else '按自己的节奏再试一次'
    dr.text((820,823),next_label,DIM,font(39),anchor='lm')
    return page


def render() -> None:
    model=Torso()
    with TemporaryDirectory() as tmp:
        wav=guide_audio(Path(tmp))
        cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo',
             '-pix_fmt','rgb24','-s',f'{WIDTH}x{HEIGHT}','-r',str(FPS),'-i','pipe:0',
             '-i',str(wav),'-c:v','libx264','-crf','16','-preset','fast','-pix_fmt',
             'yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart','breathing.mp4']
        with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
            assert proc.stdin
            for i in range(LENGTH*FPS):
                page=frame(model,i/FPS)
                if i==0:
                    page.save('breathing.jpg',quality=94,subsampling=0)
                proc.stdin.write(page.tobytes())
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError('Video encoding failed')


if __name__=='__main__':
    render()
