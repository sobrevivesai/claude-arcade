// GPS: calcula rutas por carreteras, rampas y calles reales del juego, y dibuja el minimapa
const Nav=(()=>{
const W=World,BX=W.BX,BY=W.BY;let stops=null,LK,XS=new Map,NS=new Map;
const SPD=[27,22,17,11],SSP=[0,9,14,15,11];   // m/s estimados por tipo de vía
const len=c=>{const u=W.cum(c);return u[u.length-1]},ek=W.ek,nk=(i,j)=>i*4096+j;
// Paradas de cada carretera: sitios donde se puede cambiar de vía
async function load(){const g=await(await fetch('graph.json')).json(),n=W.chains.length;stops=Array.from({length:n},()=>new Map);const S=(c,l)=>{let s=stops[c].get(l);if(!s)stops[c].set(l,s={l,o:[]});return s};
  for(let k=0;k<g.L.length;k+=6)S(g.L[k],g.L[k+1]).o.push([g.L[k+2],0,g.L[k+3],g.L[k+4],g.L[k+5]]);          // [sentido, 0, otra, l, sentido]
  for(let k=0;k<g.L.length;k+=6)S(g.L[k+3],g.L[k+4]);
  for(let k=0;k<g.C.length;k+=4){const[a,la,b,lb]=g.C.slice(k,k+4);S(a,la);S(b,lb);for(const d of[1,-1])for(const e of[1,-1]){S(a,la).o.push([d,0,b,lb,e]);S(b,lb).o.push([d,0,a,la,e])}}
  for(let k=0;k<g.X.length;k+=6){const[c,l,ns,i,j,m]=g.X.slice(k,k+6),q=ek(ns,i,j);S(c,l);if(m!==2)S(c,l).o.push([0,1,ns,i,j]);if(m!==1){XS.has(q)?XS.get(q).push([c,l]):XS.set(q,[[c,l]])}}
  for(let k=0;k<g.N.length;k+=4){const[c,l,i,j]=g.N.slice(k,k+4),q=nk(i,j);S(c,l).o.push([0,2,i,j]);NS.has(q)?NS.get(q).push([c,l]):NS.set(q,[[c,l]])}
  stops=stops.map(m=>[...m.values()].sort((a,b)=>a.l-b.l));LK=stops.map(s=>new Map(s.map((q,i)=>[q.l,i])))}
const pos=(c,l)=>{const C=W.chains[c],u=W.cum(C);let i=0,b=u.length-2;while(i<b){const m=(i+b+1)>>1;u[m]<=l?i=m:b=m-1}const s=W.sample(C.n0+i),p=s.p,q=l-u[i];let k=0;while(k<s.N-1&&p[k*5+9]<q)k++;const a=k*5,f=Math.max(0,Math.min(1,(q-p[a+4])/Math.max(.01,p[a+9]-p[a+4])));return[p[a]+(p[a+5]-p[a])*f,p[a+1]+(p[a+6]-p[a+1])*f,p[a+2],p[a+3],s.h[k]]};
// Punto de red más cercano: carretera (con posición) o calle
function snap(x,y,z=0,hx=0,hy=0,R=60){let b=null;for(const i of W.pieces(x-R,y-R,x+R,y+R)){const s=W.sample(i),c=W.chains[s.id],p=s.p;for(let k=0;k<s.N;k++){const a=k*5,dx=p[a+5]-p[a],dy=p[a+6]-p[a+1],t=Math.max(0,Math.min(1,((x-p[a])*dx+(y-p[a+1])*dy)/(dx*dx+dy*dy))),d=Math.max(0,Math.hypot(x-p[a]-t*dx,y-p[a+1]-t*dy)-s.w[k]*.8)+Math.abs(s.h[k]-z)*4+(hx||hy?(1-(s.k===3?Math.max(0,p[a+2]*hx+p[a+3]*hy):Math.abs(p[a+2]*hx+p[a+3]*hy)))*6:0)+(s.k===3?1:0);if(d<R&&(!b||d<b.d))b={d,c:s.id,l:W.cum(c)[i-c.n0]+p[a+4]+(p[a+9]-p[a+4])*t,k:s.k,dot:p[a+2]*hx+p[a+3]*hy}}}
  if(z<2){const i=Math.round(x/BX),j=Math.round(y/BY),a=Math.floor(x/BX),q=Math.floor(y/BY);for(const[ns,u,v,o]of[[1,i,q,Math.abs(x-i*BX)],[0,a,j,Math.abs(y-j*BY)]]){const e=W.edge(ns,u,v);if(!e)continue;const d=Math.max(0,o-W.WT[e]*.8)+(hx||hy?(1-Math.abs(ns?hy:hx))*6:0);if(d<R&&(!b||d<b.d))b={d,st:1,ns,i:u,j:v,e,at:ns?y-v*BY:x-u*BX,dot:ns?hy:hx}}}return b}
class Heap{constructor(){this.a=[]}push(k,v){const a=this.a;let i=a.length;a.push([k,v]);while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}pop(){const a=this.a,r=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let c=i*2+1;if(c>=a.length)break;if(c+1<a.length&&a[c+1][0]<a[c][0])c++;if(a[i][0]<=a[c][0])break;[a[i],a[c]]=[a[c],a[i]];i=c}}return r}get n(){return this.a.length}}
// Búsqueda A*. Estados: 'c,sentido,parada' en carreteras y nodos de calle con el sentido de llegada
const SP=(c,s)=>s.q||(s.q=pos(c,s.l));
let block=null;   // vía cerrada: {c,l}
function* search(from,to,goalXY,wide){const G=snap(goalXY[0],goalXY[1],0,0,0,3000);if(!G||!from)return null;const[gx,gy]=goalXY,sx=from.x,sy=from.y,V=26,h=(x,y)=>Math.hypot(x-gx,y-gy)/V,best=new Map,prev=new Map,H=new Heap;let goal=null;
  const RL=wide?1e9:3200,near=(x,y)=>Math.hypot(x-gx,y-gy)<RL||Math.hypot(x-sx,y-sy)<RL;
  const relax=(k,g,x,y,p,st)=>{const o=best.get(k);if(o!==undefined&&o<=g)return;best.set(k,g);prev.set(k,[p,st]);H.push(g+h(x,y),[k,g,st])};
  const road=(c,d,l,g,p,L0)=>{ // avanza por la carretera hasta la siguiente parada
    const S=stops[c],C=W.chains[c],v=SPD[C.k],T=len(C);if(C.k===3&&d<0)return;
    if(!G.st&&G.c===c&&(G.l-l)*d>=0){const k='G';relax(k,g+Math.abs(G.l-l)/v,gx,gy,p,{c,a:l,b:G.l,d})}
    let lo=0,hi=S.length;if(d>0){while(lo<hi){const m=(lo+hi)>>1;S[m].l>l+.6?hi=m:lo=m+1}if(lo>=S.length)return;const s=S[lo];if(block&&block.c===c&&block.l>l&&block.l<s.l)return;const q=SP(c,s);relax('r'+c+','+d+','+lo,g+(s.l-l)/v,q[0],q[1],p,{c,a:l,b:s.l,d,n:lo})}
    else{while(lo<hi){const m=(lo+hi)>>1;S[m].l>=l-.6?hi=m:lo=m+1}lo--;if(lo<0)return;const s=S[lo];if(block&&block.c===c&&block.l<l&&block.l>s.l)return;const q=SP(c,s);relax('r'+c+','+d+','+lo,g+(l-s.l)/v,q[0],q[1],p,{c,a:l,b:s.l,d,n:lo})}};
  const street=(ns,i,j,at,d,g,p,pen=0)=>{ // recorre una calle desde "at" hasta el nodo en sentido d, mirando carreteras que la cruzan
    const e=W.edge(ns,i,j);if(!e)return;const L=ns?BY:BX,v=SSP[e],P=q=>ns?[i*BX,j*BY+q]:[i*BX+q,j*BY],A=P(at);
    if(G.st&&G.ns===ns&&G.i===i&&G.j===j&&(G.at-at)*d>=0)relax('G',g+Math.abs(G.at-at)/v,gx,gy,p,{pt:[A,P(G.at)],e});
    const xs=XS.get(ek(ns,i,j));if(xs)for(const[c,l]of xs){const q=pos(c,l),o=ns?q[1]-j*BY:q[0]-i*BX;if((o-at)*d<0)continue;for(const d2 of W.chains[c].k===3?[1]:[1,-1]){const k='x'+c+','+l+','+d2;relax(k,g+Math.abs(o-at)/v+4,q[0],q[1],p,{pt:[A,P(o)],e,go:[c,l,d2]})}}
    const B=P(d>0?L:0),ni=i+(!ns&&d>0?1:0),nj=j+(ns&&d>0?1:0);relax('n'+ni+','+nj+','+(ns?d>0?0:2:d>0?1:3),g+Math.abs((d>0?L:0)-at)/v+pen,B[0],B[1],p,{pt:[A,B],e,node:[ni,nj],in:ns?d>0?0:2:d>0?1:3})};
  const D4=[[1,0,0,1],[0,0,0,1],[1,0,-1,-1],[0,-1,0,-1]]; // norte, este, sur, oeste: [ns, di, dj, sentido]
  const node=(ni,nj,inn,g,k)=>{if(!near(ni*BX,nj*BY))return;const t=NS.get(nk(ni,nj));if(t)for(const[c,l]of t)for(const d of[1,-1])road(c,d,l,g+4,k);for(let o=0;o<4;o++){if(inn>=0&&(o+2)%4===inn)continue;const[ns,a,b,d]=D4[o],i=ni+a,j=nj+b;street(ns,i,j,d>0?0:(ns?BY:BX),d,g+(o===inn?1:(o-inn+4)%4===1?3:6),k)}};
  // salida: hacia donde mira el camión; dar la vuelta cuesta
  if(from.st)for(const d of[1,-1])street(from.ns,from.i,from.j,from.at,d,from.dot*d<-.2?45:0,null);else for(const d of[1,-1])road(from.c,d,from.l,from.dot*d<-.2?90:0,null);
  let it=0;while(H.n&&it++<260000){if(!(it&255))yield it;const[,[k,g,s]]=H.pop();if(best.get(k)!==g)continue;if(k==='G'){goal=k;break}
    if(s.go){road(s.go[0],s.go[2],s.go[1],g,k);continue}
    if(s.node){node(s.node[0],s.node[1],s.in,g,k);continue}
    const st=stops[s.c][s.n];road(s.c,s.d,st.l,g,k);
    for(const o of st.o){if(o[0]&&o[0]!==s.d)continue;if(o[1]===0){const kk=W.chains[o[2]].k;road(o[2],o[4],o[3],g+(kk===3||W.chains[s.c].k===3?1:7),k)}
      else if(o[1]===1){const q=SP(s.c,st);if(near(q[0],q[1]))for(const d of[1,-1])street(o[2],o[3],o[4],o[2]?q[1]-o[4]*BY:q[0]-o[3]*BX,d,g+5,k)}
      else if(near(o[2]*BX,o[3]*BY))for(let q=0;q<4;q++){const[ns,a,b,d]=D4[q];street(ns,o[2]+a,o[3]+b,d>0?0:(ns?BY:BX),d,g+5,k)}}}
  Nav.it=it;if(!goal)return null;const path=[];let k='G',tt=best.get('G');while(k){const[p,s]=prev.get(k);path.push(s);k=p}return{path:path.reverse(),t:tt}}
