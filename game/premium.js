/* Afterglow original premium visual pack. The shared track, physics and networking
 * stay in index.html. Geometry here is cosmetic and cannot affect race state. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const mat = o => new T.MeshStandardMaterial(o);
  const phys = o => new T.MeshPhysicalMaterial(o);
  let sharedKit;

  function carbonMaterial() {
    const m = phys({color: 0x182029, metalness: .48, roughness: .34, clearcoat: 1, clearcoatRoughness: .12});
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 agCarbon;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nagCarbon = position;');
      sh.fragmentShader = 'varying vec3 agCarbon;\n' + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
         vec2 uv=vec2(agCarbon.x+agCarbon.z*.73,agCarbon.y+agCarbon.z*.69)*110.;
         float a=sin(uv.x*3.1416),b=sin(uv.y*3.1416);
         float weave=(a*b*.14+sin((uv.x+uv.y)*1.5708)*.07);
         float aa=1.-smoothstep(.35,1.4,max(fwidth(uv.x),fwidth(uv.y)));
         diffuseColor.rgb*=1.+weave*aa;`);
    };
    return m;
  }

  // Geometry is shared by the garage preview and the player car. The lower-LOD
  // opponents retain their original inexpensive geometry.
  function kitAssets(canvas) {
    if (sharedKit) return sharedKit;
    const parts = [], weave = carbonMaterial();
    const titanium = phys({color:0x7a858d,metalness:1,roughness:.21,clearcoat:.55});
    const black = mat({color:0x070a0e,roughness:.56,metalness:.18});
    const gold = mat({color:0xa59161,metalness:.9,roughness:.27});
    const add=(geometry, material, x=0,y=0,z=0, rx=0,ry=0,rz=0)=>{
      parts.push({geometry,material,position:[x,y,z],rotation:[rx,ry,rz]});
    };
    const bez=(pts,depth)=>{
      const s=new T.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
      return new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:2,steps:1});
    };
    // Shaped front lip and rear diffuser. They sit beneath the existing body,
    // so the original silhouette and collision envelope are preserved.
    add(bez([[-.96,.15],[-.74,.105],[.74,.105],[.96,.15],[.82,.21],[-.82,.21]],.15),weave,0,0,2.075);
    add(bez([[-.87,.25],[-.66,.12],[.66,.12],[.87,.25],[.72,.40],[-.72,.40]],.24),weave,0,0,-2.145);
    for(const x of [-.59,-.34,0,.34,.59]){
      add(bez([[0,.12],[.025,.12],[.025,.28],[0,.32]],.38),weave,x,0,-2.15);
    }
    // Twin recessed titanium outlet pairs, darkened bores and rolled rims.
    const ring=new T.TorusGeometry(.077,.012,10,30);
    const bore=new T.CircleGeometry(.074,30);
    const shell=new T.CylinderGeometry(.085,.085,.14,24,1,true);
    for (const x of [-.67,-.48,.48,.67]) {
      add(shell,titanium,x,.325,-2.12,Math.PI/2);
      add(ring,titanium,x,.325,-2.193);
      add(bore,black,x,.325,-2.18,0,Math.PI);
    }
    for (const s of [-1,1]) {
      // Side skirt inserts and restrained bronze edge detail.
      add(new T.BoxGeometry(.085,.085,1.46),weave,s*1.045,.147,-.14);
      add(new T.BoxGeometry(.011,.012,1.40),gold,s*1.095,.171,-.14);
    }
    // Distinct Afterglow rear identification plate (no manufacturer trademark).
    const plate=canvas(512,128,(g,w,h)=>{
      g.fillStyle='#0d1520';g.fillRect(0,0,w,h);
      g.strokeStyle='#647582';g.lineWidth=6;g.strokeRect(6,6,w-12,h-12);
      g.fillStyle='#dce9ef';g.font='800 58px "Saira Condensed",sans-serif';
      g.textAlign='center';g.textBaseline='middle';g.fillText('KESTREL R',w/2,h/2+2);
      g.fillStyle='#db8c50';g.fillRect(20,24,4,h-48);g.fillRect(w-24,24,4,h-48);
    });
    const plateTex=new T.CanvasTexture(plate);
    add(new T.BoxGeometry(.49,.115,.025),black,0,.535,-2.145);
    add(new T.PlaneGeometry(.465,.105),new T.MeshBasicMaterial({map:plateTex}),0,.535,-2.161,0,Math.PI);
    sharedKit={parts,weave,titanium,gold};
    return sharedKit;
  }

  function kestrelKit(canvas) {
    const group=new T.Group(),assets=kitAssets(canvas);
    group.name='Kestrel R carbon aero and titanium exhaust';
    for(const p of assets.parts){
      const m=new T.Mesh(p.geometry,p.material);
      m.position.fromArray(p.position);m.rotation.set(...p.rotation);
      m.castShadow=m.receiveShadow=true;group.add(m);
    }
    return {group,carbon:assets.weave};
  }

  // Cosmetic street architecture. Every prop is batched by material using one
  // instanced draw per material; no per-frame geometry or independent physics.
  function cityDetails({scene,P,RT,Tangent,K,N,HW,coast,isTunnel,placed,clear}) {
    const root=new T.Group();root.name='Grand Prix boulevard scenery';scene.add(root);
    const metal=mat({color:0x36444b,roughness:.51,metalness:.65});
    const alloy=mat({color:0x89999d,roughness:.3,metalness:.77});
    const glass=phys({color:0x537a8a,roughness:.24,metalness:.58,envMapIntensity:.8,clearcoat:.8});
    const concrete=mat({color:0x73736e,roughness:.88});
    const dark=mat({color:0x1e2931,roughness:.67,metalness:.15});
    const plant=mat({color:0x365732,roughness:.95});
    const warm=mat({color:0xc0a17d,emissive:0xffbd72,emissiveIntensity:.75,roughness:.4});
    const cool=mat({color:0x83c7de,emissive:0x4bc9ff,emissiveIntensity:.5,roughness:.4});
    const batches=new Map(),cube=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,12),leaf=new T.IcosahedronGeometry(.5,1);
    const add=(geo,material,i,x,y,z,w,h,d,roll=0)=>{
      let key=geo.uuid+material.uuid; if(!batches.has(key))batches.set(key,{geo,material,items:[]});
      const base=P[i%N],r=RT[i%N],t=Tangent[i%N],obj=new T.Object3D();
      obj.position.copy(base).addScaledVector(r,x).addScaledVector(t,z);obj.position.y+=y;
      obj.rotation.set(0,Math.atan2(t.x,t.z),roll);obj.scale.set(w,h,d);obj.updateMatrix();
      batches.get(key).items.push(obj.matrix);
    };
    const box=(...a)=>add(cube,...a),post=(...a)=>add(cyl,...a);
    // Two elevated glass footbridges: clear of the entire racing surface.
    // The first is visible along the start straight, making it recognizable.
    const bridge=(i,accent)=>{
      for(const s of [-1,1]){
        for(const z of [-1.8,1.8]){
          box(concrete,i,s*(HW+3),.25,z,1.5,.5,1.5);
          box(metal,i,s*(HW+3),5.25,z,.42,10,.42);
        }
      }
      box(metal,i,0,9.55,0,25.2,.52,4.1);
      box(metal,i,0,12.35,0,25.2,.24,4.1);
      for(const z of [-1.99,1.99]){
        box(glass,i,0,11,z,24.7,2.4,.11);
        box(alloy,i,0,10.1,z,25.0,.10,.15);
        box(alloy,i,0,11.92,z,25.0,.10,.15);
        for(let x=-11;x<=11;x+=2.2)box(metal,i,x,11,z,.09,2.5,.16);
        box(accent,i,0,9.8,z,24.7,.055,.08);
      }
      for(let x=-9;x<=9;x+=3)box(warm,i,x,9.24,0,1.2,.08,.28);
    };
    bridge(17,cool);bridge(Math.round(N*.22),warm);

    // Detail the start district and waterfront promenade without introducing
    // collision objects within the 18-metre-wide playable road.
    for(let i=3;i<N;i+=5){
      if(isTunnel(i))continue;
      for(const s of [-1,1]){
        const nearStart=i<58||i>N-28;
        if(!nearStart&&!coast(i,s))continue;
        post(metal,i,s*(HW+1.35),.52,0,.22,1,.22);
        post(alloy,i,s*(HW+1.35),.98,0,.25,.08,.25);
        post(cool,i,s*(HW+1.35),.83,0,.19,.048,.19);
        if(i%10===3){
          box(concrete,i,s*(HW+4.0),.28,0,1.4,.56,2.45);
          box(dark,i,s*(HW+4.0),.58,0,1.17,.06,2.2);
          for(const z of [-.66,0,.66])add(leaf,plant,i,s*(HW+4.0),.89,z,1.06,.73,.86);
        }
        if(i%15===3){
          box(metal,i,s*(HW+2.25),4.35,0,.16,8.7,.16);
          box(dark,i,s*(HW+2.25),6.9,0,.11,2.6,1.2);
          box(warm,i,s*(HW+2.25),8.56,.2,.22,.22,.54);
        }
      }
    }

    // Curbs and small reflectors on bends make the circuit legible at speed.
    const points=[],colors=[],indices=[];
    const quad=(i,s,c)=>{
      const a=P[i],b=P[(i+1)%N],ar=RT[i],br=RT[(i+1)%N],idx=points.length/3;
      for(const [p,r,x] of [[a,ar,HW-.48],[a,ar,HW-.035],[b,br,HW-.035],[b,br,HW-.48]]){
        points.push(p.x+r.x*s*x,p.y+.024,p.z+r.z*s*x);colors.push(...c);
      }
      indices.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
    };
    for(let i=0;i<N;i++){
      if(Math.abs(K[i])<.0048||isTunnel(i))continue;
      const side=K[i]>0?1:-1, c=i%2===0?[.68,.085,.05]:[.85,.86,.8];
      quad(i,side,c);
      if(i%3===0)box(alloy,i,side*(HW-.20),.035,0,.16,.05,.35);
    }
    if(points.length){
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,mat({vertexColors:true,roughness:.68,side:T.DoubleSide}));
      mesh.receiveShadow=true;root.add(mesh);
    }

    // A sculptural skyline tower, placed only where it clears the track and
    // all existing towers. It is a landmark, not a new race path.
    let site;
    for(let i=38;i<72&&!site;i+=3){
      for(const off of [-84,84,-115,115]){
        const p=P[i],r=RT[i],x=p.x+r.x*off,z=p.z+r.z*off;
        if(clear(x,z,HW+18)&&!placed.some(b=>(x-b[0])**2+(z-b[1])**2<(b[2]+16)**2)){
          site={x,z,y:p.y};break;
        }
      }
    }
    if(site){
      const group=new T.Group();group.name='Orbit observation tower';group.position.set(site.x,site.y-1,site.z);
      const m=(g,ma,y)=>{const o=new T.Mesh(g,ma);o.position.y=y;group.add(o);return o};
      m(new T.CylinderGeometry(10,14,8,8),concrete,4);
      m(new T.CylinderGeometry(4.2,10,74,8),glass,45);
      m(new T.CylinderGeometry(11,4.2,5,12),alloy,84);
      m(new T.CylinderGeometry(11,11,10,12),glass,91.5);
      m(new T.CylinderGeometry(3,11,4,12),metal,98.5);
      m(new T.CylinderGeometry(.22,.7,22,10),alloy,110);
      for(const y of [19,31,43,55,67,87,96]){
        const radius=y<79?9.6-(y-8)*.078:11;
        const o=m(new T.TorusGeometry(radius,.13,6,32),cool,y);o.rotation.x=Math.PI/2;
      }
      for(let i=0;i<8;i++){const a=i*Math.PI/4,o=new T.Mesh(new T.BoxGeometry(.28,66,.28),alloy);o.position.set(Math.cos(a)*6.45,46,Math.sin(a)*6.45);group.add(o)}
      root.add(group);
    }

    for(const {geo,material,items} of batches.values()){
      const m=new T.InstancedMesh(geo,material,items.length);
      items.forEach((matrix,i)=>m.setMatrixAt(i,matrix));m.instanceMatrix.needsUpdate=true;
      m.frustumCulled=false;m.receiveShadow=true;root.add(m);
    }
    return {root,instances:[...batches.values()].reduce((n,b)=>n+b.items.length,0)};
  }

  window.AGPremium={kestrelKit,cityDetails};
})();
