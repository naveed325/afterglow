"""Create Afterglow's small snow-fir atlas from Poly Haven Fir Tree 01 CC0 maps.
Usage: python tools/build-snow-vegetation.py <twig_diff.jpg> <twig_alpha.png> <bark_diff.jpg> <output dir>
The input files are 1K Poly Haven maps; branch cropping and frost coverage are original.
"""
import sys
from pathlib import Path
from PIL import Image,ImageFilter
import numpy as np
color,mask,bark,target=sys.argv[1:]
target=Path(target)
c=Image.open(color).convert('RGB'); a=Image.open(mask).convert('L')
# Distinct isolated scanned branch clusters. 512px reference coordinates.
crops=[(90,18,224,167),(327,16,493,193),(149,203,333,406),(324,228,506,431)]
out=Image.new('RGBA',(512,512),(24,48,37,0))
rng=np.random.default_rng(393)
for i,box in enumerate(crops):
    box=tuple(x*2 for x in box)
    rgb=c.crop(box).resize((238,238),Image.Resampling.LANCZOS)
    alpha=a.crop(box).resize((238,238),Image.Resampling.LANCZOS)
    # snow clings to thicker parts of the twig, with broken edges and green needles still visible.
    m=np.asarray(alpha.filter(ImageFilter.MaxFilter(3)),dtype=float)/255
    coverage=np.asarray(alpha.filter(ImageFilter.GaussianBlur(3)),dtype=float)/255
    coarse=Image.fromarray(np.uint8(rng.random((13,13))*255)).resize((238,238),Image.Resampling.BICUBIC)
    noise=np.asarray(coarse,dtype=float)/255
    y=np.arange(238)[:,None]/238
    snow=np.clip((coverage*.73+noise*.40-y*.13-.48)*3.2,0,.70)
    base=np.asarray(rgb,dtype=float)*np.array([.60,.75,.66])
    frost=np.array([193,211,224])[None,None,:]*(.77+coverage[:,:,None]*.19)
    shaded=base*(1-snow[:,:,None])+frost*snow[:,:,None]
    tile=Image.fromarray(np.uint8(np.dstack((np.clip(shaded,0,255),m*255))),'RGBA')
    out.paste(tile,(i%2*256+9,i//2*256+9))
out.save(target/'alpine-fir.png',optimize=True)
Image.open(bark).convert('RGB').resize((256,256),Image.Resampling.LANCZOS).save(target/'alpine-bark.jpg',quality=86,optimize=True)