// Convierte el camino en puntos y maniobras
function trace(res){const P=[],M=[];let u=0,last=null;const add=(x,y)=>{const n=P.length;if(n){const d=Math.hypot(x-P[n-1][0],y-P[n-1][1]);if(d<.5)return;u+=d}P.push([x,y,u])};
  for(const s of res.path){const key=s.c!==undefined?'c'+s.c:'s'+(Math.abs(s.pt[0][0]-s.pt[1][0])<.1?'v'+Math.round(s.pt[0][0]):'h'+Math.round(s.pt[0][1])),k=s.c!==undefined?W.chains[s.c].k:-1;
    if(last&&key!==last.key)M.push({i:P.length-1,u,k,pk:last.k,n:s.c!==undefined?W.chains[s.c].n:'',e:s.e||0});last={key,k};
    if(s.c!==undefined){const C=W.chains[s.c],cu=W.cum(C),q=pos(s.c,s.a);add(q[0],q[1]);let i=0;while(i<cu.length-2&&cu[i+1]<=Math.min(s.a,s.b))i++;const pts=[];for(;i<cu.length-1&&cu[i]<Math.max(s.a,s.b);i++){const w=W.sample(C.n0+i);for(let n=0;n<=w.N;n++){const l=cu[i]+w.p[n*5+4];if((l-s.a)*s.d>1&&(s.b-l)*s.d>1)pts.push([w.p[n*5],w.p[n*5+1]])}}if(s.d<0)pts.reverse();for(const p of pts)add(p[0],p[1]);const r=pos(s.c,s.b);add(r[0],r[1])}
    else{add(...s.pt[0]);add(...s.pt[1])}}
  const at=d=>{let a=0,b=P.length-1;d=Math.max(0,Math.min(u,d));while(a<b-1){const m=(a+b)>>1;P[m][2]<=d?a=m:b=m}const f=(d-P[a][2])/Math.max(.01,P[b][2]-P[a][2]);return[P[a][0]+(P[b][0]-P[a][0])*f,P[a][1]+(P[b][1]-P[a][1])*f]};
  const man=[];for(const m of M){const a=at(m.u-28),b=at(m.u),c=at(m.u+28),t=Math.atan2(b[1]-a[1],b[0]-a[0]),v=Math.atan2(c[1]-b[1],c[0]-b[0]);let q=v-t;q=Math.atan2(Math.sin(q),Math.cos(q));let ty=null,tx='';const N=m.n?m.n:m.k===-1?(m.e===2?'la avenida':'la calle'):'la carretera';
    if(m.k===3&&m.pk!==3){if(Math.abs(q)>.8){ty=q>0?'izq':'der';tx=(q>0?'Gira a la izquierda':'Gira a la derecha')+' hacia la rampa'}else{ty='sal';const nx=M[M.indexOf(m)+1];tx='Toma la salida'+(nx&&nx.n?' hacia '+nx.n:'')}}
    else if(m.pk===3&&m.k>=0&&m.k<3&&Math.abs(q)<.8){ty='inc';tx='Incorpórate a '+N}
    else if(q>.45){ty='izq';tx='Gira a la izquierda en '+N}else if(q<-.45){ty='der';tx='Gira a la derecha en '+N}else if(m.n&&m.k<2&&m.pk!==3){ty='rec';tx='Sigue por '+N}
    if(ty&&!(man.length&&m.u-man[man.length-1].u<14&&man[man.length-1].ty===ty)){const nx=M[M.indexOf(m)+1];man.push({u:m.u,ty,tx,sh:ty==='sal'?'Salida '+(nx&&nx.n||''):m.k===3?'Rampa':m.n||(m.k===-1?(m.e===2?'Avenida':'Calle'):'Carretera')})}}
  return{P,man,len:u,t:res.t,at}}
