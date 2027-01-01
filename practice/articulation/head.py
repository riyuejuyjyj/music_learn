"""MakeHuman CC0 facial mesh and expression targets, in decimeters."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

import numpy as np

CACHE = Path('../../node_modules/.anatomy')
ARCHIVE = CACHE / 'mh.zip'


def load_mesh() -> tuple[np.ndarray, ...]:
    with ZipFile(ARCHIVE) as z:
        def read(path: str) -> bytes:
            return z.read('makehuman-master/makehuman/data/'+path)
        lines = read('3dobjs/base.obj').decode().splitlines()
        vertices = np.array([l.split()[1:] for l in lines if l.startswith('v ')],float)
        tex = np.array([l.split()[1:] for l in lines if l.startswith('vt ')],float)
        quads = [l.split()[1:] for l in lines[lines.index('g body'):lines.index('g helper-tights')] if l.startswith('f ')]
        ids = np.array([[v.split('/')[:2] for v in q] for q in quads],int)-1
        def delta(name: str) -> np.ndarray:
            values = np.loadtxt(BytesIO(read('targets/'+name+'.target')))
            shift = np.zeros_like(vertices)
            shift[values[:,0].astype(int)] = values[:,1:]
            return shift
        base = vertices.copy()
        for race, w in [('asian',.72),('caucasian',.28)]:
            base += delta(f'macrodetails/{race}-female-young')*w
        def morph(key: str) -> np.ndarray:
            return sum(w*delta(f'expression/units/{race}/mouth-{key}') for race,w in [('asian',.72),('caucasian',.28)])
        jaw = morph('open')
        purse = morph('pursing')
        push = morph('protusion')
        return base,ids[:,:,0],tex[ids[:,:,1]],jaw,purse,push



def refine(v: np.ndarray, q: np.ndarray, uv: np.ndarray) -> tuple[np.ndarray,...]:
    """Catmull-Clark step on shape keys, keeping texture seams separate."""
    a,b = q.ravel(), np.roll(q,-1,1).ravel()
    edge_ids = np.stack([np.minimum(a,b),np.maximum(a,b)],1)
    edges, idx, counts = np.unique(edge_ids,axis=0,return_inverse=True,return_counts=True)
    idx = idx.ravel()
    f = v[q].mean(axis=1)
    e = v[edges].sum(axis=1)
    np.add.at(e,idx,f.repeat(4,axis=0))
    e /= (counts+2)[:,None]
    n = np.bincount(a,minlength=len(v)).clip(1)[:,None]
    d = np.zeros_like(v)
    np.add.at(d,a,f.repeat(4,axis=0) + v[b] - 2*v[a])
    pts = np.vstack((v+d/n**2,e,f))
    mid = idx.reshape(q.shape)+len(v)
    fq = np.arange(len(q))[:,None]+len(v)+len(e)
    q2 = np.stack((q,mid,np.broadcast_to(fq,q.shape),np.roll(mid,1,1)),2)
    half = (uv+np.roll(uv,-1,1))/2
    uv2 = np.stack((uv,half,np.broadcast_to(uv.mean(axis=1,keepdims=True),uv.shape),np.roll(half,1,1)),2)
    return pts,q2.reshape(-1,4),uv2.reshape(-1,4,2)


def poses() -> tuple[np.ndarray,...]:
    base,q,uv,jaw,purse,push=load_mesh()
    keep = (base[q,1].max(1)>3.9) & (base[q,1].min(1)<6.35)
    q,uv=q[keep],uv[keep]
    # Mouth motion in head-local coordinates. Adjust the jaw's rearward excursion.
    jaw[:,2]*=.46
    x,y,z=base.T
    area=np.exp(-(x/.285)**4-((y-5.46)/.19)**4)*np.clip((z-1.09)/.14,0,1)
    u = purse*.87+push*.12+jaw*.15
    u[:,1] -= .017*area
    u[:,0] -= x*.33*area
    a = jaw*.64
    a[:,0] += x*.045*area
    v=np.hstack([base,u,a])
    for _ in range(2):
        v,q,uv=refine(v,q,uv)
    good=(v[q,1].max(axis=1)>4.05)&(v[q,1].min(axis=1)<6.06)
    q,uv=q[good],uv[good]
    tri=[0,1,2,0,2,3]
    ids,q=np.unique(q[:,tri].ravel(),return_inverse=True)
    return v[ids].astype('f'),q.reshape(-1,3),uv[:,tri].reshape(-1,2).astype('f')
