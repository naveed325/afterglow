/* Afterglow Extreme renderer. Optional, local assets, WebGL2 HDR only.
 * Lower graphics presets never execute the depth/occlusion pass. */
(function () {
  'use strict';
  const T=window.THREE;
  if(!T)return;
  let hero,loading;
  const geometryCache=new Map(),wheelCache=new Map();
  async function loadHero(){
    if(hero)return hero;
    if(loading)return loading;
    if(typeof DecompressionStream!=='function')return null;
    loading=(async()=>{
      const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),18000);
      const fetchLocal=async name=>{
        const r=await fetch('assets/'+name,{signal:abort.signal});if(!r.ok)throw Error(name);return r;
      };
      try{
        const meta=await (await fetchLocal('hero-mesh.json')).json();
        if(meta.format!==1||meta.bytes>12e6||!Array.isArray(meta.chunks)||meta.chunks.length>24||!meta.chunks.every(n=>/^hero-\d\d\.bin$/.test(n)))throw Error('Unexpected mesh manifest');
        const files=await Promise.all(meta.chunks.map(async n=>(await fetchLocal(n)).arrayBuffer()));
        const blob=new Blob(files),buffer=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        if(buffer.byteLength!==meta.bytes)throw Error('Incomplete hero mesh');
        let ao=null;
        try{
          const img=await (await fetchLocal('hero-ao.jpg')).blob();
          const bitmap=await createImageBitmap(img);
          ao=new T.Texture(bitmap);ao.flipY=false;ao.wrapS=ao.wrapT=T.ClampToEdgeWrapping;ao.needsUpdate=true;
        }catch{/* The geometry remains playable without baked AO. */}
        hero={meta,buffer,ao};return hero;
      }catch(e){console.info('Optional Extreme car not available; using built-in car.',e.message);return null}
      finally{clearTimeout(timer)}
    })();
    return loading;
  }
  const bodyKeys=['paint','trim','blk','seat','red','wh','chr','glass'];
  const wheelKeys=['tyre','rim','rimd','disc','pad'];
  function geometry(key,shape){
    if(!hero)return null;
    const isWheel=wheelKeys.includes(key),cache=isWheel?wheelCache:geometryCache,id=isWheel?key:shape+key;
    if(cache.has(id))return cache.get(id);
    const [off,nv,ni]=hero.meta.groups[key],b=hero.buffer;
    if(nv<1||nv>65535||ni<3||off<0||off>=b.byteLength)throw Error('Invalid mesh group '+key);
    const p16=new Int16Array(b,off,nv*3),n8=new Int8Array(b,off+nv*6,nv*3);
    const uvOff=(off+nv*9+1)&~1,uv16=new Uint16Array(b,uvOff,nv*2);
    const i16=new Uint16Array(b,uvOff+nv*4,ni);
    const p=new Float32Array(nv*3),n=new Float32Array(nv*3),uv=new Float32Array(nv*2);
    const [ky,kz]=[[1,1],[1.22,.97],[.9,1.035]][shape||0];
    for(let i=0;i<p.length;i+=3){
      let x=p16[i]/8000,y=p16[i+1]/8000,z=p16[i+2]/8000,sy=1,sz=1;
      if(!isWheel){
        z-=.2;
        if(y>.76){y=.76+(y-.76)*ky;sy=ky}
        if(z>1.75){sz=1+(kz-1)*5;z=1.75+(z-1.75)*sz}
        if(z<-1.95){sz=1+(kz-1)*5;z=-1.95+(z+1.95)*sz}
      }
      p[i]=x;p[i+1]=y;p[i+2]=z;
      const nx=n8[i]/127,ny=n8[i+1]/127/sy,nz=n8[i+2]/127/sz,l=Math.hypot(nx,ny,nz)||1;
      n[i]=nx/l;n[i+1]=ny/l;n[i+2]=nz/l;
    }
    for(let i=0;i<uv.length;i++)uv[i]=uv16[i]/65535;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3));
    g.setAttribute('uv2',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(i16,1));
    g.computeBoundingSphere();cache.set(id,g);return g;
  }
  function car(shape){
    if(!hero)return null;
    return {body:Object.fromEntries(bodyKeys.map(k=>[k,geometry(k,shape)])),wheel:Object.fromEntries(wheelKeys.map(k=>[k,geometry(k,shape)])),ao:hero.ao,triangles:hero.meta.triangles};
  }
  const matCache=new Map();
  function carMaterial(key,material){
    if(!hero||!hero.ao||['glass','red','wh'].includes(key))return material;
    if(!matCache.has(material)){
      const m=material.clone();m.onBeforeCompile=material.onBeforeCompile;
      m.aoMap=hero.ao;m.aoMapIntensity=key==='paint'?.75:.92;
      if(key==='rimd'){m.color.set(0x3d4145);m.roughness=.27;m.metalness=.85}
      matCache.set(material,m);
    }
    return matCache.get(material);
  }

  // Screen-space ambient occlusion: an optimized, half-resolution depth
  // prepass, geometry-aware normals, rotated disk sampling and depth-aware
  // upsampling. The original renderer still handles the main color/MSAA pass.
  function contactPass(renderer,scene,camera){
    const depth=new T.WebGLRenderTarget(1,1,{format:T.RGBAFormat,type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false});
    const ao=new T.WebGLRenderTarget(1,1,{format:T.RGBAFormat,type:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false});
    const opaque=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
    opaque.blending=T.NoBlending;
    const vertex='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const plane=new T.PlaneGeometry(2,2),quad=new T.Mesh(plane),fs=new T.Scene(),flat=new T.Camera();quad.frustumCulled=false;fs.add(quad);
    const uniforms={d:{value:depth.texture},inv:{value:new T.Matrix4()},proj:{value:new T.Vector2()},px:{value:new T.Vector2(1,1)},nearFar:{value:new T.Vector2()}};
    const common=`#include <packing>
      varying vec2 v;uniform sampler2D d;uniform vec2 px,nearFar;
      float getD(vec2 u){return unpackRGBAToDepth(texture2D(d,clamp(u,px*.5,1.-px*.5)));}
      float getZ(vec2 u){return perspectiveDepthToViewZ(getD(u),nearFar.x,nearFar.y);}`;
    const compute=new T.ShaderMaterial({uniforms,vertexShader:vertex,depthTest:false,depthWrite:false,
      fragmentShader:common+`uniform mat4 inv;uniform vec2 proj;
      vec3 positionAt(vec2 u){float z=getD(u);vec4 p=inv*vec4(u*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}
      void main(){
        if(getD(v)>.99998){gl_FragColor=vec4(1.);return;}
        vec3 p=positionAt(v),a=positionAt(v+vec2(px.x,0.))-p,b=p-positionAt(v-vec2(px.x,0.)),c=positionAt(v+vec2(0.,px.y))-p,e=p-positionAt(v-vec2(0.,px.y));
        vec3 dx=dot(a,a)<dot(b,b)?a:b,dy=dot(c,c)<dot(e,e)?c:e;
        vec3 n=cross(dx,dy);float nl=length(n);if(nl<.000001){gl_FragColor=vec4(1.);return;}n/=nl;
        if(dot(n,-p)<0.)n=-n;
        float dist=-p.z,radius=clamp(.62+dist*.019,.65,2.2),occ=0.,asum=0.;
        vec2 rr=min(proj*radius/max(dist,.5)*.5,px*28.);
        float phase=6.28318*fract(sin(dot(floor(v/px),vec2(127.1,311.7)))*43758.5453);
        for(int i=0;i<16;i++){
          float j=float(i),f=(j+.5)/16.,a=phase+j*2.399963,rad=sqrt(f);
          vec2 suv=v+vec2(cos(a),sin(a))*rr*rad;
          if(min(min(suv.x,suv.y),min(1.-suv.x,1.-suv.y))<.001)continue;
          vec3 q=positionAt(suv)-p;float len=length(q);
          float w=(1.-smoothstep(radius*.5,radius*1.65,len))*smoothstep(.025,.10,len);
          float h=max(dot(n,q/max(len,.001))-.075,0.);
          occ+=h*w;asum+=1.;
        }
        float ao=clamp(1.-occ/max(asum,1.)*3.05,.44,1.);
        gl_FragColor=vec4(vec3(ao),1.);
      }`});
    const mixUniform={...uniforms,tDiffuse:{value:null},aTex:{value:ao.texture}};
    const composite=new T.ShaderMaterial({uniforms:mixUniform,vertexShader:vertex,depthTest:false,depthWrite:false,
      fragmentShader:common+`uniform sampler2D tDiffuse,aTex;
      void main(){
        vec3 c=texture2D(tDiffuse,v).rgb;
        if(getD(v)>.99998){gl_FragColor=vec4(c,1.);return;}
        float z=getZ(v),sum=0.,w=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 u=v+vec2(float(i),float(j))*px*1.35;
          float dz=abs(getZ(u)-z),k=exp(-dz/max(.12,abs(z)*.018))/(1.+float(i*i+j*j));
          sum+=texture2D(aTex,u).r*k;w+=k;
        }
        float s=clamp(sum/max(w,.001),.44,1.);
        // Preserve hot highlights and prevent dark outlines at silhouettes.
        float l=max(c.r,max(c.g,c.b));c*=mix(s,1.,smoothstep(.65,1.9,l)*.28);
        gl_FragColor=vec4(c,1.);
      }`});
    const pass={enabled:false,needsSwap:true,renderToScreen:false,clear:false,frames:0,
      setSize(w,h){const s=Math.min(.60,960/w,540/h),x=Math.max(1,Math.round(w*s)),y=Math.max(1,Math.round(h*s));depth.setSize(x,y);ao.setSize(x,y);uniforms.px.value.set(1/x,1/y)},
      get size(){return [depth.width,depth.height]},
      sample(){
        const bytes=new Uint8Array(ao.width*ao.height*4);renderer.readRenderTargetPixels(ao,0,0,ao.width,ao.height,bytes);
        let min=255,max=0,total=0,n=0;for(let i=0;i<bytes.length;i+=16){const v=bytes[i];min=Math.min(min,v);max=Math.max(max,v);total+=v;n++}
        return {min,max,mean:total/n};
      },
      render(r,write,read){
        const clear=r.getClearColor(new T.Color()),alpha=r.getClearAlpha(),oldMat=scene.overrideMaterial,background=scene.background,shadows=r.shadowMap.enabled;
        const hidden=[];
        // Transparent effects, decals, sprites, rain, sky and alpha-tested
        // leaves should not cast opaque screen-space silhouettes.
        scene.traverseVisible(o=>{
          if(!(o.isMesh||o.isLine||o.isPoints||o.isSprite))return;
          const mats=Array.isArray(o.material)?o.material:[o.material];
          if(!o.isMesh||mats.some(m=>!m||m.transparent||!m.depthWrite||m.alphaTest>.01)){
            hidden.push(o);o.visible=false;
          }
        });
        try{
          scene.overrideMaterial=opaque;scene.background=null;r.shadowMap.enabled=false;
          r.setClearColor(0xffffff,1);r.setRenderTarget(depth);r.clear(true,true,true);r.render(scene,camera);
        }finally{
          scene.overrideMaterial=oldMat;scene.background=background;r.shadowMap.enabled=shadows;r.setClearColor(clear,alpha);
          hidden.forEach(o=>o.visible=true);
        }
        uniforms.inv.value.copy(camera.projectionMatrixInverse);
        uniforms.proj.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
        uniforms.nearFar.value.set(camera.near,camera.far);
        quad.material=compute;r.setRenderTarget(ao);r.render(fs,flat);
        mixUniform.tDiffuse.value=read.texture;quad.material=composite;
        r.setRenderTarget(this.renderToScreen?null:write);r.render(fs,flat);this.frames++;
      }
    };
    return pass;
  }

  // Art-directed, PBR window atlases: separate roughness/metalness and
  // interior lights. A lit office is bright; its brick or concrete is not.
  let facades;
  function facadeMaterials(canvas){
    if(facades)return facades;
    const configs=[{cols:9,rows:10,wall:'#677278',glass:'#3e5362',width:.71,height:.68},{cols:8,rows:11,wall:'#3e4b54',glass:'#4b6576',width:.91,height:.85},{cols:10,rows:10,wall:'#8c8d83',glass:'#405766',width:.63,height:.67}];
    facades=configs.map((cfg,index)=>{
      let seed=983+index*431;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
      const info=[];for(let y=0;y<cfg.rows;y++)for(let x=0;x<cfg.cols;x++)info.push({x,y,lit:rand()<.32,tint:rand(),blind:rand(),shadow:rand(),desks:rand()});
      const texture=draw=>{const t=new T.CanvasTexture(canvas(1024,1024,draw));t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
      const tile=(g,w,h,fn)=>{
        const a=w/cfg.cols,b=h/cfg.rows;
        for(const q of info){const X=(q.x+(1-cfg.width)/2)*a,Y=(q.y+(1-cfg.height)/2)*b,W=a*cfg.width,H=b*cfg.height;fn(q,X,Y,W,H,a,b)}
      };
      const color=texture((g,w,h)=>{
        g.fillStyle=cfg.wall;g.fillRect(0,0,w,h);
        for(let y=0;y<cfg.rows;y++){
          const Y=y*h/cfg.rows;
          g.fillStyle='#202a301b';g.fillRect(0,Y,w,3);g.fillStyle='#ffffff24';g.fillRect(0,Y+3,w,1.5);
        }
        for(let i=0;i<10000;i++){g.fillStyle=rand()>.5?'#ffffff09':'#10161913';g.fillRect(rand()*w,rand()*h,1+rand()*7,1+rand()*3)}
        tile(g,w,h,(q,X,Y,W,H)=>{
          g.fillStyle='#151c22';g.fillRect(X-4,Y-4,W+8,H+8);g.fillStyle='#b8c7ca';g.fillRect(X-2,Y+H+1,W+4,2);
          const grad=g.createLinearGradient(X,Y,X+W*.55,Y+H);grad.addColorStop(0,'#a3b7c3');grad.addColorStop(.32,cfg.glass);grad.addColorStop(1,'#1d2e3a');
          g.fillStyle=grad;g.fillRect(X,Y,W,H);
          if(q.lit){
            g.fillStyle=q.tint>.63?'#c2d1d3':q.tint>.3?'#d2bd92':'#c5aa83';g.fillRect(X+2,Y+2,W-4,H-4);
            g.fillStyle='#554c3d';g.fillRect(X+2,Y+H*.72,W-4,H*.25);
            g.fillStyle='#dedbd0';g.fillRect(X+W*.08,Y+H*.14,W*.84,3);
            g.fillStyle='#65594f';g.fillRect(X+W*.16,Y+H*.58,W*.3,H*.15);g.fillRect(X+W*.61,Y+H*.52,W*.16,H*.2);
          }
          if(q.blind>.62){g.fillStyle=q.lit?'#a39c89':'#63747a';g.fillRect(X+2,Y+2,W-4,H*q.blind*.72);g.fillStyle='#182b3038';for(let j=3;j<H*q.blind*.72;j+=4)g.fillRect(X+2,Y+j,W-4,1)}
          g.fillStyle='#252f34';g.fillRect(X+W*.5-1.5,Y,3,H);g.fillRect(X,Y+H*.65,W,2);
        });
      });
      const orm=texture((g,w,h)=>{g.fillStyle='#00e419';g.fillRect(0,0,w,h);tile(g,w,h,(_q,X,Y,W,H)=>{g.fillStyle='#005eaa';g.fillRect(X,Y,W,H);g.fillStyle='#00b440';g.fillRect(X+W*.5-1.5,Y,3,H)})});
      const emission=texture((g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);
        tile(g,w,h,(q,X,Y,W,H)=>{if(!q.lit)return;const grad=g.createLinearGradient(0,Y,0,Y+H);grad.addColorStop(0,q.tint>.63?'#cbdde8':'#ffe0b0');grad.addColorStop(.7,q.tint>.63?'#8799a6':'#b69873');grad.addColorStop(1,'#524737');g.fillStyle=grad;g.fillRect(X+3,Y+3,W-6,H-6);if(q.blind>.62){g.fillStyle='#756b59';g.fillRect(X+3,Y+3,W-6,H*q.blind*.72)}g.fillStyle='#11181c';g.fillRect(X+W*.5-2,Y,4,H);g.fillRect(X,Y+H*.65,W,3);g.fillStyle='#71624e';g.fillRect(X+W*.16,Y+H*.58,W*.30,H*.15);g.fillRect(X+W*.61,Y+H*.52,W*.16,H*.20)});
      });
      return new T.MeshStandardMaterial({map:color,roughnessMap:orm,metalnessMap:orm,emissiveMap:emission,emissive:0xffffff,emissiveIntensity:.75,color:0xaebcc5,roughness:1,metalness:.75,envMapIntensity:.42,vertexColors:true,side:T.DoubleSide});
    });
    return facades;
  }
  // Shopfronts use original, detailed, softly lit architecture instead of
  // fluorescent blocks. Keep the 4-row UV layout of the existing city.
  let shops;
  function shopMaterial(canvas){
    if(shops)return shops;
    let seed=1023;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const texture=(draw)=>{const t=new T.CanvasTexture(canvas(2048,1024,draw));t.anisotropy=8;return t};
    const names=['CAFE SOL','MARINA FOODS','PIXEL TOYS','CITY BOOKS'];
    const colors=['#856645','#34575e','#75634d','#455466'];
    const light=texture((g,w,h)=>{
      g.fillStyle='#000';g.fillRect(0,0,w,h);
      for(let i=0;i<4;i++){const y=i*h/4,H=h/4;
        for(let k=0;k<8;k++){const X=k*w/8+13,W=w/8-26;
          const q=g.createLinearGradient(0,y+55,0,y+H);q.addColorStop(0,'#e7dbc2');q.addColorStop(.25,'#bfaa89');q.addColorStop(.65,'#77614a');q.addColorStop(1,'#312a22');g.fillStyle=q;g.fillRect(X,y+62,W,H-72);
          g.fillStyle='#453a2d';g.fillRect(X+W*.10,y+H*.56,W*.80,H*.37);
          for(let r=0;r<3;r++){g.fillStyle='#b5a78a';g.fillRect(X+W*.10,y+H*(.56+r*.112),W*.80,2)}
          for(let r=0;r<4;r++)for(let j=0;j<14;j++){const c=55+Math.floor(rnd()*115);g.fillStyle='rgb('+c+','+(c*.87|0)+','+(c*.7|0)+')';g.fillRect(X+W*.12+j*W*.053,y+H*(.58+r*.085),W*.044,H*.06)}
          g.fillStyle='#fff3d4';g.fillRect(X+W*.12,y+70,W*.75,3);
          g.fillStyle='#19262a';for(let j=1;j<3;j++)g.fillRect(X+W*j/3-2,y+63,4,H-70);
          g.fillRect(X,y+H*.50,W,4);
        }
        g.font='700 39px "Saira Condensed",sans-serif';g.textAlign='center';g.fillStyle='#d2d9d8';
        for(const x of [.25,.75])g.fillText(names[i],x*w,y+37);
      }
    });
    const color=texture((g,w,h)=>{
      for(let i=0;i<4;i++){const y=i*h/4,H=h/4;
        g.fillStyle='#4a5050';g.fillRect(0,y,w,H);g.fillStyle=colors[i];g.fillRect(0,y,w,51);
        g.fillStyle='#bbc8c5';g.fillRect(0,y+50,w,3);g.fillStyle='#252c2c';g.fillRect(0,y+55,w,7);
        for(let k=0;k<8;k++){const X=k*w/8+10,W=w/8-20;
          g.fillStyle='#273235';g.fillRect(X-4,y+61,W+8,H-68);
          const q=g.createLinearGradient(X,y+62,X+W*.7,y+H);q.addColorStop(0,'#8d9ba0');q.addColorStop(.6,'#4f6265');q.addColorStop(1,'#353e40');g.fillStyle=q;g.fillRect(X,y+64,W,H-75);
          g.fillStyle='#708180';g.fillRect(X,y+H-9,W,4);g.fillStyle='#222c30';g.fillRect(X+W*.33-2,y+64,4,H-75);g.fillRect(X+W*.66-2,y+64,4,H-75);
          g.fillStyle='#9da6a3';g.fillRect(X+W*.95,y+H*.68,2,H*.12);
        }
        g.font='700 39px "Saira Condensed",sans-serif';g.textAlign='center';g.fillStyle='#ced5d1';for(const x of [.25,.75])g.fillText(names[i],x*w,y+37);
      }
    });
    const orm=texture((g,w,h)=>{g.fillStyle='#00dc12';g.fillRect(0,0,w,h);for(let i=0;i<4;i++)for(let k=0;k<8;k++){g.fillStyle='#0063a1';g.fillRect(k*w/8+13,i*h/4+64,w/8-26,h/4-77)}});
    shops=new T.MeshStandardMaterial({map:color,emissiveMap:light,emissive:0xffffff,emissiveIntensity:.88,roughnessMap:orm,metalnessMap:orm,metalness:.7,roughness:.9,envMapIntensity:.35,color:0xb1bdc0,side:T.DoubleSide});
    return shops;
  }

  // Cosmetic environmental geometry. On the waterfront, rocks sit beyond the
  // existing pedestrian zone, leaving the entire collision surface unobstructed.
  function scenery({scene,P,RT,Tangent,N,HW,coast,isTunnel,concrete}){
    const group=new T.Group();group.name='Extreme coastal stone and city safety details';scene.add(group);
    let seed=573;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    const rock=new T.IcosahedronGeometry(1,2),pos=rock.attributes.position;
    const colours=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),rough=1+.13*Math.sin(x*12+y*8+z*3)+.10*Math.cos(x*5-y*14+z*7);
      pos.setXYZ(i,x*rough,y*rough,z*rough);
      const shade=.74+.18*Math.sin(y*6+x*2+z*3)+.16*Math.max(0,y);colours.push(shade,shade*.98,shade*.9);
    }
    rock.setAttribute('color',new T.Float32BufferAttribute(colours,3));rock.computeVertexNormals();
    const rockMat=new T.MeshStandardMaterial({color:0x99938b,roughness:.94,vertexColors:true,envMapIntensity:.35});
    const metal=new T.MeshStandardMaterial({color:0x737e84,roughness:.6,metalness:.55});
    const dark=new T.MeshStandardMaterial({color:0x323d42,roughness:.85,metalness:.27});
    const stone=new T.MeshStandardMaterial({color:0x91938f,roughness:.93,map:concrete||null});
    const items=new Map(),obj=new T.Object3D(),bgeo=new T.BoxGeometry(1,1,1);
    function put(geom,mat,i,x,y,z,sx,sy,sz,angle=0){
      const key=geom.uuid+mat.uuid;if(!items.has(key))items.set(key,{geom,mat,matrices:[]});
      const p=P[i],r=RT[i],t=Tangent[i];
      obj.position.copy(p).addScaledVector(r,x).addScaledVector(t,z);obj.position.y+=y;
      obj.rotation.set(0,Math.atan2(t.x,t.z)+angle,0);obj.scale.set(sx,sy,sz);obj.updateMatrix();items.get(key).matrices.push(obj.matrix.clone());
    }
    for(let i=0;i<N;i+=3){
      if(isTunnel(i))continue;
      for(const s of [-1,1]){
        if(coast(i,s)){
          for(let j=0;j<3;j++){
            const x=s*(HW+9.4+j*2.05+rand()*1.3),y=-.35+rand()*.5;
            put(rock,rockMat,i,x,y,(rand()-.5)*3,1.1+rand()*1.8,.5+rand()*.75,1.1+rand()*1.5,rand()*6.28);
          }
        }else if(i<65||i>N-32){
          // Raised supports, drainage trough and gate hardware, outside the rail.
          put(bgeo,stone,i,s*(HW+1.0),.22,0,.48,.44,.68);
          put(bgeo,metal,i,s*(HW+.88),.64,0,.14,.60,.22);
          put(bgeo,dark,i,s*(HW+1.1),.18,1.65,.50,.08,1.1);
          for(let k=0;k<5;k++)put(bgeo,metal,i,s*(HW+1.1),.225,1.23+k*.19,.46,.018,.04);
        }
      }
    }
    let count=0;
    for(const {geom,mat,matrices} of items.values()){
      const mesh=new T.InstancedMesh(geom,mat,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);count+=matrices.length;
    }
    group.visible=false;return{group,count};
  }

  // Volumetric-looking, tapered exhaust jets. They originate at the actual
  // pipes rather than tracing permanent glows behind the car.
  const plumeUniforms={time:{value:0}};
  const plumeMat=new T.ShaderMaterial({uniforms:plumeUniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 v;uniform float time;void main(){v=uv;vec3 p=position;float a=sin(v.x*6.283+time*37.+v.y*15.);p.xy*=1.+a*.11*v.y;p.z*=.95+.09*sin(time*34.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time;
    void main(){float t=v.y,n=.68+.32*sin(t*29.-time*43.+sin(v.x*18.));float a=pow(max(1.-t,0.),1.45)*smoothstep(0.,.12,t)*n;
    vec3 c=mix(vec3(.85,.95,1.1),vec3(.13,.42,1.),smoothstep(.06,.65,t));c=mix(c,vec3(.37,.15,.85),smoothstep(.7,1.,t));gl_FragColor=vec4(c*1.8,a*.83);}`});
  const plumeGeo=(()=>{
    const p=[],uv=[],ix=[],cols=16,rows=11;
    for(let i=0;i<=rows;i++){const t=i/rows,r=.065*Math.pow(1-t,.58)+.004;for(let j=0;j<=cols;j++){
      const a=j/cols*6.283185;p.push(Math.cos(a)*r,Math.sin(a)*r,-t*1.35);uv.push(j/cols,t);
      if(i&&j){const k=(i-1)*(cols+1)+j-1;ix.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1)}
    }}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
  })();
  function exhaust(flagship){
    const g=new T.Group();g.name='Extreme dimensional exhaust jets';
    for(const x of flagship?[-.67,-.48,.48,.67]:[-.48,.48]){
      const m=new T.Mesh(plumeGeo,plumeMat);m.position.set(x,flagship?.325:.40,-2.20);m.layers.set(1);g.add(m);
    }
    g.visible=false;return g;
  }

  // Surface-aligned skid ribbons and transparent expanding smoke particles.
  // The effect never changes speed, health, collision, or online state.
  function driftEffects({scene,at,F,noR}){
    const n=180,smokePos=new Float32Array(n*3),life=new Float32Array(n),size=new Float32Array(n),vel=new Float32Array(n*3);
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(smokePos,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('life',new T.BufferAttribute(life,1).setUsage(T.DynamicDrawUsage));geo.setAttribute('radius',new T.BufferAttribute(size,1).setUsage(T.DynamicDrawUsage));
    const un={scale:{value:600},day:{value:0}};
    const smoke=new T.Points(geo,new T.ShaderMaterial({uniforms:un,transparent:true,depthWrite:false,
      vertexShader:`attribute float life,radius;uniform float scale;varying float a;void main(){vec4 p=modelViewMatrix*vec4(position,1.);a=life;gl_PointSize=clamp(radius*scale/max(1.,-p.z),1.,112.);gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying float a;uniform float day;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float shape=1.-smoothstep(.30,1.,r);float cloud=.74+.26*sin(p.x*18.+sin(p.y*26.))*sin(p.y*15.+sin(p.x*21.));float opacity=shape*cloud*pow(max(a,0.),1.5)*.24;vec3 c=mix(vec3(.40,.47,.52),vec3(.73,.74,.72),day);gl_FragColor=vec4(c,opacity);}`}));
    smoke.frustumCulled=false;noR(smoke);scene.add(smoke);
    const cap=320,p=new Float32Array(cap*18),a=new Float32Array(cap*6);
    const marksGeo=new T.BufferGeometry();marksGeo.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));marksGeo.setAttribute('amount',new T.BufferAttribute(a,1).setUsage(T.DynamicDrawUsage));
    const marks=new T.Mesh(marksGeo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:'attribute float amount;varying float v;void main(){v=amount;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying float v;void main(){gl_FragColor=vec4(.055,.061,.063,v*.27);}'}));
    noR(marks);marks.frustumCulled=false;scene.add(marks);
    const f=F(),last=[null,null];let sn=0,mn=0,spawned=0,marked=0,acc=0;
    function reset(){life.fill(0);a.fill(0);last.fill(null);acc=0;spawned=marked=0;geo.attributes.life.needsUpdate=marksGeo.attributes.amount.needsUpdate=true}
    function update(c,dt,active,day,height){
      smoke.visible=marks.visible=active;plumeUniforms.time.value+=dt;
      if(!active){last.fill(null);return}
      un.day.value=day?1:0;un.scale.value=height*.85;
      for(let i=0;i<n;i++)if(life[i]>0){
        life[i]=Math.max(0,life[i]-dt*.85);size[i]+=dt*2.1;
        for(let j=0;j<3;j++)smokePos[i*3+j]+=vel[i*3+j]*dt;
        vel[i*3]*=Math.max(0,1-dt*1.5);vel[i*3+2]*=Math.max(0,1-dt*1.5);
      }
      if(c&&c.dr&&c.v>15&&!c.dead){
        acc+=dt;
        for(let j=0;j<2;j++){
          const s=j?1:-1;
          at(c.d-1.5,c.x+s*.92,.028,f);
          const left=f.p.clone().addScaledVector(f.r,-.085),right=f.p.clone().addScaledVector(f.r,.085);
          const prev=last[j];
          if(prev&&prev.left.distanceTo(left)>.48&&prev.left.distanceTo(left)<5){
            const id=mn++%cap,vertices=[prev.left,prev.right,left,prev.right,right,left];vertices.forEach((v,k)=>p.set([v.x,v.y,v.z],id*18+k*3));a.fill(1,id*6,id*6+6);marked++;
            marksGeo.attributes.position.needsUpdate=marksGeo.attributes.amount.needsUpdate=true;last[j]={left,right};
          }else if(!prev||prev.left.distanceTo(left)>=5)last[j]={left,right};
          if(acc>=.035){
            const i=sn++%n;life[i]=1;size[i]=.65;smokePos.set([f.p.x,f.p.y+.13,f.p.z],i*3);vel.set([f.t.x*c.v*.13+f.r.x*s*1.8,.9,f.t.z*c.v*.13+f.r.z*s*1.8],i*3);spawned++;
          }
        }
        if(acc>=.035)acc=0;
      }else{last.fill(null);acc=0}
      geo.attributes.position.needsUpdate=geo.attributes.life.needsUpdate=geo.attributes.radius.needsUpdate=true;
    }
    reset();smoke.visible=marks.visible=false;
    return{reset,update,get stats(){return {smoke:spawned,marks:marked}}};
  }
  window.AGExtreme={loadHero,car,carMaterial,contactPass,facadeMaterials,shopMaterial,scenery,exhaust,driftEffects,get ready(){return !!hero},get triangles(){return hero?.meta.triangles||0}};
})();