// Destinos y seguimiento
let route=null,legs=[],i0=0;
let job=null;
// La búsqueda avanza por pedacitos en cada cuadro para no trabar el juego
function* plan_(S,h,z,g){const hx=Math.cos(h),hy=Math.sin(h);let f=snap(S[0],S[1],z,hx,hy,120);if(!f)f=snap(S[0],S[1],0,0,0,3000);if(!f)return null;f.x=S[0];f.y=S[1];yield 0;let r=yield*search(f,null,g);if(!r)r=yield*search(f,null,g,1);yield 0;return r?trace(r):null}
function go(S,h,z,list,cb){legs=list;if(!list.length||!stops){route=null;job=null;return false}job={g:plan_(S,h,z,[list[0].x,list[0].y]),cb};return true}
function work(ms){if(!job)return;const t=performance.now(),J=job;do{const q=J.g.next();if(q.done){if(job===J)job=null;route=q.value;i0=0;J.cb&&J.cb(!!route);return}}while(performance.now()-t<ms)}
function follow(x,y){if(!route)return null;const P=route.P;let b=1e9,bi=i0,bu=0;for(let i=Math.max(0,i0-6);i<Math.min(P.length-1,i0+90);i++){const A=P[i],B=P[i+1],dx=B[0]-A[0],dy=B[1]-A[1],t=Math.max(0,Math.min(1,((x-A[0])*dx+(y-A[1])*dy)/(dx*dx+dy*dy+1e-6))),d=Math.hypot(x-A[0]-t*dx,y-A[1]-t*dy);if(d<b-.3){b=d;bi=i;bu=A[2]+(B[2]-A[2])*t}}
  i0=bi;const n=route.man.find(m=>m.u>bu+4);return{d:b,u:bu,left:route.len-bu,next:n,nd:n?n.u-bu:route.len-bu,i:bi}}
