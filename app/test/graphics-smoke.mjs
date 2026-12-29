// Optional real-browser smoke test: npm run test:graphics
// npx playwright install chromium (or AFTERGLOW_CHROMIUM=/path/to/chromium).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root=fileURLToPath(new URL('../../server/public/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.woff2':'font/woff2','.json':'application/json','.jpg':'image/jpeg'};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    const file=path.resolve(root,name);
    if(!file.startsWith(root))throw new Error('Invalid path');
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
    res.end(await fs.readFile(file));
  }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
let browser;
const errors=[];
try{
  browser=await chromium.launch({
    executablePath:process.env.AFTERGLOW_CHROMIUM||undefined,
    args:process.env.AFTERGLOW_SOFTWARE_GL?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],
  });
  async function boot(options={},webgl1=false,missingAssets=false){
    const page=await browser.newPage(options);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{if(msg.type()==='error'&&/WebGL|THREE|shader|framebuffer/i.test(msg.text()))errors.push(msg.text())});
    if(webgl1)await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args)};
    });
    if(missingAssets)await page.route('**/assets/**',route=>route.abort());
    await page.addInitScript(()=>localStorage.setItem('ag_sceneTheme',JSON.stringify('night')));
    await page.goto(base);
    await page.waitForFunction(()=>window.__g||document.querySelector('#lt').textContent.includes('could not'),null,{timeout:90000});
    assert.equal(await page.evaluate(()=>!!window.__g),true,await page.locator('#lt').textContent());
    await page.evaluate(()=>{__g.stop();__g.view(1/60);__g.draw()});
    assert.equal(await page.locator('#menu').isVisible(),true);
    return page;
  }
  const page=await boot({viewport:{width:960,height:540},deviceScaleFactor:1});
  const assets=await page.evaluate(()=>__g.graphics.assets);
  for(const name of ['asphalt','normal','roughness','night','concrete','kit','rear'])assert.equal(assets[name],true,name+' must load');
  assert.ok(assets.cityInstances>100);
  assert.ok(assets.tunnelInstances>200);
  assert.ok(assets.tunnelFixtures>20);
  // All three bodies can be previewed; only the high-detail Kestrel uses the new kit.
  await page.evaluate(()=>{document.querySelector('#next').click();__g.view(.1);__g.draw()});
  assert.equal(await page.evaluate(()=>__g.graphics.assets.kit),false);
  assert.equal(await page.evaluate(()=>__g.graphics.assets.rear),false);
  await page.evaluate(()=>{document.querySelector('#prev').click();__g.view(.1);__g.draw()});
  assert.equal(await page.evaluate(()=>__g.graphics.assets.kit),true);
  console.log('PASS: bundled photomaterials, architectural tunnel and contour-fit Kestrel R details');
  for(const quality of [0,1,2]){
    await page.evaluate(q=>{document.querySelectorAll('#gfx button')[q].click();__g.view(1/60);__g.draw()},quality);
    const state=await page.evaluate(()=>__g.graphics);
    assert.equal(state.quality,quality);
    assert.ok(state.reflection[0]<=640&&state.reflection[1]<=360);
    if(quality!==2)assert.equal(state.fxaa,true);
  }
  await page.evaluate(()=>{__g.setSky(true);__g.view(1/60);__g.draw();__g.setSky(false);__g.view(1/60);__g.draw()});
  await page.evaluate(()=>{document.querySelector('#start').click();__g.view(1/60);__g.hud(.2);__g.draw()});
  assert.equal(await page.locator('#hud').isVisible(),true);
  assert.equal(await page.locator('#pad').isVisible(),false);
  assert.equal(await page.locator('#controls-hint').isVisible(),true);
  const race=await page.evaluate(()=>{
    for(let i=0;i<720;i++){
      // Include steering changes while moving to test camera behavior.
      if(i===400)__g.inp.steer=.35;
      if(i===480)__g.inp.steer=-.25;
      if(i===570)__g.inp.steer=0;
      __g.step(1/60);__g.view(1/60);
    }
    __g.hud(.2);__g.draw();
    const car=__g.me.f.p.clone();car.y+=.65;car.project(__g.cam);
    return {mode:__g.mode,cars:__g.cars.length,time:__g.time,speed:__g.me.v,screen:[car.x,car.y],glError:__g.R.getContext().getError()};
  });
  assert.equal(race.mode,'race');
  assert.equal(race.cars,8);
  assert.ok(race.time>8);
  assert.ok(race.speed>0);
  assert.ok(race.screen.every(n=>Number.isFinite(n)&&Math.abs(n)<.98),JSON.stringify(race));
  assert.equal(race.glError,0);
  if(process.env.AFTERGLOW_SCREENSHOT)await page.screenshot({path:process.env.AFTERGLOW_SCREENSHOT});
  // Drive the already-started race into the actual underpass, including the
  // tunnel in the user's screenshot. Check the rendered framebuffer itself:
  // a valid GL status alone would miss a black or completely washed-out frame.
  const tunnel=await page.evaluate(()=>{
    const d=__g.tunnelRange[0]+64,me=__g.me;
    me.d=d;me.x=0;me.v=40;me.h=0;me.b=0;me.boost=0;me.mini=0;
    __g.inp.steer=0;__g.inp.drift=false;__g.inp.brake=false;
    __g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=d+10+i*7;c.x=i%2?-3.5:3.5;c.v=40;c.h=c.b=0});
    for(let i=0;i<12;i++){__g.step(1/60);__g.view(1/60)}
    const sample=()=>{
      __g.draw();const gl=__g.R.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,p=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);
      let count=0,visible=0,bright=0,min=255,max=0;
      for(let y=Math.floor(h*.15);y<h*.9;y+=12)for(let x=Math.floor(w*.12);x<w*.88;x+=12){const i=4*(y*w+x),v=(p[i]+p[i+1]+p[i+2])/3;count++;if(v>16)visible++;if(v>242)bright++;min=Math.min(min,v);max=Math.max(max,v)}
      return {visible:visible/count,bright:bright/count,range:max-min,error:gl.getError()};
    };
    __g.setSky(false);__g.view(1/60);const night=sample(),normalTrail=me.tr.m.visible;
    __g.setSky(true);__g.view(1/60);const day=sample();
    __g.setSky(false);me.boost=1;__g.step(1/60);__g.view(1/60);const boostTrail=me.tr.m.visible;
    me.boost=0;me.mini=0;__g.step(1/60);__g.view(1/60);__g.hud(.2);__g.draw();
    return {night,day,normalTrail,boostTrail,d:me.d};
  });
  for(const sample of [tunnel.night,tunnel.day]){
    assert.equal(sample.error,0);
    assert.ok(sample.visible>.7&&sample.bright<.35&&sample.range>35,JSON.stringify(sample));
  }
  assert.equal(tunnel.normalTrail,false);
  assert.equal(tunnel.boostTrail,true);
  if(process.env.AFTERGLOW_TUNNEL_SCREENSHOT)await page.screenshot({path:process.env.AFTERGLOW_TUNNEL_SCREENSHOT});
  console.log('PASS: real day/night tunnel framebuffer, restrained ordinary lights and boost-only streaks');
  await page.close();
  console.log('PASS: desktop quality modes, day/night switching, race, camera framing, desktop controls');
  const extreme=await boot({viewport:{width:960,height:540},deviceScaleFactor:1});
  await extreme.evaluate(()=>document.querySelector('[data-q="4"]').click());
  await extreme.waitForFunction(()=>__g.graphics.quality===4&&__g.graphics.extreme.heroReady,null,{timeout:90000});
  const ultra=await extreme.evaluate(()=>{__g.view(1/60);__g.draw();return {gfx:__g.graphics,ao:__g.sampleAO(),gl:__g.R.getContext().getError()}});
  assert.equal(ultra.gl,0);
  assert.equal(ultra.gfx.extreme.ao,true);assert.equal(ultra.gfx.extreme.shadow,true);
  assert.ok(ultra.gfx.extreme.aoFrames>0);assert.ok(ultra.gfx.extreme.heroTriangles>100000);
  assert.equal(ultra.gfx.extreme.facades,true);assert.ok(ultra.gfx.extreme.scenery>50);
  assert.ok(ultra.gfx.reflection[0]>640&&ultra.gfx.reflection[0]<=1536);
  // Non-uniform AO is evidence of rendered contact shading, not an empty pass.
  assert.ok(ultra.ao.max-ultra.ao.min>7&&ultra.ao.mean>100,JSON.stringify(ultra.ao));
  // Select all three detailed source bodies, then return to the Kestrel.
  for(let i=0;i<3;i++){await extreme.evaluate(()=>{document.querySelector('#next').click();__g.view(.1);__g.draw()});assert.ok(await extreme.evaluate(()=>__g.graphics.extreme.heroTriangles>100000))}
  if(process.env.AFTERGLOW_EXTREME_MENU)await extreme.screenshot({path:process.env.AFTERGLOW_EXTREME_MENU});
  const xtRace=await extreme.evaluate(()=>{
    document.querySelector('#start').click();for(let i=0;i<470;i++){__g.step(1/60);__g.view(1/60)}
    const me=__g.me;me.d=52;me.x=0;me.v=40;me.b=.56;me.h=-.08;me.spin=me.dead=0;
    __g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=140+i*12;c.x=i%2?3:-3;c.v=40});
    __g.inp.drift=true;__g.inp.steer=.8;
    for(let i=0;i<25;i++){__g.step(1/60);__g.view(1/60)}
    __g.hud(.2);__g.draw();
    const drift=__g.graphics.extreme.drift,verts=me.m.b.getObjectByName('paint').geometry.attributes.position.count;
    __g.inp.drift=false;__g.inp.steer=0;me.boost=1;
    __g.step(1/60);__g.view(1/60);__g.draw();
    return {drift,verts,boost:me.m.fl.visible&&me.m.fl.name.includes('dimensional exhaust'),gl:__g.R.getContext().getError(),mode:__g.mode};
  });
  assert.equal(xtRace.mode,'race');assert.equal(xtRace.gl,0);assert.ok(xtRace.verts>20000);
  assert.ok(xtRace.drift.smoke>0&&xtRace.drift.marks>0,JSON.stringify(xtRace));
  assert.equal(xtRace.boost,true);
  if(process.env.AFTERGLOW_EXTREME_RACE)await extreme.screenshot({path:process.env.AFTERGLOW_EXTREME_RACE});
  const xtTunnel=await extreme.evaluate(()=>{
    const me=__g.me;me.d=__g.tunnelRange[0]+60;me.x=0;me.v=43;me.h=me.b=0;me.boost=me.mini=0;
    __g.cars.filter(c=>c!==me).forEach((c,i)=>{c.d=me.d+10+i*10;c.x=i%2?-3.4:3.4;c.h=c.b=0});
    for(let i=0;i<10;i++){__g.step(1/60);__g.view(1/60)}
    function check(){
      __g.draw();const gl=__g.R.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,p=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);let n=0,visible=0,bright=0;
      for(let y=h*.18|0;y<h*.9;y+=12)for(let x=w*.1|0;x<w*.9;x+=12){const k=4*(y*w+x),v=(p[k]+p[k+1]+p[k+2])/3;n++;if(v>15)visible++;if(v>242)bright++}
      return {visible:visible/n,bright:bright/n,error:gl.getError()};
    }
    __g.setSky(true);__g.view(1/60);const day=check();
    __g.setSky(false);__g.view(1/60);__g.hud(.2);const night=check();return {day,night};
  });
  for(const a of [xtTunnel.day,xtTunnel.night]){assert.equal(a.error,0);assert.ok(a.visible>.62&&a.bright<.35,JSON.stringify(a))}
  if(process.env.AFTERGLOW_EXTREME_TUNNEL)await extreme.screenshot({path:process.env.AFTERGLOW_EXTREME_TUNNEL});
  await extreme.close();
  console.log('PASS: Extreme source car, non-uniform SSAO, higher-resolution reflections, PBR facades, boost jets, skid smoke and day/night tunnel');
  const mobile=await boot({viewport:{width:390,height:844},deviceScaleFactor:1.5,hasTouch:true,isMobile:true});
  await mobile.evaluate(()=>{document.querySelector('#start').click();__g.view(1/60);__g.hud(.2);__g.draw()});
  assert.equal(await mobile.locator('#app').evaluate(el=>el.classList.contains('rot')),true);
  assert.equal(await mobile.locator('#pad').isVisible(),true);
  assert.equal(await mobile.locator('#drift').isVisible(),true);
  assert.equal(await mobile.locator('#controls-hint').isVisible(),false);
  assert.equal(await mobile.evaluate(()=>__g.graphics.quality),0);
  assert.equal(await mobile.evaluate(()=>__g.R.getContext().getError()),0);
  await mobile.close();
  console.log('PASS: portrait phone rotation, smooth quality, touch controls');
  const fallback=await boot({viewport:{width:720,height:480}},true);
  assert.equal(await fallback.evaluate(()=>__g.graphics.hdr),false);
  assert.equal(await fallback.evaluate(()=>__g.graphics.fxaa),true);
  await fallback.evaluate(()=>{document.querySelector('[data-q="4"]').click();__g.view(1/60);__g.draw()});
  assert.equal(await fallback.evaluate(()=>__g.graphics.quality),2);
  assert.equal(await fallback.evaluate(()=>__g.graphics.extreme.ao),false);
  assert.equal(await fallback.evaluate(()=>__g.R.getContext().getError()),0);
  await fallback.close();
  console.log('PASS: WebGL1 low-dynamic-range fallback');
  const offline=await boot({viewport:{width:720,height:480}},false,true);
  const offlineAssets=await offline.evaluate(()=>__g.graphics.assets);
  for(const name of ['asphalt','normal','roughness','night','concrete'])assert.equal(offlineAssets[name],false);
  assert.equal(offlineAssets.kit,true);
  assert.equal(offlineAssets.rear,true);
  assert.ok(offlineAssets.tunnelInstances>200);
  assert.ok(offlineAssets.cityInstances>100);
  await offline.evaluate(()=>document.querySelector('[data-q="4"]').click());
  await offline.waitForFunction(()=>__g.graphics.quality===4,null,{timeout:90000});
  assert.equal(await offline.evaluate(()=>__g.graphics.extreme.heroReady),false);
  assert.equal(await offline.evaluate(()=>__g.graphics.extreme.heroTriangles),0);
  assert.equal(await offline.evaluate(()=>__g.graphics.extreme.ao),true);
  assert.equal(await offline.evaluate(()=>__g.R.getContext().getError()),0);
  await offline.close();
  console.log('PASS: asset load failure keeps procedural graphics and track playable');
  assert.deepEqual(errors,[]);
}catch(err){
  console.error(errors);
  throw err;
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
