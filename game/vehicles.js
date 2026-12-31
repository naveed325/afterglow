/* Local GLB vehicle pipeline. Collisions and net car IDs never depend on the mesh.
 * Same-origin, cached and cloned per car; unsupported files return to the original roster. */
(function(){
 'use strict';
 const T=window.THREE, slots=new Map(), personal=new Map(), names=['wheel_fl','wheel_fr','wheel_rl','wheel_rr'];
 const lengths=[4.72,4.74,4.44,4.18], maxBytes=16*1024*1024;
 const allowed=new Set(['KHR_mesh_quantization','KHR_texture_transform','KHR_materials_clearcoat','KHR_materials_unlit','KHR_materials_transmission','KHR_materials_pbrSpecularGlossiness','EXT_meshopt_compression']);
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 function validate(buffer){
  check(buffer.byteLength>=24&&buffer.byteLength<=maxBytes,'Use one self-contained GLB up to 16 MB.');
  const v=new DataView(buffer);check(v.getUint32(0,true)===0x46546c67&&v.getUint32(4,true)===2&&v.getUint32(8,true)===buffer.byteLength,'This is not a valid GLB 2.0 file.');
  const n=v.getUint32(12,true);check(n>0&&n+20<=buffer.byteLength&&v.getUint32(16,true)===0x4e4f534a,'Invalid GLB JSON.');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n)));
  check((doc.buffers||[]).every(b=>!b.byteLength||b.byteLength<=64*1024*1024),'Expanded buffers exceed the vehicle memory budget.');
  check(doc.asset?.version==='2.0'&&Array.isArray(doc.meshes)&&doc.meshes.length<200,'Unsupported or overly complex vehicle model.');
  check(!doc.animations?.length&&!doc.skins?.length,'Export a static car with four separate wheel groups.');
  for(const o of [...doc.buffers||[],...doc.images||[]])check(!o.uri||o.uri.startsWith('data:'),'Embed all textures and buffers in the GLB.');
  for(const ext of doc.extensionsRequired||[])check(allowed.has(ext),'Unsupported GLB extension: '+ext);
  let tris=0;
  for(const m of doc.meshes)for(const p of m.primitives){
   check(p.mode===undefined||p.mode===4,'Only triangle meshes are supported.');
   const a=doc.accessors[p.indices??p.attributes.POSITION];check(a&&Number.isSafeInteger(a.count)&&a.count>=0,'Invalid mesh accessor.');tris+=a.count/3;
  }
  check(tris>0&&tris<=550000,'Model exceeds 550,000 triangles. Simplify it before importing.');
 }
 const bounds=o=>new T.Box3().setFromObject(o), size=b=>b.getSize(new T.Vector3());
 function normalise(scene,id,yaw=0){
  const root=new T.Group(),model=new T.Group();root.add(model);model.add(scene);model.rotation.y=yaw*Math.PI/180;
  const box=bounds(root),d=size(box);check([d.x,d.y,d.z].every(n=>Number.isFinite(n)&&n>.0001),'Model has invalid dimensions.');
  check(d.x/d.z>.24&&d.x/d.z<.85&&d.y/d.z>.15&&d.y/d.z<.60,'Orient the vehicle along +Z (Y up); the model must have car-like proportions.');
  const k=lengths[id]/d.z,center=box.getCenter(new T.Vector3());model.scale.setScalar(k);model.position.set(-center.x*k,-box.min.y*k,-center.z*k);
  root.updateMatrixWorld(true);return root;
 }
 function inspect(root){
  let tris=0,draws=0,textureBytes=0;const textures=new Set();
  root.traverse(o=>{if(!o.isMesh)return;draws+=Array.isArray(o.material)?o.material.length:1;tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
   for(const m of Array.isArray(o.material)?o.material:[o.material])for(const v of Object.values(m))if(v?.isTexture&&!textures.has(v)){textures.add(v);const im=v.image;if(im?.width&&im?.height){check(im.width<=4096&&im.height<=4096,'Texture exceeds 4K; resize the model textures.');textureBytes+=im.width*im.height*4*4/3}}
  });
  check(tris>0&&tris<=550000&&draws<=160&&textureBytes<=80e6,'Model is too heavy for the browser. Reduce textures and mesh count.');
  const nodes=names.map(n=>root.getObjectByName(n)),wheels=[];
  if(nodes.every(Boolean))for(let i=0;i<4;i++){
   const b=bounds(nodes[i]),d=size(b),c=b.getCenter(new T.Vector3());
   if(![c.x,c.y,c.z,d.x,d.y,d.z].every(Number.isFinite)||Math.abs(c.x)<.45||Math.abs(c.z)<.6||c.y<.18||c.y>.65||d.y<.36||d.y>.95||d.z<.36||d.z>.95||d.x>d.z*.8||(i%2===0?c.x>0:c.x<0)||(i<2?c.z<0:c.z>0)){wheels.length=0;break}
   wheels.push({name:names[i],center:c,radius:(d.y+d.z)*.25});
  }
  return{triangles:Math.round(tris),draws,textureBytes,wheels,race:wheels.length===4&&tris<=120000&&draws<=90&&textureBytes<=24e6,ai:wheels.length===4&&tris<=48000&&draws<=70&&textureBytes<=12e6};
 }
 async function decode(buffer,id,yaw){
  validate(buffer);const loader=new T.GLTFLoader();if(window.MeshoptDecoder)loader.setMeshoptDecoder(window.MeshoptDecoder);
  const file=await new Promise((ok,bad)=>loader.parse(buffer,'',ok,bad));
  const root=normalise(file.scene,id,yaw),stats=inspect(root);return{root,stats,yaw};
 }
 const fileName=n=>typeof n==='string'&&/^[a-z0-9][a-z0-9-]*\.glb$/i.test(n);
 async function getGLB(n,id,yaw){check(fileName(n),'Model must be a local GLB filename.');const r=await fetch('assets/vehicles/'+n);check(r.ok,'Cannot load '+n);return decode(await r.arrayBuffer(),id,yaw)}
 async function preload(){
  if(!T.GLTFLoader)return;
  try{
   const res=await fetch('assets/vehicles/manifest.json');if(!res.ok)return;
   const list=await res.json();if(!Array.isArray(list))return;
   for(const entry of list.slice(0,4)){
    const id=entry.id;if(!Number.isInteger(id)||id<0||id>3||!entry.author||!entry.license||!/^https:\/\//.test(entry.source)||slots.has(id))continue;
    try{const hi=await getGLB(entry.high,id,entry.yaw||0);slots.set(id,{...entry,hi});
     if(entry.low){try{slots.get(id).low=await getGLB(entry.low,id,entry.yaw||0)}catch(e){console.info('Optional low vehicle:',e.message)}}
    }catch(e){console.info('Optional vehicle:',e.message)}
   }
  }catch(e){console.info('Vehicle catalog unavailable:',e.message)}
 }
 const info=id=>personal.get(id)||slots.get(id)||null;
 // A private showroom-only import is never silently promoted to a racing mesh.
 const readyIds=()=>[0,1,2,3].filter(id=>(personal.get(id)||slots.get(id))?.hi.stats.race);
 const raceId=(id,fine)=>{const v=fine?info(id):slots.get(id);return (fine?v?.hi.stats.race:v?.low?.stats.ai)?id:([0,1,2,3].find(i=>fine?slots.get(i)?.hi.stats.race:slots.get(i)?.low?.stats.ai)??null)};
 const hasBundledRace=()=>raceId(-1,true)!==null&&raceId(-1,false)!==null;
 async function importFile(id,buffer,name,yaw=0){
  check(Number.isInteger(id)&&id>=0&&id<4,'Select a car first.');
  const hi=await decode(buffer,id,yaw);personal.set(id,{hi,author:name,license:'Private session preview — not shared',source:null,local:true});return info(id);
 }
 const forget=id=>personal.delete(id);
 function instance(id,{showroom,fine,color,style,quality}){
  const entry=showroom||fine?info(id):slots.get(id);if(!entry)return null;
  const variant=showroom?entry.hi:fine?(entry.hi):entry.low;
  if(!variant||(!showroom&&(fine?!variant.stats.race:!variant.stats.ai)))return null;
  const root=variant.root.clone(true),materials=new Map(),paint=[];
  root.name='Imported vehicle';root.updateMatrixWorld(true);
  root.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=!/glass|window|headlight/i.test(o.material?.name||'');o.receiveShadow=false; // avoid self-shadow acne on densely layered vehicle panels
   const copy=m=>{if(materials.has(m))return materials.get(m);
    let q=m.clone();if(/^AG_PAINT/i.test(q.name)||entry.paintMaterials?.includes(q.name)){
     if(q.isMeshStandardMaterial&&!q.isMeshPhysicalMaterial){q=new T.MeshPhysicalMaterial({color:q.color,map:q.map,normalMap:q.normalMap,roughnessMap:q.roughnessMap,metalnessMap:q.metalnessMap,aoMap:q.aoMap,side:q.side,name:q.name});}
     q.color.set(color).convertSRGBToLinear();q.roughness=.28;q.metalness=.36;q.clearcoat=.82;q.clearcoatRoughness=.13;
     const finish=window.AGCarFX?.FINISH[style?.finish];if(finish){const {n,...f}=finish;Object.assign(q,f);q.clearcoatRoughness=Math.max(.10,q.clearcoatRoughness);q.clearcoat=Math.min(.86,q.clearcoat)}paint.push(q);
    }
    q.envMapIntensity=showroom?.72:.64;materials.set(m,q);return q};
   o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);
  });
  const wheels=[];if(variant.stats.wheels.length===4)for(const w of variant.stats.wheels){
   const wheel=root.getObjectByName(w.name),turn=new T.Group(),spin=new T.Group();turn.position.copy(w.center);turn.add(spin);root.add(turn);root.updateMatrixWorld(true);spin.attach(wheel);wheels.push({turn,spin,radius:w.radius});
  }
  return{root,wheels,stats:variant.stats,entry,paint,dispose(){for(const m of materials.values())m.dispose()},update(angle,steer){for(let i=0;i<wheels.length;i++){wheels[i].turn.rotation.y=i<2?steer:0;wheels[i].spin.rotation.x=angle}}};
 }
 window.AGVehicles={preload,info,importFile,forget,instance,readyIds,raceId,hasBundledRace};
})();