// Ciudades que quedan adelante por la carretera: para los letreros verdes
const ahC=new Map;function ahead(c,l,d,max=26000){const key=c+','+(l/200|0)+','+d;if(ahC.has(key))return ahC.get(key);const out=[],seen=new Set;let u=0,g=0;const vis=new Set;
  while(u<max&&g++<400&&out.length<6){const C=W.chains[c],T=len(C);for(;(d>0?l<=T:l>=0)&&u<max;l+=d*250,u+=250){const p=pos(c,Math.max(0,Math.min(T,l)));for(const q of W.M.cities){if(q[2]<6000)break;if(seen.has(q))continue;const e=Math.hypot(q[3]-p[0],q[4]-p[1]);if(e<q[5]*1.1+250&&u>500){seen.add(q);out.push([q,u+e])}}}
    vis.add(c);const e=d>0?T:0,st=stops&&stops[c].find(s=>Math.abs(s.l-e)<2);let n=null;if(st)for(const o of st.o)if(o[1]===0&&o[0]===d&&!vis.has(o[2])&&W.chains[o[2]].k<3){const a=pos(c,e),b=pos(o[2],o[3]),dot=(a[2]*b[2]+a[3]*b[3])*d*o[4]+(W.chains[o[2]].n===C.n?.3:0);if(!n||dot>n[0])n=[dot,o]}if(!n||n[0]<.2)break;c=n[1][2];l=n[1][3];d=n[1][4]}
  if(ahC.size>500)ahC.clear();ahC.set(key,out);return out}
