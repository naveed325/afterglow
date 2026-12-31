/* Frame-time governor. Changes rendering only, never simulation or selected preset. */
(function(root){
  'use strict';
  const levels=[
    {scale:1, reflection:1, interval:3, shadows:3, ao:true, bloom:.78},
    {scale:.88, reflection:.8, interval:4, shadows:4, ao:true, bloom:.65},
    {scale:.78, reflection:.58, interval:5, shadows:5, ao:false, bloom:.56},
    {scale:.69, reflection:.42, interval:7, shadows:7, ao:false, bloom:.45},
    {scale:.60, reflection:0, interval:9, shadows:9, ao:false, bloom:.4}
  ];
  function governor(){
    let level=0,elapsed=0,n=0,slow=0,fast=0,hold=0,stable=0,fps=0,max=0;
    const clear=()=>{elapsed=n=slow=fast=0};
    return {
      reset(){level=max=hold=stable=fps=0;clear()},
      observe(ms){
        if(!Number.isFinite(ms)||ms<5){clear();stable=0;return false}
        ms=Math.min(250,ms);
        if(hold>0){hold-=ms;return false}
        elapsed+=ms;n++;if(ms>23)slow++;if(ms<19)fast++;
        if(elapsed<750||n<8)return false;
        fps=Math.round(n*1000/elapsed);
        const overloaded=fps<43||slow/n>.55,headroom=fps>=55&&fast/n>.9;
        let next=level;
        if(overloaded){next=Math.min(4,level+1);stable=0}
        else if(headroom){stable+=elapsed;if(stable>=6500){next=Math.max(0,level-1);stable=0}}
        else stable=0;
        clear();
        if(next===level)return false;
        level=next;max=Math.max(max,level);hold=1400;return true
      },
      get level(){return level},get max(){return max},get fps(){return fps},get profile(){return levels[level]}
    }
  }
  function partition(scene,T){
    const sources=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.count>=64&&!o.instanceColor)sources.push(o)});
    const chunks=[],matrix=new T.Matrix4(),tmp=new T.Box3(),center=new T.Vector3();
    for(const source of sources){
      if(!source.geometry.boundingBox)source.geometry.computeBoundingBox();
      const bins=new Map();
      for(let i=0;i<source.count;i++){
        source.getMatrixAt(i,matrix);center.setFromMatrixPosition(matrix);
        const key=Math.floor(center.x/180)+':'+Math.floor(center.z/180);
        if(!bins.has(key))bins.set(key,{matrices:[],box:new T.Box3()});
        const bin=bins.get(key);bin.matrices.push(matrix.clone());bin.box.union(tmp.copy(source.geometry.boundingBox).applyMatrix4(matrix));
      }
      if(bins.size<2)continue;
      // Keep the source object as the parent: its visibility, transform and
      // shared material still follow the original lighting/preset controls.
      for(const {matrices,box} of bins.values()){
        const m=new T.InstancedMesh(source.geometry,source.material,matrices.length);
        m.layers.mask=source.layers.mask;m.castShadow=source.castShadow;m.receiveShadow=source.receiveShadow;
        m.customDepthMaterial=source.customDepthMaterial;m.customDistanceMaterial=source.customDistanceMaterial;
        m.renderOrder=source.renderOrder;m.frustumCulled=false;matrices.forEach((mat,i)=>m.setMatrixAt(i,mat));m.instanceMatrix.needsUpdate=true;
        source.add(m);chunks.push({source,m,box});
      }
      source.count=0;
    }
    const world=new T.Box3();
    return {
      update(camera,day,level){
        const distance=(day?470:310)-level*(day?45:28);
        let visible=0,instances=0;
        for(const q of chunks){
          world.copy(q.box).applyMatrix4(q.source.matrixWorld);
          q.m.visible=world.distanceToPoint(camera.position)<distance;
          if(q.m.visible){visible++;instances+=q.m.count}
        }
        return {visible,instances,total:chunks.length};
      },
      get total(){return chunks.length}
    }
  }
  root.AGPerformance={governor,levels,partition};
})(typeof window!=='undefined'?window:globalThis);
