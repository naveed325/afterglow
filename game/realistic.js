/* Afterglow's original Boreal Underpass. All geometry is scenery; the shared
 * road centerline, playable width, timing and multiplayer state are unchanged. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const standard = o => new T.MeshStandardMaterial(o);
  const basic = o => new T.MeshBasicMaterial(o);
  const box = new T.BoxGeometry(1, 1, 1);
  function buildTunnel({scene,P,RT,Tangent,HW,DS,start,end,canvas,photoTexture,assets,blob,noR}) {
    const root = new T.Group();
    root.name = 'Boreal Underpass — architectural geometry';
    scene.add(root);
    const makeTex = (w,h,draw) => {
      const t = new T.CanvasTexture(canvas(w,h,draw));
      t.wrapS=t.wrapT=T.RepeatWrapping; t.anisotropy=8; return t;
    };
    // Deterministic fallback texture, including weathering and formwork pores.
    const fallback = makeTex(512,512,(g,w,h)=>{
      g.fillStyle='#b1b0a8';g.fillRect(0,0,w,h);
      let s=1979;
      const rand=()=>((s=(s*16807)%2147483647)/2147483647);
      for(let i=0;i<14000;i++){
        const v=rand()<.5?25:234;
        g.fillStyle='rgba('+v+','+v+','+v+',.075)';
        g.fillRect(rand()*w,rand()*h,1+rand()*3,1+rand()*4);
      }
      for(let i=0;i<55;i++){
        g.fillStyle='rgba(70,68,62,.025)';g.fillRect(rand()*w,rand()*h,1+rand()*6,24+rand()*120);
      }
    });
    const diffuse=photoTexture(assets.concreteColor,fallback);
    const normal=photoTexture(assets.concreteNormal,null);
    const rough=photoTexture(assets.concreteRough,null);
    const concrete=standard({map:diffuse,normalMap:normal,roughnessMap:rough,normalScale:new T.Vector2(.55,.55),color:0xaeb5b7,roughness:.94,envMapIntensity:.27,side:T.DoubleSide,emissive:0xffffff,emissiveMap:diffuse,emissiveIntensity:.19,vertexColors:true});
    // Diffuse bounce from the lamps is baked at the cross-section vertices.
    // This ensures the architecture is readable even in the low-cost preset.
    concrete.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=vColor;');
    };
    const tile=makeTex(512,256,(g,w,h)=>{
      g.fillStyle='#263138';g.fillRect(0,0,w,h);
      for(let y=0;y<4;y++)for(let x=-1;x<8;x++){
        const X=x*64+(y%2)*32, Y=y*64;
        const q=g.createLinearGradient(0,Y,0,Y+64);
        q.addColorStop(0,'#d7d9d2');q.addColorStop(.1,'#c6cbc5');q.addColorStop(1,'#9fa9a8');
        g.fillStyle=q;g.fillRect(X+1,Y+1,62,62);
        g.fillStyle='#ffffff44';g.fillRect(X+2,Y+2,60,2);
      }
      // Small damp discoloration at the grout line.
      g.fillStyle='#45514c40';g.fillRect(0,h-14,w,14);
    });
    const ceramic=standard({map:tile,color:0xbec9c6,roughness:.52,metalness:.05,envMapIntensity:.45,emissive:0xffffff,emissiveMap:tile,emissiveIntensity:.13,vertexColors:true,side:T.DoubleSide});
    const dark=standard({color:0x343d42,roughness:.75,metalness:.36,envMapIntensity:.35,emissive:0x161b20,emissiveIntensity:.22,side:T.DoubleSide});
    const duct=standard({color:0x838d90,metalness:.77,roughness:.42,envMapIntensity:.56,emissive:0x22252a,emissiveIntensity:.2});
    const rail=standard({color:0x9da7a9,metalness:.76,roughness:.33,envMapIntensity:.5,side:T.DoubleSide});
    const amber=standard({color:0xd5a94d,roughness:.6,emissive:0xe2a64d,emissiveIntensity:.22,side:T.DoubleSide});
    const laneLamp=basic({color:0xfff6df});
    const coolLamp=basic({color:0xe4edf5});
    const gasket=standard({color:0x303a3d,roughness:.88,side:T.DoubleSide});
    const curb=standard({color:0xb5b4a9,roughness:.86,map:diffuse,normalMap:normal,normalScale:new T.Vector2(.3,.3),emissive:0x6e716c,emissiveIntensity:.14,side:T.DoubleSide});
    const paint=standard({color:0xb6a06b,roughness:.78,emissive:0x8c722d,emissiveIntensity:.18,side:T.DoubleSide});

    // All ribbons follow the original sampled spline. Subdivide along-track to
    // avoid gaps at tight curves; UV units are measured in metres, not stretches.
    const section= i => {
      const a=Math.floor(i),f=i-a,b=Math.min(end,a+1);
      return {p:P[a].clone().lerp(P[b],f),r:RT[a].clone().lerp(RT[b],f).normalize()};
    };
    const ribbon = (profile,material,scale=2.71) => {
      const p=[],uv=[],colors=[],ix=[],n=profile.length;
      const across=[0];
      for(let k=1;k<n;k++)across.push(across[k-1]+Math.hypot(profile[k][0]-profile[k-1][0],profile[k][1]-profile[k-1][1]));
      for(let j=0;j<=2*(end-start);j++){
        const i=start+j/2,{p:o,r}=section(i);
        const phase=(i-start)%3, light=.66+.34*Math.exp(-(Math.min(phase,3-phase)**2)/.7);
        for(let k=0;k<n;k++){
          const [x,y,shade=1]=profile[k];
          p.push(o.x+r.x*x,o.y+y,o.z+r.z*x);
          uv.push((i-start)*DS/scale,across[k]/scale);
          const c=shade*light;colors.push(c,c,c);
          if(j&&k){const a=(j-1)*n+k-1,b=a+n;ix.push(a,a+1,b,a+1,b+1,b);}
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();
      const m=new T.Mesh(g,material);m.receiveShadow=true;root.add(m);return m;
    };
    const w=HW+1.16, roofY=6.85;
    const shell=ribbon([[-w,0,.62],[-w,2.5,.86],[-w,5.05,1],[-w+1.5,roofY,.9],[-5.9,roofY,.77],[0,roofY,.64],[5.9,roofY,.77],[w-1.5,roofY,.9],[w,5.05,1],[w,2.5,.86],[w,0,.62]],concrete);
    shell.castShadow=true;
    for(const s of [-1,1]){
      ribbon([[s*(w-.025),.24,.65],[s*(w-.025),1.4,.86],[s*(w-.025),2.65,1]],ceramic,2.4);
      ribbon([[s*(w-.06),2.63],[s*(w-.06),2.83]],paint);
      ribbon([[s*(HW+.025),0],[s*(HW+.025),.24],[s*(HW+.18),.33],[s*(w-.04),.33]],curb);
      ribbon([[s*(w-.10),.34],[s*(w-.10),.42]],dark);
      // Guardrail with a pronounced top lip, lower flange, and support brackets.
      ribbon([[s*(HW+.105),.34],[s*(HW+.055),.43],[s*(HW+.025),.57],[s*(HW+.10),.67],[s*(HW+.23),.67]],rail);
      ribbon([[s*(HW+.115),.35],[s*(HW+.115),.45]],dark);
      ribbon([[s*(w-.13),3.53],[s*(w-.18),3.57],[s*(w-.18),3.69],[s*(w-.13),3.73]],duct);
      ribbon([[s*(w-.21),3.79],[s*(w-.28),3.85],[s*(w-.28),3.93],[s*(w-.21),3.99]],dark);
      // Twin narrow ceiling lighting rails, interrupted by structural expansion joints.
      ribbon([[s*4.05,roofY-.12],[s*4.36,roofY-.12]],dark);
    }

    const batches = new Map(), obj=new T.Object3D(), cyl=new T.CylinderGeometry(.5,.5,1,20), ring=new T.TorusGeometry(.5,.055,8,24);
    function item(geo,mat,i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
      const key=geo.uuid+mat.uuid;
      if(!batches.has(key))batches.set(key,{geo,mat,items:[]});
      const p=P[i],r=RT[i],t=Tangent[i];
      obj.position.copy(p).addScaledVector(r,x).addScaledVector(t,z);obj.position.y+=y;
      obj.rotation.set(0,Math.atan2(t.x,t.z),0,'YXZ');obj.rotateX(rx);obj.rotateY(ry);obj.rotateZ(rz);
      obj.scale.set(sx,sy,sz);obj.updateMatrix();batches.get(key).items.push(obj.matrix.clone());
    }
    const b=(...args)=>item(box,...args);
    // Emergency cabinet / exit signs use original vector-like canvas lettering.
    const signTex=makeTex(512,256,(g,w,h)=>{
      g.fillStyle='#15362e';g.fillRect(0,0,w,h);g.strokeStyle='#a0d1b4';g.lineWidth=7;g.strokeRect(8,8,w-16,h-16);
      g.fillStyle='#f2f7e8';g.font='bold 73px sans-serif';g.textAlign='center';g.fillText('EXIT',w/2,98);
      g.font='bold 35px sans-serif';g.fillText('EMERGENCY ACCESS',w/2,154);
      g.beginPath();g.moveTo(w/2+55,202);g.lineTo(w/2-45,202);g.lineTo(w/2-17,181);g.moveTo(w/2-45,202);g.lineTo(w/2-17,222);g.lineWidth=10;g.strokeStyle='#f2f7e8';g.stroke();
    });
    const signMat=basic({map:signTex,side:T.DoubleSide});
    const cabinetTex=makeTex(256,512,(g,w,h)=>{
      g.fillStyle='#58635e';g.fillRect(0,0,w,h);g.fillStyle='#28322f';g.fillRect(12,12,w-24,h-24);
      g.fillStyle='#56756a';g.fillRect(18,18,w-36,h-36);g.fillStyle='#dce9d6';g.fillRect(46,92,w-92,74);
      g.fillStyle='#183b32';g.font='bold 26px sans-serif';g.textAlign='center';g.fillText('SERVICE',w/2,137);
      g.fillStyle='#1a2524';g.fillRect(w-46,h/2,16,52);
    });
    const cabinet=standard({map:cabinetTex,color:0xc7d1cc,roughness:.64,emissiveMap:cabinetTex,emissive:0xffffff,emissiveIntensity:.17,side:T.DoubleSide});
    const panel=new T.PlaneGeometry(1,1);
    for(let i=start;i<=end;i++){
      const step=i-start;
      for(const s of [-1,1]){
        b(dark,i,s*(HW+.21),.30,0,.13,.60,.15);
        if(step%2===0)b(amber,i,s*(HW+.01),.57,0,.04,.10,.19);
        if(step%3===0){
          b(gasket,i,s*(w-.045),3.91,0,.12,1.9,.09);
          b(gasket,i,s*(w-.07),1.43,0,.08,2.2,.06);
          b(dark,i,s*(w-.20),3.66,0,.24,.13,.22);
          b(dark,i,s*(w-.28),3.87,0,.24,.13,.17);
        }
        if(step%12===5){
          b(dark,i,s*(w-.12),1.46,0,.18,2.35,1.3);
          item(panel,cabinet,i,s*(w-.22),1.46,0,1.16,2.21,1,0,-s*Math.PI/2);
          b(dark,i,s*(w-.12),3.16,0,.22,.58,1.26);
          item(panel,signMat,i,s*(w-.245),3.16,0,1.17,.55,1,0,-s*Math.PI/2);
        }
      }
      if(step%3===0 && i<end){
        // Narrow ceiling panel joints and the central service trunk.
        b(gasket,i,0,roofY-.012,0,2*(w-1.55),.025,.065);
        b(dark,i,0,roofY-.08,0,.26,.11,DS*3+.12);
        // Real housings, diffusers and suspension brackets, spaced every ~12 m.
        for(const s of [-1,1]){
          b(dark,i,s*4.2,roofY-.16,0,.67,.25,2.65);
          b(duct,i,s*4.2,roofY-.29,0,.50,.10,2.40);
          b(laneLamp,i,s*4.2,roofY-.36,0,.36,.035,2.24);
          for(const z of [-.88,.88])b(dark,i,s*4.2,roofY-.035,z,.22,.17,.14);
        }
      }
      if(step%9===0){
        // Expansion ribs are close to the concrete shell, never in driving space.
        b(duct,i,0,roofY-.13,0,15.9,.23,.36);
        for(const s of [-1,1]){
          b(duct,i,s*(w-.11),4.8,0,.22,1.8,.32);
          b(duct,i,s*(w-.86),5.93,0,.24,2.08,.32,0,0,s*.68);
        }
      }
      if(step%18===9){
        // Two longitudinal jet fans with rolled rims and a stationary protective grille.
        for(const s of [-1,1]){
          item(cyl,duct,i,s*1.8,roofY-.84,0,1.2,3.6,1.2,Math.PI/2);
          for(const z of [-1.82,1.82]){
            item(ring,rail,i,s*1.8,roofY-.84,z,1.14,1.14,1.14);
            item(cyl,dark,i,s*1.8,roofY-.84,z,1.04,.045,1.04,Math.PI/2);
            item(cyl,rail,i,s*1.8,roofY-.84,z*1.017,.23,.07,.23,Math.PI/2);
            for(let a=0;a<6;a++)b(rail,i,s*1.8,roofY-.84,z*1.017,.85,.033,.032,0,0,a*Math.PI/6);
          }
          for(const z of [-1,1])b(dark,i,s*1.8,roofY-.28,z,.18,.80,.16);
        }
      }
    }
    // Portal frames, with an inset reflective safety marking.
    for(const i of [start,end]){
      for(const s of [-1,1]){
        b(duct,i,s*(w+.24),3.15,0,.82,6.30,1.15);
        b(amber,i,s*(w-.18),2.25,0,.07,3.6,.20);
      }
      b(duct,i,0,roofY+.20,0,2*w+.85,.78,1.15);
      b(coolLamp,i,0,roofY-.15,0,6.5,.08,.24);
    }
    let instances=0;
    for(const {geo,mat,items} of batches.values()){
      const m=new T.InstancedMesh(geo,mat,items.length);items.forEach((a,i)=>m.setMatrixAt(i,a));m.instanceMatrix.needsUpdate=true;m.frustumCulled=false;m.receiveShadow=true;root.add(m);instances+=items.length;
    }
    // Small, non-neon road illumination pools. One merged mesh avoids an
    // expensive point light for each fixture. Real moving local lights fill cars.
    const p=[],uv=[],ix=[];
    for(let i=start;i<end;i+=3)for(const x of [-4.2,4.2]){
      const o=P[i],r=RT[i],t=Tangent[i],n=p.length/3;
      for(const [a,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const q=o.clone().addScaledVector(r,x+a*4.1).addScaledVector(t,z*6.2);
        p.push(q.x,q.y+.033,q.z);uv.push((a+1)/2,(z+1)/2);
      }ix.push(n,n+1,n+2,n,n+2,n+3);
    }
    const pool=new T.BufferGeometry();pool.setAttribute('position',new T.Float32BufferAttribute(p,3));pool.setAttribute('uv',new T.Float32BufferAttribute(uv,2));pool.setIndex(ix);
    const pools=new T.Mesh(pool,basic({map:blob,color:0xf1e8d4,side:T.DoubleSide,opacity:.058,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));pools.renderOrder=1;noR(pools);root.add(pools);
    return {root,instances,fixtures:Math.ceil((end-start)/3)*2,concrete:!!assets.concreteColor?.naturalWidth};
  }
  // Surface-conforming rear brake cooling grilles and split LED lenses. Sample
  // the existing licensed body so the trim follows its curvature rather than
  // floating in front of it. Build/cache the meshes just once for the flagship.
  let rearCache;
  function rearDetails(bodyGeometry,canvas) {
    if(!rearCache){
      const source=new T.Mesh(bodyGeometry,basic({side:T.DoubleSide})),ray=new T.Raycaster();
      const direction=new T.Vector3(0,0,1),origin=new T.Vector3();
      const sample=(x,y,offset)=>{
        ray.set(origin.set(x,y,-3.4),direction);
        const hit=ray.intersectObject(source)[0];
        return [x,y,(hit&&hit.point.z<0?hit.point.z:-2.07)-offset];
      };
      const grilleTex=new T.CanvasTexture(canvas(256,128,(g,w,h)=>{
        g.fillStyle='#11171b';g.fillRect(0,0,w,h);
        const r=8;g.lineWidth=1.7;g.strokeStyle='#6c7478';
        for(let j=-1;j<8;j++)for(let i=-1;i<13;i++){
          const x=i*22+(j%2)*11,y=j*17;g.beginPath();
          for(let k=0;k<6;k++){const a=k*Math.PI/3,xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;k?g.lineTo(xx,yy):g.moveTo(xx,yy)}
          g.closePath();g.stroke();
        }
      }));
      const lip=standard({color:0x20282c,roughness:.42,metalness:.55,envMapIntensity:.54,side:T.DoubleSide});
      const meshMat=standard({map:grilleTex,color:0x788087,roughness:.82,metalness:.38,envMapIntensity:.36,side:T.DoubleSide});
      const led=new T.MeshPhysicalMaterial({color:0x931a13,emissive:0xef3a29,emissiveIntensity:.66,roughness:.19,clearcoat:1,clearcoatRoughness:.09,side:T.DoubleSide});
      const lens=new T.MeshPhysicalMaterial({color:0x251b1c,roughness:.26,metalness:.22,clearcoat:1,side:T.DoubleSide});
      const satin=standard({color:0x737e80,roughness:.36,metalness:.79,side:T.DoubleSide});
      const parts=[];
      const patch=(s,x0,x1,lo,hi,offset,material,n=18,m=5)=>{
        const p=[],uv=[],ix=[];
        for(let i=0;i<=n;i++){const t=i/n,x=s*(x0+(x1-x0)*t),a=lo(t),b=hi(t);
          for(let j=0;j<=m;j++){p.push(...sample(x,a+(b-a)*j/m,offset));uv.push(t,j/m);
            if(i&&j){let k=(i-1)*(m+1)+j-1;ix.push(k,k+1,k+m+1,k+1,k+m+2,k+m+1)}
          }
        }
        const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();parts.push([geo,material]);
      };
      for(const s of [-1,1]){
        // Scooped trapezoid brake ducts with a real mesh pattern, a narrow trim
        // border and three raised horizontal air vanes.
        patch(s,.335,.92,t=>.481+.055*t,t=>.682-.01*t,.009,lip);
        patch(s,.36,.893,t=>.50+.052*t,t=>.666-.012*t,.013,meshMat);
        for(const y of [.534,.583,.632])patch(s,.372,.88,t=>y+.012*t,t=>y+.019+.012*t,.022,lip,16,1);
        patch(s,.375,.87,t=>.669-.012*t,t=>.676-.013*t,.023,satin,18,1);
        // Separate twin-blade headlamp-style rear light lenses. Far less
        // saturated than the old continuous glowing band.
        patch(s,.385,.88,t=>.750+.011*t,t=>.825-.018*t,.026,lens);
        for(const y of [.764,.801])patch(s,.412,.856,t=>y-.013*t,t=>y+.014-.013*t,.032,led,16,1);
      }
      rearCache=parts;
      source.material.dispose();
    }
    const group=new T.Group();group.name='Kestrel R contoured cooling ducts and LED blades';
    for(const [geo,mat] of rearCache){const m=new T.Mesh(geo,mat);m.receiveShadow=true;group.add(m)}
    return group;
  }
  window.AGRealistic={buildTunnel,rearDetails};
})();
