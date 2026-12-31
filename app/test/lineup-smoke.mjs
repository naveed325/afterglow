// Real browser smoke test. npm run build -- solo; AFTERGLOW_CHROMIUM=... node test/lineup-smoke.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=path.resolve(fileURLToPath(new URL('../www/',import.meta.url)));
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),file=path.resolve(root,url.pathname==='/'?'index.html':url.pathname.slice(1));if(!file.startsWith(root+path.sep))throw Error('path');res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'application/javascript','.json':'application/json','.jpg':'image/jpeg','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
const labels=['BMW M4','Mercedes-AMG C 63','Audi R8','Volkswagen Golf R'],errors=[];
try{
 browser=await chromium.launch({executablePath:process.env.AFTERGLOW_CHROMIUM||undefined,args:process.env.AFTERGLOW_SOFTWARE_GL?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const page=await browser.newPage({viewport:{width:720,height:405},deviceScaleFactor:1});
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message)});page.on('console',m=>{if(/WebGL|THREE|shader|framebuffer|GL_INVALID/i.test(m.text())){if(m.type()==='error'||/GL_INVALID/i.test(m.text()))errors.push(m.text());console.error(m.type(),m.text().slice(0,600))}});
 await page.addInitScript(q=>{localStorage.setItem('ag_gfx',String(q));localStorage.setItem('ag_sceneTheme',JSON.stringify('circuit'));localStorage.setItem('ag_cam','0')},Number(process.env.AG_TEST_QUALITY||0));
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>window.__g||document.querySelector('#lt')?.textContent.includes('could not'),null,{timeout:120000});
 assert.ok(await page.evaluate(()=>!!window.__g),JSON.stringify(errors)+': '+await page.locator('#lt').textContent());
 await page.evaluate(()=>__g.stop());
 assert.deepEqual(await page.evaluate(()=>__g.CARS.map(c=>c.n)),labels);
 const catalog=await page.evaluate(()=>{const a=AGVehicles.info(0);return{high:a?.hi.stats,low:a?.low?.stats,hdr:__g.graphics.vehicle.studioHDR}});assert.equal(catalog.high.race,true,JSON.stringify(catalog));assert.equal(catalog.high.wheels.length,4);assert.equal(catalog.low.ai,true);assert.equal(catalog.hdr,true);console.log('PASS: high/low BMW GLBs, 4 wheels each, studio HDR',catalog.high.triangles,catalog.low.triangles);
 const capture=async name=>{
  const v=await page.evaluate(()=>{__g.draw();const gl=__g.R.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,p=new Uint8Array(w*h*4),before=gl.getError();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);let min=255,max=0;for(let i=0;i<p.length;i+=80){const x=(p[i]+p[i+1]+p[i+2])/3;min=Math.min(min,x);max=Math.max(max,x)}let image=null;if(window.__g){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),data=ctx.createImageData(w,h);for(let y=0;y<h;y++)data.data.set(p.subarray((h-y-1)*w*4,(h-y)*w*4),y*w*4);ctx.putImageData(data,0,0);image=c.toDataURL('image/png')}return{range:max-min,before,err:gl.getError(),image}});
  if(process.env.AG_CAPTURES)await fs.writeFile(path.join(process.env.AG_CAPTURES,name+'.png'),Buffer.from(v.image.split(',')[1],'base64'));console.log('Framebuffer',name,v.before,v.err,v.range);assert.equal(v.before,0,JSON.stringify(errors));assert.equal(v.err,0,JSON.stringify(errors));assert.ok(v.range>40,JSON.stringify({name,range:v.range}));
 };
 for(let i=0;i<labels.length;i++){
  const car=await page.evaluate(i=>{__g.pickCar(i);__g.view(1/60);__g.draw();return{label:__g.CARS[i].n,model:__g.studio.scene.getObjectByName(__g.CARS[i].n+(i===0?' — imported model':' — original model'))?.name,triangles:__g.graphics.extreme.heroTriangles}},i);
  assert.equal(car.label,labels[i]);assert.ok(car.model&&car.triangles>25000,JSON.stringify(car));await capture('garage-'+i);console.log('PASS: showroom',car.label,car.triangles);
 }
 // Local import affects only the chosen slot; it can be removed without changing the network roster.
 await page.evaluate(()=>__g.pickCar(1));
 await page.locator('#vehicle-file').setInputFiles({name:'bad.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('bad')});
 await page.waitForFunction(()=>document.querySelector('#vehicle-status').textContent.includes('self-contained'));
 assert.equal(await page.evaluate(()=>AGVehicles.info(1)),null);
 await page.locator('#vehicle-file').setInputFiles(path.resolve(root,'assets/vehicles/bmw-m4-low.glb'));
 await page.waitForFunction(()=>AGVehicles.info(1)?.local===true);
 assert.equal(await page.evaluate(()=>__g.graphics.vehicle.active),true);
 await page.evaluate(()=>document.querySelector('#vehicle-remove').click());assert.equal(await page.evaluate(()=>AGVehicles.info(1)),null);
 console.log('PASS: malformed GLB rejected; valid local file imported and reset');
 const race=await page.evaluate(()=>{__g.pickCar(0);document.querySelector('#start').click();for(let i=0;i<275;i++){__g.step(1/60);__g.view(1/60)}
 const me=__g.me;me.d=260;me.x=0;me.v=42;me.h=0;me.b=0;__g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=me.d+14+i*13;c.x=i%2?-3.3:3.3;c.v=40;c.spin=c.dead=0});for(let i=0;i<9;i++){__g.step(1/60);__g.view(1/60)}__g.hud(.2);__g.draw();return{mode:__g.mode,cars:__g.cars.map(c=>c.m.shape),name:me.m.g.name,speed:me.v,theme:__g.graphics.theme,triangles:__g.graphics.performance.triangles,err:__g.R.getContext().getError(),imported:__g.cars.filter(c=>c.m.imported).length,wheels:me.m.imported?.wheels.length,spin:me.m.imported?.wheels[0]?.spin.rotation.x}
 });
 console.log('Race:',JSON.stringify(race));assert.equal(race.mode,'race');assert.equal(race.cars.length,8);assert.ok(race.cars.every(i=>i>=0&&i<4));assert.equal(race.name,'BMW M4 — imported model');assert.equal(race.err,0);assert.ok(race.imported>=2);assert.equal(race.wheels,4);assert.ok(Math.abs(race.spin)>0);assert.ok(race.speed>0);await capture('race');
 await page.evaluate(()=>{__g.setCam(2);__g.step(1/60);__g.view(1/60);__g.draw();});
 await capture('cockpit');assert.deepEqual(errors,[]);console.log('PASS: eight-car race, all four models, cockpit, no JavaScript or WebGL errors');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
