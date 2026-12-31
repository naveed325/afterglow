import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import crypto from 'node:crypto';
const source=process.argv[2],output=process.argv[3];
if(!source||!output)throw Error('Usage: node build-bmw.mjs source.glb output-directory');
const bytes=fs.readFileSync(source);
if(crypto.createHash('sha256').update(bytes).digest('hex')!=='913ac951ba2645777c91393b86aed2def2433a807e57e626b203908aa474b8fb')throw Error('Source checksum differs from credited model');
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready,MeshoptDecoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const V=(m,x,y,z,w)=>[m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w];
const unit=v=>{let l=Math.hypot(...v)||1;return v.map(n=>n/l)};
const paintNames=new Set(['Mesheszx1Mtl','Meshesbody151Mtl','Mesheslivery1Mtl']);
const omit=new Set(['Mesheslogo11Mtl','Mesheslogo31Mtl','Meshesengine51Mtl']);
const inside=new Set(['Mesheswhite41Mtl','Meshesinterior71Mtl','Meshesdash11Mtl','Mesheschrome51Mtl','Meshesinterior231Mtl','Meshesinterior181Mtl']);
for(const low of [false,true]){
 const doc=await io.read(source),r=doc.getRoot(),s=r.getDefaultScene(),buffer=r.listBuffers()[0],original=r.listNodes().filter(n=>n.getMesh());
 r.setExtras({attribution:'BMW M4 Competition M Package — SRT Perfomance™ (TheRealSRT), CC BY 4.0',source:'https://sketchfab.com/3d-models/bmw-m4-competition-m-package-5c0a2dafb1ad408d9fc9eeef9aee531b',license:'https://creativecommons.org/licenses/by/4.0/',modifications:'Welded source normals retained; real wheel groups, selective simplification, material replacement, local textures'});
 const parts=[];let bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(const node of original)for(const p of node.getMesh().listPrimitives()){
  const m=p.getMaterial(),name=m.getName();if(omit.has(name)||low&&inside.has(name))continue;
  const mat=node.getWorldMatrix(),P=p.getAttribute('POSITION').getArray(),N=p.getAttribute('NORMAL').getArray(),UV=p.getAttribute('TEXCOORD_0').getArray(),idx=p.getIndices().getArray();
  const xyz=new Float32Array(P.length),norm=new Float32Array(N.length);
  for(let i=0;i<P.length;i+=3){
   const v=V(mat,P[i],P[i+1],P[i+2],1),n=unit(V(mat,N[i],N[i+1],N[i+2],0));xyz.set(v,i);norm.set(n,i);
   for(let j=0;j<3;j++){bounds[j]=Math.min(bounds[j],v[j]);bounds[j+3]=Math.max(bounds[j+3],v[j])}
  }
  parts.push({m,name,xyz,norm,UV,idx});
 }
 const scale=4.72/(bounds[5]-bounds[2]),cx=(bounds[0]+bounds[3])/2,cy=bounds[1],cz=(bounds[2]+bounds[5])/2;
 console.log('bounds',bounds,scale);
 // The source's authored position, vertex normals and topology are retained
 // for the hero's painted exterior. Do not smooth or re-tessellate those panels.
 for(const m of r.listMaterials()){
  const name=m.getName();
  m.setDoubleSided(false);
  if(paintNames.has(name)){m.setName('AG_PAINT_'+name).setBaseColorFactor([.23,.35,.64,1]).setBaseColorTexture(null).setMetallicFactor(.44).setRoughnessFactor(.25)}
  else if(name==='Mesheswindows1Mtl'){
   // Tinted, opaque car glass avoids rendering rear glass over the front glass.
   m.setAlphaMode('OPAQUE').setBaseColorFactor([.025,.041,.058,1]).setMetallicFactor(.36).setRoughnessFactor(.14).setDoubleSided(true);
  }else if(name==='Meshesheadlight51Mtl'){
   m.setAlphaMode('BLEND').setBaseColorFactor([.33,.40,.47,.16]).setMetallicFactor(.1).setRoughnessFactor(.1).setDoubleSided(false);
  }else if(name==='Meshestail71Mtl'){m.setBaseColorFactor([.16,.17,.18,1]).setMetallicFactor(.8).setRoughnessFactor(.25)}
  else if(name==='Meshesredlight1Mtl'){m.setBaseColorFactor([.46,.012,.018,1]).setEmissiveFactor([.37,.013,.018]).setMetallicFactor(.04).setRoughnessFactor(.25)}
  else if(name==='Meshesm8rim0011Mtl'){m.setBaseColorTexture(null).setBaseColorFactor([.018,.020,.022,1]).setMetallicFactor(0).setRoughnessFactor(.87)}
  else if(name==='Meshesm8rim1Mtl'){m.setBaseColorTexture(null).setBaseColorFactor([.12,.13,.15,1]).setMetallicFactor(.82).setRoughnessFactor(.25)}
  else if(name==='Caliper1Mtl'){m.setBaseColorFactor([.44,.13,.035,1]).setMetallicFactor(.36).setRoughnessFactor(.38)}
  else if(name==='Meshesblack161Mtl'||name==='Meshesblack151Mtl'||name==='Meshespillars1Mtl'){m.setMetallicFactor(.05).setRoughnessFactor(.48).setBaseColorFactor([.055,.059,.063,1])}
  else {m.setMetallicFactor(inside.has(name)?0:.2).setRoughnessFactor(inside.has(name)?.85:.42)}
 }
 // Remove the old scene hierarchy, then rebuild directly in metres.
 for(const n of r.listNodes())n.dispose();
 const wheelNames=['wheel_fl','wheel_fr','wheel_rl','wheel_rr'];
 const wheelGroups=wheelNames.map(name=>doc.createNode(name));wheelGroups.forEach(n=>s.addChild(n));
 let total=0;const countLog=[];
 for(const a of parts){
  const wheel=/rim/.test(a.name),buckets=Array.from({length:wheel?4:1},()=>[]);
  const xyz=a.xyz;
  for(let i=0;i<xyz.length;i+=3){xyz[i]=(xyz[i]-cx)*scale;xyz[i+1]=(xyz[i+1]-cy)*scale;xyz[i+2]=(xyz[i+2]-cz)*scale}
  for(let i=0;i<a.idx.length;i+=3){const ids=[a.idx[i],a.idx[i+1],a.idx[i+2]],x=ids.reduce((t,k)=>t+xyz[k*3],0)/3,z=ids.reduce((t,k)=>t+xyz[k*3+2],0)/3;const b=wheel?(z>0?0:2)+(x>0?1:0):0;buckets[b].push(...ids)}
  let after=0;
  for(let j=0;j<buckets.length;j++){
   const src=buckets[j];if(!src.length)continue;
   const pos=[],nor=[],uv=[],ix=[],keys=new Map();const textured=!!a.m.getBaseColorTexture();
   for(const k of src){
    const p=Array.from(xyz.subarray(k*3,k*3+3)),n=Array.from(a.norm.subarray(k*3,k*3+3)),u=Array.from(a.UV.subarray(k*2,k*2+2));
    const key=[...p.map(v=>Math.round(v*1e5)),...n.map(v=>Math.round(v*2000)),...(textured?u.map(v=>Math.round(v*1e5)):[])].join(',');
    let i=keys.get(key);if(i===undefined){i=pos.length/3;keys.set(key,i);pos.push(...p);nor.push(...n);if(textured)uv.push(...u)}ix.push(i);
   }
   let index=new Uint32Array(ix),P=new Float32Array(pos),N=new Float32Array(nor),UV=new Float32Array(uv);
   const isPaint=paintNames.has(a.name),detail=inside.has(a.name)||a.name==='Meshespillars1Mtl'||a.name==='Mesheslight51Mtl'||a.name==='Meshesled111Mtl'||a.name==='Meshesled11Mtl';
   const factor=low?(isPaint?.49:wheel?.23:detail?.12:.30):(isPaint?1:wheel?.75:detail?.30:.70);
   if(factor<1&&index.length>120){
    const attr=new Float32Array(P.length/3*(textured?5:3));for(let i=0;i<P.length/3;i++){attr.set(N.subarray(i*3,i*3+3),i*(textured?5:3));if(textured)attr.set(UV.subarray(i*2,i*2+2),i*5+3)}
    const [i]=MeshoptSimplifier.simplifyWithAttributes(index,P,3,attr,textured?5:3,textured?[.65,.65,.65,.12,.12]:[.85,.85,.85],null,Math.max(36,Math.round(index.length*factor/3)*3),low?.035:.012,['Permissive']);
    index=i;
   }
   // Compact vertices without altering their original normals.
   const map=new Map(),pp=[],nn=[],uu=[],ii=[];for(const k of index){let q=map.get(k);if(q===undefined){q=pp.length/3;map.set(k,q);pp.push(...P.subarray(k*3,k*3+3));nn.push(...N.subarray(k*3,k*3+3));if(textured)uu.push(...UV.subarray(k*2,k*2+2))}ii.push(q)}
   const acc=(name,type,data)=>doc.createAccessor(name).setType(type).setArray(data).setBuffer(buffer);
   const prim=doc.createPrimitive().setAttribute('POSITION',acc('position','VEC3',new Float32Array(pp))).setAttribute('NORMAL',acc('normal','VEC3',new Float32Array(nn))).setIndices(acc('indices','SCALAR',pp.length/3<65536?new Uint16Array(ii):new Uint32Array(ii))).setMaterial(a.m);if(textured)prim.setAttribute('TEXCOORD_0',acc('uv','VEC2',new Float32Array(uu)));
   const node=doc.createNode(a.name+(wheel?'_'+wheelNames[j]:'')).setMesh(doc.createMesh(a.name).addPrimitive(prim));
   (wheel?wheelGroups[j]:s).addChild(node);after+=ii.length/3;total+=ii.length/3;
  }
  countLog.push([a.name,a.idx.length/3,after]);
 }
 console.log(low?'LOW':'HIGH',total,countLog);
 await doc.transform(prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'jpeg',resize:[low?256:512,low?256:512]}),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:12,quantizeTexcoord:12}));
 await io.write(output+'/'+(low?'bmw-m4-low.glb':'bmw-m4.glb'),doc);
}
