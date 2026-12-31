/* Frostpeak: an original snowy mountain village around the same race spline.
 * Terrain, chalets, pines and signs are generated here; the stone and wood
 * photos are listed in assets/CREDITS.md. */
(function(){
 'use strict';
 const T=window.THREE,DB=T.DoubleSide,v=(x,y,z)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
 function build({scene,P,RT,Tangent,K,HW,DS,canvas,noR,photos}){
  const root=new T.Group();root.name='Frostpeak alpine village';scene.add(root);
  const N=P.length;let seed=90211;const rand=()=>((seed=(seed*16807)%2147483647)/2147483647),range=(a,b)=>lerp(a,b,rand());
  const tex=(w,h,f,rep=true)=>{const t=new T.CanvasTexture(canvas(w,h,f));if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
  const photo=i=>{const im=photos&&photos[i];if(!im||!im.naturalWidth)return null;const t=new T.Texture(im);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.needsUpdate=true;return t};
  const std=o=>new T.MeshStandardMaterial({roughness:.9,side:DB,...o});
  const add=(g,m,name,cast)=>{const o=new T.Mesh(g,m);o.name=name;o.receiveShadow=true;o.castShadow=!!cast;o.frustumCulled=false;root.add(o);return o};
  // ---- noise and ground shape
  const hash=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
  const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),w=b*b*(3-2*b);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),w)};
  const fbm=(x,y,o=4)=>{let a=.5,r=0;for(let i=0;i<o;i++){r+=a*noise(x,y);x=x*2.03+17;y=y*2.03+9;a*=.5}return r};
  const ridge=(x,y,o=5)=>{let a=.5,r=0,w=1;for(let i=0;i<o;i++){let n=1-Math.abs(noise(x,y)*2-1);n*=n*w;w=clamp(n*1.8,0,1);r+=n*a;x=x*2.07+31;y=y*2.07+13;a*=.5}return r};
  const near=(x,z)=>{let b=1e18,k=0;for(let i=0;i<N;i+=2){const p=P[i],d=(x-p.x)**2+(z-p.z)**2;if(d<b){b=d;k=i}}return{d:Math.sqrt(b),y:P[k].y}};
  const CX=270,CZ=85;
  const height=(x,z,q=near(x,z))=>{const r=Math.hypot(x-CX,z-CZ),hill=4+22*fbm(x*.008,z*.008)+Math.max(0,q.d-70)*.085*fbm(x*.011+5,z*.011,3);
   const e=smooth(700,1030,r),far=smooth(1250,1650,r),mount=e*(35+200*ridge(x*.0031+3.1,z*.0027+7.7)+55*fbm(x*.008,z*.008))*(1-far*.26);
   return lerp(q.y-.9-Math.max(0,q.d-HW-14)*.03,hill,smooth(HW+24,HW+120,q.d))+mount};
  // ---- snow over stone: slope, height and the stone's own relief decide where snow lies
  const rock=photo(0),rockN=photo(1);
  const snowT=tex(512,512,(g,w,h)=>{g.fillStyle='#b9cadb';g.fillRect(0,0,w,h);for(let i=0;i<90;i++){const x=rand()*w,y=rand()*h,r=range(14,80);for(const a of[-w,0,w])for(const b of[-h,0,h]){const q=g.createRadialGradient(x+a,y+b,0,x+a,y+b,r);q.addColorStop(0,rand()<.5?'#e2e9f170':'#9faec24a');q.addColorStop(1,'#c3d0de00');g.fillStyle=q;g.fillRect(x+a-r,y+b-r,2*r,2*r)}}for(let i=0;i<26000;i++){g.fillStyle=rand()<.5?'#ebf1f890':'#899fb755';g.fillRect(rand()*w,rand()*h,1.3,1.3)}});
  const ground=std({envMapIntensity:.24,map:rock||snowT,normalMap:rockN,normalScale:new T.Vector2(.85,.85),roughness:.97});
  ground.onBeforeCompile=q=>{q.uniforms.sT={value:snowT};
   q.vertexShader='varying vec3 gN,gP;\n'+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n gN=normal;gP=position;');
   q.fragmentShader='varying vec3 gN,gP;uniform sampler2D sT;float gSnow;\n'+q.fragmentShader
    .replace('#include <map_fragment>',`vec2 wu=gP.xz;vec3 nrm=normalize(gN),an=abs(nrm);vec3 blend=pow(an,vec3(5.));blend/=max(.001,blend.x+blend.y+blend.z);
     // Tri-planar rock sampling prevents cliff faces from stretching the texture.
     vec3 rkx=texture2D(map,gP.zy*.032).rgb,rky=texture2D(map,wu*.032).rgb,rkz=texture2D(map,gP.xy*.032).rgb;
     vec3 rk=(rkx*blend.x+rky*blend.y+rkz*blend.z);vec3 coarse=texture2D(map,wu*.0045).rgb;float rl=dot(rk,vec3(.33));
     float band=texture2D(sT,vec2(gP.x*.005+gP.y*.010,gP.z*.004)).b;
     float ny=nrm.y;float drift=(band-.70)*.60+(dot(coarse,vec3(.33))-.45)*.28+(rl-.5)*.23;
     gSnow=smoothstep(.65,.88,ny+drift+clamp((gP.y-160.)*.00045,-.09,.08));if(gP.y<65.)gSnow=max(gSnow,smoothstep(.52,.7,ny));else {float exposed=smoothstep(.34,.64,dot(coarse,vec3(.33)))*smoothstep(65.,135.,gP.y);gSnow*=1.-.76*exposed;}
     vec3 rockCol=mix(vec3(.085,.112,.14),vec3(.34,.38,.42),clamp(rl*.82+dot(coarse,vec3(.15)),0.,1.));
     vec3 snow=texture2D(sT,wu*.058).rgb*.48+texture2D(sT,wu*.0064).rgb*.52;
     vec3 sn=pow(snow,vec3(1.65))*vec3(.88,.94,1.);
     diffuseColor.rgb*=mix(rockCol,sn,gSnow);`)
    .replace('#include <normal_fragment_maps>','vec3 keepN=normal;\n#include <normal_fragment_maps>\n normal=normalize(mix(normal,keepN,.35+gSnow*.6));')};
  const shape=(g)=>{const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,height(x,z));u.setXY(i,x/22,z/22)}g.computeVertexNormals();return g};
  {const g=new T.PlaneGeometry(1180,1180,146,146);g.rotateX(-Math.PI/2);g.translate(CX,0,CZ);noR(add(shape(g),ground,'Snowfields'))}
  {const A=250,Rn=40,p=[],u=[],ix=[];for(let j=0;j<=Rn;j++){const r=520+Math.pow(j/Rn,1.25)*1000;for(let i=0;i<=A;i++){const a=i/A*Math.PI*2+(j%2)*Math.PI/A;p.push(CX+Math.cos(a)*r,0,CZ+Math.sin(a)*r);u.push(0,0);if(j<Rn&&i<A){const k=j*(A+1)+i;ix.push(k,k+1,k+A+1,k+1,k+A+2,k+A+1)}}}
   const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);shape(g);const n=g.attributes.normal;if(n.getY(5000)<0)for(let i=0;i<n.count*3;i++)n.array[i]*=-1;noR(add(g,ground,'Snow mountains'))}
  // ---- ribbons that follow the road
  const ribbon=(prof,mat,name,{start=0,end=N,side=1,rep=6,col,bump}={})=>{const p=[],u=[],c=[],ix=[],M=prof.length;for(let i=start;i<=end;i++){const j=(i%N+N)%N,o=P[j],r=RT[j];let d=0;for(let k=0;k<M;k++){let[x,y]=prof[k];if(k)d+=Math.hypot(x-prof[k-1][0],y-prof[k-1][1]);if(bump){const b=bump(j,k,side);x+=b[0];y+=b[1]}p.push(o.x+r.x*x*side,o.y+y,o.z+r.z*x*side);u.push(d/rep,i*DS/rep);c.push(...(col?col(i,k):[1,1,1]));if(i>start&&k){const a=(i-start)*M+k;ix.push(a-M-1,a-M,a-1,a-M,a,a-1)}}}
   const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();return add(g,mat,name)};
  const bankM=std({envMapIntensity:.18,map:snowT,color:0xc7d3df,vertexColors:true,roughness:.96,normalMap:rockN,normalScale:new T.Vector2(.35,.35)});
  const lump=(i,k,s)=>{const a=noise(i*.55+s*40,k*1.7),b=noise(i*.21+s*11,k+30);return k==0||k>6?[0,0]:[(a-.5)*.4,(b-.42)*[0,.12,.55,.7,.6,.4,.3][k]]};
  for(const s of[-1,1])ribbon([[HW-.55,.012],[HW+.1,.10],[HW+.6,.52],[HW+1.3,.86],[HW+2.3,.72],[HW+3.6,.34],[HW+6,.20],[HW+15,.05],[HW+27,-1.1]],bankM,'Ploughed snowbanks',{side:s,bump:(i,k,q)=>lump(i,k,q),col:(i,k)=>{const n=noise(i*.8,k*3+s*9);return k==0?[.52,.52,.54]:k==1?[.60+.2*n,.61+.2*n,.63+.2*n]:k==2?[.84+.12*n,.86+.11*n,.9+.09*n]:[1,1,1]}});
  // ---- road: worn asphalt, painted lanes, salt and snow dust along the edges
  const road=tex(1024,1024,(g,w,h)=>{g.fillStyle='#4e5155';g.fillRect(0,0,w,h);for(let i=0;i<70000;i++){const q=range(47,125)|0;g.fillStyle=`rgba(${q},${q},${q+3},.42)`;g.fillRect(rand()*w,rand()*h,range(.8,2.4),range(.8,2.4))}
   for(const x of[.13,.27,.40,.54,.68,.84]){const r=w*.045,q=g.createLinearGradient(x*w-r,0,x*w+r,0);q.addColorStop(0,'#26282b00');q.addColorStop(.5,'#26282b3c');q.addColorStop(1,'#26282b00');g.fillStyle=q;g.fillRect(x*w-r,0,2*r,h)}
   g.fillStyle='#bec1c1';g.fillRect(w*.045,0,5,h);g.fillRect(w*.955-5,0,5,h);for(const x of[.27,.5,.73])for(let y=0;y<2;y++)g.fillRect(x*w-3,y*h/2+30,6,h*.21);
   for(let i=0;i<2600;i++){g.fillStyle='#75777a90';g.fillRect(rand()*w,rand()*h,range(1,5),range(1,3))}
   for(let i=0;i<11500;i++){const e=Math.pow(rand(),3.8)*.12*w,x=rand()<.5?e:w-e;g.fillStyle=`rgba(240,246,252,${range(.06,.40)})`;g.beginPath();g.arc(x,rand()*h,range(.6,2.6),0,7);g.fill()}});
  // ---- barriers: chevrons outside the bends, striped blocks inside
  const chev=tex(512,128,(g,w,h)=>{g.fillStyle='#53606b';g.fillRect(0,0,w,h);for(let i=0;i<6000;i++){const q=range(65,145)|0;g.fillStyle=`rgba(${q},${q+4},${q+8},.3)`;g.fillRect(rand()*w,rand()*h,range(1,5),1)}g.fillStyle='#243644';g.fillRect(0,24,w,80);for(let i=0;i<4;i++){const x=i*128+32;g.fillStyle='#d6e0e5';g.fillRect(x-7,30,78,68);g.fillStyle='#123d58';g.beginPath();g.moveTo(x+1,34);g.lineTo(x+24,34);g.lineTo(x+61,64);g.lineTo(x+24,94);g.lineTo(x+1,94);g.lineTo(x+37,64);g.fill();g.fillStyle='#a5b2b9';g.fillRect(x-7,30,78,3)}for(let y of[7,114]){g.fillStyle='#909da5';g.fillRect(0,y,w,4);g.fillStyle='#29343c';g.fillRect(0,y+4,w,2)}});
  const haz=tex(256,64,(g,w,h)=>{g.fillStyle='#f0c21b';g.fillRect(0,0,w,h);g.fillStyle='#17191b';for(let i=-1;i<5;i++){g.beginPath();g.moveTo(i*64,h);g.lineTo(i*64+32,h);g.lineTo(i*64+64,0);g.lineTo(i*64+32,0);g.fill()}for(let i=0;i<500;i++){g.fillStyle='#ffffff2a';g.fillRect(rand()*w,rand()*h,2,1)}});
  const wall=(mat,s,a,b,x0,x1,y0,y1,len)=>{const p=[],u=[],ix=[];let n=0;for(let i=a;i<=b;i++){const j=i%N,o=P[j],r=RT[j],U=i*DS/len*(s>0?1:-1);for(const[x,y,t]of[[x0,y0,0],[x0,y1,1],[x1,y1,1.12]]){p.push(o.x+r.x*x*s,o.y+y,o.z+r.z*x*s);u.push(U,t)}if(i>a)for(const k of[0,1])ix.push(n+k-3,n+k-2,n+k,n+k-2,n+k+1,n+k);n+=3}const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();return add(g,mat,'Corner barrier',true)};
  const chevM=std({map:chev,roughness:.72,metalness:.18}),hazM=std({map:haz,roughness:.6});
  for(let i=0;i<N;){if(Math.abs(K[i])<.0055){i++;continue}const s=K[i]>0?-1:1;let e=i;while(e<N-1&&Math.sign(K[e])==Math.sign(K[i])&&Math.abs(K[e])>.0045)e++;if(e-i>4){wall(chevM,s,Math.max(0,i-3),Math.min(N-1,e+2),HW+.12,HW+.5,.02,1.12,5);wall(hazM,-s,i,e,HW+.12,HW+.62,.02,.42,3.2)}i=e+1}
  // ---- merged building geometry
  const mk=()=>{const p=[],u=[],ix=[];return{p,quad(m,a,b,c,d,uv=[0,0,1,1]){const n=p.length/3;for(const q of[a,b,c,d]){const w=v(...q).applyMatrix4(m);p.push(w.x,w.y,w.z)}u.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3]);ix.push(n,n+1,n+2,n,n+2,n+3)},
   tri(m,a,b,c,s=.3){const n=p.length/3;for(const q of[a,b,c]){const w=v(...q).applyMatrix4(m);p.push(w.x,w.y,w.z);u.push((q[0]+q[2])*s,q[1]*s)}ix.push(n,n+1,n+2)},
   box(m,x,y,z,sx,sy,sz,s=.35){const X=sx/2,Y=sy/2,Z=sz/2,c=(a,b,d)=>[x+a*X,y+b*Y,z+d*Z];this.quad(m,c(-1,-1,1),c(1,-1,1),c(1,1,1),c(-1,1,1),[0,0,sx*s,sy*s]);this.quad(m,c(1,-1,-1),c(-1,-1,-1),c(-1,1,-1),c(1,1,-1),[0,0,sx*s,sy*s]);this.quad(m,c(1,-1,1),c(1,-1,-1),c(1,1,-1),c(1,1,1),[0,0,sz*s,sy*s]);this.quad(m,c(-1,-1,-1),c(-1,-1,1),c(-1,1,1),c(-1,1,-1),[0,0,sz*s,sy*s]);this.quad(m,c(-1,1,1),c(1,1,1),c(1,1,-1),c(-1,1,-1),[0,0,sx*s,sz*s]);this.quad(m,c(-1,-1,-1),c(1,-1,-1),c(1,-1,1),c(-1,-1,1),[0,0,sx*s,sz*s])},
   slab(m,a,b,c,d,t){const n=v(...b).sub(v(...a)).cross(v(...d).sub(v(...a))).normalize();if(n.y<0)n.negate();const up=q=>[q[0]+n.x*t,q[1]+n.y*t,q[2]+n.z*t],[A,B,C,D]=[a,b,c,d].map(up),L=v(...a).distanceTo(v(...b))*.3,H=v(...a).distanceTo(v(...d))*.3;this.quad(m,A,B,C,D,[0,0,L,H]);this.quad(m,a,b,c,d,[0,0,L,H]);for(const[e,f,g,h]of[[a,b,B,A],[b,c,C,B],[c,d,D,C],[d,a,A,D]])this.quad(m,e,f,g,h,[0,0,L,t*.3])},
   mesh(mat,name,cast=true){if(!p.length)return;const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();return add(g,mat,name,cast)}}};
  const plankIm=photos&&photos[2]&&photos[2].naturalWidth?photos[2]:null,timberIm=photos&&photos[3]&&photos[3].naturalWidth?photos[3]:null;
  // facades: rendered ground floor, timber upper floors, shuttered windows
  const facade=(plaster,tint,shutter,frame)=>tex(1024,768,(g,w,h)=>{const split=h*.60;
   g.fillStyle=tint;g.fillRect(0,0,w,split);if(plankIm){g.globalAlpha=.75;g.globalCompositeOperation='multiply';for(let x=0;x<w;x+=256)for(let y=0;y<split;y+=256)g.drawImage(plankIm,x,y,256,Math.min(256,split-y));g.globalAlpha=1;g.globalCompositeOperation='source-over'}
   for(let y=0;y<split;y+=21){g.fillStyle='#0000003a';g.fillRect(0,y,w,3);g.fillStyle='#ffffff16';g.fillRect(0,y+3,w,2)}
   g.fillStyle=plaster;g.fillRect(0,split,w,h-split);for(let i=0;i<9000;i++){g.fillStyle=rand()<.5?'#ffffff18':'#5c4a3c18';g.fillRect(rand()*w,split+rand()*(h-split),range(1,5),range(1,3))}
   {const q=g.createLinearGradient(0,h-70,0,h);q.addColorStop(0,'#d9e6f200');q.addColorStop(1,'#e8f0f8e0');g.fillStyle=q;g.fillRect(0,h-70,w,70)}g.fillStyle='#3b2618';g.fillRect(0,split-12,w,22);g.fillStyle='#0004';g.fillRect(0,split+10,w,12);
   const win=(x,y,W,H,sh)=>{g.fillStyle='#0005';g.fillRect(x-9,y-5,W+20,H+20);g.fillStyle=frame;g.fillRect(x-9,y-9,W+18,H+18);const q=g.createLinearGradient(x,y,x+W*.6,y+H);q.addColorStop(0,'#a9c9e4');q.addColorStop(.38,'#5a7c98');q.addColorStop(.42,'#263a4b');q.addColorStop(1,'#1a2733');g.fillStyle=q;g.fillRect(x,y,W,H);g.fillStyle='#f3e4c855';g.fillRect(x,y,W*.2,H);g.fillRect(x+W*.8,y,W*.2,H);g.fillStyle=frame;g.fillRect(x+W/2-4,y,8,H);g.fillRect(x,y+H*.45,W,6);
    if(sh)for(const a of[-1,1]){const X=a<0?x-10-W*.42:x+W+10;g.fillStyle=shutter;g.fillRect(X,y-6,W*.42,H+12);for(let k=0;k<11;k++){g.fillStyle='#0000002e';g.fillRect(X+5,y+4+k*H/11,W*.42-10,3)}g.fillStyle='#0004';g.fillRect(X,y-6,2,H+12)}
    g.fillStyle='#f4f8fc';g.beginPath();g.ellipse(x+W/2,y+H+13,W/2+15,8,0,0,7);g.fill()};
   for(const x of[.12,.41,.70])win(x*w,h*.075,w*.135,h*.17,1);for(const x of[.12,.41,.70])win(x*w,h*.35,w*.135,h*.185,1);win(w*.10,h*.70,w*.15,h*.17,0);win(w*.74,h*.70,w*.15,h*.17,0);
   g.fillStyle='#2c1b10';g.fillRect(w*.425,h*.665,w*.15,h*.335);g.fillStyle='#6b4526';g.fillRect(w*.44,h*.69,w*.12,h*.31);for(let k=0;k<5;k++){g.fillStyle='#0004';g.fillRect(w*(.44+k*.024),h*.69,3,h*.31)}g.fillStyle='#8fb3cf';g.fillRect(w*.465,h*.72,w*.07,h*.09)});
  const styles=[['#dcd3c4','#8d5d3f','#2f5f86','#e9e4da'],['#e2dacb','#74503a','#3f6b43','#ebe6dc'],['#d59c8e','#8a4436','#2c6c98','#ebe6dc'],['#cbc7bd','#5b4130','#93402f','#e4ddd0'],['#dfd2ad','#a07a50','#55402e','#ece7dc']];
  // detail geometry is cut into track sections, so whatever is off-screen (or outside the shadow area) is skipped
  const SECT=16;let sect=0;const at=i=>{sect=Math.min(SECT-1,((i%N+N)%N)/N*SECT|0)};const split=()=>{const a=Array.from({length:SECT},mk),o={mesh:(m,n,c)=>a.forEach(b=>{const q=b.mesh(m,n,c);if(q)q.frustumCulled=true})};for(const k of['quad','tri','box','slab'])o[k]=(...q)=>a[sect][k](...q);return o};
  const FB=styles.map(mk),wood=mk(),beam=split(),snow=split(),stone=split();
  const M4=(o,n,x)=>new T.Matrix4().makeBasis(x,v(0,1,0),n).setPosition(o);
  const chalet=(m,k,w,d,h,along,big,back)=>{const f=FB[k],X=w/2,Z=d/2;
   f.quad(m,[-X,-1,Z],[X,-1,Z],[X,h,Z],[-X,h,Z],[0,-1/h*.9,Math.max(1,Math.round(w/12)),1]);f.quad(m,[X,-1,-Z],[-X,-1,-Z],[-X,h,-Z],[X,h,-Z],[0,-1/h*.9,1,1]);f.quad(m,[X,-1,Z],[X,-1,-Z],[X,h,-Z],[X,h,Z],[0,-1/h*.9,1,1]);f.quad(m,[-X,-1,-Z],[-X,-1,Z],[-X,h,Z],[-X,h,-Z],[0,-1/h*.9,1,1]);
   const q=along?m:m.clone().multiply(new T.Matrix4().makeRotationY(Math.PI/2)),A=along?X:Z,B=along?Z:X,rise=B*.62,ov=1.35,ye=h-ov*.62; // the ridge runs along local x
   for(const s of[-1,1])wood.tri(q,[s*A,h,-B],[s*A,h,B],[s*A,h+rise,0],.22);
   for(const s of[-1,1]){const a=[-A-1.2,ye,s*(B+ov)],b=[A+1.2,ye,s*(B+ov)],c=[A+1.2,h+rise,0],e=[-A-1.2,h+rise,0];beam.slab(q,a,b,c,e,.2);const dn=.2;snow.slab(q,[a[0]+.12,a[1]+dn+.02,a[2]*.985],[b[0]-.12,b[1]+dn+.02,b[2]*.985],[c[0]-.12,c[1]+dn+.02,0],[e[0]+.12,e[1]+dn+.02,0],.46);
    for(let i=0;i<=4;i++)beam.box(q,lerp(-A-.9,A+.9,i/4),h-.32,s*(B+.55),.2,.26,1.3);
    for(let i=0;i<(back?0:14);i++){const x=lerp(-A-1,A+1,rand()),L=range(.15,.6);snow.tri(q,[x-.05,ye+.05,s*(B+ov)],[x+.05,ye+.05,s*(B+ov)],[x,ye-L,s*(B+ov)])}}
   snow.box(q,0,h+rise+.42,0,2*A+2.2,.42,1.1);
   const by=h*.36,bz=Z+.85;beam.box(m,0,by,bz,w+.5,.18,1.7);for(const y of[.34,.62,.96])beam.box(m,0,by+y,Z+1.62,w+.5,y>.9?.13:.08,y>.9?.16:.06);const nb=Math.round(w/(back?2.4:.78));for(let i=0;i<=nb;i++)beam.box(m,lerp(-X-.2,X+.2,i/nb),by+.5,Z+1.62,.13,.95,.05);snow.box(m,0,by+1.06,Z+1.62,w+.45,.09,.2);
   for(let i=0;i<=3;i++){beam.box(m,lerp(-X,X,i/3),by-.5,Z+.7,.18,.18,1.5);beam.box(m,lerp(-X-.1,X+.1,i/3),by/2+.0,Z+1.55,.2,by,.2)}
   const cx=X*.45,cy=h+rise*.8;stone.box(m,cx,cy,-Z*.3,1.05,3.2,1.05,.5);snow.box(m,cx,cy+1.72,-Z*.3,1.25,.26,1.25);
   if(big){stone.box(m,-X+1.6,h*.72,Z+.3,3.2,h*1.75,3.2,.4);const t=h*1.6;for(const[a,b]of[[[-1,-1],[1,-1]],[[1,-1],[1,1]],[[1,1],[-1,1]],[[-1,1],[-1,-1]]])snow.tri(m,[-X+1.6+a[0]*2.1,t,Z+.3+a[1]*2.1],[-X+1.6+b[0]*2.1,t,Z+.3+b[1]*2.1],[-X+1.6,t+8.5,Z+.3])}};
  const town=i=>{const f=i/N;return f<.13||f>.29&&f<.41||f>.52&&f<.67||f>.83};const spots=[];
  for(let i=1;i<N;i+=4)for(const s of[-1,1])for(let row=0;row<2;row++){if(!town(i)||rand()<(row?.45:.1))continue;const w=range(11,16),d=range(9.5,12.5),h=range(6.6,9.2),off=HW+5.6+d/2+row*range(20,26)+range(0,2.6),o=P[i],r=RT[i],x=o.x+r.x*off*s,z=o.z+r.z*off*s,rad=Math.hypot(w,d)/2;
   if(near(x,z).d<HW+4.6+d/2||spots.some(q=>(q[0]-x)**2+(q[1]-z)**2<(q[2]+rad+.6)**2))continue;spots.push([x,z,rad]);const n=v(-r.x*s,0,-r.z*s).applyAxisAngle(v(0,1,0),row?range(-.5,.5):range(-.07,.07)),X=v(0,1,0).cross(n);at(i);chalet(M4(v(x,row?Math.min(o.y+.1,height(x,z)+1):o.y+.12,z),n,X),rand()*5|0,w,d,h,rand()<.5,!row&&spots.length%19==7,row>0)}
  FB.forEach((b,i)=>b.mesh(std({map:facade(...styles[i]),roughness:.82}),'Chalet walls'));
  wood.mesh(std({map:photo(2)||photo(3),color:0xb98f6c,roughness:.86}),'Timber gables');const beamM=std({map:photo(3),color:timberIm?0xa58a78:0x5a3a24,roughness:.8});snow.mesh(std({map:snowT,roughness:.95}),'Snow roofs');stone.mesh(std({map:rock,normalMap:rockN,color:0xc9c4bb}),'Stonework');
  // ---- street furniture
  const iron=split(),glow=mk(),face=(i,s,off,y=0)=>{const o=P[i%N],r=RT[i%N],n=v(-r.x*s,0,-r.z*s);return M4(v(o.x+r.x*off*s,o.y+y,o.z+r.z*off*s),n,v(0,1,0).cross(n))};
  for(let i=3;i<N;i+=8)for(const s of[-1,1]){if((i/8|0)%2==(s>0?0:1))continue;at(i);const m=face(i,s,HW+1.9);iron.box(m,0,2.7,0,.13,5.4,.13);iron.box(m,0,.5,0,.3,1,.3);iron.box(m,0,5.3,.55,.09,.09,1.2);iron.box(m,0,5.05,1.05,.42,.1,.42);iron.box(m,0,4.42,1.05,.34,.08,.34);glow.box(m,0,4.72,1.05,.27,.5,.27);}
  for(let i=0;i<N;i++)for(const s of[-1,1]){if(town(i)||Math.abs(K[i])>.0055)continue;at(i);const m=face(i,s,HW+2.5);beam.box(m,0,.75,0,.18,1.5,.18);beam.box(m,0,.95,0,DS+.1,.16,.09);beam.box(m,0,1.32,0,DS+.1,.16,.09)}
  // start arch
  {at(0);const m=face(0,1,0),o=P[0],r=RT[0],t=Tangent[0],q=M4(o.clone(),v(-t.x,0,-t.z).normalize(),v(0,1,0).cross(v(-t.x,0,-t.z).normalize()));for(const s of[-1,1]){beam.box(q,s*(HW+1.7),3.7,0,.7,7.4,.7);}beam.box(q,0,7.3,0,HW*2+5,.6,.8);
   const b=mk();b.quad(q,[-HW+1,5.3,.45],[HW-1,5.3,.45],[HW-1,7,.45],[-HW+1,7,.45]);b.mesh(std({roughness:.6,map:tex(1024,112,(g,w,h)=>{g.fillStyle='#14527c';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.fillRect(0,0,w,6);g.fillRect(0,h-6,w,6);g.font='800 76px "Saira Condensed","Arial Narrow",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('FROSTPEAK VILLAGE',w/2,h/2+5)},false)}),'Start banner');
   const l=mk();const up=v(0,.03,0);{const a=(x,z)=>{const c=o.clone().addScaledVector(r,x).addScaledVector(t,z).add(up);return[c.x,c.y,c.z]},I=new T.Matrix4;l.quad(I,a(-HW,-1),a(HW,-1),a(HW,1),a(-HW,1))}noR(l.mesh(std({map:tex(256,32,(g,w,h)=>{for(let x=0;x<16;x++)for(let y=0;y<2;y++){g.fillStyle=(x+y)%2?'#eef1f4':'#222629';g.fillRect(x*16,y*16,16,16)}},false)}),'Start line',false))}
  beam.mesh(beamM,'Timber');iron.mesh(std({color:0x23282c,metalness:.6,roughness:.5}),'Lamp posts');glow.mesh(new T.MeshBasicMaterial({color:0xffe2a8}),'Lanterns',false);
  // ---- Photo-textured fir branches: genuine needle silhouettes, no conical skirts.
  const foliage=photo(4),bark=photo(5);
  const fallback=tex(128,128,(g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='#4b654b';g.lineWidth=3;g.beginPath();g.moveTo(w/2,h);g.lineTo(w/2,8);g.stroke();for(let i=0;i<38;i++){const y=10+i*2.9,L=(1-y/h)*27+5;g.strokeStyle=i%5===0?'#c2d2dc':'#4f7457';g.beginPath();g.moveTo(w/2,y+7);g.lineTo(w/2-L,y-5);g.moveTo(w/2,y+7);g.lineTo(w/2+L,y-5);g.stroke()}},false);
  const needles=foliage||fallback;needles.wrapS=needles.wrapT=T.ClampToEdgeWrapping;needles.anisotropy=4;
  const branchG=(seed0,whorls,branches,planes)=>{
   const p=[],u=[],n=[],ix=[],cols=[];let seed=seed0;const rnd=()=>((seed=seed*16807%2147483647)/2147483647),r=(a,b)=>a+(b-a)*rnd();
   const up=v(0,1,0);
   function card(start,end,side,width,atlas,tone){
    const A=start.clone().addScaledVector(side,-width*.33),B=start.clone().addScaledVector(side,width*.33),C=end.clone().addScaledVector(side,width*.62),D=end.clone().addScaledVector(side,-width*.62);
    // Texture's spruce tip points towards the far end of the branch. Quad
    // normals are biased upward to approximate the diffuse needles, not flat planes.
    const N=side.clone().cross(end.clone().sub(start)).normalize();if(N.y<0)N.negate();N.lerp(up,.36).normalize();
    const k=p.length/3;for(const q of[A,B,C,D]){p.push(q.x,q.y,q.z);n.push(N.x,N.y,N.z);cols.push(tone,tone,Math.min(1,tone*1.025))}
    const U=foliage?(atlas%2)*.5:0,V=foliage?(1-(atlas>>1))*.5:0,sz=foliage?.5:1,eps=foliage?.002:0;
    u.push(U+eps,V+eps,U+sz-eps,V+eps,U+sz-eps,V+sz-eps,U+eps,V+sz-eps);ix.push(k,k+1,k+2,k,k+2,k+3);
   }
   for(let j=0;j<whorls;j++){
    const f=j/(whorls-1),base=1.55+f*8.2,rad=(2.64*Math.pow(1-f,.84)+.21)*r(.80,1.14),count=Math.max(3,Math.round(branches*(1-f*.35))),phase=r(0,6.28)+j*2.4;
    for(let k=0;k<count;k++){
     const a=phase+k/count*6.283+r(-.17,.17),dir=v(Math.cos(a),0,Math.sin(a)),side=v(-dir.z,0,dir.x),len=rad*r(.73,1.16),y=base+r(-.38,.40);
     const start=v(dir.x*.10,y,dir.z*.10),end=v(dir.x*len,y+r(-.38,.06)+f*.5,dir.z*len),axis=end.clone().sub(start).normalize(),tone=r(.73,.99);
     for(let h=0;h<planes;h++){
      const angle=planes===1?r(-.65,.65):(h===0?r(-.45,.45):h===1?1.10:-1.04);
      const cross=side.clone().applyAxisAngle(axis,angle);
      card(start,end,cross,len*r(.85,1.15),Math.floor(rnd()*4),tone);
     }
     if(planes>=3&&f<.84){
      const mid=start.clone().lerp(end,.44),tip=end.clone().addScaledVector(side,len*r(-.28,.28)).addScaledVector(up,len*.20);
      card(mid,tip,side.clone().applyAxisAngle(axis,.75),len*.70,Math.floor(rnd()*4),tone*.95);
     }
    }
   }
   for(let j=0;j<3;j++){const a=j*Math.PI/3;card(v(0,8.75,0),v(0,10.65,0),v(Math.cos(a),0,Math.sin(a)),.95,Math.floor(rnd()*4),.85)}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(ix);g.computeBoundingSphere();return g;
  };
  const pine=[branchG(2143,13,11,3),branchG(2143,10,9,2),branchG(2143,8,7,2)],trunk=new T.CylinderGeometry(.085,.24,9.3,8);trunk.translate(0,4.65,0);
  const pineM=std({map:needles,alphaTest:.35,roughness:.98,envMapIntensity:.22,vertexColors:true,color:0xe2e6e6}),trunkM=std({map:bark,color:0xb8a490,roughness:.97,envMapIntensity:.15}),pineD=new T.MeshDepthMaterial({map:needles,alphaTest:.35,side:DB,depthPacking:T.RGBADepthPacking});
  const bins=new Map,obj=new T.Object3D,tree=(x,z,y,s)=>{const k=Math.floor(x/95)+':'+Math.floor(z/95);if(!bins.has(k))bins.set(k,{l:[],x:0,z:0});const b=bins.get(k);obj.position.set(x,y-.15,z);obj.rotation.set(0,rand()*6.28,0);obj.scale.set(s*range(.85,1.15),s*range(.95,1.3),s*range(.85,1.15));obj.updateMatrix();b.l.push(obj.matrix.clone());b.x+=x;b.z+=z};
  const free=(x,z,r)=>!spots.some(q=>(q[0]-x)**2+(q[1]-z)**2<(q[2]+r)**2);let count=0;
  for(let i=0;i<N;i+=2)for(const s of[-1,1])for(let j=0;j<3;j++){if(rand()<(town(i)?.86:.46))continue;const o=P[i],r=RT[i],off=(HW+range(5.4,9)+j*range(6,9))*s,x=o.x+r.x*off+range(-2,2),z=o.z+r.z*off+range(-2,2),q=near(x,z);if(q.d<HW+4.6||!free(x,z,2.6))continue;tree(x,z,q.d<HW+15?q.y+.1:height(x,z,q),range(.58,1.34));count++}
  for(let i=0;i<1250;i++){const a=rand()*6.283,rr=range(120,760),x=CX+Math.cos(a)*rr,z=CZ+Math.sin(a)*rr,q=near(x,z);if(q.d<48||!free(x,z,3)||fbm(x*.012+8,z*.012,3)<.36)continue;const y=height(x,z,q);if(y>210)continue;tree(x,z,y,range(.72,1.46));count++}
  const chunks=[];for(const b of bins.values()){const n=b.l.length,g=new T.Group,ms=[[pine[0],pineM],[trunk,trunkM]].map(([ge,ma])=>{const m=new T.InstancedMesh(ge,ma,n);b.l.forEach((q,i)=>m.setMatrixAt(i,q));m.frustumCulled=false;m.receiveShadow=true;if(ma===pineM)m.customDepthMaterial=pineD;noR(m);g.add(m);return m});root.add(g);chunks.push({g,leaf:ms[0],trunk:ms[1],x:b.x/n,z:b.z/n,n})}
  // ---- cable car across the valley
  const cars=[];{const i=Math.round(N*.075),o=P[i],r=RT[i],a=o.clone().addScaledVector(r,-210).add(v(0,34,0)),b=o.clone().addScaledVector(r,230).add(v(0,58,0));const pts=[];for(let k=0;k<=24;k++){const q=a.clone().lerp(b,k/24);q.y-=Math.sin(k/24*Math.PI)*11;pts.push(q)}const cv=new T.CatmullRomCurve3(pts);for(const d of[-1.6,1.6]){const g=new T.TubeGeometry(cv,40,.05,4);g.translate(Tangent[i].x*d,0,Tangent[i].z*d);add(g,std({color:0x20262b}),'Cable')}
   const cab=mk(),I=new T.Matrix4;cab.box(I,0,-3.6,0,2.4,2.1,3);const win=mk();win.box(I,0,-3.25,0,2.46,.95,3.06);const arm=mk();arm.box(I,0,-1.3,0,.12,2.6,.12);arm.box(I,0,-4.7,0,2.2,.1,2.8);const cg=(q,m)=>{const o=q.mesh(m,'Cabin');root.remove(o);return o};const A=cg(cab,std({color:0xc42a24,roughness:.35,metalness:.3})),B=cg(win,std({color:0x26343f,roughness:.08,metalness:.8})),C=cg(arm,std({color:0x2a3035}));
   for(let k=0;k<6;k++){const g=new T.Group;for(const m of[A,B,C])g.add(m.clone());root.add(g);cars.push({g,cv,f:k/6,d:k%2?1.6:-1.6,t:Tangent[i],yaw:Math.atan2(r.x,r.z)})}}
  // ---- falling snow
  let flakes=null,heavy=1;const fU={t:{value:0},c:{value:v(0,0,0)},w:{value:v(0,0,0)}};{const n=2600,p=[],k=[];for(let i=0;i<n;i++){p.push(rand()*50,rand()*24,rand()*50);k.push(rand())}const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('k',new T.Float32BufferAttribute(k,1));const m=new T.Points(g,new T.ShaderMaterial({uniforms:fU,transparent:true,depthWrite:false,vertexShader:'attribute float k;uniform float t;uniform vec3 c;varying float a;void main(){vec3 b=vec3(50.,24.,50.),p=position;p.y-=t*(1.6+k*1.4);p.x+=sin(t*.7+k*30.)*1.2;p=mod(p-c,b)+c-b*.5;vec4 q=viewMatrix*vec4(p,1.);a=smoothstep(26.,8.,-q.z)*smoothstep(1.5,4.,-q.z);gl_Position=projectionMatrix*q;gl_PointSize=clamp((26.+30.*k)/-q.z,1.,7.);}',fragmentShader:'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.),a*smoothstep(.5,.15,d)*.8);}'}));m.frustumCulled=false;g.setDrawRange(0,900);root.add(noR(m));flakes=g}
  const fw=v(0,0,0);let shown=0,close=0;
  return{root,road,storm(on){flakes.setDrawRange(0,on?2600:900);heavy=on?2.1:1},treeCount:count,chalets:spots.length,update(cam,level=0,quality=2,time=performance.now()/1000){
   fU.t.value=time*heavy%1000;fU.c.value.copy(cam.position);cam.getWorldDirection(fw);shown=close=0;const far=Math.max(190,[330,460,620,300,700][quality]-level*66),mid=Math.max(25,[45,64,90,40,112][quality]-level*14);
   for(const c of chunks){const x=c.x-cam.position.x,z=c.z-cam.position.z,d=Math.hypot(x,z);c.g.visible=d<far&&(d<150||x*fw.x+z*fw.z>-.35*d);if(!c.g.visible)continue;shown+=c.n;const nr=d<mid;c.leaf.geometry=nr?pine[0]:d<mid+125?pine[1]:pine[2];c.trunk.visible=d<mid+125;if(nr)close+=c.n;c.leaf.castShadow=d<(quality===0||quality===3?68:102)&&level<3;c.trunk.castShadow=c.leaf.castShadow}
   for(const q of cars){const f=(q.f+time*.012*(q.d>0?1:-1)+100)%1,p=q.cv.getPointAt(f);q.g.position.copy(p).addScaledVector(q.t,q.d);q.g.rotation.y=q.yaw}},
   get stats(){return{trees:count,visibleTrees:shown,detailedTrees:close,chalets:spots.length,batches:chunks.length}}};
 }
 window.AGAlpine={build};
})();
