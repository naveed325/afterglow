#!/usr/bin/env python3
"""Restore the detailed CC-BY Car Concept mesh for Extreme quality.
Run: python tools/build-extreme-car.py /path/to/CarConcept/glTF game/assets
Requires numpy, Pillow. Source license and download location in assets/CREDITS.md.
No trademarks, logo textures or source license plate are included.
"""
import gzip
import json
import pathlib
import struct
import sys
import numpy as np
from PIL import Image

src, dst = map(pathlib.Path, sys.argv[1:3])
data=json.loads((src/'CarConcept.gltf').read_text())
raw=(src/data['buffers'][0]['uri']).read_bytes()
assert len(raw)==data['buffers'][0]['byteLength']
nodes,meshes,accessors,views=(data[x] for x in ('nodes','meshes','accessors','bufferViews'))

def acc(i):
    a=accessors[i];v=views[a['bufferView']]
    dtype=np.dtype({5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']])
    count=a['count'];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    off=v.get('byteOffset',0)+a.get('byteOffset',0)
    stride=v.get('byteStride',n*dtype.itemsize)
    return np.ndarray((count,n),dtype=dtype,buffer=raw,offset=off,strides=(stride,dtype.itemsize)).copy()

def transform(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4,order='F')
    x,y,z,w=n.get('rotation',[0,0,0,1]);m=np.eye(4)
    m[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                       [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                       [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])@np.diag(n.get('scale',[1,1,1]))
    m[:3,3]=n.get('translation',[0,0,0]);return m

world={}
def visit(i,parent):
    m=parent@transform(nodes[i]);world[i]=m
    for c in nodes[i].get('children',[]):visit(c,m)
for i in data['scenes'][data.get('scene',0)]['nodes']:visit(i,np.eye(4))

body={0:'blk',1:'glass',2:'blk',3:'blk',4:'blk',5:'chr',6:'seat',7:'seat',8:'blk',
      10:'trim',11:'paint',12:'red',13:'red',14:'wh',15:'chr',28:'blk'}
wheel={16:'pad',17:'disc',18:'tyre',19:'tyre',20:'rim',21:'rimd'}
groups={}
center=world[90][:3,3]
for i,n in enumerate(nodes):
    if i in (3,23,32) or n.get('mesh') is None:continue
    is_wheel=91<=i<=94
    if 80<=i<=99 and not is_wheel:continue
    mat=world[i]
    for pr in meshes[n['mesh']]['primitives']:
        key=(wheel if is_wheel else body).get(pr['material'])
        if key is None:continue
        a=pr['attributes'];p=acc(a['POSITION'])@mat[:3,:3].T+mat[:3,3]
        normal=acc(a['NORMAL'])@np.linalg.inv(mat[:3,:3])
        normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-8)
        if is_wheel:p-=center
        # Preserve the unshifted game body coordinates. Body shapes are applied
        # in the browser exactly like the existing simplified Kestrel geometry.
        uv=acc(a['TEXCOORD_1']) if 'TEXCOORD_1' in a else np.zeros((len(p),2),dtype=np.float32)
        ind=acc(pr['indices']).ravel()
        if np.linalg.det(mat[:3,:3])<0:ind=ind.reshape(-1,3)[:,[0,2,1]].ravel()
        groups.setdefault(key,[]).append((p,normal,uv,ind))

manifest={'format':1,'groups':{},'chunks':[]};payload=bytearray()
for key,parts in sorted(groups.items()):
    pos=[];nor=[];uv=[];indices=[];count=0
    for p,n,u,i in parts:
        pos.append(p);nor.append(n);uv.append(u);indices.append(i.astype('int64')+count);count+=len(p)
    p=np.concatenate(pos);n=np.concatenate(nor);u=np.concatenate(uv);ix=np.concatenate(indices)
    assert count<65536 and np.max(np.abs(p))<4.095
    assert np.isfinite(p).all() and np.isfinite(n).all() and np.isfinite(u).all()
    while len(payload)%4:payload.append(0)
    start=len(payload)
    payload+=np.rint(p*8000).astype('<i2').tobytes()
    payload+=np.rint(np.clip(n,-1,1)*127).astype('i1').tobytes()
    while len(payload)%2:payload.append(0)
    payload+=np.rint(np.clip(u,0,1)*65535).astype('<u2').tobytes()
    payload+=ix.astype('<u2').tobytes()
    manifest['groups'][key]=[start,count,len(ix)]
    print(key,count,len(ix)//3, np.round(p.min(axis=0),3), np.round(p.max(axis=0),3))
packed=gzip.compress(payload,compresslevel=9,mtime=0)
for i in range(0,len(packed),120000):
    name=f'hero-{i//120000:02d}.bin';(dst/name).write_bytes(packed[i:i+120000]);manifest['chunks'].append(name)
manifest['bytes']=len(payload);manifest['triangles']=sum(x[2]//3 for x in manifest['groups'].values())
(dst/'hero-mesh.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
# Only use the non-branded source AO map, no image containing any logo.
Image.open(src/'Occlusion.png').convert('RGB').getchannel('R').resize((1024,1024),Image.Resampling.LANCZOS).save(dst/'hero-ao.jpg',quality=82,optimize=True)
print('Packed',len(packed),'bytes',manifest['triangles'],'triangles',manifest['chunks'])
