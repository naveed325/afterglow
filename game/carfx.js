/* Car surfaces: metallic flake, visible damage and repair, wheel styles, a one-draw-call distance model
 * and the cockpit. All cosmetic: it reads a car's health and never changes it. */
(function(){
 'use strict';
 const T=window.THREE,DB=T.DoubleSide;
 const HEAD=`varying vec3 oP;uniform float uD,uSeed,uFix,uClock;uniform vec4 uHit;
 float cH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float cN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
 const bind=(q,U)=>{Object.assign(q.uniforms,U.dmg);q.vertexShader=HEAD+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n oP=position;')};
 // panels crumple at the nose and tail, paint scrapes to primer, soot gathers; a bright line sweeps along during a repair
 function paint(q,U){
  bind(q,U);
  q.vertexShader=q.vertexShader.replace(' oP=position;',` oP=position;
  {float tip=smoothstep(1.35,2.25,abs(position.z)),dent=smoothstep(.42,.80,cN(position*vec3(2.1,2.6,1.9)+uSeed));transformed-=normal*uD*dent*(.012+.026*tip);transformed.y-=uD*uD*tip*.035*step(position.y,.62);}`);
  q.fragmentShader=HEAD+q.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  float cScr=0.,cRaw=0.;
  if(uD>.03){float zone=cN(oP*vec3(1.7,2.1,1.5)+uSeed),tip=smoothstep(1.2,2.3,abs(oP.z));
   float s1=cN(vec3(oP.z*2.2+oP.x,(oP.y+oP.x*.22)*46.,uSeed)),s2=cN(vec3((oP.z*.8-oP.y)*3.,(oP.z*.6+oP.y)*30.,uSeed+4.));
   float need=1.-uD*(.36+.20*tip);cScr=smoothstep(need,need+.05,zone*.62+max(s1,s2*.94)*.52);cRaw=smoothstep(need+.05,need+.14,zone*.62+max(s1,s2*.94)*.52);
   float soot=smoothstep(.40,.95,cN(oP*3.1+uSeed*2.)+uD*.5-.25)*uD*(.35+.65*tip);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.41,.42),cScr*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.175,.18),cRaw*.6);diffuseColor.rgb*=1.-soot*.5;}`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.62,max(cScr,uD*.35));')
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {vec3 g=oP*190.;float keep=1.-smoothstep(.25,1.1,length(fwidth(g)));if(keep>.01){vec3 c=floor(g);normal=normalize(normal+(vec3(cH(c),cH(c+7.),cH(c+13.))-.5)*.028*keep*(1.-cScr));}}`)
  .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  if(uFix>0.&&uFix<1.){float line=mix(2.7,-2.7,uFix),e=abs(oP.z-line);totalEmissiveRadiance+=vec3(.55,1.,.35)*(exp(-e*e*160.)*1.5+exp(-e*7.)*.28);}`);
 }
 function glass(q,U){
  bind(q,U);q.fragmentShader=HEAD+q.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  if(uD>.38){float f=smoothstep(.38,.85,uD),c=0.;for(int k=0;k<2;k++){float h=float(k);vec3 hit=vec3((cH(vec3(uSeed,h,3.))-.5)*.9,h<.5?uHit.x:uHit.z,h<.5?uHit.y:uHit.w);vec3 d=oP-hit;float r=length(d),a=atan(d.y*2.2+d.z,d.x),R=(.22+.75*f)*(1.-h*.25);
   float ray=abs(fract(a*2.23+cN(vec3(r*7.,h,uSeed))*.55)-.5),web=abs(fract(r*7.5+cN(vec3(a*3.,h,1.))*.9)-.5);
   c=max(c,(smoothstep(.055/max(r*6.,.6),0.,ray)+smoothstep(.07,0.,web)*step(cN(vec3(a*4.,floor(r*7.5),2.)),.55))*smoothstep(R,R*.35,r));c=max(c,smoothstep(.07,.02,r));}
   c=clamp(c,0.,1.)*f;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.92,.95),c*.85);diffuseColor.a=mix(diffuseColor.a,.96,c);}`);
 }
 function lamp(q,U){ // first one side fails, then the other; a failing lamp flickers
  bind(q,U);q.fragmentShader=HEAD+q.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  {float side=sign(oP.x)*(fract(uSeed*3.7)>.5?1.:-1.),lim=side>0.?.45:.78,out1=smoothstep(lim,lim+.12,uD),fl=step(.55,cN(vec3(uClock*17.,side,uSeed)));totalEmissiveRadiance*=mix(1.,fl*.35*(1.-smoothstep(lim+.1,lim+.2,uD)),out1);diffuseColor.rgb*=1.-out1*.55;}`);
 }
 const uniforms=()=>({uD:{value:0},uSeed:{value:Math.random()*50},uFix:{value:0},uClock:clock,uHit:{value:new T.Vector4(.93,.72,1.01,-.95)}}),clock={value:0};
 const own=(base,kind,U)=>{const m=base.clone();m.onBeforeCompile=kind==='glass'?q=>glass(q,U):q=>lamp(q,U);m.customProgramCacheKey=()=>'ag-'+kind;return m};
 // health → visible damage; a repair is swept in over a second
 function health(c,dt){const m=c.m,u=m.U.dmg,want=c.dead?0:Math.min(1,Math.max(0,1-c.hp/100));if(want<m.shown-.02&&!c.dead){if(!(m.fix>0)){m.fix=.001;m.from=m.shown}}
  if(m.fix>0){m.fix+=dt*1.15;u.uFix.value=m.fix;m.shown=m.from+(want-m.from)*Math.min(1,m.fix);if(m.fix>=1){m.fix=0;u.uFix.value=0;m.shown=want}}else m.shown=want>m.shown?Math.min(want,m.shown+dt*3):want;u.uD.value=m.shown}

 // ---- distance model: the light car clustered onto a grid, everything in one mesh
 const TONE={paint:null,trim:[.10,.11,.12],blk:[.045,.05,.055],seat:[.06,.05,.05],red:[.85,.10,.07],wh:[.8,.86,.9],chr:[.6,.62,.64],glass:[.05,.07,.085],tyre:[.055,.057,.06],rim:[.5,.52,.54],rimd:[.09,.1,.11],disc:null,pad:null,wing:[.05,.055,.06]};
 function distant(parts,wheels,wx,wr,zs,grid=.085,wheelScale=1){
  const P=[],C=[],I=[],key=new Map,sum=[],add=(g,tone,flag,m,s)=>{const a=g.attributes.position.array,x=g.index.array,map=new Int32Array(a.length/3);for(let i=0;i<a.length;i+=3){let X=a[i],Y=a[i+1],Z=a[i+2];if(m){X=X*m[3]*wheelScale+m[0];Y=Y*wheelScale+m[1];Z=Z*m[3]*wheelScale+m[2]}const k=Math.round(X/s)+','+Math.round(Y/s)+','+Math.round(Z/s)+','+tone;let n=key.get(k);if(n===undefined){n=sum.length;key.set(k,n);sum.push([0,0,0,0]);C.push(...(flag||[-1,-1,-1]))}const q=sum[n];q[0]+=X;q[1]+=Y;q[2]+=Z;q[3]++;map[i/3]=n}
   for(let i=0;i<x.length;i+=3){const p=map[x[i]],q=map[x[i+1]],r=map[x[i+2]];if(p!==q&&q!==r&&p!==r)I.push(p,q,r)}};
  for(const k in parts)if(parts[k]&&k!=='seat'&&k!=='chr')add(parts[k],k,TONE[k],null,k==='paint'?grid:grid*1.15);for(const k of['tyre','rim'])for(const z of zs)for(const s of[-1,1])add(wheels[k],k+z+s,TONE[k],[s*wx,wr,z,s],.13);
  for(const q of sum)P.push(q[0]/q[3],q[1]/q[3],q[2]/q[3]);const seen=new Set,J=[];for(let i=0;i<I.length;i+=3){const k=[I[i],I[i+1],I[i+2]].sort((a,b)=>a-b).join();if(!seen.has(k)){seen.add(k);J.push(I[i],I[i+1],I[i+2])}}
  const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('tone',new T.Float32BufferAttribute(C,3));g.setIndex(J);g.computeVertexNormals();return g}
 const farMat=color=>{const m=new T.MeshStandardMaterial({color,roughness:.34,metalness:.3,side:DB});m.onBeforeCompile=q=>{q.vertexShader='attribute vec3 tone;varying vec3 tN;\n'+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n tN=tone;');q.fragmentShader='varying vec3 tN;\n'+q.fragmentShader.replace('#include <map_fragment>','if(tN.r>-.5)diffuseColor.rgb=tN;')};m.customProgramCacheKey=()=>'ag-far';return m};

 // ---- wheel choices for the player's car
 const WHEELS=[{n:'Silver',c:0xc8ced3,r:.16,m:1},{n:'Black',c:0x14171a,r:.28,m:.75},{n:'Bronze',c:0x9a6b36,r:.24,m:1},{n:'Aero',c:0xc8ced3,r:.2,m:1,aero:true}];
 let aeroG=null;const aero=()=>{if(aeroG)return aeroG;const p=[],id=[],n=30;const ring=(r,x)=>{const b=p.length/3;for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;p.push(x,Math.cos(a)*r,Math.sin(a)*r)}return b},r=[ring(.045,.052),ring(.10,.05),ring(.19,.062),ring(.262,.036)];for(let k=0;k<3;k++)for(let i=0;i<n;i++){if(k===1&&i%6>3)continue;const a=r[k]+i,b=r[k+1]+i;id.push(a,b,a+1,a+1,b,b+1)}for(let i=1;i<n-1;i++)id.push(r[0],r[0]+i,r[0]+i+1);aeroG=new T.BufferGeometry;aeroG.setAttribute('position',new T.Float32BufferAttribute(p,3));aeroG.setIndex(id);aeroG.computeVertexNormals();return aeroG};
 const PAINTS=[['Ember',0xdb6836],['Racing red',0xb3161b],['Sunflower',0xe0a312],['Fern',0x2f6f45],['Lagoon',0x1a8f9c],['Cobalt',0x1f4fa3],['Plum',0x5b2a63],['Chalk',0xdfe3e4],['Graphite',0x3b4147],['Onyx',0x101316]];
 const FINISH=[{n:'Metallic',roughness:.24,metalness:.44,clearcoat:1,clearcoatRoughness:.075},{n:'Gloss',roughness:.36,metalness:.04,clearcoat:1,clearcoatRoughness:.03},{n:'Satin',roughness:.46,metalness:.35,clearcoat:.18,clearcoatRoughness:.5}];

 // ---- cockpit: dashboard, screen and a wheel that turns
 function cockpit(canvas){const g=new T.Group,dark=new T.MeshStandardMaterial({color:0x3a4046,roughness:.82,side:DB}),soft=new T.MeshStandardMaterial({color:0x2b3036,roughness:.95,side:DB}),trim=new T.MeshStandardMaterial({color:0xb25a2c,roughness:.6,side:DB});
  const box=(m,w,h,d,x,y,z,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o};
  const top=new T.CylinderGeometry(.34,.40,1.66,18,1,false,0,Math.PI);top.rotateZ(Math.PI/2);top.scale(1,.42,1);const o=new T.Mesh(top,soft);o.position.set(0,.64,.74);g.add(o);
  box(dark,1.64,.20,.10,0,.62,.46,.22);box(dark,.22,.34,.75,0,.40,.18,-.25);
  const c=document.createElement('canvas');c.width=512;c.height=160;const t=new T.CanvasTexture(c),screen=new T.Mesh(new T.PlaneGeometry(.36,.1125),new T.MeshBasicMaterial({map:t}));screen.rotation.y=Math.PI;const pod=new T.Group;pod.add(screen);const back=new T.Mesh(new T.BoxGeometry(.38,.13,.02),dark);back.position.z=.012;pod.add(back);pod.rotation.x=.18;g.add(pod);
  const wheel=new T.Group,rim=new T.Mesh(new T.TorusGeometry(.165,.0165,10,34),dark);rim.scale.y=.86;wheel.add(rim);const hub=new T.Mesh(new T.BoxGeometry(.13,.085,.03),dark);wheel.add(hub);for(const a of[0,Math.PI,-Math.PI/2]){const s=new T.Mesh(new T.BoxGeometry(.13,.024,.014),soft);s.position.set(Math.cos(a)*.10,Math.sin(a)*.085,0);s.rotation.z=a;wheel.add(s)}const mark=new T.Mesh(new T.BoxGeometry(.022,.036,.036),trim);mark.position.y=.142;wheel.add(mark);const tilt=new T.Group;tilt.add(wheel);tilt.rotation.x=.30;g.add(tilt);
  let last=-1;return{g,place(x,y,z){tilt.position.set(x,y-.285,z+.47);pod.position.set(x,y-.115,z+.66)},update(steer,v,boost){wheel.rotation.z=steer*1.5;const k=Math.round(v*3.6);if(Math.abs(k-last)<2)return;last=k;const q=c.getContext('2d');q.fillStyle='#06090c';q.fillRect(0,0,512,160);const n=26,on=Math.min(1,v/82)*n;for(let i=0;i<n;i++){q.fillStyle=i<on?(i>21?'#ff5a2c':i>16?'#ffc04a':'#dfe9ee'):'#1b242b';q.fillRect(14+i*18.8,12,14,24)}q.fillStyle='#f5f8fa';q.font='italic 800 104px "Saira Condensed","Arial Narrow",sans-serif';q.textAlign='center';q.fillText(k,256,138);q.font='700 26px "Saira Condensed",sans-serif';q.fillStyle='#8fa3b0';q.fillText('KM/H',402,136);if(boost){q.fillStyle='#35c8ff';q.fillText('NITRO',96,136)}t.needsUpdate=true}}}
 window.AGCarFX={paint,own,uniforms,health,distant,farMat,WHEELS,PAINTS,FINISH,aero,cockpit,clock};
})();
