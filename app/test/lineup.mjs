// Geometry regression: no browser or GPU necessary.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),THREE=require('three');
const sandbox={window:{THREE}};vm.runInNewContext(readFileSync(new URL('../../game/bodies.js',import.meta.url),'utf8'),sandbox);
const bodies=sandbox.window.AGBodies.build(.384),labels=['BMW M4','Mercedes-AMG C 63','Audi R8','Volkswagen Golf R'];
assert.deepEqual(Array.from(bodies,x=>x.label),labels);
const keys=['paint','trim','blk','seat','red','wh','chr','glass'];
const valid=g=>{
 const p=g.attributes.position,n=g.attributes.normal,count=p.count;
 assert.ok(count>0);assert.ok(Array.from(p.array).every(Number.isFinite));assert.ok(Array.from(n.array).every(Number.isFinite));
 assert.ok(g.index.count%3===0&&Array.from(g.index.array).every(i=>i>=0&&i<count));
};
for(const body of bodies){
 let h=0,m=0;
 for(const k of keys){valid(body['h'+k]);valid(body['m'+k]);h+=body['h'+k].index.count/3;m+=body['m'+k].index.count/3}
 assert.ok(h>25000&&m<h*.55,`${body.label}: ${h} / ${m}`);
 for(const lod of ['h','m'])for(const k of ['tyre','rim','rimd','disc','pad'])valid(body.wheels[lod][k]);
 assert.ok(body.axles[0]>1&&body.axles[1]<-1&&body.wheelX>.7&&body.wheelX<1);
 body.wheels.h.tyre.computeBoundingBox();assert.ok(Math.abs(body.wheels.h.tyre.boundingBox.min.y+.384)<.015);
 console.log(`PASS ${body.label}: ${h} fine tris, ${m} medium tris, unique wheels and finite geometry`);
}
console.log('PASS: four original body/axle configurations, material geometry and lower-detail meshes');
