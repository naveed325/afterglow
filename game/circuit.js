/* Pinecrest GP: original, low-draw-call woodland/circuit scenery. No game
 * screenshots or proprietary game assets. The existing race spline stays intact. */
(function(){
 'use strict';
 const T=window.THREE,db=T.DoubleSide;
 const v=(x,y,z)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
 function build({scene,P,RT,Tangent,K,HW,DS,canvas,noR,asphalt}){
  const root=new T.Group();root.name='Pinecrest GP woodland circuit';scene.add(root);
  const N=P.length,L=N*DS;let seed=393718;
  const rand=()=>((seed=(seed*16807)%2147483647)/2147483647),range=(a,b)=>lerp(a,b,rand());
  const texture=(w,h,fn)=>{const t=new T.CanvasTexture(canvas(w,h,fn));t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t};
  const material=(options)=>new T.MeshStandardMaterial({roughness:.92,side:db,...options});
  const addMesh=(g,m,name,reflect=true)=>{const mesh=new T.Mesh(g,m);mesh.name=name;mesh.receiveShadow=true;if(!reflect)noR(mesh);root.add(mesh);return mesh};
  // Layered ground textures: deterministic chromatic noise, grass blades,
  // fine stones and aggregate. World-scale UVs avoid stretched track edges.
  const gravel=texture(512,512,(g,w,h)=>{
   g.fillStyle='#958a74';g.fillRect(0,0,w,h);
   for(let i=0;i<46000;i++){
    const x=rand()*w,y=rand()*h,a=range(.45,2.3),c=range(70,169)|0;
    g.fillStyle='rgb('+c+','+(c*.94|0)+','+(c*.83|0)+')';g.fillRect(x,y,a,a*.8);
    if(i%9===0){g.fillStyle='#d9cfad80';g.fillRect(x,y-1,a,.65)}
   }
  });
  const grass=texture(512,512,(g,w,h)=>{
   g.fillStyle='#576b39';g.fillRect(0,0,w,h);
   for(let i=0;i<85;i++){const x=rand()*w,y=rand()*h,r=range(10,75);for(const a of [-w,0,w])for(const b of [-h,0,h]){
    const p=g.createRadialGradient(x+a,y+b,1,x+a,y+b,r);p.addColorStop(0,rand()>.55?'#96866455':'#243c234c');p.addColorStop(1,'#53633300');g.fillStyle=p;g.fillRect(x+a-r,y+b-r,r*2,r*2);
   }}
   for(let i=0;i<39000;i++){
    const x=rand()*w,y=rand()*h,c=range(52,128)|0;g.strokeStyle='rgba('+c+','+(c*1.12|0)+','+(c*.58|0)+',.8)';
    g.lineWidth=range(.55,1.4);g.beginPath();g.moveTo(x,y);g.lineTo(x+range(-2,2),y+range(-4,-1));g.stroke();
   }
  });
  const road=texture(1024,1024,(g,w,h)=>{
   g.fillStyle='#626463';g.fillRect(0,0,w,h);
   for(let i=0;i<62000;i++){const q=range(62,145)|0;g.fillStyle='rgba('+q+','+q+','+(q+2)+',.45)';g.fillRect(rand()*w,rand()*h,range(.7,2.1),range(.6,2.3))}
   for(let n=0;n<20;n++){const x=range(w*.12,w*.88),r=range(18,70);const p=g.createLinearGradient(x-r,0,x+r,0);p.addColorStop(0,'#161b2000');p.addColorStop(.5,'#20242522');p.addColorStop(1,'#161b2000');g.fillStyle=p;g.fillRect(x-r,0,r*2,h)}
   // Thermoplastic white edge lines, weathered and not neon.
   g.fillStyle='#cfcec3';g.fillRect(13,0,7,h);g.fillRect(w-20,0,7,h);
   for(let i=0;i<750;i++){g.fillStyle='#52565345';g.fillRect(rand()<.5?13:w-20,rand()*h,range(1,6),range(1,3))}
  });
  const near=(x,z)=>{
   let best=Infinity,idx=0;
   for(let i=0;i<N;i+=2){const p=P[i],d=(x-p.x)**2+(z-p.z)**2;if(d<best){best=d;idx=i}}
   return {d:Math.sqrt(best),y:P[idx].y};
  };
  const height=(x,z,q=near(x,z))=>{
   const natural=2+8*Math.sin(x*.012+z*.005)+7*Math.cos(z*.014-x*.002)+5*Math.sin((x+z)*.025)+18*Math.max(0,Math.sin(x*.004-z*.003));
   const a=clamp((q.d-HW-24)/115,0,1),t=a*a*(3-2*a);
   return lerp(q.y-.45-Math.max(0,q.d-HW)*.023,natural,t);
  };
  // Heightfield under the road, keeping the exact race surface unobstructed.
  const terrainSize=1570,div=158,geo=new T.PlaneGeometry(terrainSize,terrainSize,div,div);geo.rotateX(-Math.PI/2);geo.translate(270,0,85);
  const color=[],pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),q=near(x,z);pos.setY(i,height(x,z,q));uv.setXY(i,x/7,z/7);
   const noise=.94+.10*Math.sin(x*.034)*Math.cos(z*.023)+range(-.055,.055);const tint=clamp(noise,.78,1.13);
   color.push(tint,tint*.99,tint*.93);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));geo.computeVertexNormals();
  addMesh(geo,material({map:grass,vertexColors:true,color:0x839076}), 'Contoured grassland terrain',false);
  // Track-conforming ribbons preserve the racing geometry and cabinet-free kerbs.
  const surface=(records,mat,name)=>{
   const p=[],u=[],c=[],ix=[];
   for(const rec of records){
    const {start,end,side,profile,col,repeat}=rec,M=profile.length;
    const base=p.length/3;
    for(let i=start;i<=end;i++){
     const j=(i+N)%N,o=P[j],r=RT[j];
     for(let k=0;k<M;k++){
      const [off,y]=profile[k],x=o.x+r.x*off*side,z=o.z+r.z*off*side;p.push(x,o.y+y,z);
      u.push(off/repeat,i*DS/repeat);c.push(...col(i,k));
      if(i>start&&k>0){const a=base+(i-start)*M+k;ix.push(a-M-1,a-M,a-1,a-M,a,a-1)}
     }
    }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();return addMesh(g,mat,name);
  };
  const white=()=>[1,1,1],records=(profile,repeat,col=white)=>[-1,1].map(side=>({start:0,end:N,side,profile,repeat,col}));
  surface(records([[HW-.02,-.012],[HW+1.12,-.025],[HW+5.4,-.10]],3),material({map:gravel,color:0xbeb4a3,vertexColors:true}), 'Gravel safety shoulder');
  surface(records([[HW+5.35,-.10],[HW+18,-.38],[HW+28,-.95]],7),material({map:grass,color:0x8e9b7a,vertexColors:true}),'Trackside grass apron');
  // Alternating bevelled kerbs, independent geometry blocks for crisp breaks.
  const kerbs=[];
  for(const side of [-1,1])for(let i=0;i<N;i+=1){
   const c=i%2===0?[.58,.13,.09]:[.80,.78,.71];
   kerbs.push({start:i,end:Math.min(i+1,N),side,profile:[[HW-.36,.023],[HW-.12,.075],[HW+.60,.083],[HW+.89,-.015]],repeat:1.6,col:(_,k)=>c.map(v=>v*(k===2?.85:1))});
  }
  surface(kerbs,material({vertexColors:true,roughness:.92}), 'Bevelled red and ivory racing kerbs');
  // Rubber brought off the racing line in the bends, no copied track markings.
  const rubber=texture(64,128,(g,w,h)=>{const grad=g.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#22252a00');grad.addColorStop(.25,'#1c202750');grad.addColorStop(.48,'#14191cad');grad.addColorStop(.8,'#20222838');grad.addColorStop(1,'#22252a00');g.fillStyle=grad;g.fillRect(0,0,w,h);
   for(let i=0;i<1000;i++){g.fillStyle='#34363844';g.fillRect(rand()*w,rand()*h,range(.5,2),range(1,4))}
  });
  {const p=[],u=[],ix=[];for(let i=0;i<N;i++){
   if(Math.abs(K[i])<.0048||i%13>9)continue;
   const s=K[i]>0?1:-1;
   for(const off of [-.9,.9]){
    const a=p.length/3;for(const [j,b] of [[i,-.17],[i,.17],[i+1,-.15],[i+1,.15]]){const x=s*clamp(Math.abs(K[j%N])*210,0,4.8)+off+b,q=P[j%N],r=RT[j%N];p.push(q.x+r.x*x,q.y+.025,q.z+r.z*x);u.push(b<0?0:1,j-i)}
    ix.push(a,a+1,a+2,a+1,a+3,a+2);
   }
  }const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);const m=addMesh(g,new T.MeshBasicMaterial({map:rubber,transparent:true,opacity:.31,depthWrite:false,side:db}),'Bend rubber deposits',false);m.renderOrder=1;}
  const steel=material({color:0x92999b,metalness:.72,roughness:.42}),dark=material({color:0x343c40,metalness:.35}),concrete=material({color:0xada9a1,map:asphalt?.concrete||null}),paint=material({color:0xede8d8}),roof=material({color:0x444f53,metalness:.45,roughness:.45}),seatMat=material({color:0x294a6b});
  const batches=new Map(),cube=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(.5,.5,1,8),obj=new T.Object3D;
  const instance=(g,m,i,x,y,z,sx,sy,sz,ry=0,rz=0)=>{
   const j=(i+N)%N,p=P[j],r=RT[j],t=Tangent[j];obj.position.copy(p).addScaledVector(r,x).addScaledVector(t,z);obj.position.y+=y;obj.rotation.set(0,Math.atan2(t.x,t.z)+ry,rz);obj.scale.set(sx,sy,sz);obj.updateMatrix();
   const id=g.uuid+m.uuid;if(!batches.has(id))batches.set(id,{g,m,list:[]});batches.get(id).list.push(obj.matrix.clone());
  };
  // Continuous low armco protects the stage; posts, wire safety fence, and
  // higher concrete impact walls at distinctive corners.
  surface(records([[HW+1.05,.34],[HW+.98,.48],[HW+1.08,.63],[HW+.97,.74],[HW+1.1,.91]],4),steel,'Profiled Armco safety rails');
  const fence=texture(128,128,(g,w,h)=>{g.strokeStyle='#a3aeafaa';g.lineWidth=2;for(let i=-4;i<8;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32+128,128);g.stroke();g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32-128,128);g.stroke()}});
  surface(records([[HW+1.9,.9],[HW+2.12,2.75]],2.5),new T.MeshStandardMaterial({map:fence,alphaTest:.35,side:db,roughness:.8,metalness:.35,color:0x7c8889}),'Catch fencing');
  for(let i=0;i<N;i+=2)for(const s of [-1,1]){
   instance(cube,steel,i,s*(HW+1.2),.49,0,.10,.98,.12);
   instance(cube,dark,i,s*(HW+2.09),1.48,0,.085,2.96,.085);
  }
  // Original pit buildings and grandstands on the start straight, forming a
  // recognizable, art-directed sports venue with realistic stepped geometry.
  for(let i=5;i<27;i+=3){
   const s=1,x=HW+10.6;
   instance(cube,concrete,i,x,1.9,0,11,3.8,DS*3.1);
   instance(cube,roof,i,x,4.05,0,12,.38,DS*3.12);
   instance(cube,dark,i,x-5.58,1.29,0,.12,2.55,DS*2.7);
   for(let z=-4.4;z<=4.4;z+=2.2){instance(cube,steel,i,x-5.8,1.4,z,.14,2.8,.17)}
   // Upper pit hospitality glazing and shade lip.
   instance(cube,concrete,i,x+1.5,5.0,0,7,1.85,DS*3);
   instance(cube,materialWindow,i,x-2.05,5.1,0,.1,1.36,DS*2.92);
  }
  for(let i=7;i<29;i+=3){
   const x=-HW-7.8;
   for(let a=0;a<6;a++){instance(cube,concrete,i,x-a*1.02,.30+a*.48,0,1.04,.60+a*.95,DS*3.03);instance(cube,seatMat,i,x-a*1.02,.67+a*.97,0,.56,.18,DS*2.92)}
   instance(cube,steel,i,x-5.7,4,0,.2,8,.2);instance(cube,roof,i,x-2.8,7.5,0,8.2,.35,DS*3.1,0,.08);
  }
  // Track marker boards and a unique start gantry.
  const boardMap=texture(1024,128,(g,w,h)=>{g.fillStyle='#1d3038';g.fillRect(0,0,w,h);g.fillStyle='#71c8a4';g.fillRect(0,0,16,h);g.fillStyle='#eef2ea';g.font='800 68px "Saira Condensed",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('PINECREST  •  GRAND PRIX',w/2,h/2,w-40)});
  const banner=new T.MeshBasicMaterial({map:boardMap,side:db});const sign=new T.Mesh(new T.PlaneGeometry(19,2.3),banner);sign.position.copy(P[0]).y+=7;sign.rotation.y=Math.atan2(Tangent[0].x,Tangent[0].z);root.add(sign);
  for(const s of [-1,1])instance(cube,steel,0,s*(HW+2.2),3.75,0,.55,7.5,.55);
  instance(cube,roof,0,0,8.35,0,HW*2+5,.42,.66);
  for(let i=32;i<N;i+=19){const s=K[i]>0?-1:1;instance(cube,paint,i,s*(HW+2.4),1.15,0,.14,2.3,.22);}
  // Grid slots and start stripe.
  const startGrid=texture(256,128,(g,w,h)=>{for(let y=0;y<2;y++)for(let x=0;x<16;x++){g.fillStyle=(x+y)%2?'#e3e4d9':'#33383a';g.fillRect(x*w/16,y*h/2,w/16,h/2)}});
  const line=new T.Mesh(new T.PlaneGeometry(HW*2,2.3),new T.MeshBasicMaterial({map:startGrid,side:db}));line.rotation.set(-Math.PI/2,0,Math.atan2(Tangent[0].x,Tangent[0].z));line.position.copy(P[0]).y+=.035;root.add(noR(line));
  // Real 3D trunks plus alpha-cut, layered leaf card clusters with varied
  // silhouette and baked canopy shadow. All foliage textures are original.
  const leaf=texture(512,512,(g,w,h)=>{
   const cx=w/2,cy=h/2;
   const lobes=Array.from({length:19},()=>{const a=range(0,Math.PI*2),r=range(0,w*.30);return [cx+Math.cos(a)*r,cy+Math.sin(a)*r,range(34,78)]});
   // A layered canopy with irregular silhouette, small leaves and interior shading.
   for(let i=0;i<5500;i++){
    const [x0,y0,r]=lobes[i%lobes.length],a=range(0,Math.PI*2),d=Math.sqrt(rand())*r,x=x0+Math.cos(a)*d,y=y0+Math.sin(a)*d;
    const light=clamp(.38+(1-y/h)*.47+range(-.22,.22),.15,.94),l=range(2.1,6.8);
    g.save();g.translate(x,y);g.rotate(range(-Math.PI,Math.PI));g.fillStyle='rgb('+(40+light*83|0)+','+(61+light*103|0)+','+(24+light*50|0)+')';
    g.beginPath();g.moveTo(-l,0);g.quadraticCurveTo(0,-l*.7,l,0);g.quadraticCurveTo(0,l*.65,-l,0);g.fill();g.restore();
   }
  });
  const bark=texture(128,256,(g,w,h)=>{g.fillStyle='#776d58';g.fillRect(0,0,w,h);for(let i=0;i<2500;i++){const x=rand()*w,y=rand()*h,n=range(40,135)|0;g.fillStyle='rgba('+n+','+(n*.89|0)+','+(n*.72|0)+',.42)';g.fillRect(x,y,range(.7,3.8),range(2,22))}});
  const leafMat=material({map:leaf,alphaTest:.48,roughness:1,color:0x929f83}),barkMat=material({map:bark,color:0x998b75,roughness:.97}),leafDepth=new T.MeshDepthMaterial({map:leaf,alphaTest:.48,side:db,depthPacking:T.RGBADepthPacking});
  const cloud=(type,low=false)=>{
   const p=[],uv=[],norm=[],ix=[];
   for(let j=0;j<(low?12:28);j++){
    // Broader, interlocking crowns; narrower taper for the second tree form.
    const a=j*2.39996,y=range(4.1,8.25),width=Math.sqrt(Math.max(.12,1-Math.pow((y-6.1)/2.7,2))),r=range(.25,2.05)*width*(type===1?.72:1),center=v(Math.sin(a)*r,y,Math.cos(a)*r);
    const size=range(2.8,4.2)*(type===1?.86:1)*(low?1.40:1);
    for(const b of [a,a+1.57]){
     const u=v(Math.cos(b),.12,Math.sin(b)),v0=v(-Math.sin(b)*.15,.99,Math.cos(b)*.15),n=new T.Vector3().crossVectors(u,v0).normalize(),base=p.length/3;
     for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const pt=center.clone().addScaledVector(u,x*size*.5).addScaledVector(v0,z*size*.5);p.push(pt.x,pt.y,pt.z);uv.push((x+1)*.5,(z+1)*.5);norm.push(n.x,n.y,n.z)}
     ix.push(base,base+1,base+2,base,base+2,base+3);
    }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setIndex(ix);return g;
  };
  const trunk=new T.CylinderGeometry(.10,.29,6.7,8,3);trunk.translate(0,3.35,0);
  const trees=[cloud(0),cloud(1)],farTrees=[cloud(0,true),cloud(1,true)],bins=new Map();
  const tree=(x,z,size,type)=>{const key=Math.floor(x/150)+':'+Math.floor(z/150)+':'+type;if(!bins.has(key))bins.set(key,{type,list:[],cx:0,cz:0});const b=bins.get(key);obj.position.set(x,height(x,z)+.07,z);obj.rotation.set(0,range(0,6.28),range(-.025,.025));obj.scale.set(size,size*range(.92,1.13),size);obj.updateMatrix();b.list.push(obj.matrix.clone());b.cx+=x;b.cz+=z};
  // Dense woodland beyond safety shoulders; keep sightlines and pit complex clear.
  for(let i=0;i<N;i+=5)for(const s of [-1,1])for(let j=0;j<3;j++){
   if(i<33&&j===0||i>N-12&&j===0)continue;
   const p=P[i],r=RT[i],t=Tangent[i],off=s*range(HW+13+j*12,HW+22+j*12),along=range(-5,5),x=p.x+r.x*off+t.x*along,z=p.z+r.z*off+t.z*along;
   if(near(x,z).d<HW+10||rand()<.13)continue;tree(x,z,range(.72,1.55),rand()<.30?1:0);
  }
  for(let i=0;i<260;i++){const x=range(-320,810),z=range(-575,720),q=near(x,z);if(q.d>58&&q.d<250)tree(x,z,range(1.1,2.05),rand()<.4?1:0)}
  const chunks=[];let treeCount=0;
  for(const b of bins.values()){
   const group=new T.Group(),n=b.list.length;treeCount+=n;
   for(const [g,m] of [[trunk,barkMat],[trees[b.type],leafMat]]){
    const mesh=new T.InstancedMesh(g,m,n);b.list.forEach((mat,i)=>mesh.setMatrixAt(i,mat));mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
    if(m===leafMat)mesh.customDepthMaterial=leafDepth;
    noR(mesh);group.add(mesh);
   }
   root.add(group);chunks.push({group,foliage:group.children[1],type:b.type,x:b.cx/n,z:b.cz/n,n});
  }
  for(const {g,m,list} of batches.values()){
   const mesh=new T.InstancedMesh(g,m,list.length);list.forEach((mat,i)=>mesh.setMatrixAt(i,mat));mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;mesh.receiveShadow=true;root.add(mesh);
  }
  // Distance update uses a conservative radius; trees behind the player still
  // cast shadows nearby. Large terrain stays one mesh.
  let visibleTrees=0,detailedTrees=0;
  const forward=new T.Vector3();
  return {root,road,treeCount,update(camera,level,quality=2){
   visibleTrees=detailedTrees=0;
   const d=(quality===0?350:quality===1?410:480)-level*44,detail=(quality===0?110:quality===1?158:200)-level*12;
   camera.getWorldDirection(forward);
   for(const c of chunks){
    const x=c.x-camera.position.x,z=c.z-camera.position.z,dist=Math.hypot(x,z);
    // Keep a generous behind-camera margin for nearby shadows and chunk edges.
    c.group.visible=dist<d&&(dist<170||x*forward.x+z*forward.z>-.43*dist);
    if(!c.group.visible)continue;
    visibleTrees+=c.n;const close=dist<detail;
    c.foliage.geometry=close?trees[c.type]:farTrees[c.type];if(close)detailedTrees+=c.n;
    for(const m of c.group.children)m.castShadow=dist<155;
   }
  },get stats(){return {trees:treeCount,visibleTrees,detailedTrees,terrainVertices:pos.count,batches:chunks.length}}};
 }
 // Material instances are shared per circuit. Creation deferred to build.
 const materialWindow=new T.MeshPhysicalMaterial({color:0x527481,metalness:.48,roughness:.23,clearcoat:.5,envMapIntensity:.65});
 window.AGCircuit={build:args=>build(args)};
})();
