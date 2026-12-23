import json,struct,io,numpy as np
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); return np.frombuffer(B,CT[a['componentType']],a['count']*c,o).reshape(a['count'],c)
    q=j['meshes'][0]['primitives'][0]; at=q['attributes']; P=acc(at['POSITION']).astype(float); UV=acc(at['TEXCOORD_0']).astype(float); F=acc(q['indices']).reshape(-1,3).astype(int)
    v=j['bufferViews'][j['images'][0]['bufferView']]; o=v.get('byteOffset',0); im=np.asarray(Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB')); return P,UV,F,im,j
def samples(P,UV,F,im,n=2600000,seed=1):
    r=np.random.default_rng(seed); a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]]; N=np.cross(b-a,c-a); A=np.linalg.norm(N,axis=1); k=r.choice(len(F),n,p=A/A.sum()); u,v=r.random(n),r.random(n); m=u+v>1; u[m],v[m]=1-u[m],1-v[m]; w=1-u-v
    X=a[k]*w[:,None]+b[k]*u[:,None]+c[k]*v[:,None]; T=UV[F[k,0]]*w[:,None]+UV[F[k,1]]*u[:,None]+UV[F[k,2]]*v[:,None]; h,wd=im.shape[:2]; C=im[np.clip((T[:,1]%1*h).astype(int),0,h-1),np.clip((T[:,0]%1*wd).astype(int),0,wd-1)]; return X,C,(N/np.maximum(A,1e-12)[:,None])[k]
def view(X,C,ax,ay,depth,scale,lo,size):   # orthographic: ax, ay = (axis, sign); depth = (axis, sign) towards the viewer
    W,H=size; x=((X[:,ax[0]]*ax[1]-lo[0])*scale).astype(int); y=H-1-((X[:,ay[0]]*ay[1]-lo[1])*scale).astype(int); d=X[:,depth[0]]*depth[1]; ok=(x>=0)&(x<W)&(y>=0)&(y<H); x,y,d,c=x[ok],y[ok],d[ok],C[ok]; o=np.argsort(d); out=np.full((H,W,3),255,np.uint8); out[y[o],x[o]]=c[o]; return out
