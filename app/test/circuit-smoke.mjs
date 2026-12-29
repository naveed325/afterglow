// Original circuit, combat directions, and scenery switching in WebGL.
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
 const page=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/WebGL|THREE|shader|framebuffer/i.test(m.text()))errors.push(m.text())});
 await page.addInitScript(()=>localStorage.setItem('ag_gfx','0'));
 await page.goto(base);await page.waitForFunction(()=>window.__g||document.querySelector('#lt').textContent.includes('unavailable')||document.querySelector('#lt').textContent.includes('could not'),null,{timeout:90000});
 assert.ok(await page.evaluate(()=>!!window.__g),await page.locator('#lt').textContent());
 const circuit=await page.evaluate(()=>{
  __g.stop();__g.view(1/60);__g.draw();
  return {g:__g.graphics,err:__g.R.getContext().getError(),city:__g.scene.getObjectByName('Original urban circuit').visible,manual:!document.querySelector('#hlp')};
 });
 assert.equal(circuit.err,0);assert.equal(circuit.g.theme,'circuit');
 assert.ok(circuit.g.circuit.trees>300&&circuit.g.circuit.terrainVertices>20000);
 assert.equal(circuit.g.performance.reflection,false);assert.equal(circuit.city,false);assert.ok(circuit.manual);
 console.log('PASS: Pinecrest boot, terrain, trees, dry road, manual steering');
 const race=await page.evaluate(()=>{
  document.querySelector('#start').click();
  for(let i=0;i<265;i++){__g.step(1/60);__g.view(1/60)}
  const me=__g.me;me.d=240;me.x=0;me.v=39;me.h=me.b=0;me.spin=me.dead=0;
  __g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=me.d+(i===0?-28:20+i*14);c.x=i%2?-3:3;c.v=39;c.spin=c.dead=0});
  __g.step(1/60);__g.view(1/60);
  me.slots=['bolt','bolt'];__g.aim(false);__g.use(me,0);
  __g.aim(true);__g.use(me,0);
  const shots=__g.shots,aim=document.querySelector('#aim').textContent;
  me.slots=['nitro','shield','repair'];me.hp=30;__g.use(me,0);__g.use(me,0);__g.use(me,0);
  me.slots=['mine','shock'];__g.use(me,0);__g.use(me,0);
  __g.step(1/60);__g.view(1/60);__g.hud(.2);__g.draw();
  const visible=[];__g.scene.traverseVisible(o=>{if(o.name.startsWith('Power effect:')||o.name==='Hex-grid energy shield')visible.push(o.name)});
  const gl=__g.R.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);
  let min=255,max=0;for(let i=0;i<p.length;i+=80){const n=(p[i]+p[i+1]+p[i+2])/3;min=Math.min(min,n);max=Math.max(max,n)}
  let directionCodec=true;for(let i=-1;i<8;i++)for(const dir of [-1,1]){const a=AGPowerFX.decodeTarget(AGPowerFX.encodeTarget(i,dir));directionCodec&&=a.index===i&&a.dir===dir}
  // Capture actual framebuffer (not a concept image), optional.
  const image=document.createElement('canvas');image.width=w;image.height=h;const ctx=image.getContext('2d'),rgba=ctx.createImageData(w,h);for(let y=0;y<h;y++)rgba.data.set(p.subarray((h-y-1)*w*4,(h-y)*w*4),y*w*4);ctx.putImageData(rgba,0,0);
  return {g:__g.graphics,shots,aim,visible,hp:me.hp,boost:me.boost,shield:me.shield,mode:__g.mode,err:gl.getError(),range:max-min,directionCodec,image:image.toDataURL('image/png')};
 });
 const {image,...details}=race;console.log(JSON.stringify(details));
 if(process.env.AG_RACE)await fs.writeFile(process.env.AG_RACE,Buffer.from(image.split(',')[1],'base64'));
 assert.equal(race.mode,'race');assert.equal(race.err,0);assert.ok(race.range>35);assert.ok(race.directionCodec);
 assert.ok(race.shots.some(s=>s.dir===-1&&s.target)&&race.shots.some(s=>s.dir===1&&s.target));assert.equal(race.aim,'AIM REAR');
 assert.ok(race.hp>=89&&race.boost>0&&race.shield>0);
 for(const name of ['Power effect: bolt','Power effect: mine','Power effect: shock','Hex-grid energy shield'])assert.ok(race.visible.includes(name),name);
 assert.ok(race.g.power.activeBursts<=race.g.power.poolSize);
 console.log('PASS: real race framebuffer, all six powers, targets front and rear, network target codec');
 const themes=await page.evaluate(()=>{
  const out=[];for(const theme of ['coast','night','circuit']){__g.setTheme(theme);out.push({theme:__g.graphics.theme,city:__g.scene.getObjectByName('Original urban circuit').visible,circuit:__g.scene.getObjectByName('Pinecrest GP woodland circuit').visible});}return out
 });
 assert.deepEqual(themes,[{theme:'coast',city:true,circuit:false},{theme:'night',city:true,circuit:false},{theme:'circuit',city:false,circuit:true}]);
 assert.deepEqual(errors,[]);
 console.log('PASS: all three theme switches; no JavaScript or WebGL errors');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