// ---- Pantalla del GPS: el rumbo siempre hacia arriba, como en la cabina ----
const cv=document.createElement('canvas');cv.width=512;cv.height=320;let g=null;const FT='"Hanken Grotesk",Arial,sans-serif',SC=['#2e6bd6','#d8432f','#1f9d55','#8b1fb0','#46505c'],SL_=['A','G','T','P','E'];let zoom=.62;
const icon=(g,x,y,t,own,r=11)=>{g.fillStyle=SC[t];g.beginPath();g.arc(x,y,r,0,7);g.fill();g.lineWidth=2;g.strokeStyle=own?'#ffe600':'#fff';g.stroke();g.fillStyle='#fff';g.font='800 '+(r*1.25|0)+'px '+FT;g.textAlign='center';g.textBaseline='middle';g.fillText(SL_[t],x,y+1)};
const arrow=(g,ty,x,y,s)=>{g.save();g.translate(x,y);g.scale(s,s);g.strokeStyle='#fff';g.fillStyle='#fff';g.lineWidth=5;g.lineCap='round';g.lineJoin='round';g.beginPath();const m=ty==='izq'?-1:1;if(ty==='izq'||ty==='der'){g.moveTo(-6*m,16);g.lineTo(-6*m,-2);g.quadraticCurveTo(-6*m,-8,0,-8);g.lineTo(9*m,-8);g.stroke();g.beginPath();g.moveTo(8*m,-17);g.lineTo(19*m,-8);g.lineTo(8*m,1);g.fill()}else if(ty==='sal'||ty==='inc'){g.moveTo(-6,16);g.lineTo(-6,4);g.lineTo(6,-8);g.stroke();g.beginPath();g.moveTo(-1,-13);g.lineTo(14,-16);g.lineTo(11,-1);g.fill()}else if(ty==='fin'){g.moveTo(-8,16);g.lineTo(-8,-16);g.stroke();g.beginPath();g.moveTo(-8,-16);g.lineTo(14,-9);g.lineTo(-8,-2);g.fill()}else{g.moveTo(0,16);g.lineTo(0,-6);g.stroke();g.beginPath();g.moveTo(-10,-5);g.lineTo(0,-18);g.lineTo(10,-5);g.fill()}g.restore()};
const kmE=d=>{const k=d*25/1000;return(k<10?Math.max(1,Math.round(k)):Math.round(k/5)*5).toLocaleString('en-US')+' km'};const km=d=>d<950?Math.max(0,Math.round(d/50)*50)+' m':(d/1000).toFixed(d<9950?1:0)+' km';
function draw(q){g=g||cv.getContext('2d');const w=512,h=320,x=q.x,y=q.y,want=q.v>24?.3:q.v>13?.44:.66;zoom+=(want-zoom)*.12;const s=zoom,top=route||job?82:0,cy=h*.7,cx=w/2,a=q.a-Math.PI/2,ca=Math.cos(a),sa=Math.sin(a),night=q.night;
  const X=(u,v)=>cx+((u-x)*ca+(v-y)*sa)*s,Y=(u,v)=>cy-(-(u-x)*sa+(v-y)*ca)*s;g.setTransform(1,0,0,1,0,0);g.fillStyle=night?'#141c26':'#dfe3dc';g.fillRect(0,0,w,h);const R=Math.hypot(w/2,cy)/s+20;
  // agua
  const st=R>500?96:64;g.fillStyle=night?'#16324a':'#9cc4dd';for(let u=Math.floor((x-R)/st)*st;u<x+R;u+=st)for(let v=Math.floor((y-R)/st)*st;v<y+R;v+=st)if(W.landAt(u+st/2,v+st/2)<0){const p=X(u+st/2,v+st/2),o=Y(u+st/2,v+st/2);if(p<-60||p>w+60||o<-60||o>h+60)continue;g.beginPath();g.moveTo(X(u,v),Y(u,v));g.lineTo(X(u+st,v),Y(u+st,v));g.lineTo(X(u+st,v+st),Y(u+st,v+st));g.lineTo(X(u,v+st),Y(u,v+st));g.fill()}
  g.lineCap='round';g.lineJoin='round';
  // calles
  {const i0=Math.floor((x-R)/BX),i1=Math.floor((x+R)/BX),j0=Math.floor((y-R)/BY),j1=Math.floor((y+R)/BY);for(const pass of[0,1])for(const ty of[1,4,2]){g.strokeStyle=pass?(night?'#5b6b7c':'#fff'):(night?'#0b1118':'#b9beb6');g.lineWidth=(ty===2?20:12)*s+(pass?0:3);g.beginPath();for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)for(const ns of[0,1]){const e=W.edge(ns,i,j);if(!e||(e===3?1:e)!==ty)continue;const a_=i*BX,b_=j*BY;g.moveTo(X(a_,b_),Y(a_,b_));const c_=a_+(ns?0:BX),d_=b_+(ns?BY:0);g.lineTo(X(c_,d_),Y(c_,d_))}g.stroke()}}
  // carreteras
  const L=[[],[],[],[]];for(const i of W.pieces(x-R,y-R,x+R,y+R))L[W.sample(i).k].push(W.sample(i));const col=night?['#e08a3c','#c9a04a','#93a3b3','#93a3b3']:['#f0a04b','#f3c766','#fff','#fff'];
  for(const k of[3,2,1,0])for(const pass of[0,1]){g.strokeStyle=pass?col[k]:(night?'#0b1118':'#8f948c');g.lineWidth=[27,17,12,9][k]*s+(pass?1:4);g.beginPath();for(const m of L[k])for(let n=0;n<=m.N;n++){const o=n*5;n?g.lineTo(X(m.p[o],m.p[o+1]),Y(m.p[o],m.p[o+1])):g.moveTo(X(m.p[o],m.p[o+1]),Y(m.p[o],m.p[o+1]))}g.stroke()}
  // ruta
  let f=q.f;if(route&&f){g.strokeStyle='#0a3fa8';g.lineWidth=Math.max(10,16*s+4);for(const pass of[0,1]){if(pass){g.strokeStyle='#2f8bff';g.lineWidth-=4}g.beginPath();const P=route.P;let on=false;for(let i=Math.max(0,f.i-3);i<P.length&&P[i][2]<f.u+R*2.2;i++){const p=P[i];on?g.lineTo(X(p[0],p[1]),Y(p[0],p[1])):g.moveTo(X(p[0],p[1]),Y(p[0],p[1]));on=true}g.stroke()}}
  // agencias, garajes, talleres y destinos
  for(const e of q.sites){const p=W.siteZone(e);if(Math.abs(p[0]-x)>R||Math.abs(p[1]-y)>R)continue;icon(g,X(p[0],p[1]),Y(p[0],p[1]),e[0],q.own(e))}
  if(legs.length){let u=X(legs[0].x,legs[0].y),v=Y(legs[0].x,legs[0].y);u=Math.max(22,Math.min(w-22,u));v=Math.max(top+38,Math.min(h-60,v));g.fillStyle='#ffe600';g.strokeStyle='#111';g.lineWidth=2.5;g.beginPath();g.moveTo(u,v+4);g.bezierCurveTo(u-20,v-16,u-11,v-32,u,v-32);g.bezierCurveTo(u+11,v-32,u+20,v-16,u,v+4);g.fill();g.stroke();g.fillStyle='#111';g.beginPath();g.arc(u,v-19,4.5,0,7);g.fill()}
  for(const e of q.ev||[]){const u=X(e.x,e.y),v=Y(e.x,e.y);if(u<10||u>w-10||v<top+10||v>h-60)continue;g.fillStyle='#ff8a00';g.strokeStyle='#111';g.lineWidth=2;g.beginPath();g.moveTo(u,v-14);g.lineTo(u+15,v+11);g.lineTo(u-15,v+11);g.closePath();g.fill();g.stroke();g.fillStyle='#111';g.font='800 18px '+FT;g.textAlign='center';g.textBaseline='middle';g.fillText('!',u,v+2)}
  g.fillStyle='#fff';g.strokeStyle='#0a3fa8';g.lineWidth=4;g.beginPath();g.moveTo(cx,cy-17);g.lineTo(cx+13,cy+14);g.lineTo(cx,cy+7);g.lineTo(cx-13,cy+14);g.closePath();g.stroke();g.fillStyle='#ffe600';g.fill();
  // próxima maniobra
  g.textBaseline='middle';if(top){g.fillStyle='#0f5d3b';g.fillRect(0,0,w,top);g.textAlign='left';g.fillStyle='#fff';if(job){g.font='600 36px '+FT;g.fillText('Calculando ruta…',20,43)}else if(f){const n=f.next;arrow(g,n?n.ty:'fin',42,41,1.45);g.font='700 42px '+FT;const d=km(f.nd);g.fillText(d,84,43);const o=98+g.measureText(d).width;g.font='600 34px '+FT;let tx=n?n.sh:(legs[0]?legs[0].n:'Destino');while(tx.length>4&&g.measureText(tx).width>w-o-10)tx=tx.slice(0,-2).trimEnd()+'…';g.fillText(tx,o,44)}}
  // barra inferior
  g.fillStyle=night?'#0b1118e8':'#1b2530f0';g.fillRect(0,h-54,w,54);g.fillStyle='#fff';g.font='600 31px '+FT;g.textAlign='left';if(route&&f){g.fillText(kmE(f.left)+' · '+Math.max(1,Math.round(route.t/60*f.left/Math.max(1,route.len)*1.25))+' min',14,h-26)}else{let tx=q.road||'Sin destino';while(tx.length>4&&g.measureText(tx).width>270)tx=tx.slice(0,-2)+'…';g.fillText(tx,14,h-26)};g.textAlign='right';g.fillStyle=q.lim&&q.v*3.6>q.lim+4?'#ff6a5a':'#fff';g.font='700 32px '+FT;g.fillText(Math.round(q.v*3.6)+(q.lim?' / '+q.lim:' km/h'),w-14,h-26)}
return{get block(){return block},set block(v){block=v},cv,draw,icon,km,kmE,work,get busy(){return!!job},load,go,follow,snap,ahead,pos,search,get route(){return route},get legs(){return legs},get stops(){return stops},clear(){route=null;legs=[];job=null}}})();
