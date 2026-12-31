/* The home screen's studio: a turntable, softbox lighting, a glossy floor and slow camera moves the player can take over. */
(function(){
 'use strict';
 const T=window.THREE,DB=T.DoubleSide;
 function create({R,canvas}){
  const scene=new T.Scene;scene.background=new T.Color(0x0a0d11);scene.fog=new T.Fog(0x0a0d11,11,30);
  const bar=(s,c,k,x,y,z,w,h,d)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}));m.position.set(x,y,z);s.add(m);return m};
  {const e=new T.Scene;e.background=new T.Color(0x10151a);bar(e,0xfff4e6,3.2,0,7,0,3.4,.2,14);bar(e,0xdfeaff,1.65,-7,5,1,2.1,.2,12);bar(e,0xffe9d6,1.65,7,5,1,2.1,.2,12);bar(e,0x9fb8d6,1.1,-11,2.2,0,.2,2.6,15);bar(e,0xffc79a,.9,11,2.2,0,.2,2.6,15);bar(e,0xffffff,1.2,0,2.4,-12,16,1.1,.2);bar(e,0x8fa6bb,.8,0,2.4,12,13,.8,.2);bar(e,0x14181c,1,0,-2,0,50,.2,50);const p=new T.PMREMGenerator(R),photo=window.AG_ASSETS?.studio;
  if(photo){try{photo.mapping=T.EquirectangularReflectionMapping;scene.environment=p.fromEquirectangular(photo).texture}catch{scene.environment=p.fromScene(e,.012,.1,100).texture}}
  else scene.environment=p.fromScene(e,.012,.1,100).texture;p.dispose()}
  scene.add(new T.HemisphereLight(0xe9eef4,0x30343a,.62));const key=new T.SpotLight(0xfff8ef,1.05,26,.62,.7,1);key.position.set(3.5,7.5,4.5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0006;key.shadow.normalBias=.03;key.shadow.camera.near=2;key.shadow.camera.far=18;scene.add(key,key.target);const rim=new T.SpotLight(0xa9c8ff,1,26,.7,.8,1);rim.position.set(-5,4.5,-6);scene.add(rim,rim.target);
  const tile=new T.CanvasTexture(canvas(512,512,(g,w,h)=>{g.fillStyle='#8b9096';g.fillRect(0,0,w,h);for(let i=0;i<22000;i++){const c=90+Math.random()*90|0;g.fillStyle=`rgba(${c},${c},${c+3},.28)`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}g.strokeStyle='#4b5055';g.lineWidth=3;g.strokeRect(0,0,w,h)}));tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(14,14);tile.anisotropy=8;
  const floor=new T.Mesh(new T.CircleGeometry(30,64),new T.MeshStandardMaterial({map:tile,color:0x383f46,roughness:.55,metalness:.18}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.renderOrder=-1;scene.add(floor);
  const table=new T.Group;scene.add(table);const plate=new T.Mesh(new T.CircleGeometry(3.05,72),new T.MeshStandardMaterial({color:0x303941,roughness:.38,metalness:.36}));plate.rotation.x=-Math.PI/2;plate.position.y=.006;plate.receiveShadow=true;plate.renderOrder=0;table.add(plate);
  const ring=new T.Mesh(new T.RingGeometry(3.05,3.10,96),new T.MeshBasicMaterial({color:new T.Color(2.4,1.25,.6)}));ring.rotation.x=-Math.PI/2;ring.position.y=.012;scene.add(ring);const ring2=new T.Mesh(new T.RingGeometry(3.4,3.415,96),new T.MeshBasicMaterial({color:0x4a545c}));ring2.rotation.x=-Math.PI/2;ring2.position.y=.01;scene.add(ring2);
  // back wall with vertical light fins, and the lamps themselves
  const wall=new T.Mesh(new T.CylinderGeometry(15,15,7,72,1,true),new T.MeshStandardMaterial({color:0x1a1f24,roughness:.75,side:T.BackSide}));wall.position.y=3.4;scene.add(wall);const fin=new T.InstancedMesh(new T.BoxGeometry(.10,5.6,.55),new T.MeshStandardMaterial({color:0x2a3036,roughness:.5,metalness:.3}),72),glow=new T.InstancedMesh(new T.BoxGeometry(.035,5.2,.05),new T.MeshBasicMaterial({color:0xffffff}),72),o=new T.Object3D,col=new T.Color;
  for(let i=0;i<72;i++){const a=i/72*Math.PI*2;o.position.set(Math.sin(a)*14.6,3,Math.cos(a)*14.6);o.rotation.y=a;o.updateMatrix();fin.setMatrixAt(i,o.matrix);const b=a+Math.PI/72;o.position.set(Math.sin(b)*14.85,3,Math.cos(b)*14.85);o.rotation.y=b;o.updateMatrix();glow.setMatrixAt(i,o.matrix);const w=.5+.5*Math.sin(a*2+.6);glow.setColorAt(i,col.setRGB(.30+w*.75,.42+w*.28,.60-w*.22))}for(const m of[fin,glow]){m.frustumCulled=false;scene.add(m)}
  bar(scene,0xfff6ea,2.6,0,5.6,0,1.5,.06,7);bar(scene,0xe8f0ff,1.6,-4,5.2,0,.5,.06,7);bar(scene,0xfff0e0,1.6,4,5.2,0,.5,.06,7);
  let shift=0,car=null,ghost=null,yaw=.78,pitch=.12,held=0,spin=0,drag=null,shot=0,left=8,cur={yaw:.75,pitch:.16,dist:6.3,fov:40,look:.42};
  const SHOTS=[[.78,.12,6.5,40,.57],[2.55,.13,6.3,42,.56],[-.35,.11,6.2,42,.58],[1.57,.12,6.7,38,.58],[3.75,.22,6.6,40,.56]];
  const near=(a,b)=>{let d=(a-b)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return b+d};
  const api={panel:false,scene,show(m){if(ghost)table.remove(ghost);car=m;table.add(m.g);m.g.position.set(0,.012,0);m.g.rotation.set(0,0,0);ghost=null},clear(){if(ghost)table.remove(ghost);ghost=car=null},
   down(x,y){drag=[x,y,yaw,pitch]},move(x,y){if(!drag)return;yaw=drag[2]-(x-drag[0])*.009;pitch=Math.max(.02,Math.min(1.1,drag[3]+(y-drag[1])*.006));held=7},up(){drag=null},
   view(cam,dt){spin+=dt*(held>0?0:.10);table.rotation.y=spin;held-=dt;left-=dt;if(left<0){left=8;if(held<=0){shot=(shot+1)%SHOTS.length}}const s=SHOTS[shot],port=cam.aspect<1,e=1-Math.exp(-dt*(held>0?12:1.1));if(held>0){cur.yaw+=(near(yaw,cur.yaw)-cur.yaw)*e;cur.pitch+=(pitch-cur.pitch)*e}else{cur.yaw+=(near(s[0]+spin,cur.yaw)-cur.yaw)*e;cur.pitch+=(s[1]-cur.pitch)*e;yaw=cur.yaw;pitch=cur.pitch}cur.dist+=(s[2]*(port?1.5:1)-cur.dist)*e;cur.fov+=(s[3]-cur.fov)*e;cur.look+=(s[4]-cur.look)*e;
    const c=Math.cos(cur.pitch);cam.position.set(Math.sin(cur.yaw)*c*cur.dist,Math.max(.32,.5+Math.sin(cur.pitch)*cur.dist),Math.cos(cur.yaw)*c*cur.dist);cam.fov=port?54:cur.fov;cam.up.set(0,1,0);const want=api.panel&&!port?1.25:0;shift+=(want-shift)*Math.min(1,dt*5);cam.lookAt(Math.cos(cur.yaw)*shift,cur.look-.18,-Math.sin(cur.yaw)*shift);cam.updateProjectionMatrix()}};return api;
 }
 window.AGShowroom={create};
})();
