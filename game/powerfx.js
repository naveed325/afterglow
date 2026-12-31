/* Original racing power-up visuals. Shared geometry and materials, bounded
 * transient effects, no additional real-time lights or reflection passes. */
(function(){
 'use strict';
 const T=window.THREE;
 const add=T.AdditiveBlending,db=T.DoubleSide;
 const mesh=(geometry,material)=>new T.Mesh(geometry,material);
 const basic=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,blending:opacity<1?add:T.NormalBlending,depthWrite:opacity===1,side:db});
 const sprite=(color,blob)=>new T.SpriteMaterial({map:blob,color,transparent:true,blending:add,depthWrite:false});
 const flat=new T.RingGeometry(.72,1.02,48);flat.rotateX(-Math.PI/2);
 const haloRing=new T.TorusGeometry(1,.07,8,48);
 const waveWall=new T.CylinderGeometry(1,1,.12,64,1,true);
 const hex=new T.TorusGeometry(.85,.095,6,6);
 const core=new T.IcosahedronGeometry(.32,1);
 const mineBase=new T.CylinderGeometry(.49,.7,.25,12);
 const mineTop=new T.CylinderGeometry(.41,.52,.16,12);
 const mineRing=new T.TorusGeometry(.56,.048,6,24);mineRing.rotateX(-Math.PI/2);
 const streakGeo=new T.ConeGeometry(.24,6.8,12,1,true);streakGeo.rotateX(-Math.PI/2);streakGeo.translate(0,0,-3.33);
 const boltSpiral=(()=>{const p=[];for(let i=0;i<64;i++){const t=i/63,a=t*6.28*3.2,r=.08+.38*(1-t);p.push(Math.cos(a)*r,Math.sin(a)*r,-t*5.8)}const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));return g})();
 const projectileGlow=new T.SphereGeometry(.43,12,8);
 // Jagged 3D lightning ribbons retain their thickness in motion, unlike GL lines.
 const arcGeo=(()=>{const pos=[],u=[],ix=[];for(let k=0;k<3;k++){const base=pos.length/3;for(let i=0;i<24;i++){const t=i/23,a=k*2.094+t*17.+Math.sin(i*12.981+k)*.68,r=(.12+.30*Math.sin(Math.PI*t))*(.8+.2*Math.sin(i*7.3));const x=Math.cos(a)*r,y=Math.sin(a)*r,z=-t*4.8,w=.019*(1.-t*.75);
  pos.push(x-w,y,z,x+w,y,z);u.push(0,t,1,t);if(i<23){const q=base+i*2;ix.push(q,q+1,q+2,q+1,q+3,q+2)} }}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);return g})();
 const electric=new T.ShaderMaterial({side:db,transparent:true,depthWrite:false,blending:add,uniforms:{clock:{value:0}},
 vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 p;uniform float clock;void main(){float flicker=.6+.4*sin(p.y*68.-clock*37.);gl_FragColor=vec4(mix(vec3(3.,.11,.5),vec3(3.,2.0,2.5),pow(1.-p.y,3.)),(1.-p.y)*flicker);}'});
 // Shared ballistic shard points, expanded only for the small fixed burst pool.
 const shardGeo=(()=>{const p=[],v=[],k=[];for(let i=0;i<36;i++){const a=i*2.399963,r=.6+.4*Math.sin(i*21.39),y=.12+.55*Math.abs(Math.sin(i*7.12));p.push(0,0,0);v.push(Math.cos(a)*r,y,Math.sin(a)*r);k.push(.6+.4*Math.abs(Math.sin(i*19.7)))}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('vel',new T.Float32BufferAttribute(v,3));g.setAttribute('seed',new T.Float32BufferAttribute(k,1));return g})();
 const shardMat=()=>new T.ShaderMaterial({transparent:true,blending:add,depthWrite:false,uniforms:{c:{value:new T.Color(0xffffff)},f:{value:0}},
 vertexShader:'attribute vec3 vel;attribute float seed;uniform float f;varying float a;void main(){vec3 p=vel*(.15+f*1.45);p.y-=f*f*.65;vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(48.*seed*(1.-f*.55)/max(1.,-q.z),1.,7.);a=seed*(1.-f)*(1.-f);}',
 fragmentShader:'uniform vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(c*2.8,vec3(2.6),smoothstep(.36,.0,d)),a*smoothstep(.5,.08,d));}'});

 const rippleGeo=new T.RingGeometry(.72,1.0,64);rippleGeo.rotateX(-Math.PI/2);
 const rippleMaterial=(color)=>new T.ShaderMaterial({
  uniforms:{c:{value:new T.Color(color)},a:{value:1},phase:{value:0}},
  transparent:true,blending:add,depthWrite:false,side:db,
  vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 c;uniform float a,phase;varying vec2 p;
   void main(){float r=length(p),theta=atan(p.y,p.x);
   float edge=exp(-pow((r-.96)*34.,2.)),inside=exp(-pow((r-.80)*18.,2.));
   float seg=.42+.58*smoothstep(.15,.5,abs(sin(theta*13.+phase)));
   float v=edge*1.25+inside*.42*seg;gl_FragColor=vec4((c*1.4+vec3(.42)*edge)*v,a);}`
 });
 const shieldMaterial=new T.ShaderMaterial({
  uniforms:{clock:{value:0}},transparent:true,depthWrite:false,blending:add,side:T.FrontSide,
  vertexShader:`varying vec3 worldN,local;varying float rim;void main(){
   local=position;vec4 p=modelViewMatrix*vec4(position,1.);
   rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
   gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec3 local;varying float rim;uniform float clock;
   vec2 hex(vec2 p){vec2 r=vec2(1.,1.73205),h=r*.5;
   vec2 a=mod(p,r)-h,b=mod(p-h,r)-h;return dot(a,a)<dot(b,b)?a:b;}
   void main(){vec3 n=normalize(local);
   vec2 p=vec2(atan(n.z,n.x)*3.7,asin(n.y)*6.4);vec2 q=abs(hex(p));
   float border=max(q.x,dot(q,normalize(vec2(1.,1.73205))));
   float line=smoothstep(.445,.49,border);
   float scan=exp(-pow((fract(n.y*.5+.5-clock*.34)-.5)*14.,2.));
   float a=pow(max(rim,0.),2.7)*.65+line*.13+scan*.2+.016;
   gl_FragColor=vec4(mix(vec3(.04,.95,.69),vec3(.70,1.,.93),line*.5+scan*.4)*1.5,a);}
  `
 });
 const shield=()=>{const o=mesh(new T.SphereGeometry(1,32,20),shieldMaterial);o.name='Hex-grid energy shield';o.scale.set(1.63,1.24,2.78);o.position.y=.66;o.visible=false;return o};
 function create({scene,blob,noR,colors,icons}){
  const shared={};
  for(const [k,c] of Object.entries(colors)){
   shared[k]={metal:new T.MeshStandardMaterial({color:0x18222b,metalness:.77,roughness:.29,emissive:c,emissiveIntensity:.09}),
    light:basic(new T.Color(c).multiplyScalar(1.6)),glow:basic(c,.34),halo:sprite(c,blob),ripple:rippleMaterial(c)};
  }
  const boltLine=new T.LineBasicMaterial({color:0xffccf2,transparent:true,opacity:.85,blending:add,depthWrite:false});const white=basic(0xf1fcff),darkMine=new T.MeshStandardMaterial({color:0x282c30,metalness:.82,roughness:.32});
  const tail=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:add,side:db,
   vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 p;void main(){float t=clamp((p.z+6.7)/6.7,0.,1.);gl_FragColor=vec4(mix(vec3(.9,.02,.09),vec3(1.,.85,.55),pow(t,2.5))*2.,t*t*.82);}'});
  let pickups=0,totalBursts=0;
  const exclude=g=>{g.traverse(o=>noR(o));return g};
  function pickup(k){
   const m=shared[k],g=new T.Group,spin=new T.Group,floating=new T.Group;
   g.name='Power pickup: '+k;floating.position.y=1.53;
   // Large outlined energy placard, readable at racing speed. Unlike a
   // spinning crystal, the main glyph always faces the player.
   const frame=mesh(hex,m.metal);frame.scale.setScalar(1.52);
   const luminous=mesh(hex,m.light);luminous.scale.setScalar(1.38);
   spin.add(frame,luminous);spin.rotation.x=.2;
   const crystal=mesh(haloRing,m.glow);crystal.rotation.x=Math.PI/2;crystal.scale.setScalar(1.16);
   const icon=new T.Sprite(icons[k]);icon.scale.set(2.3,2.3,1);icon.renderOrder=8;
   floating.add(crystal,spin,icon);
   const pad=mesh(flat,m.ripple);pad.position.y=.09;pad.scale.setScalar(1.85);
   const aura=new T.Sprite(m.halo);aura.scale.set(2.7,2.7,1);aura.position.y=1.45;aura.material.opacity=.42;
   g.add(pad,aura,floating);g.userData={spin,floating,pad,crystal};pickups++;
   return exclude(g);
  }
  function animatePickup(g,t){
   const d=g.userData;d.spin.rotation.y=t*.85;d.spin.rotation.z=t*.28;
   d.crystal.rotation.z=t*.95;d.floating.position.y=1.5+Math.sin(t*2.5)*.12;
   d.pad.rotation.y=t*.5;
  }
  function projectile(k){
   const m=shared[k],g=new T.Group;g.name='Power effect: '+k;
   if(k==='bolt'){
    const h=mesh(core,white);h.scale.set(.62,.62,1.45);g.add(h,mesh(projectileGlow,m.glow),mesh(streakGeo,tail),mesh(arcGeo,electric),new T.Line(boltSpiral,boltLine));
    const aura=new T.Sprite(m.halo);aura.scale.set(1.65,1.65,1);g.add(aura);
   }else if(k==='mine'){
    const body=mesh(mineBase,darkMine),top=mesh(mineTop,m.metal);top.position.y=.19;
    const led=mesh(mineRing,m.light);led.position.y=.14;g.add(body,top,led);
    const glow=new T.Sprite(m.halo);glow.position.y=.18;glow.scale.set(1.85,1.85,1);g.add(glow);
    const pad=mesh(flat,m.ripple);pad.position.y=-.55;pad.scale.setScalar(1.65);g.add(pad);
   }else{
    const outer=mesh(rippleGeo,rippleMaterial(colors[k])),inner=mesh(rippleGeo,rippleMaterial(0xf8fcff));inner.scale.setScalar(.76);
    const wallMat=new T.MeshBasicMaterial({color:colors[k],side:db,transparent:true,opacity:.45,blending:add,depthWrite:false});
    const wall=mesh(waveWall,wallMat);g.add(outer,inner,wall);g.userData.unique=[outer.material,inner.material,wallMat];
   }
   return exclude(g);
  }
  function release(g){scene.remove(g);g.userData.unique?.forEach(m=>m.dispose())}
  function wave(g,r,life){g.scale.setScalar(r);g.children[0].material.uniforms.a.value=life;g.children[1].material.uniforms.a.value=life*.63;g.children[0].material.uniforms.phase.value=(1-life)*7;g.children[2].material.opacity=life*.45}
  // A small, fixed pool of expanding pickup/shield/repair/impact ripples.
  const pool=Array.from({length:12},()=>{
   const material=rippleMaterial(0xffffff),g=new T.Group,ring=mesh(rippleGeo,material);
   const halo=new T.Sprite(new T.SpriteMaterial({map:blob,color:0xffffff,transparent:true,blending:add,depthWrite:false,opacity:0}));
   halo.position.y=.65;g.add(ring,halo);g.visible=false;
   const rimMat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:add,side:db});
   const rim=mesh(haloRing,rimMat);rim.position.y=.55;g.add(rim);const shards=new T.Points(shardGeo,shardMat());shards.frustumCulled=false;g.add(shards);
   g.name='Energy contact burst';scene.add(exclude(g));return {g,material,halo,rim,shards,t:0,max:1,size:1};
  });
  let next=0;
  function burst(k,p,size=3,life=.48){
   const q=pool[next++%pool.length];q.t=q.max=life;q.size=size;q.g.position.copy(p);q.g.position.y+=.12;q.g.visible=true;q.g.scale.setScalar(.25);q.material.uniforms.c.value.set(colors[k]||0xffffff);q.halo.material.color.set(colors[k]||0xffffff);q.rim.material.color.set(colors[k]||0xffffff);q.shards.material.uniforms.c.value.set(colors[k]||0xffffff);q.shards.material.uniforms.f.value=0;q.material.uniforms.a.value=1;q.halo.material.opacity=.8;q.rim.material.opacity=.65;totalBursts++;
  }
  function update(dt){
   shieldMaterial.uniforms.clock.value=(shieldMaterial.uniforms.clock.value+dt)%600;electric.uniforms.clock.value=shieldMaterial.uniforms.clock.value;
   for(const v of Object.values(shared))v.ripple.uniforms.phase.value=shieldMaterial.uniforms.clock.value*3;
   for(const q of pool)if(q.t>0){q.t=Math.max(0,q.t-dt);const f=1-q.t/q.max;q.g.visible=q.t>0;const S=.35+q.size*(1-(1-f)**2);q.g.scale.setScalar(S);q.rim.scale.setScalar(Math.min(1,2.3/S)); // the tilted ring must never sweep past the chase camera
   q.shards.material.uniforms.f.value=f;q.material.uniforms.a.value=(1-f)**1.5;q.material.uniforms.phase.value=f*10;q.halo.material.opacity=(1-f)**3*.42;q.halo.scale.setScalar(Math.min(.8+q.size*.72,4.5/S));q.rim.material.opacity=(1-f)**2*.65;q.rim.rotation.set(f*2,0,f*1.2)}
  }
  return {pickup,animatePickup,projectile,release,wave,burst,update,reset(){for(const q of pool){q.t=0;q.g.visible=false}},get stats(){return {pickups,bursts:totalBursts,activeBursts:pool.filter(q=>q.g.visible).length,poolSize:pool.length}}};
 }
 const encodeTarget=(index,dir)=>dir<0?(index>=0&&index<8?-index-2:-10):(index>=0&&index<8?index:-1);
 const decodeTarget=code=>Number.isInteger(code)&&code>=-10&&code<=7?{index:code===-10?-1:code<=-2?-code-2:code,dir:code<=-2?-1:1}:{index:-1,dir:1};
 window.AGPowerFX={create,shield,encodeTarget,decodeTarget};
})();
