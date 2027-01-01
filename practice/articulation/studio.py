"""Offscreen 3D face renderer. Only the lower face and neck enter the camera."""
from io import BytesIO
from zipfile import ZipFile

import cv2
import moderngl as gl
import numpy as np
from PIL import Image

from head import CACHE, poses

VERT = """#version 330
in vec3 p, n;
in vec2 uv;
uniform vec2 angle, size, center;
uniform float ppm;
out vec3 norm, pos;
out vec2 st;
void main(){
  mat3 rot=mat3(angle.x,0,-angle.y, 0,1,0, angle.y,0,angle.x);
  vec3 r = rot*p;
  gl_Position = vec4((r.xy-center)*2.*ppm/size,-r.z*.35,1);
  norm=rot*n; pos=p; st=uv;
}
"""
FRAG = """#version 330
in vec3 norm,pos;
in vec2 st;
out vec4 color;
uniform sampler2D skin;
uniform int material;
uniform float side, roundness;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z); }
void main(){
 vec3 N=normalize(norm);
 vec3 L=normalize(vec3(-.52,.68,.85));
 vec3 H=normalize(L+vec3(0,0,1));
 float diffuse=clamp((dot(N,L)+.46)/1.46,0.,1.);
 float rim=pow(1.-max(0.,N.z),3.);
 vec3 c=texture(skin,st).rgb;
 float lip=smoothstep(.23,.42,c.r-c.g);
 float spec=pow(max(dot(N,H),0.),34.);
 float pore=hash(floor(st*6700.))-.5;
 vec3 light=vec3(.5,.41,.44)+vec3(.67,.69,.665)*diffuse;
 c = c * light + (.084+.15*lip)*spec*(1.+pore*.6)+vec3(.17,.33,.41)*rim;
 c+=pore*.028;
 if(material==1)c=vec3(.98,.94,.89)*(.42+.58*diffuse)*smoothstep(.99,1.28,pos.z)*(.75+.25*smoothstep(5.41,5.5,pos.y));
 if(material==1) c=mix(c,vec3(.155,.048,.065),smoothstep(.1,.92,roundness)*.98);
 if(material==2)c=vec3(.61,.20,.22)*(.36+.64*diffuse)*smoothstep(.84,1.19,pos.z);
 if(material==3)c=vec3(.155,.048,.065);
 if(material==4)c=vec3(.92,.53,.41)*(.58+diffuse*.56)+vec3(.20,.17,.13)*spec+.085*rim;
 if(side>.5) c=mix(c,vec3(.07,.28,.36)+.21*diffuse,.69);
 color=vec4(c,1);
}
"""


def oval(x: float,y: float,z: float,w: float,h: float,d: float, power: float) -> np.ndarray:
    u,v=np.meshgrid(np.linspace(-np.pi,np.pi,37),np.linspace(-np.pi/2,np.pi/2,23))
    def sp(a: np.ndarray) -> np.ndarray:
        return np.sign(a)*np.abs(a)**power
    grid=np.stack([x+w*sp(np.cos(v)*np.sin(u)),y+h*sp(np.sin(v)),z+d*sp(np.cos(v)*np.cos(u))],2)
    i=np.arange(u.size).reshape(u.shape)[:-1,:-1].ravel()
    return grid.reshape(-1,3)[(i[:,None]+[0,1,38,0,38,37]).reshape(-1,3)]


