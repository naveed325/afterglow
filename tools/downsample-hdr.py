"""Box-filter a Radiance RGBE image in linear radiance. Input must be 2:1,
RLE scanlines, -Y +X, even dimensions. Output is half resolution."""
import sys,re,struct
from pathlib import Path
import numpy as np
src,dst=map(Path,sys.argv[1:]);b=src.read_bytes()
m=re.search(rb'-Y (\d+) \+X (\d+)\n',b);h,w=map(int,m.groups());assert h%2==0 and w%2==0
i=m.end();a=np.zeros((h,w,4),np.uint8)
for y in range(h):
    assert b[i:i+2]==b'\x02\x02' and int.from_bytes(b[i+2:i+4],'big')==w;i+=4
    for c in range(4):
        x=0
        while x<w:
            n=b[i];i+=1
            if n>128:n-=128;a[y,x:x+n,c]=b[i];i+=1
            else:a[y,x:x+n,c]=np.frombuffer(b[i:i+n],np.uint8);i+=n
            x+=n
rgb=a[:,:,:3]*(np.exp2(a[:,:,3].astype(float)-136))[:,:,None]
rgb=rgb.reshape(h//2,2,w//2,2,3).mean(axis=(1,3))
peak=np.max(rgb,axis=2);mant,e=np.frexp(peak);rgbe=np.zeros((*peak.shape,4),np.uint8)
rgbe[:,:,:3]=np.clip(rgb*np.exp2(8-e)[:,:,None],0,255)
rgbe[:,:,3]=np.where(peak>1e-32,e+128,0)
h,w=peak.shape
with dst.open('wb') as f:
    f.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n'.encode())
    for row in rgbe:
        f.write(bytes([2,2])+struct.pack('>H',w))
        for c in range(4):
            for x in range(0,w,128):
                p=row[x:x+128,c].tobytes();f.write(bytes([len(p)])+p)
print('peak source direction (x, y)',np.unravel_index(peak.argmax(),peak.shape)[::-1], 'radiance',peak.max(),'mean',rgb.mean())
