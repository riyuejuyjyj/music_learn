"""Procedural 3D cloth study. All dimensions in centimetres, no body texture."""
import moderngl as gl
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator

VERT = """#version 330
in vec3 p, n;
in vec2 uv;
out vec3 normal;
out vec2 st;
out vec3 position;
void main() {
    normal=n;
    st=uv;
    position=p;
    gl_Position=vec4((p.x+1.4)/24.,(31.-p.y)/30.,-p.z/50.,1.);
}
"""
FRAG = """#version 330
in vec3 normal;
in vec2 st;
in vec3 position;
uniform int part;
out vec4 color;
void main(){
    vec3 N=normalize(normal);
    vec3 L=normalize(vec3(-.75,-.72,.64));
    float key=clamp((dot(N,L)+.34)/1.34,0.,1.);
    float rim=pow(1.-clamp(N.z,0.,1.),3.);
    float weave=sin(st.x*470.)*cos(st.y*60.);
    float trim=1.-smoothstep(.055,.115,abs(st.y-59.15));
    vec3 fabric=mix(vec3(.057,.158,.23),vec3(.18,.58,.63),key);
    if(part==1){
        fabric*=.86;
        trim=1.-smoothstep(.04,.11,abs(st.y-15.4));
        fabric*=1.-.26*smoothstep(15.4,16.1,st.y);
    }
    if(part==2)fabric=vec3(.09,.21,.29)*(.7+.5*key);
    if(part==3)fabric=vec3(.16,.45,.50)*(.54+.52*key);
    float side=1.-smoothstep(0.,.15,abs(st.x-1.55));
    fabric*=1.-.054*side;
    fabric+=.013*weave+vec3(.20,.36,.35)*rim+.09*trim;
    color=vec4(fabric,1.);
}
"""


def profile(y: np.ndarray, keys: list[float], values: list[float]) -> np.ndarray:
    return PchipInterpolator(keys,values)(y)


def turn(x: np.ndarray, y: np.ndarray, z: np.ndarray) -> np.ndarray:
    # Side-front view, with the abdomen towards the left of the screen.
    return np.stack([.8*x-.6*z,y,.6*x+.8*z],axis=-1)


def shirt(theta: np.ndarray, y: np.ndarray, air: float) -> np.ndarray:
    keys=[-8,0,3,6,10,17,22,29,35,43,50,58,63]
    width=profile(y,keys,[6.5,7.3,10.5,17,20.2,17.7,16.6,15.9,15,14.5,15.3,17,17.5])
    front=profile(y,keys,[6.7,7,7.3,8.5,10.1,12,12.3,11.4,10.7,10.1,10.5,9.9,9.3])
    rear=profile(y,keys,[7,7,8,9,10,10.7,11,10.2,9.7,9.4,10.3,11.8,12])
    co=np.cos(theta)
    ribs=np.exp(-((y-31)/8.1)**2)
    belly=np.exp(-((y-43)/9.1)**2)
    # Local circumferential expansion. Keep upper shoulders fixed.
    width+=air*(1.20*ribs+.52*belly)
    front+=air*(.74*ribs+2.04*belly)
    folds=(.17*np.sin(1.16*y+3.6*np.sin(2*theta))+.08*np.sin(2.5*y-3*theta))
    folds*=np.exp(-((y-50)/10.)**2)*(.32+.68*np.sin(theta)**2)
    folds+=.16*np.exp(-((y-15)/5)**2)*np.cos(16*theta+y*.3)
    folds+=.09*np.exp(-((y-36)/19)**2)*np.sin(13*theta+.18*y)
    a=width+folds
    b=(front+rear)*.5+folds
    return turn(a*np.sin(theta),y,b*co+(front-rear)*.5)


class Torso:
    width,height=768,960

    def __init__(self) -> None:
        self.ctx=gl.create_standalone_context()
        self.ctx.enable(gl.DEPTH_TEST)
        self.program=self.ctx.program(vertex_shader=VERT,fragment_shader=FRAG)
        self.buffer=self.ctx.simple_framebuffer((self.width*2,self.height*2),components=4)
        self.grid=np.meshgrid(np.linspace(0,2*np.pi,161),np.linspace(-7,63,205))
        self.idx={}

    def draw(self,xyz: np.ndarray,theta: np.ndarray,y: np.ndarray,kind: int) -> None:
        rows,cols=theta.shape
        if (rows,cols) not in self.idx:
            first=np.arange(rows*cols).reshape(rows,cols)[:-1,:-1].ravel()
            tri=(first[:,None]+[0,1,cols,1,cols+1,cols]).astype('i')
            self.idx[rows,cols]=self.ctx.buffer(tri)
        n=np.cross(np.gradient(xyz,axis=1),np.gradient(xyz,axis=0))
        n/=np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-7)
        vbo=self.ctx.buffer(np.dstack((xyz,n,theta,y)).astype('f'))
        vao=self.ctx.simple_vertex_array(self.program,vbo,'p','n','uv',index_buffer=self.idx[rows,cols])
        self.program['part'].value=kind
        vao.render()
        vao.release()
        vbo.release()

    def arm(self,sign: int) -> None:
        # Short sleeves and a close-fitting dark undershirt, arms relaxed at sides.
        for kind,start,end,radius in [(2,15.,62.,4.55),(1,0.,16.,5.75)]:
            t,s=np.meshgrid(np.linspace(0,2*np.pi,90),np.linspace(start,end,66))
            r=radius*profile(s,[0,3,7,13,16,28,37,46,62],[.08,.87,1,.94,.9,.81,.78,.74,.59])
            x=sign*(16.7+.115*s)+r*np.sin(t)
            z=-1.8-.18*s+r*np.cos(t)
            xyz=turn(x,6+s,z)
            self.draw(xyz,t,s,kind)

    def render(self,air: float) -> Image.Image:
        self.buffer.use()
        self.buffer.clear(0,0,0,0)
        t,y=self.grid
        self.draw(shirt(t,y,air),t,y,0)
        for sign in [-1,1]:
            self.arm(sign)
        t,y=np.meshgrid(np.linspace(0,2*np.pi,161),np.linspace(-1,1.5,6))
        self.draw(shirt(t,y,air)*np.array([1.025,1,1.025]),t,y,3)
        return Image.frombytes('RGBA',self.buffer.size,self.buffer.read(components=4)).transpose(
            Image.Transpose.FLIP_TOP_BOTTOM
        ).resize((self.width,self.height),Image.Resampling.LANCZOS)

    @staticmethod
    def marker(theta: float, height: float, air: float) -> tuple[int,int]:
        x,y,_=shirt(np.array(theta),np.array(height),air)
        return round(384+16*(x+1.4)),round((y-1)*16)
