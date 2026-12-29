import assert from 'node:assert/strict';
import test from 'node:test';
import '../../game/performance.js';
const make=()=>globalThis.AGPerformance.governor();
test('sustained slow frames reduce quality in bounded steps',()=>{
 const g=make();for(let i=0;i<300;i++)g.observe(40);assert.equal(g.level,4);assert.equal(g.profile.ao,false);assert.equal(g.profile.reflection,0);
});
test('hysteresis keeps one frame stall from dropping quality and slowly recovers',()=>{
 const g=make();for(let i=0;i<100;i++)g.observe(16.7);g.observe(180);for(let i=0;i<70;i++)g.observe(16.7);assert.equal(g.level,0);
 for(let i=0;i<300;i++)g.observe(40);assert.equal(g.level,4);
 for(let i=0;i<110;i++)g.observe(16.7);assert.equal(g.level,4);
 for(let i=0;i<2500;i++)g.observe(16.7);assert.equal(g.level,0);assert.equal(g.max,4);
});
test('reset keeps the selected profile independent of live budget',()=>{
 const g=make();for(let i=0;i<80;i++)g.observe(48);assert.ok(g.level>0);g.reset();assert.equal(g.level,0);assert.equal(g.max,0);
});
