/* Four independently modelled German performance-car interpretations. Original geometry. */
(function(){
 'use strict';
 const T=window.THREE,clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
 // smooth curve through [z,value] points that never overshoots
 const curve=k=>{const n=k.length,d=[],m=[];for(let i=0;i<n-1;i++)d.push((k[i+1][1]-k[i][1])/(k[i+1][0]-k[i][0]));for(let i=0;i<n;i++)m.push(i===0?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]));return z=>{if(z<=k[0][0])return k[0][1];if(z>=k[n-1][0])return k[n-1][1];let i=0;while(z>k[i+1][0])i++;const h=k[i+1][0]-k[i][0],t=(z-k[i][0])/h,a=t*t,b=a*t;return(2*b-3*a+1)*k[i][1]+(b-2*a+t)*h*m[i]+(3*a-2*b)*k[i+1][1]+(b-a)*h*m[i+1]}};
 function make(S,wr,detail=true){
  const WZ=S.axles||[1.285,-1.514],ws=S.wheel||1,WY=wr*ws,AR=S.arch||.452,out={};const part=n=>out[n]||(out[n]={p:[],n:[],i:[]});
  // a grid of points, split by material; normals come from the whole grid so panels stay smooth across the split
  const grid=(P,kind,ref,mirror=true)=>{const a=P.length,b=P[0].length,N=P.map(r=>r.map(()=>[0,0,0]));let s=0;const F=[];
   for(let i=0;i<a-1;i++)for(let j=0;j<b-1;j++)for(const t of[[[i,j],[i+1,j],[i,j+1]],[[i+1,j],[i+1,j+1],[i,j+1]]]){const[A,B,C]=t.map(([x,y])=>P[x][y]),u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[C[0]-A[0],C[1]-A[1],C[2]-A[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(Math.hypot(...n)<1e-9)continue;F.push([t,typeof kind==='string'?kind:kind(i,j)]);for(const[x,y]of t)for(let k=0;k<3;k++)N[x][y][k]+=n[k];s+=n[0]*(A[0]-ref[0])+n[1]*(A[1]-ref[1])+n[2]*(A[2]-ref[2])}
   const f=s<0?-1:1;for(const m of mirror?[1,-1]:[1]){const ids={};for(const[t,k]of F){if(!k)continue;const o=part(k),h=ids[k]||(ids[k]=new Map),q=t.map(([x,y])=>{const key=x*4096+y;let id=h.get(key);if(id===undefined){id=o.p.length/3;h.set(key,id);const p=P[x][y],n=N[x][y],l=Math.hypot(...n)||1;o.p.push(p[0]*m,p[1],p[2]);o.n.push(n[0]*f*m/l,n[1]*f/l,n[2]*f/l)}return id});f*m>0?o.i.push(...q):o.i.push(q[0],q[2],q[1])}}};
  const box=(k,x,y,z,w,h,d,mirror=true)=>{const X=w/2,Y=h/2,Z=d/2,e=.18*Math.min(w,h,d),L=[[-1,-1],[1,-1],[1,1],[-1,1]];for(const[ax,s]of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){const g=[[],[]];for(const u of[0,1])for(const v of[0,1]){const c=[0,0,0],o=[(ax+1)%3,(ax+2)%3],H=[X,Y,Z];c[ax]=s*H[ax];c[o[0]]=(u?1:-1)*(H[o[0]]-e);c[o[1]]=(v?1:-1)*(H[o[1]]-e);g[u].push([c[0]+x,c[1]+y,c[2]+z])}grid(g,k,[x,y,z],mirror)}};
  const tube=(k,x,y,z0,z1,r,n=16)=>{const g=[[],[],[]];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;[[z0,r],[z1,r],[z1+.03,r*.8]].forEach(([z,q],j)=>g[j].push([x+Math.cos(a)*q*1.15,y+Math.sin(a)*q*.85,z]))}grid(g,k,[x,y,(z0+z1)/2])};
  // ---- lower body
  const ys=curve(S.shoulder),yd=curve(S.deck),W=curve(S.plan),yr=curve(S.roof),[zr,zf]=[S.plan[0][0],S.plan[S.plan.length-1][0]],sill=S.sill||.2,RND=.16;
  const end=z=>Math.max(sm(zf-RND,zf,z),1-sm(zr,zr+RND,z)),bend=(x,z)=>{const q=Math.pow(Math.min(1,Math.abs(x)/1.08),2.7);return z-S.sweepF*q*sm(zf-.75,zf,z)+S.sweepR*q*(1-sm(zr,zr+.6,z))};
  const low=z=>{let y=sill+.05*sm(1.75,zf,z)+(S.kick||.10)*(1-sm(zr,-1.85,z));for(const c of WZ){const d=Math.abs(z-c);if(d<AR)y=Math.max(y,WY+Math.sqrt(Math.max(0,AR*AR-d*d)))}return y};
  const side=(z,y)=>{const e=end(z),w=W(z)*(1-.024*e*e),u=clamp((y-sill)/(ys(z)-sill),0,1.05);let x=w*(.965+.034*Math.sin(Math.min(1,u)*Math.PI)-.020*sm(.7,1,u));x+=S.crease*(1-sm(0,.07,Math.abs(y-(ys(z)-.115-.02*z*.3))))*(1-e);x-=S.tuck*(1-sm(.0,.055,Math.abs(y-(sill+.20+.03*z))))*sm(-1.05,-.8,z)*(1-sm(.6,.85,z));
   for(const c of WZ){const d=Math.hypot(z-c,y-WY)-AR;x+=S.flare*Math.exp(-d*d/.014)}return x};
  const NS=detail?18:8,ND=detail?14:7,section=z=>{const a=low(z),s=ys(z)-.03*end(z),r=[];for(let j=0;j<=NS;j++){const y=lerp(a,s,j/NS);r.push([side(z,y),y])}const x=r[NS][0],t=yd(z)-.055*end(z)**2;for(let j=1;j<=ND;j++){const q=j/ND,k=Math.sin(q*Math.PI/2);r.push([x*(1-q)*(1-q*.0)+0,s+(t-s)*Math.pow(k,.62)*(1-.0)])}
   if(S.power)for(let j=NS+1;j<=NS+ND;j++){const X=r[j][0]/x;r[j][1]+=S.power*Math.exp(-((X-.52)**2)/.012)*sm(.9,1.25,z)*(1-sm(1.7,2.15,z))}return r};
  const Z=[];for(let i=0;i<=(detail?96:40);i++)Z.push(lerp(zr,zf,i/(detail?96:40)));for(const c of WZ){for(let k=0;k<=(detail?26:12);k++)Z.push(c+Math.cos(k/(detail?26:12)*Math.PI)*AR*.9999);Z.push(c+AR+.0015,c-AR-.0015)}for(const e of[.03,.06,.1,.13])Z.push(zr+e,zf-e);Z.sort((a,b)=>a-b);const ZZ=Z.filter((z,i)=>!i||z-Z[i-1]>.0008);
  const secs=ZZ.map(section),clad=S.clad;
  grid(ZZ.map((z,i)=>secs[i].map(([x,y])=>[x,y,bend(x,z)])),(i,j)=>{if(S.sideblade&&ZZ[i]<-.74&&ZZ[i]>-1.15&&j>1&&j<NS-1)return'trim';if(j<1&&clad)return'blk';if(j<1&&Math.abs(ZZ[i])<.8)return'trim';if(j>NS&&ZZ[i]>S.roof[0][0]+.12&&ZZ[i]<S.roof[S.roof.length-1][0]-.10)return null;return'paint'},[0,.55,0]);
  // ---- nose and tail panels
  const face=(z,f)=>{const s=section(z),lo=s[0][1],hi=s[s.length-1][1],half=y=>{if(y<=lo)return s[0][0];for(let i=0;i<s.length-1;i++)if(y<=s[i+1][1]+1e-6)return lerp(s[i][0],s[i+1][0],clamp((y-s[i][1])/Math.max(1e-5,s[i+1][1]-s[i][1]),0,1));return 0},B=f>0?S.bulgeF:S.bulgeR,pt=(x,y,o=0)=>{const h=Math.max(.02,half(y)),u=clamp((y-lo)/(hi-lo),0,1);return[x,y,bend(x,z)+f*(B*Math.pow(Math.sin(Math.pow(u,f>0?.8:1.1)*Math.PI),.75)*(1-Math.pow(Math.min(1,Math.abs(x)/h),5))+o)]};return{lo,hi,half,pt}};
  const front=face(zf,1),rear=face(zr,-1);
  for(const q of[front,rear]){const g=[];for(let i=0;i<=18;i++){const y=lerp(q.lo,q.hi,Math.pow(i/18,.9)),h=q.half(y);g.push([]);for(let j=0;j<=14;j++)g[i].push(q.pt(h*Math.sin(j/14*Math.PI/2),y))}grid(g,'paint',[0,.6,0])}
  // shapes laid on those panels: corners given clockwise as [x,y]
  const patch=(q,kind,c,off=.006,nu=14,nv=5,mirror=true)=>{const g=[];for(let i=0;i<=nu;i++){g.push([]);for(let j=0;j<=nv;j++){const u=i/nu,v=j/nv,x=lerp(lerp(c[0][0],c[1][0],u),lerp(c[3][0],c[2][0],u),v),y=lerp(lerp(c[0][1],c[1][1],u),lerp(c[3][1],c[2][1],u),v);g[i].push(q.pt(x,y,off))}}grid(g,kind,[0,.6,0],mirror)};
  const both=(q,k,c,o,a,b)=>patch(q,k,c,o,a,b,true);
  for(const[w,k,c,o]of S.panels)both(w==='f'?front:rear,k,c,o||.006);
  if(S.slats)for(const[y,x0,x1,k,t]of S.slats)both(front,k||'chr',[[x0,y],[x1,y],[x1,y+(t||.012)],[x0,y+(t||.012)]],.014,14,1);
  // ---- cabin
  const zb=S.roof[0][0],za=S.roof[S.roof.length-1][0],rw=S.roofW,NC=detail?20:9,NR=detail?14:7,tall=Math.max(...S.roof.map(k=>k[1])),GZ=[];for(let i=0;i<=(detail?84:34);i++)GZ.push(lerp(zb,za,i/(detail?84:34)));const g=[],belt=z=>Math.min(yd(z),ys(z)+.045);
  const slant=(z,v)=>S.slant*v*Math.exp(-(((z-S.rearPillar)/.42)**2));
  for(const z of GZ){const yb=belt(z)-.012,h=Math.max(.004,yr(z)-yb),q=clamp(h/(tall-yb),0,1),xb=side(z,ys(z))*(S.inset||.93),xr=lerp(xb*.985,rw,Math.pow(q,.9)),r=[];for(let j=0;j<=NC;j++){const v=j/NC;r.push([lerp(xb,xr,v)+.028*q*Math.sin(v*Math.PI),yb+(h-.055*q)*v,z+slant(z,v)])}for(let j=1;j<=NR;j++){const a=j/NR;r.push([xr*(1-a),yb+h-.055*q*Math.pow(1-Math.sin(a*Math.PI/2),2),z+slant(z,1)*(1-a)])}g.push(r)}
  const[dr0,dr1]=S.side,[b0,b1]=S.pillar,ws1=S.screen,rs=S.rearScreen;
  grid(g,(i,j)=>{const z=(GZ[i]+GZ[i+1])/2;if(j<NC){if(j===0)return S.brightline?'chr':'blk';if(z>dr0&&z<dr1){if(j>=NC-1)return'blk';if(z>b0&&z<b1)return'blk';if(S.quarter&&z>S.quarter[0]&&z<S.quarter[1])return'blk';return'glass'}return z>dr1&&z>ws1-.05&&j<3?'blk':S.floating&&z<dr0?(j>NC-3?'paint':'blk'):'paint'}
   if(j<NC+1)return 'blk';if(z>ws1)return'glass';if(z<rs)return'glass';return S.darkRoof?'trim':'paint'},[0,1,-.2]);
  // ---- shut lines, handles, mirrors, skirts
  const strip=(k,pts,w)=>{const a=[[],[]];pts.forEach(([z,y],i)=>{const n=pts[Math.min(i+1,pts.length-1)],p=pts[Math.max(0,i-1)],dz=n[0]-p[0],dy=n[1]-p[1],l=Math.hypot(dz,dy)||1;for(const s of[0,1]){const Z=z+(s?1:-1)*-dy/l*w/2,Y=y+(s?1:-1)*dz/l*w/2;a[s].push([side(Z,Y)+.0025,Y,bend(1,Z)])}});grid(a,k,[0,.6,0])};
  const line=(z,lean=0)=>{const p=[];for(let i=0;i<=12;i++){const u=i/12;p.push([z+lean*(1-u),lerp(low(z)+.10,ys(z)-.004,u)])}strip('blk',p,.009)};for(const[z,l]of S.doors)line(z,l);
  {const p=[],z0=S.doors[0][0],z1=S.doors[S.doors.length-1][0];for(let i=0;i<=20;i++){const z=lerp(z0,z1,i/20);p.push([z,sill+.115])}strip('blk',p,.008)}
  for(const z of S.handles){const y=ys(z)-.085,x=side(z,y);box(S.flush?'paint':'chr',x+.008,y,z,.02,.026,.19)}
  const mz=S.mirror,my=belt(mz)+.085,mx=side(mz,ys(mz))+.085;{const a=[];for(let i=0;i<=8;i++){const t=i/8,r=Math.sin(Math.pow(t,.7)*Math.PI*.98)+.02;a.push([]);for(let j=0;j<=12;j++){const q=j/12*Math.PI*2;a[i].push([mx+Math.cos(q)*.115*Math.pow(r,.6),my+Math.sin(q)*.066*Math.pow(r,.6),mz-.075+t*.17])}}grid(a,(i)=>i<1?'blk':'paint',[mx,my,mz])}box('blk',mx-.10,my-.06,mz+.01,.13,.022,.06);
  // ---- dark structure: floor, wheel housings, cabin
  {const f=[];for(let i=0;i<=20;i++){const z=lerp(zr+.16,zf-.16,i/20),w=W(z)*(WZ.some(c=>Math.abs(z-c)<AR+.03)?.62:.88),y=sill+.012+.05*sm(1.75,zf,z)+(S.kick||.10)*(1-sm(zr,-1.85,z));f.push([[0,y,bend(0,z)],[w*.5,y,bend(w*.5,z)],[w,y,bend(w,z)]])}grid(f,'blk',[0,.9,0])}
  for(const c of WZ){const a=[[],[]],b=[];for(let k=0;k<=16;k++){const t=k/16*Math.PI,z=c+Math.cos(t)*AR,y=Math.max(sill,WY+Math.sin(t)*AR);a[0].push([.60,y,z]);{const x=side(z,Math.min(y,ys(z)))-.006;a[1].push([x,y,bend(x,z)])};b.push([[.60,y,z],[.60,sill,z]])}grid(a,'blk',[.9,2,c]);grid(b,'blk',[0,.4,c]);
   if(clad){const r=[[],[]];for(let k=0;k<=24;k++){const t=lerp(-.12,1.12,k/24)*Math.PI;for(const s of[0,1]){const R=AR+(s?.062:-.004),z=c+Math.cos(t)*R,y=Math.max(sill,WY+Math.sin(t)*R);{const x=side(z,Math.min(y,ys(z)-.01))+.007;r[s].push([x,y,bend(x,z)])}}}grid(r,'blk',[0,.6,c])}}
  const fy=sill+.10,cy=belt(0);{const f=[];for(let i=0;i<=12;i++){const z=lerp(zb+.10,za-.06,i/12);f.push([[0,cy-.24,z],[W(z)*.86,cy-.24,z],[W(z)*.86,Math.min(belt(z),cy)-.03,z]])}grid(f,'blk',[0,0,0])}box('seat',0,cy-.16,.86,1.5,.26,.34,false);for(const z of S.seats)for(const x of[.36]){box('seat',x,fy+.22,z,.50,.20,.52);const hd=Math.min(yr(z-.42)-.17,cy+.24);box('seat',x,(fy+.2+hd-.06)/2,z-.28,.48,hd-.06-fy-.2,.15);box('seat',x,hd,z-.31,.22,.13,.09)}box('blk',0,fy+.1,0,.24,.34,1.4,false);
  // ---- extras
  for(const e of S.extra||[])e.type==='tube'?tube(e.k,e.x,e.y,e.z0,e.z1,e.r):box(e.k,e.x,e.y,e.z,e.w,e.h,e.d,e.mirror!==false);
  if(S.rails){const g=[];for(let i=0;i<=16;i++){const z=lerp(-1.45,.12,i/16),u=Math.sin(i/16*Math.PI),y=yr(z)-.045+.05*Math.pow(u,.35),x=rw-.015;g.push([[x-.016,y,z],[x-.016,y+.022,z],[x+.016,y+.022,z],[x+.016,y,z],[x-.016,y,z]])}grid(g,'chr',[rw-.015,1,-.6])}
  let wing=null;if(S.spoiler){const[z,on,w,d,lift]=S.spoiler,y=on==='roof'?yr(z)-.012:yd(z)+.004;const q=[];for(let i=0;i<=16;i++){const x=lerp(0,w,i/16),c=-.05*(x/w)**2;q.push([[x,y+c,z+.05],[x,y+c+.022,z],[x,y+c+lift,z-d],[x,y+c+lift-.03,z-d+.01],[x,y+c-.02,z+.04]])}grid(q,'wingpart',[0,y-.01,z-d/2])}
  const geo=q=>{const x=new T.BufferGeometry;x.setAttribute('position',new T.Float32BufferAttribute(q.p,3));x.setAttribute('normal',new T.Float32BufferAttribute(q.n,3));x.setIndex(q.i);return x},o={};for(const k of['paint','trim','blk','seat','red','wh','chr','glass'])o['h'+k]=o['m'+k]=geo(out[k]||{p:[0,0,0],n:[0,1,0],i:[0,0,0]});if(out.wingpart)wing=geo(out.wingpart);
  o.wing=wing;o.ws=ws;o.wheelX=S.wheelX;o.axles=WZ;o.made=true;const sc=ws1+.18,top=yr(-.05);o.eye=[.36,top-.27,-.02];o.nose=[belt(.9)+.24,.92];o.crack=[(yr(sc)+belt(sc))/2+.05,sc+.1,(yr(rs-.12)+belt(rs-.12))/2+.03,rs-.18];o.lamps=S.lamps;return o}

 // Four original, hand-modelled road-car interpretations. Dimensions and design
 // cues are independently constructed here, not ripped from a commercial game.
 const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
 const p=(w,k,c,o=.009)=>[w,k,c,o];
 const exhaust=(z,x=.51,r=.055)=>[x,x+.135].map(x=>({type:'tube',k:'chr',x,y:.31,z0:z+.035,z1:z-.095,r}));
 // Rounded tapered housings; inset rows of lenses, DRLs and dark grille slats.
 const tail=(inner,outer,y0,y1,style='hook')=>[
  p('r','blk',[[inner,y0],[outer,y0+.018],[outer,y1+.012],[inner+.04,y1]]),
  p('r','red',[[inner+.035,y0+.026],[outer-.016,y0+.043],[outer-.016,y0+.062],[inner+.035,y0+.047]],.020),
  ...(style==='hook'?[p('r','red',rect(outer-.10,y0+.055,outer-.017,y1-.016),.02)]:[p('r','red',[[inner+.09,y1-.04],[outer-.07,y1-.026],[outer-.07,y1-.012],[inner+.09,y1-.025]],.02)]),
  p('r','chr',rect(outer-.15,y0+.078,outer-.05,y0+.093),.018)
 ];
 const head=(inner,outer,y0,y1,style='twin')=>[
  p('f','blk',[[inner,y0],[outer,y0+.027],[outer-.025,y1],[inner+.035,y1-.023]]),
  p('f','wh',[[inner+.026,y1-.058],[outer-.045,y1-.032],[outer-.045,y1-.014],[inner+.04,y1-.04]],.019),
  ...[0,1].map(i=>p('f','chr',rect(inner+.05+i*(outer-inner)*.44,y0+.025+i*.008,inner+.10+i*(outer-inner)*.44,y0+.067+i*.008),.016)),
  ...(style==='twin'?[p('f','wh',rect(inner+.046,y0+.036,inner+.09,y0+.056),.023),p('f','wh',rect(outer-.13,y0+.047,outer-.08,y0+.065),.023)]:[])
 ];
 const lower=(w=.66)=>[p('f','blk',[[0,.255],[w,.27],[w-.07,.43],[0,.43]]),p('f','trim',rect(0,.218,w+.12,.249),.012),p('f','blk',[[w+.045,.29],[.91,.34],[.87,.49],[w+.012,.45]])];
 const rearBase=(w=.76)=>[p('r','blk',[[0,.27],[w,.29],[w-.09,.43],[0,.43]]),p('r','trim',rect(0,.22,w,.255),.014),p('r','blk',rect(0,.54,.25,.65),.015)];
 const slatV=(y0,y1,x0,x1,n)=>Array.from({length:n},(_,i)=>{const x=lerp(x0,x1,i/Math.max(1,n-1));return p('f','trim',rect(x,y0,x+.012,y1),.018)});
 const slatH=(y0,y1,x0,x1,n)=>Array.from({length:n},(_,i)=>{const y=lerp(y0,y1,i/Math.max(1,n-1));return p('f','trim',rect(x0,y,x1,y+.009),.018)});
 const SPEC={
  bmw:{label:'BMW M4',axles:[1.35,-1.48],wheelX:.86,arch:.427,shoulder:[[-2.34,.89],[-1.52,.95],[-.40,.92],[.55,.91],[1.35,.91],[2.0,.81],[2.34,.73]],deck:[[-2.34,.965],[-1.8,1.02],[-1.35,1.02],[0,.99],[1.0,.98],[1.65,.93],[2.05,.86],[2.34,.79]],plan:[[-2.34,.89],[-1.48,1.0],[-.35,.965],[1.35,.995],[2.05,.94],[2.34,.87]],roof:[[-1.78,1.018],[-1.35,1.19],[-.74,1.34],[-.16,1.38],[.31,1.34],[1.03,.976]],roofW:.57,sweepF:.16,sweepR:.10,bulgeF:.055,bulgeR:.035,crease:.009,tuck:.012,flare:.012,slant:.02,rearPillar:-1.36,side:[-1.36,.88],pillar:[-.76,-.69],quarter:[-1.25,-1.18],screen:.32,rearScreen:-1.07,doors:[[.72,.06],[-.84,-.10]],handles:[-.61],mirror:.57,seats:[-.13,-.86],darkRoof:true,power:.015,
   panels:[...lower(.64),p('f','chr',[[.035,.405],[.34,.43],[.39,.735],[.04,.765]],.012),p('f','blk',[[.052,.425],[.32,.445],[.37,.713],[.057,.743]],.018),...slatH(.47,.69,.072,.32,7),...head(.43,.87,.63,.75),...rearBase(),...tail(.32,.87,.76,.88,'hook')],
   extra:exhaust(-2.34,.46,.052),spoiler:[-2.13,'deck',.79,.11,.042],lamps:[[.70,.81,-2.34],[.69,.69,2.29]],spokes:10},
  mercedes:{label:'Mercedes-AMG C 63',axles:[1.32,-1.48],wheelX:.84,arch:.426,shoulder:[[-2.37,.91],[-1.48,.95],[0,.93],[1.32,.91],[2.0,.83],[2.34,.77]],deck:[[-2.37,1.00],[-1.8,1.035],[-1.35,1.04],[0,1.00],[1.0,1.015],[1.7,.955],[2.05,.91],[2.34,.84]],plan:[[-2.37,.88],[-1.48,.985],[0,.965],[1.32,.985],[2.0,.93],[2.34,.86]],roof:[[-1.88,1.03],[-1.45,1.18],[-.83,1.37],[-.22,1.415],[.43,1.38],[1.22,.995]],roofW:.60,sweepF:.18,sweepR:.12,bulgeF:.06,bulgeR:.035,crease:.009,tuck:.012,flare:.009,slant:.015,rearPillar:-1.4,side:[-1.47,1.01],pillar:[-.22,-.12],quarter:[-1.27,-1.2],screen:.46,rearScreen:-1.10,doors:[[.83,.045],[-.17,0],[-1.12,-.08]],handles:[.04,-.93],mirror:.71,seats:[-.03,-.86],brightline:true,
   panels:[...lower(.64),p('f','chr',[[0,.465],[.435,.465],[.50,.772],[0,.79]],.010),p('f','blk',[[0,.482],[.418,.482],[.48,.752],[0,.765]],.017),...slatV(.51,.73,.025,.423,9),...head(.53,.87,.67,.79,'single'),...rearBase(),...tail(.28,.85,.775,.905,'sweep')],
   extra:exhaust(-2.37,.47,.058),spoiler:[-2.14,'deck',.78,.105,.025],lamps:[[.68,.83,-2.36],[.70,.73,2.30]],spokes:10},
  audi:{label:'Audi R8',axles:[1.25,-1.41],wheelX:.90,arch:.435,sill:.17,shoulder:[[-2.23,.80],[-1.41,.88],[-.35,.84],[1.25,.82],[1.8,.745],[2.18,.64]],deck:[[-2.23,.89],[-1.8,.965],[-1.1,.99],[0,.94],[1.0,.88],[1.6,.845],[2.18,.71]],plan:[[-2.23,.95],[-1.41,1.045],[-.15,1.00],[1.25,1.035],[1.80,.99],[2.18,.91]],roof:[[-2.03,.93],[-1.55,1.05],[-1.05,1.23],[-.38,1.28],[.30,1.20],[1.02,.88]],roofW:.56,sweepF:.17,sweepR:.08,bulgeF:.048,bulgeR:.032,crease:.008,tuck:.017,flare:.013,slant:.014,rearPillar:-1.20,side:[-1.37,.84],pillar:[-.72,-.67],screen:.24,rearScreen:-.98,doors:[[.64,.05],[-.74,-.11]],handles:[-.56],mirror:.58,seats:[-.12],sideblade:true,
   panels:[p('f','chr',[[0,.245],[.55,.265],[.47,.61],[0,.635]],.011),p('f','blk',[[0,.264],[.53,.282],[.45,.587],[0,.615]],.018),...slatH(.31,.56,0,.43,7),p('f','blk',[[.60,.26],[.91,.28],[.84,.49],[.57,.46]]),...head(.49,.88,.56,.67,'single'),...rearBase(.84),...tail(.36,.94,.70,.82,'hook')],
   extra:[{type:'tube',k:'chr',x:.69,y:.31,z0:-2.20,z1:-2.35,r:.085}],spoiler:[-2.04,'deck',.85,.20,.07],lamps:[[.73,.76,-2.22],[.77,.62,2.15]],spokes:5},
  vw:{label:'Volkswagen Golf R',axles:[1.21,-1.38],wheelX:.81,arch:.412,wheel:.94,shoulder:[[-2.08,.93],[-1.38,.98],[0,.95],[1.21,.93],[1.72,.86],[2.08,.77]],deck:[[-2.08,.99],[-1.50,1.03],[0,1.015],[1.0,1.015],[1.50,.96],[1.85,.88],[2.08,.83]],plan:[[-2.08,.86],[-1.38,.945],[0,.925],[1.21,.945],[1.72,.90],[2.08,.85]],roof:[[-2.05,1.02],[-1.87,1.29],[-1.56,1.44],[-.9,1.48],[-.1,1.49],[.42,1.41],[1.11,1.005]],roofW:.61,sweepF:.12,sweepR:.055,bulgeF:.038,bulgeR:.025,crease:.007,tuck:.009,flare:.009,slant:.02,rearPillar:-1.54,side:[-1.55,.95],pillar:[-.24,-.13],screen:.45,rearScreen:-1.65,doors:[[.72,.04],[-.18,0],[-1.22,-.08]],handles:[.02,-.97],mirror:.65,seats:[-.03,-.85],darkRoof:true,
   panels:[...lower(.66),p('f','blk',[[0,.65],[.49,.65],[.49,.735],[0,.744]],.010),p('f','chr',rect(0,.709,.49,.72),.016),...head(.49,.85,.655,.79,'single'),...rearBase(),...tail(.41,.86,.77,.91,'hook')],
   extra:exhaust(-2.08,.49,.045),spoiler:[-1.61,'roof',.63,.28,.02],lamps:[[.72,.84,-2.08],[.72,.73,2.04]],spokes:10}
 };
 const merge=gs=>{const p=[],n=[],i=[];let b=0;for(const g of gs){const a=g.attributes.position.array,v=g.attributes.normal.array;p.push(...a);n.push(...v);for(const x of g.index?.array||Array.from({length:a.length/3},(_,j)=>j))i.push(b+x);b+=a.length/3}const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(i);return g};
 function wheels(S,r,detail){
  const n=detail?48:24,lathe=profile=>new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),n).rotateZ(-Math.PI/2);
  const tyre=lathe([[r*.61,-.12],[r*.82,-.136],[r*.95,-.121],[r,-.082],[r,.082],[r*.95,.121],[r*.82,.136],[r*.61,.12],[r*.61,-.12]]);
  const rimParts=[lathe([[r*.63,.071],[r*.70,.071],[r*.77,.112],[r*.77,.133],[r*.70,.138],[r*.67,.119],[r*.63,.071]]),lathe([[0,.085],[r*.20,.085],[r*.21,.126],[0,.132]])];
  const spokes=S.spokes,shape=new T.Shape;shape.moveTo(r*.16,-r*.065);shape.lineTo(r*.32,-r*.055);shape.lineTo(r*.70,-r*.085);shape.lineTo(r*.72,-r*.01);shape.lineTo(r*.36,r*.026);shape.lineTo(r*.18,r*.065);shape.closePath();
  for(let i=0;i<spokes;i++){const g=new T.ExtrudeGeometry(shape,{depth:.022,bevelEnabled:detail,bevelThickness:.004,bevelSize:.004,bevelSegments:1,steps:1,curveSegments:1});g.rotateY(Math.PI/2);g.rotateX(i/spokes*Math.PI*2);g.translate(.086,0,0);rimParts.push(g)}
  const rim=merge(rimParts),rimd=lathe([[r*.58,-.105],[r*.67,-.105],[r*.67,.04],[r*.58,.04],[r*.58,-.105]]),disc=new T.CylinderGeometry(r*.60,r*.60,.018,n).rotateZ(-Math.PI/2).translate(.035,0,0),pad=new T.BoxGeometry(.065,.14,.095).translate(.068,r*.46,-.11);
  const bolts=[];for(let i=0;i<5;i++){const a=i*Math.PI*2/5;bolts.push(new T.CylinderGeometry(.015,.015,.013,6).rotateZ(-Math.PI/2).translate(.139,Math.cos(a)*.070,Math.sin(a)*.070))}return {tyre,rim,rimd:merge([rimd,...bolts]),disc,pad};
 }
 window.AGBodies={build:wr=>Object.values(SPEC).map(S=>{const hi=make(S,wr,true),lo=make(S,wr,false);for(const k of ['paint','trim','blk','seat','red','wh','chr','glass'])hi['m'+k]=lo['m'+k];hi.wheels={h:wheels(S,wr,true),m:wheels(S,wr,false)};hi.label=S.label;return hi}),make,SPEC};
})();
