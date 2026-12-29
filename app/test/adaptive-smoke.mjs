// Real browser check for the new performance/FX path.
// Run npm run test:adaptive (standalone build; no multiplayer server required).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const root=path.resolve(fileURLToPath(new URL('../www/',import.meta.url)));
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),file=path.resolve(root,url.pathname==='/'?'index.html':url.pathname.slice(1));
  if(!file.startsWith(root+path.sep)&&file!==path.join(root,'index.html')||file===root)throw Error('Invalid path');
  const ext=path.extname(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'application/javascript','.json':'application/json','.jpg':'image/jpeg','.woff2':'font/woff2'})[ext]||'application/octet-stream'});res.end(await fs.readFile(file));
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
const errors=[];
try{
 browser=await chromium.launch({executablePath:process.env.AFTERGLOW_CHROMIUM||undefined,args:process.env.AFTERGLOW_SOFTWARE_GL?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const page=await browser.newPage({viewport:{width:900,height:506},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|framebuffer/i.test(m.text()))errors.push(m.text())});
 await page.addInitScript(()=>localStorage.setItem('ag_sceneTheme',JSON.stringify('night')));
 await page.goto(base);await page.waitForFunction(()=>window.__g||document.querySelector('#lt').textContent.includes('could not'),null,{timeout:90000});
 assert.ok(await page.evaluate(()=>!!window.__g),await page.locator('#lt').textContent());
 await page.evaluate(()=>{__g.stop();document.querySelector('[data-q="4"]').click()});
 await page.waitForFunction(()=>__g.graphics.quality===4&&__g.graphics.extreme.heroReady,null,{timeout:90000});
 const menu=await page.evaluate(()=>{__g.view(1/60);__g.draw();return {g:__g.graphics,ao:__g.sampleAO(),err:__g.R.getContext().getError(),steering:document.querySelector('#hlp')===null}});
 assert.equal(menu.err,0);assert.equal(menu.steering,true);assert.equal(menu.g.extreme.ao,true);
 assert.equal(menu.g.msaa,false);assert.ok(menu.ao.max-menu.ao.min>7,JSON.stringify(menu.ao));assert.ok(menu.g.extreme.heroTriangles>25000);assert.ok(menu.g.performance.spatial.total>10);
 console.log('PASS: latest manual steering UI, new high-detail German car, single-scene depth AO, spatial batches');
 if(process.env.AG_MENU)await page.screenshot({path:process.env.AG_MENU});
 const full=await page.evaluate(()=>{
   document.querySelector('#start').click();
   for(let i=0;i<245;i++){__g.step(1/60);__g.view(1/60)}
   // Place car in pickup corridor and keep other cars clear; use the unchanged public gameplay API.
   const me=__g.me;me.d=__g.L*.06-9;me.x=0;me.v=36;me.h=me.b=0;me.spin=me.dead=0;
   __g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=me.d+80+i*10;c.x=i%2?-3:3;c.v=36});
   me.slots=['nitro','shield','repair'];me.hp=30;__g.use(me,0);__g.use(me,0);__g.use(me,0);
   me.slots=['bolt','mine','shock'];__g.use(me,0);__g.use(me,0);__g.use(me,0);
   __g.step(1/60);__g.view(1/60);__g.hud(.2);__g.draw();
   const visible=[];__g.scene.traverseVisible(o=>{if(o.name.startsWith('Power effect:')||o.name.startsWith('Power pickup:')||o.name==='Hex-grid energy shield')visible.push(o.name)});
   return {g:__g.graphics,visible,health:me.hp,boost:me.boost,shield:me.shield,mode:__g.mode,err:__g.R.getContext().getError()};
 });
 assert.equal(full.err,0);assert.equal(full.mode,'race');assert.ok(full.health>=89&&full.boost>0&&full.shield>0);
 for(const name of ['Power effect: bolt','Power effect: mine','Power effect: shock','Hex-grid energy shield'])assert.ok(full.visible.includes(name),JSON.stringify(full.visible));
 assert.ok(full.visible.some(s=>s.startsWith('Power pickup:')));assert.ok(full.g.power.activeBursts>=3&&full.g.power.activeBursts<=full.g.power.poolSize);
 assert.equal(full.g.performance.adaptive,true);assert.equal(full.g.extreme.shadow,false);
 console.log('PASS: all 6 power-ups, projectile geometry/shield, bounded burst pool, actual race render');
 if(process.env.AG_RACE)await page.screenshot({path:process.env.AG_RACE});
 const regular=await page.evaluate(()=>{
   const start=__g.graphics.performance.reflectionPasses;__g.draw();__g.draw();__g.draw();__g.draw();
   return {delta:__g.graphics.performance.reflectionPasses-start,g:__g.graphics};
 });
 assert.ok(regular.delta<=2,JSON.stringify(regular));
 const reduced=await page.evaluate(()=>{
   for(let i=0;i<320;i++)__g.budgetSample(40);
   __g.view(1/60);__g.draw();return {g:__g.graphics,err:__g.R.getContext().getError()};
 });
 assert.equal(reduced.err,0);assert.equal(reduced.g.quality,4);assert.equal(reduced.g.performance.level,4);
 assert.ok(reduced.g.performance.scale<full.g.performance.scale);assert.equal(reduced.g.performance.reflection,false);assert.equal(reduced.g.extreme.ao,false);
 assert.ok(reduced.g.performance.spatial.instances<full.g.performance.spatial.instances);
 assert.ok(reduced.g.performance.triangles<full.g.performance.triangles);
 console.log('PASS: reflection cadence, adaptive resolution/SSAO/reflection reduction, quality setting unchanged');
 console.log(JSON.stringify({full:full.g.performance,reduced:reduced.g.performance},null,2));
 if(process.env.AG_REDUCED)await page.screenshot({path:process.env.AG_REDUCED});
 // Recovery is deterministic and gradual, not a preset toggle.
 const recovered=await page.evaluate(()=>{for(let i=0;i<2700;i++)__g.budgetSample(16.7);__g.draw();return __g.graphics});
 assert.equal(recovered.performance.level,0);assert.equal(recovered.quality,4);assert.equal(recovered.extreme.ao,true);assert.equal(recovered.performance.reflection,true);
 assert.deepEqual(errors,[]);
 console.log('PASS: sustained fast frames restore the original rendering budget; no WebGL errors');
 await page.close();
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