class Studio:
    def __init__(self, texture: str='young_eurasian_female_diffuse') -> None:
        self.ctx=gl.create_standalone_context()
        self.ctx.enable(gl.DEPTH_TEST)
        self.prog=self.ctx.program(vertex_shader=VERT,fragment_shader=FRAG)
        self.v,self.q,self.uv=poses()
        with ZipFile(CACHE/'skin.zip') as z:
            name=next(name for name in z.namelist() if texture in name and name.endswith('.png'))
            im=Image.open(BytesIO(z.read(name))).convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            self.skin=self.ctx.texture(im.size,3,im.tobytes(),alignment=1)
            self.skin.build_mipmaps()
            self.skin.use()
        self.fbo=self.ctx.simple_framebuffer((1600,1600),components=4)
        self.teeth=np.vstack([oval(i*.083,5.485+.008*abs(i),1.233-.016*i*i,.0418,.068,.038,.43)
                             for i in np.arange(-3.5,4)])

    def draw(self,tri: np.ndarray, mat: int=0) -> None:
        idx=self.q if mat==0 else np.arange(tri.size//3).reshape(-1,3)
        p=tri.reshape(-1,3)
        a,b,c=p[idx].transpose(1,0,2)
        face_norms=np.cross(b-a,c-a)
        n=np.stack([np.bincount(idx.ravel(),w.repeat(3),minlength=len(p)) for w in face_norms.T],1)
        n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
        buf=np.column_stack((p[idx.ravel()],n[idx.ravel()],self.uv if mat==0 else np.zeros((idx.size,2)))).astype('f')
        vbo=self.ctx.buffer(buf)
        obj=self.ctx.simple_vertex_array(self.prog,vbo,'p','n','uv')
        self.prog['material'].value=mat
        obj.render()
        obj.release()
        vbo.release()

    def shot(self,u: float,a: float,profile: bool=False,angle: float=0) -> np.ndarray:
        w,h= (744,660) if profile else (548,660)
        self.fbo.use()
        self.ctx.viewport=(0,0,w*2,h*2)
        self.fbo.clear(0,0,0,0)
        rot=-np.pi/2 if profile else angle
        self.prog['angle'].value=np.cos(rot),np.sin(rot)
        self.prog['size'].value=w,h
        self.prog['side'].value=float(profile)
        self.prog['ppm'].value=414 if profile else 570
        self.prog['center'].value=(-.845,5.11) if profile else (1.32*np.sin(rot),5.40)
        v=self.v
        self.prog['roundness'].value=float(u)
        self.draw(v[:,:3]+u*v[:,3:6]+a*v[:,6:9])
        if not profile:
            self.draw(self.teeth,1)
            self.draw(oval(0,5.265-.027*a,1.04,.26,.103,.14,.91),2)
            self.draw(oval(0,5.43,.88,.32,.29,.1,1),3)
        buf=self.fbo.read(viewport=(0,0,w*2,h*2),components=4)
        return cv2.resize(np.frombuffer(buf,np.uint8).reshape(h*2,w*2,4)[::-1],(w,h),interpolation=cv2.INTER_AREA)




    def tongue(self, contour: np.ndarray) -> np.ndarray:
        """Loft the mid-sagittal contour into a rounded 3D tongue."""
        count=len(contour)
        lat=np.linspace(.0,np.pi/2-.0001,29)[:,None]
        center=np.array([373.,contour[:,1].mean()-8.])
        xy=center+np.cos(lat[...,None])*(contour-center)
        z=np.broadcast_to(85*np.sin(lat),xy.shape[:2])
        points=np.dstack([xy[:,:,0]-372,330-xy[:,:,1],z])/414
        i=np.arange((len(lat)-1)*count)
        j=i+1-(i%count==count-1)*count
        ids=np.column_stack((i,j,i+count,j,j+count,i+count)).reshape(-1,3)
        v=points.reshape(-1,3)
        # Smooth surface normals, continuous across each section.
        n=np.cross(np.gradient(points,axis=0),np.roll(points,-1,1)-np.roll(points,1,1)).reshape(-1,3)
        if n[:,2].mean()<0:
            n=-n
        n/=np.maximum(1e-10,np.linalg.norm(n,axis=1,keepdims=True))
        self.fbo.use()
        self.ctx.viewport=(0,0,1488,1320)
        self.fbo.clear(0,0,0,0)
        self.prog['angle'].value=1,0
        self.prog['side'].value=0
        self.prog['center'].value=0,0
        self.prog['size'].value=744,660
        self.prog['ppm'].value=414
        self.prog['material'].value=4
        buf=np.column_stack([v,n,np.zeros((len(v),2))]).astype('f')
        vbo=self.ctx.buffer(buf)
        ibo=self.ctx.buffer(ids.astype('i'))
        obj=self.ctx.simple_vertex_array(self.prog,vbo,'p','n','uv',index_buffer=ibo)
        obj.render()
        obj.release()
        ibo.release()
        vbo.release()
        array=self.fbo.read(viewport=(0,0,1488,1320),components=4)
        return cv2.resize(np.frombuffer(array,np.uint8).reshape(1320,1488,4)[::-1],(744,660),interpolation=cv2.INTER_AREA)
