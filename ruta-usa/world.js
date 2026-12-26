// Mundo: mapa real de EE. UU. a escala 1:25. Coordenadas de juego en metros, x este, y norte.
// Autopistas, costas, relieve y ciudades salen de datos; calles, edificios y plantas se generan igual cada vez a partir de una semilla.
const World=(()=>{
const C=256,BX=128,BY=256/3,HW=[13.5,7.5,5,5],WT=[0,6,12,4,8.5];   // zona, manzana y medios anchos de vía
let M,land,rel,sat,W,H;
const hash=(a,b,c=0)=>{let h=(a*374761393+b*668265263+c*1274126177)|0;h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>16,2246822519);return((h^h>>>13)>>>0)/4294967296};
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,x)=>{x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const noise=(x,y,s=0)=>{const i=Math.floor(x),j=Math.floor(y),u=ss(0,1,x-i),v=ss(0,1,y-j);
  return(hash(i,j,s)*(1-u)+hash(i+1,j,s)*u)*(1-v)+(hash(i,j+1,s)*(1-u)+hash(i+1,j+1,s)*u)*v};
const fbm=(x,y,s)=>noise(x,y,s)*.55+noise(x*2.1,y*2.1,s+1)*.28+noise(x*4.3,y*4.3,s+2)*.17;
async function px(u){const b=await createImageBitmap(await(await fetch(u)).blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(b,0,0);
  const d=g.getImageData(0,0,b.width,b.height).data;return{w:b.width,h:b.height,d,c}}
const pick=(I,x,y,k)=>{x=cl(x,0,I.w-1.001);y=cl(y,0,I.h-1.001);const i=x|0,j=y|0,u=x-i,v=y-j,p=(j*I.w+i)*4+k,q=p+I.w*4,d=I.d;return(d[p]*(1-u)+d[p+4]*u)*(1-v)+(d[q]*(1-u)+d[q+4]*u)*v};
const landAt=(x,y)=>(pick(land,x/M.cell-.5,y/M.cell-.5,0)-128)*2;       // metros hasta la costa; negativo = agua
const rough=(x,y)=>pick(rel,x/M.g,y/M.g,1)/255;
const satAt=(x,y,o)=>{for(let k=0;k<3;k++)o[k]=pick(sat,x/M.g,y/M.g,k)/255;return o};
// Proyección inversa de Albers, para saber latitud y longitud
const D=Math.PI/180,n=(Math.sin(29.5*D)+Math.sin(45.5*D))/2,K=Math.cos(29.5*D)**2+2*n*Math.sin(29.5*D),r0=Math.sqrt(K-2*n*Math.sin(37.5*D))/n,RE=6371008.8/25;
function lonlat(x,y){x=(x+M.x0)/RE;y=r0-(y+M.y0)/RE;const p=Math.hypot(x,y);return[Math.atan2(x,y)/n/D-96,Math.asin((K-(p*n)**2)/(2*n))/D]}

// ---- Carreteras reales: cada vértice define una curva suave entre puntos medios ----
let pc,pr,cells,chains;const CELL=512,ck=(i,j)=>i*4096+j;
function index(){
  chains=[];const P=[],R=[];
  if(M.elev){M.elev.r.forEach(r=>M.roads.push(r))}
  M.roads.forEach((r,id)=>{const n0=R.length;const p=[];let x=0,y=0,a=1e9,b=1e9,c=-1e9,d=-1e9;
    for(let i=2;i<r.length;i+=2){x+=r[i];y+=r[i+1];p.push(x,y);a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}
    const q=new Float32Array(p),m=q.length/2;chains.push({k:r[0],n:r[1],p:q,b:[a,b,c,d]});
    if(m===2){P.push(q[0],q[1],(q[0]+q[2])/2,(q[1]+q[3])/2,q[2],q[3]);R.push(id)}
    else for(let i=1;i<m-1;i++){const f=i===1,l=i===m-2;
      P.push(f?q[0]:(q[i*2-2]+q[i*2])/2,f?q[1]:(q[i*2-1]+q[i*2+1])/2,q[i*2],q[i*2+1],l?q[i*2+2]:(q[i*2+2]+q[i*2])/2,l?q[i*2+3]:(q[i*2+3]+q[i*2+1])/2);R.push(id)}const c_=chains[id];c_.n0=n0;c_.n1=R.length;if(M.elev&&M.elev.z[id])c_.z=M.elev.z[id];if(M.elev&&M.elev.s[id])c_.sp=M.elev.s[id]});
  // Donde una carretera continúa en otra de distinto ancho, el ancho cambia poco a poco
  {const G=new Map,kk=(x,y)=>Math.round(x/12)*20000+Math.round(y/12);chains.forEach((c,i)=>{if(c.k>2)return;const p=c.p,n=p.length;for(const e of[0,1]){const x=p[e?n-2:0],y=p[e?n-1:1],o=e?[p[n-4]-x,p[n-3]-y]:[p[2]-x,p[3]-y],l=Math.hypot(...o)||1;const k=kk(x,y);G.has(k)?G.get(k).push([i,e,o[0]/l,o[1]/l,x,y]):G.set(k,[[i,e,o[0]/l,o[1]/l,x,y]])}});
   for(const L of G.values())for(const a of L)for(const b of L)if(a[0]!==b[0]&&a[2]*b[2]+a[3]*b[3]<-.6&&HW[chains[a[0]].k]>HW[chains[b[0]].k]){const c=chains[a[0]];c.we=c.we||[0,0];c.we[a[1]]=HW[chains[b[0]].k]}}
  for(const q of M.nar||[]){const c=chains[q>>1];if(c&&c.k<2){c.we=c.we||[0,0];c.we[q&1]=c.we[q&1]||6}}
  M.roads=null;pc=new Float32Array(P);pr=new Uint16Array(R);cells=new Map;
  for(let i=0;i<pr.length;i++){const o=i*6,L=Math.hypot(pc[o+2]-pc[o],pc[o+3]-pc[o+1])+Math.hypot(pc[o+4]-pc[o+2],pc[o+5]-pc[o+3]),N=Math.max(1,Math.ceil(L/180));let last=-1;
    for(let k=0;k<=N;k++){const t=k/N,u=1-t,x=u*u*pc[o]+2*u*t*pc[o+2]+t*t*pc[o+4],y=u*u*pc[o+1]+2*u*t*pc[o+3]+t*t*pc[o+5],c=ck(Math.floor(x/CELL),Math.floor(y/CELL));
      if(c!==last){last=c;const a=cells.get(c);if(!a)cells.set(c,[i]);else if(a[a.length-1]!==i)a.push(i)}}}
}
// Alturas: cada carretera guarda tramos [inicio, h, h, h…] cada 20 m (en décimas de metro)
const HS=20;function hzAt(c,l){const z=c.z;if(!z)return 0;const k=l/HS;for(const r of z){const a=k-r[0],n=r.length-2;if(a<0||a>n)continue;const i=Math.min(n-1,a|0),f=a-i;return n<1?r[1]/10:(r[i+1]+(r[i+2]-r[i+1])*f)/10}return 0}
function plen(i){const o=i*6,ax=pc[o],ay=pc[o+1],bx=pc[o+2],by=pc[o+3],cx=pc[o+4],cy=pc[o+5],L=Math.hypot(bx-ax,by-ay)+Math.hypot(cx-bx,cy-by),N=Math.max(2,Math.ceil(L/22));let l=0,X=ax,Y=ay;for(let k=1;k<=N;k++){const t=k/N,u=1-t,x=u*u*ax+2*u*t*bx+t*t*cx,y=u*u*ay+2*u*t*by+t*t*cy;l+=Math.hypot(x-X,y-Y);X=x;Y=y}return l}
function cum(c){if(!c.cum){c.cum=new Float32Array(c.n1-c.n0+1);for(let i=c.n0;i<c.n1;i++)c.cum[i-c.n0+1]=c.cum[i-c.n0]+plen(i)}return c.cum}
const cache=new Map;
function sample(i){let s=cache.get(i);if(s)return s;if(cache.size>4000)cache.clear();
  const o=i*6,ax=pc[o],ay=pc[o+1],bx=pc[o+2],by=pc[o+3],cx=pc[o+4],cy=pc[o+5],L=Math.hypot(bx-ax,by-ay)+Math.hypot(cx-bx,cy-by),N=Math.max(2,Math.ceil(L/22)),p=new Float32Array((N+1)*5);let l=0;
  for(let k=0;k<=N;k++){const t=k/N,u=1-t,x=u*u*ax+2*u*t*bx+t*t*cx,y=u*u*ay+2*u*t*by+t*t*cy;let tx=u*(bx-ax)+t*(cx-bx),ty=u*(by-ay)+t*(cy-by),h=Math.hypot(tx,ty)||1;
    if(k)l+=Math.hypot(x-p[k*5-5],y-p[k*5-4]);p[k*5]=x;p[k*5+1]=y;p[k*5+2]=tx/h;p[k*5+3]=ty/h;p[k*5+4]=l}
  const ch=chains[pr[i]],h=new Float32Array(N+1);let l0=0;if(ch.z){l0=cum(ch)[i-ch.n0];for(let k=0;k<=N;k++)h[k]=hzAt(ch,l0+p[k*5+4])}
  const w=new Float32Array(N+1).fill(HW[ch.k]);if(ch.we){const cu=cum(ch),T=cu[cu.length-1];l0=cu[i-ch.n0];for(let k=0;k<=N;k++){const q=l0+p[k*5+4];if(ch.we[0]&&q<90)w[k]=ch.we[0]+(w[k]-ch.we[0])*ss(0,90,q);if(ch.we[1]&&T-q<90)w[k]=ch.we[1]+(w[k]-ch.we[1])*ss(0,90,T-q)}}
  s={p,N,L:l,k:ch.k,id:pr[i],h,w,l0,up:!!ch.z};cache.set(i,s);return s}
function pieces(x0,y0,x1,y1){const o=new Set;for(let i=Math.floor(x0/CELL);i<=Math.floor(x1/CELL);i++)for(let j=Math.floor(y0/CELL);j<=Math.floor(y1/CELL);j++){const c=cells.get(ck(i,j));if(c)for(const p of c)o.add(p)}return o}
// Tramos [ax,ay,bx,by,medioAncho] dentro de una caja
function segs(x0,y0,x1,y1){const o=[];for(const i of pieces(x0,y0,x1,y1)){const s=sample(i),p=s.p;
  for(let k=0;k<s.N;k++){const a=k*5;if(Math.max(p[a],p[a+5])<x0||Math.min(p[a],p[a+5])>x1||Math.max(p[a+1],p[a+6])<y0||Math.min(p[a+1],p[a+6])>y1)continue;const ha=s.h[k],hb=s.h[k+1],hm=Math.max(ha,hb);o.push(p[a],p[a+1],p[a+5],p[a+6],Math.max(s.w[k],s.w[k+1]),s.k,ha,hb,hm>.4?(urban((p[a]+p[a+5])/2,(p[a+1]+p[a+6])/2)>.15?1.6:1+hm*1.75):0,s.id)}}return o}
const SS=10;
function dist(S,x,y){let m=1e9;for(let i=0;i<S.length;i+=SS){const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1),d=Math.hypot(x-ax-t*dx,y-ay-t*dy)-S[i+4]-S[i+8];if(d<m)m=d}return m}
// distancia a vías bajas: las que van en alto no estorban a una calle que pasa por debajo
function distLow(S,x,y){let m=1e9;for(let i=0;i<S.length;i+=SS){if(Math.min(S[i+6],S[i+7])>=4.9)continue;const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1),d=Math.hypot(x-ax-t*dx,y-ay-t*dy)-S[i+4];if(d<m)m=d}return m}
// distancia solo a carreteras a nivel del suelo que admiten cruces
function distG(S,x,y){let m=1e9;for(let i=0;i<S.length;i+=SS){if(S[i+5]!==2||S[i+6]>.4||S[i+7]>.4)continue;const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1),d=Math.hypot(x-ax-t*dx,y-ay-t*dy)-S[i+4];if(d<m)m=d}return m}
function nearest(x,y,maxK=2,R=4000){let b=null;
  for(let r=0;r*CELL<R&&!(b&&r*CELL>b.d+CELL);r++){const i=Math.floor(x/CELL),j=Math.floor(y/CELL);
    for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++){if(Math.max(Math.abs(a),Math.abs(c))!==r)continue;
      for(const q of cells.get(ck(i+a,j+c))||[]){const s=sample(q);if(s.k>maxK)continue;
        for(let k=0;k<=s.N;k++){const o=k*5,d=Math.hypot(s.p[o]-x,s.p[o+1]-y);if(!b||d<b.d)b={d,x:s.p[o],y:s.p[o+1],tx:s.p[o+2],ty:s.p[o+3],k:s.k,n:chains[s.id].n,h:s.h[k],w:s.w[k]}}}}}
  return b}

// ---- Ciudades reales: el tamaño y la altura salen de su población ----
let cc;const CC=2048;
function indexCities(){cc=new Map;M.cities.forEach((c,i)=>{const r=Math.max(110,230*Math.pow(c[2]/20000,.36)),h=c[2]<40000?0:Math.min(330,14*Math.pow(c[2]/40000,.6));c.push(r,h);
  for(let a=Math.floor((c[3]-r)/CC);a<=Math.floor((c[3]+r)/CC);a++)for(let b=Math.floor((c[4]-r)/CC);b<=Math.floor((c[4]+r)/CC);b++){const k=ck(a,b);cc.has(k)?cc.get(k).push(c):cc.set(k,[c])}})}
const U=[0,0,0];
function urban0(x,y){const L=cc.get(ck(Math.floor(x/CC),Math.floor(y/CC)));let q=1,t=0,pp=0;
  if(L)for(const c of L){const d=Math.hypot(x-c[3],y-c[4]);if(d<c[5]){q*=d/c[5];if(c[2]>pp)pp=c[2];if(c[6]){const e=d/(.3*c[5]);t=Math.max(t,c[6]*Math.exp(-e*e))}}}
  U[0]=1-q;U[1]=t;U[2]=pp;return U[0]}
// El patio del garaje inicial está en el campo: terreno llano alrededor, sin cambiar las calles
function urban(x,y){urban0(x,y);const s=sites[979];if(s){const d=Math.hypot(x-(s[1]+.5)*BX,(y-(s[2]+.5)*BY)*1.45);if(d<160)U[0]=Math.max(U[0],.2*ss(160,72,d))}return U[0]}
const near=(x,y)=>{let b=null,m=1e9;for(const c of M.cities){const d=Math.hypot(x-c[3],y-c[4])-c[5]*1.5;if(d<m){m=d;b=c}}return{c:b,d:Math.hypot(x-b[3],y-b[4])}};
// Calles en cuadrícula. Tipos: 1 residencial, 2 avenida, 3 camino rural, 4 calle con aceras.
// Una calle solo existe si sus dos extremos siguen hacia otra calle o carretera: no quedan calles sueltas.
const sgc=new Map;function segNear(x,y){const i=Math.floor(x/C),j=Math.floor(y/C),k=ck(i,j);let s=sgc.get(k);if(!s){if(sgc.size>900)sgc.clear();sgc.set(k,s=segs(i*C-70,j*C-70,i*C+C+70,j*C+C+70))}return s}
const cross=(ax,ay,bx,by,cx,cy,dx,dy)=>{const o=(px,py,qx,qy,rx,ry)=>(qx-px)*(ry-py)-(qy-py)*(rx-px);return o(ax,ay,bx,by,cx,cy)*o(ax,ay,bx,by,dx,dy)<0&&o(cx,cy,dx,dy,ax,ay)*o(cx,cy,dx,dy,bx,by)<0};
const T3=[0,0,0];const dry=(x,y)=>{satAt(x,y,T3);return ss(.36,.6,(T3[0]+T3[1]+T3[2])/3)};
const memo=[new Map,new Map,new Map,new Map,new Map];
const mem=(m,f)=>(ns,i,j)=>{const k=(i*4096+j)*2+ns;let v=m.get(k);if(v===undefined){if(m.size>90000)m.clear();v=f(ns,i,j);m.set(k,v)}return v};
// Caminos rurales sobre una malla de 1024 m, podando los que no llevan a ninguna parte
const act=(a,b)=>hash(a,b,7)<.72;
const rr0=mem(memo[3],(ns,a,b)=>{if(!act(a,b)||!act(ns?a:a+1,ns?b+1:b))return 0;const x=a*1024,y=b*1024;for(let k=0;k<=6;k++){const px=ns?x:x+k*171,py=ns?y+k*171:y;if(landAt(px,py)<45)return 0;if(k%3===0&&(rough(px,py)>.2||dry(px,py)>.8))return 0}return 1});
const tied=(a,b)=>{const x=a*1024,y=b*1024;return distG(segNear(x,y),x,y)<14||urban0(x,y)>.16};
const rdeg=(f,a,b)=>f(1,a,b)+f(1,a,b-1)+f(0,a,b)+f(0,a-1,b);
const rr=mem(memo[4],(ns,a,b)=>rr0(ns,a,b)&&(rdeg(rr0,a,b)>1||tied(a,b))&&(ns?rdeg(rr0,a,b+1)>1||tied(a,b+1):rdeg(rr0,a+1,b)>1||tied(a+1,b))?1:0);
const base=(ns,i,j)=>{const x=ns?i*BX:(i+.5)*BX,y=ns?(j+.5)*BY:j*BY,x0=ns?x:i*BX,y0=ns?j*BY:y,x1=ns?x:x0+BX,y1=ns?y0+BY:y,line=ns?i%4===0:j%6===0,d=urban0(x,y),t=U[1],pop=U[2];let ty=0;
  if(d>0&&d+(noise(x/300,y/300,5)-.5)*.14>.13&&landAt(x,y)>18&&landAt(x0,y0)>18&&landAt(x1,y1)>18)ty=line&&d>.24&&pop>60000?2:t>26||d>.5&&pop>25000?4:1;
  if(ty===1&&!line&&hash(i,j,ns?1:2)<.15)ty=0;
  if(!ty&&(ns?i%8===0:j%12===0)&&rr(ns,Math.floor((x+1)/1024),Math.floor((y+1)/1024)))ty=3;
  return ty};
const raw=mem(memo[0],(ns,i,j)=>{const ty=base(ns,i,j);if(!ty)return 0;const x0=i*BX,y0=j*BY,x1=ns?x0:x0+BX,y1=ns?y0+BY:y0,x=(x0+x1)/2,y=(y0+y1)/2;
  const S=segNear(x,y);let on=0;for(let k=0;k<5;k++){const q=.1+k*.2;if(distLow(S,x0+(x1-x0)*q,y0+(y1-y0)*q)<WT[ty]*.7)on++}if(on>=3)return 0;
  // cruza por debajo si hay altura; a nivel solo con carreteras de dos carriles
  for(let k=0;k<S.length;k+=SS){if(!cross(x0,y0,x1,y1,S[k],S[k+1],S[k+2],S[k+3]))continue;const h=Math.min(S[k+6],S[k+7]),H=Math.max(S[k+6],S[k+7]);if(h>=5.1)continue;if(S[k+5]===2&&H<.4)continue;return 0}
  return ty});
// Poda global calculada para todo el país: quita calles sin salida e islas sin conexión
let cut=null;const ek=(ns,i,j)=>(i*4096+j)*2+ns;
const edge=(ns,i,j)=>{const e=raw(ns,i,j);return e&&cut&&cut.has(ek(ns,i,j))?0:e};
const tieNode=(i,j)=>{const x=i*BX,y=j*BY;return distG(segNear(x,y),x,y)<9};
// ¿Dónde cruza esta calle una carretera a nivel? Devuelve metros desde su inicio
const xm=new Map;function edgeX(ns,i,j){const k=ek(ns,i,j);let v=xm.get(k);if(v)return v;if(xm.size>20000)xm.clear();v=[];const x0=i*BX,y0=j*BY,x1=ns?x0:x0+BX,y1=ns?y0+BY:y0,S=segNear((x0+x1)/2,(y0+y1)/2);for(let q=0;q<S.length;q+=SS){if(S[q+5]!==2||S[q+6]>.4||!cross(x0,y0,x1,y1,S[q],S[q+1],S[q+2],S[q+3]))continue;const o=ns?0:1,t_=((ns?x0:y0)-S[q+o])/((S[q+2+o]-S[q+o])||1e-6);v.push((ns?S[q+1]+(S[q+3]-S[q+1])*t_-y0:S[q]+(S[q+2]-S[q])*t_-x0))}xm.set(k,v);return v}
function gridDist(x,y){let m=1e9;const i=Math.round(x/BX),j=Math.round(y/BY),a=Math.floor(x/BX),b=Math.floor(y/BY);
  let e=edge(1,i,b);if(e)m=Math.abs(x-i*BX)-WT[e];e=edge(0,a,j);if(e)m=Math.min(m,Math.abs(y-j*BY)-WT[e]);return m}
const signal=(i,j)=>{const n=Math.max(edge(1,i,j)%3?edge(1,i,j):0,edge(1,i,j-1)%3?edge(1,i,j-1):0),e=Math.max(edge(0,i,j)%3?edge(0,i,j):0,edge(0,i-1,j)%3?edge(0,i-1,j):0);return n>=2&&e>=2||(n===2&&e===1||n===1&&e===2)&&hash(i,j,83)<.45};
const sigO=w=>w>8?w-.8:w+.75;   // dónde va el poste del semáforo: en la acera, nunca sobre el asfalto
const legs=(i,j)=>[edge(1,i,j-1),edge(1,i,j),edge(0,i-1,j),edge(0,i,j)];   // sur, norte, oeste, este
const ctl=(ns,i,j)=>{if(signal(i,j))return'sig';const L=legs(i,j),me=ns?Math.max(L[0],L[1]):Math.max(L[2],L[3]),ot=ns?Math.max(L[2],L[3]):Math.max(L[0],L[1]);if(!ot)return'go';const R_=[0,1,4,2,3],q=[0,1,4,2,3];return q[me]>q[ot]?'go':'stop'};
// Terrenos de agencias, garajes y talleres: [tipo, manzana i, j, ciudad]
let sites=[],siteM=new Map;const lmM=new Map,tollM=new Map;let tolls=[];const siteZone=s=>{const x=s[1]*BX+BX/2,y=s[2]*BY+BY*.3;return[x,y]};
// Muelle libre para estacionar el remolque: centro de la puerta y borde del edificio
const dockL=s=>{const[T,a,b]=s,A_=T===0||T===4,t=[edge(0,a,b),edge(0,a,b+1),edge(1,a,b),edge(1,a+1,b)],mg=e=>e?WT[e]+(e===1?.4:e===3?3:0):1,ya=b*BY+mg(t[0]),yb=(b+1)*BY-mg(t[1]),xa=a*BX+mg(t[2]),xb=(a+1)*BX-mg(t[3]),w=xb-xa,l=yb-ya,x1=xa+w*.1,x2=A_?xb-w*.3:xb-w*.24,n=7,d=(x2-x1)/n,yn=ya+l*.62,H=k=>A_&&hash(a*7+b,k,61)<.5;return{D:Array.from({length:n},(_,k)=>({k,x:x1+d*(k+.5),o:H(k)})),y:yn,w:d,xa,xb,ya,yb}};
// Muelle según la dificultad: en experto queda entre dos remolques (los que falten se ponen solo durante la maniobra)
const dock=(s,hard=0,seed=0)=>{const L=dockL(s),F=L.D.filter(q=>!q.o&&q.k>0&&q.k<6),O=k=>L.D[k]&&L.D[k].o?1:0;let q;if(hard){F.sort((p,r)=>O(r.k-1)+O(r.k+1)-O(p.k-1)-O(p.k+1)||hash(p.k,seed,5)-hash(r.k,seed,5));q=F[0]}else{F.sort((p,r)=>Math.abs(p.k-3)+(O(p.k-1)+O(p.k+1))*1.2-Math.abs(r.k-3)-(O(r.k-1)+O(r.k+1))*1.2);q=F[0]}q=q||L.D.find(q=>!q.o)||L.D[3];return{x:q.x,y:L.y,w:L.w,xa:L.xa,xb:L.xb,ya:L.ya,yb:L.yb,doors:L.D,add:hard?[q.k-1,q.k+1].filter(k=>!O(k)).map(k=>L.D[k].x):[]}};
const camera=(i,j)=>hash(i,j,91)<.38&&signal(i,j);
const limit=(k,u)=>k===0?(u>.13?90:110):k===1?90:k===3?50:u>.13?60:90,SL=[0,40,60,70,50];   // km/h
const phase=(i,j,t)=>{const q=(t+hash(i,j,77)*26)%26;return q<11?[0,2]:q<13?[1,2]:q<24?[2,0]:[2,1]};   // 0 verde, 1 ámbar, 2 rojo: [norte-sur, este-oeste]

// ---- Atlas de vías: columnas [x0,x1] en metros sobre 120 m ----
const COL={h:[[0,27],[28,43],[44,54],[161,171]],e:[0,[107,119],[73,97],[98,106],[55,72]],x:[120,129],asf:[130.4,133.6],lot:[135,151],pave:[152,156],drive:[157,159.6]},AW=172,VT=24;
// Tipos de instancias
const N_T=7;                                 // especies: 2 frondosas, conífera, palmera, desierto, arbusto, hierba
function gen(ix,iy){
  const x0=ix*C,y0=iy*C,R=rng((ix*73856093^iy*19349663)|0),c={ix,iy,x0,y0,bld:[],b:[[],[],[],[],[]],roof:[],plain:[],small:[],rail:[],el:null,brk:[],tree:[],spd:[],car:Array.from({length:14},()=>[]),ped:[],wire:[],sgn:[],sig:[],join:[],end:[],xsig:[],wind:[],beacon:[],fu:[],fx:[],fe:[],sgB:[],site:[],big:[],cow:[],lm:[],gas:[],toll:[],stop:[],adv:[],E:[],hw:[],veg:Array.from({length:N_T},()=>[]),lamp:[],hill:null,water:false};
  const S=segs(x0-40,y0-40,x0+C+40,y0+C+40),mx=x0+C/2,my=y0+C/2,[lon,lat]=lonlat(mx,my);
  // Relieve: plano junto a las vías, sube al alejarse
  const amp=ss(.06,.75,rough(mx,my)),N=16,h=new Float32Array(17*17),ld=new Float32Array(17*17);let any=false,wet=false;
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const v=landAt(x0+i*16,y0+j*16);ld[j*17+i]=v;if(v<6)wet=true}
  c.water=wet;
  if(rough(x0,y0)+rough(x0+C,y0+C)+rough(mx,my)>.06){const F=segs(x0-360,y0-360,x0+C+360,y0+C+360);
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=x0+i*16,y=y0+j*16,a=ss(.03,.75,rough(x,y));if(a<=0)continue;
      let d=Math.min(dist(F,x,y),360);if(d<26)continue;const L=ld[j*17+i];if(L<50)continue;
      const u=urban(x,y);if(u>.05)continue;
      let g=1e9;const gx=Math.round(x/1024)*1024,gy=Math.round(y/1024)*1024;
      if(edge(1,Math.round(gx/BX),Math.floor(y/BY)))g=Math.abs(x-gx);if(edge(0,Math.floor(x/BX),Math.round(gy/BY)))g=Math.min(g,Math.abs(y-gy));if(g<24)continue;d=Math.min(d,g);
      const r=1-Math.abs(2*fbm(x/420,y/420,20)-1),v=a*(ss(26,360,d)*(60+250*r*r)*(.4+.9*noise(x/1500,y/1500,30))+ss(26,120,d)*9*noise(x/60,y/60,31))*(1-u*20)*ss(50,220,L);
      if(v>.05){h[j*17+i]=v;any=true}}}
  if(any)c.hill=h;
  // Suelo con color del satélite real
  const pos=new Float32Array(289*3),col=new Float32Array(289*3),lnd=new Float32Array(289),uv=new Float32Array(289*2),nor=new Float32Array(289*3),fl=[],hi=[],t=[0,0,0];
  satAt(mx,my,t);const lum=(t[0]+t[1]+t[2])/3,forest=1-ss(.13,.34,lum),desert=ss(.36,.52,lum)*(lon<-98?1:.2),west=lon<-102.5,farm=amp<.12&&desert<.6&&lon>-122?1:0;
  const arid=lat<39.8&&lon>-119.5&&lon<-108.5&&forest<.7;
  c.biome={forest,desert,lat,lon};
  const FC=[[.42,.42,.16],[.62,.52,.28],[.3,.4,.14],[.5,.4,.26],[.36,.44,.2]],f1=FC[hash(ix,iy,40)*5|0],fa=farm*(.25+.45*hash(ix,iy,41))*(forest<.75?1:.35);
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*17+i,x=x0+i*16,y=y0+j*16;satAt(x,y,t);const u=urban(x,y),nv=.8+.4*fbm(x/90,y/90,50);
    pos[k*3]=i*16;pos[k*3+1]=h[k];pos[k*3+2]=-j*16;uv[k*2]=x/14;uv[k*2+1]=y/14;lnd[k]=ld[k];
    const l=(t[0]+t[1]+t[2])/3;for(let q=0;q<3;q++){let v=Math.pow(cl(l+(t[q]-l)*1.3,0.03,1),.62)*[.95,1,.86][q];v+=(f1[q]*1.25-v)*fa*(1-ss(.02,.1,u));v+=([.36,.42,.25][q]-v)*ss(.03,.2,u)*.75;v+=(.43-v)*Math.max(ss(.45,.75,u),ss(20,60,U[1]))*.85;
      const be=1-ss(4,26,ld[k]);v+=([.78,.7,.52][q]-v)*be*.8;const rk=ss(40,170,h[k]);v+=([.47,.43,.39][q]-v)*rk*.6;col[k*3+q]=Math.pow(v*nv,2.2)}
    const g=(a,b)=>h[cl(b,0,16)*17+cl(a,0,16)],nx=g(i-1,j)-g(i+1,j),nz=g(i,j+1)-g(i,j-1),q=1/Math.hypot(nx,32,nz);nor[k*3]=nx*q;nor[k*3+1]=32*q;nor[k*3+2]=nz*q}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*17+i,b=a+1,d=a+17,e=d+1;if(ld[a]<-40&&ld[b]<-40&&ld[d]<-40&&ld[e]<-40)continue;(h[a]||h[b]||h[d]||h[e]?hi:fl).push(a,b,e,a,e,d)}
  c.ground={pos,col,lnd,uv,nor,fl,hi};
  // ---- Vías ----
  const rp=[],ru=[],ri=[];
  const quad=(q,u)=>{const o=rp.length/3;for(let k=0;k<4;k++){rp.push(q[k*2]-x0,0,-(q[k*2+1]-y0));ru.push(u[k*2]/AW,u[k*2+1]/VT)}ri.push(o,o+1,o+2,o,o+2,o+3)};
  const strip=(ax,ay,bx,by,nax,nay,nbx,nby,w,k,v0,v1)=>quad([ax-nax*w,ay-nay*w,ax+nax*w,ay+nay*w,bx+nbx*w,by+nby*w,bx-nbx*w,by-nby*w],[k[0],v0,k[1],v0,k[1],v1,k[0],v1]);
  const pad=(xa,ya,xb,yb,k)=>quad([xa,ya,xb,ya,xb,yb,xa,yb],[k[0],ya-y0,k[1],ya-y0,k[1],yb-y0,k[0],yb-y0]);
  const flat_=(L,q,k,z=0)=>{let A=0;for(let n=0;n<8;n+=2)A+=q[n]*q[(n+3)%8]-q[(n+2)%8]*q[n+1];if(A<0)q=[q[0],q[1],q[6],q[7],q[4],q[5],q[2],q[3]];for(const n of[0,1,2,0,2,3])L.push(q[n*2]-x0,z,-(q[n*2+1]-y0),k)};
  const rect=(L,xa,ya,xb,yb,k,z)=>flat_(L,[xa,ya,xb,ya,xb,yb,xa,yb],k,z);
  const hw=[[],[],[],[]];
  for(const i of pieces(x0,y0,x0+C,y0+C)){const s=sample(i),p=s.p,f=Math.max(1,Math.round(s.L/VT))*VT/s.L;
    for(let k=0;k<s.N;k++){const a=k*5,b=a+5,qx=(p[a]+p[b])/2,qy=(p[a+1]+p[b+1])/2;if(qx<x0||qx>=x0+C||qy<y0||qy>=y0+C)continue;hw[s.k].push([p,a,b,f,i,k,s]);c.hw.push([i,k])}}
  const hwy=k=>{for(const[p,a,b,f,,q,s]of hw[k])if(s.h[q]<.06&&s.h[q+1]<.06)strip(p[a],p[a+1],p[b],p[b+1],p[a+3]*s.w[q],-p[a+2]*s.w[q],p[b+3]*s.w[q+1],-p[b+2]*s.w[q+1],1,COL.h[k],p[a+4]*f,p[b+4]*f)};
  const I0=ix*2,J0=iy*3,E=c.E;
  for(let i=0;i<2;i++)for(let j=0;j<3;j++)for(const ns of[1,0]){const e=edge(ns,I0+i,J0+j);if(e)E.push([ns,(I0+i)*BX,(J0+j)*BY,e,I0+i,J0+j])}
  // Ayudas para construir
  const palm=lat<29.8||(lat<35.2&&lon<-116.5)||(lat<36.5&&lon<-109&&desert>.2&&R()<.6),conif=(west&&lat>36&&desert<.3&&!arid)||lat>45.5&&desert<.5,cityTree=()=>palm&&R()<.65?3:conif&&R()<.5?2:R()<.55?0:1;
  const free=(x,y,r)=>dist(S,x,y)>r&&landAt(x,y)>r+10,occ=[];
  // ¿El rectángulo pisa alguna calle de la cuadrícula?
  const onSt=(x,y,sx,sy)=>{const i=Math.round(x/BX),j=Math.round(y/BY);let d=Math.abs(x-i*BX)-sx/2;if(d<12)for(const b of new Set([Math.floor((y-sy/2)/BY),Math.floor((y+sy/2)/BY)])){const e=edge(1,i,b);if(e&&d<WT[e]-.3)return true}d=Math.abs(y-j*BY)-sy/2;if(d<12)for(const a of new Set([Math.floor((x-sx/2)/BX),Math.floor((x+sx/2)/BX)])){const e=edge(0,a,j);if(e&&d<WT[e]-.3)return true}return false};
  const clear=(x,y,sx,sy,m=1.2)=>{if(landAt(x,y)<Math.max(sx,sy)/2+12||onSt(x,y,sx,sy))return false;for(const a of[-.5,0,.5])for(const b of[-.5,0,.5])if(dist(S,x+a*sx,y+b*sy)<m)return false;return!occ.some(o=>Math.abs(o[0]-x)<(o[2]+sx)/2&&Math.abs(o[1]-y)<(o[3]+sy)/2)};
  const pl=(x,y,z,sx,h,sy,a,b,d,rot=0)=>c.plain.push(x,y,z,sx,h,sy,rot,a,b,d),sm=(x,y,z,sx,h,sy,a,b,d,rot=0)=>c.small.push(x,y,z,sx,h,sy,rot,a,b,d);
  // dentro de un intercambio no se construye
  const rampS=[];for(let i=0;i<S.length;i+=SS)if(S[i+5]===3)rampS.push([(S[i]+S[i+2])/2,(S[i+1]+S[i+3])/2,S[i+9]]);
  const inLoop=(x,y)=>{if(rampS.length<4)return false;let q=0;for(const r of rampS){const dx=r[0]-x,dy=r[1]-y;if(dx*dx+dy*dy<3000)q|=dx>0?(dy>0?1:2):(dy>0?4:8)}return q===15};
  const put=(k,x,y,sx,sy,z,hh,g,b,q,m)=>{if(!clear(x,y,sx,sy,m)||inLoop(x,y))return false;c.b[k].push(x,y,z,sx,hh,sy,0,g,b,q);c.bld.push([x,y,sx/2,sy/2,z+hh]);occ.push([x,y,sx+1,sy+1]);return true};
  const tr=(k,x,y,s)=>{if(dist(S,x,y)>2&&landAt(x,y)>8&&!occ.some(o=>Math.abs(o[0]-x)<o[2]/2+1&&Math.abs(o[1]-y)<o[3]/2+1))c.veg[k].push(x,y,groundAt(c,x,y),s,s*(.9+R()*.25),s,R()*6.28,.8+R()*.35,.85+R()*.25,.8+R()*.3),k<4&&c.tree.push([x,y,groundAt(c,x,y),s])};
  const CC_=[[.82,.82,.8],[.05,.05,.06],[.42,.44,.46],[.2,.21,.23],[.5,.04,.03],[.05,.13,.32],[.8,.8,.78],[.3,.27,.22],[.04,.17,.12],[.62,.6,.55]];
  const jit=a=>{const v=.8+R()*.4;return a.map(q=>Math.min(1,q*v*(.94+R()*.12)))};
  const car=(x,y,rot,k=R()<.3?0:R()<.32?1:R()<.3?9:R()<.3?2:R()<.36?11:R()<.4?10:R()<.45?4:R()<.5?13:3)=>{if(dist(S,x,y)<1.5||landAt(x,y)<8)return;c.car[k].push(x,y,groundAt(c,x,y),1,1,1,rot+(R()-.5)*.04,...jit(CC_[R()*CC_.length|0]))};
  // Estacionamiento con filas de autos; el largo va en y
  const pole=(x,y,z,h,f)=>{const a=c.plain.length,l=c.lamp.length,s=c.spd.length,o=c.stop.length;f();c.brk.push([x,y,z,h,a,c.plain.length,l,c.lamp.length,c.spd.length>s?s:-1,c.stop.length>o?o:-1])};
  const lot=(xa,ya,xb,yb,fill)=>{const n=Math.max(1,Math.floor((xb-xa)/16)),w=(xb-xa)/n;for(let i=0;i<n;i++){const a=xa+i*w;pad(a,ya,a+w,yb,COL.lot);for(let y=Math.ceil((ya-y0)/2.6667)*2.6667+y0+1.33;y<yb-1.4;y+=2.6667)for(const s of[0,1])if(R()<fill&&!occ.some(o=>Math.abs(o[0]-(a+w/2))<o[2]/2+w/2&&Math.abs(o[1]-y)<o[3]/2+1.5))car(a+(s?w-2.6:2.6),y,s?Math.PI:0)}
    if(yb-ya>18){const X=(xa+xb)/2,Y=(ya+yb)/2;pole(X,Y,0,8,()=>{pl(X,Y,0,.7,.7,.7,.45,.44,.42);pl(X,Y,0,.22,8,.22,.3,.3,.32);pl(X,Y,7.9,2,.12,.4,.3,.3,.32);c.lamp.push(X,Y,7.9)})}};
  const roofBits=(x,y,h,sx,sy,k)=>{for(let q=0;q<k;q++)pl(x+(R()-.5)*sx*.6,y+(R()-.5)*sy*.6,h,1.6+R()*2,1.1+R()*1,1.4+R()*2,.42,.43,.44);if(h>14&&h<60&&R()<.22){const a=x+sx*.25,b=y-sy*.2;pl(a,b,h,2.6,1.6,2.6,.12,.1,.09);pl(a,b,h+1.6,3.2,3.4,3.2,.3,.19,.12)}};
  const tower=(x,y,sx,sy,hh)=>{hh=Math.round(hh/3.2)*3.2;const v=.72+R()*.42,g=v*(.94+R()*.1),k=hh>38?0:1;if(!put(k,x,y,sx,sy,0,hh,v,g,v*(.92+R()*.14)))return false;
    c.b[4].push(x,y,0,sx+.5,4.2,sy+.5,0,1,1,1);pl(x,y,4.2,sx+.7,.35,sy+.7,.35,.35,.36);
    if(hh>70&&R()<.65){const up=Math.round(hh*(.15+R()*.25)/3.2)*3.2;c.b[0].push(x,y,hh,sx*.68,up,sy*.68,0,v,g,v);pl(x,y,hh,sx+.3,1,sy+.3,.3,.3,.31);hh+=up;if(R()<.5){const u2=Math.round(up*.5/3.2)*3.2;c.b[0].push(x,y,hh,sx*.42,u2,sy*.42,0,v,g,v);hh+=u2}}else pl(x,y,hh,sx+.3,.9,sy+.3,.34,.34,.35);
    roofBits(x,y,hh,sx*.5,sy*.5,3);if(hh>150)pl(x,y,hh,.8,hh*.14,.8,.5,.5,.5);return true};
  const shop=(x,y,sx,sy,fl)=>{const hh=4.2+fl*3.2,v=.72+R()*.45;if(!put(fl?1:3,x,y,sx,sy,0,hh,v*(.95+R()*.15),v,v*(.9+R()*.12)))return false;c.b[4].push(x,y,0,sx+.4,4.2,sy+.4,0,1,1,1);pl(x,y,hh,sx+.35,.8,sy+.35,.4,.38,.36);roofBits(x,y,hh,sx,sy,2);if(!fl&&R()<.6)c.adv.push(x,y,hh+.6,sx*.5,2,.4,R()<.5?0:Math.PI,1,1,1);return true};
  const gas=(x,y)=>{if(!clear(x,y,30,24))return false;c.gas.push([x-3,y-4]);rect(c.fu,x-16,y-13,x+16,y+13,4);const h=R()<.5?[.55,.05,.04]:[.05,.2,.45];pl(x-3,y-4,4.8,17,1,9,.85,.85,.83);pl(x-3,y-4,4.95,17.2,.5,9.2,...h);for(const a of[-9,3])for(const b of[-6.5,-1.5])pl(x+a,y+b,0,.4,4.8,.4,.7,.7,.7);for(const a of[-9,-3,3])pl(x+a,y-4,0,.9,1.7,.6,.75,.75,.75);put(3,x,y+8,18,7,0,4,.9,.88,.85,0);c.b[4].push(x,y+8,0,18.3,3.6,7.3,0,1,1,1);pole(x+13,y-10,0,7,()=>pl(x+13,y-10,0,.4,7,.4,.5,.5,.5));c.adv.push(x+13,y-10,6,4,2.6,.4,0,1,1,1);car(x-6,y-6.5,0);if(R()<.6)car(x,y-1.7,Math.PI);occ.push([x,y-4,28,16]);return true};
  const pave=(xa,ya,xb,yb,k=COL.pave)=>{if(landAt((xa+xb)/2,(ya+yb)/2)<30||landAt(xa,ya)<10||landAt(xb,ya)<10||landAt(xa,yb)<10||landAt(xb,yb)<10)return;rect(c.fu,xa,ya,xb,yb,k===COL.pave?1:k===COL.drive?4:0)};
  const HC=[[.88,.86,.8],[.62,.65,.67],[.5,.4,.29],[.38,.48,.53],[.72,.62,.44],[.5,.28,.2],[.8,.76,.64],[.33,.38,.33]];
  // side: 0 sur, 1 norte, 2 oeste, 3 este (dónde está la calle)
  const house=(sx0,sy0,side,depth)=>{const h=side<2,sg=side===0||side===2?1:-1,w=9+R()*4,l=8+R()*3,set=7+R()*3,x=h?sx0:sx0+sg*(set+l/2),y=h?sy0+sg*(set+l/2):sy0,ax=h?w:l,ay=h?l:w,fl=R()<.45?6:3.4,p=HC[R()*HC.length|0],q=.32+R()*.35;
    if(!put(2,x,y,ax,ay,0,fl,...p))return false;const rc=[q*.85,q*.75,q*.7];
    if(h)c.roof.push(x,y,fl,ax+1.2,2+R()*1.2,ay+1.2,0,...rc);else c.roof.push(x,y,fl,ay+1.2,2+R()*1.2,ax+1.2,Math.PI/2,...rc);
    pl(x+ax*.28,y+ay*.12,fl,.8,3.4,.8,.36,.2,.16);
    // garaje, entrada y auto
    const gx=h?x+ax/2+2.6:x,gy=h?y:y+ay/2+2.6;if(clear(gx,gy,4.6,4.6)){c.b[2].push(gx,gy,0,h?5:ax*.8,2.9,h?ay*.8:5,0,...p);c.bld.push([gx,gy,2.5,2.5,2.9]);occ.push([gx,gy,5.4,5.4]);pl(gx,gy,2.9,h?5.6:ax*.86,.25,h?ay*.86:5.6,...rc);
      if(h){sm(gx,gy-sg*(ay*.4+.03),.1,4,2.3,.1,.8,.8,.78);pave(gx-2,Math.min(sy0-sg*1,gy-sg*ay*.4),gx+2,Math.max(sy0-sg*1,gy-sg*ay*.4),COL.drive);if(R()<.55)car(gx,sy0+sg*3.2,Math.PI/2)}
      else{sm(gx-sg*(ax*.4+.03),gy,.1,.1,2.3,4,.8,.8,.78);pave(Math.min(sx0-sg*1,gx-sg*ax*.4),gy-2,Math.max(sx0-sg*1,gx-sg*ax*.4),gy+2,COL.drive);if(R()<.55)car(sx0+sg*3.2,gy,0)}}
    // porche, buzón, cerca, piscina y jardín
    if(h){sm(x-ax*.2,y-sg*(ay/2+1),2.5,3.4,.18,2,...rc);sm(x-ax*.2-1.5,y-sg*(ay/2+1.8),0,.14,2.5,.14,.85,.85,.82);sm(x-ax*.2+1.5,y-sg*(ay/2+1.8),0,.14,2.5,.14,.85,.85,.82);sm(x-ax*.2,y-sg*(ay/2+.04),.1,1,2.1,.12,.25,.1,.07)}
    sm(h?sx0-3:sx0+sg*.7,h?sy0+sg*.7:sy0-3,0,.18,1.15,.3,.2,.22,.25);
    const bx=h?x:x+sg*(l/2+6),by=h?y+sg*(l/2+6):y;
    if(R()<.4){const f=R()<.5?[.72,.71,.68]:[.3,.2,.12],W2=h?w+7:.1,L2=h?.1:w+7;sm(h?x+1.5:x+sg*(l/2+depth),h?y+sg*(l/2+depth):y+1.5,0,W2,1.5,L2,...f)}
    if(R()<.1&&!conif)sm(bx,by,.02,6.5,.12,3.6,.08,.4,.5);
    if(R()<.75)tr(cityTree(),bx+(R()-.5)*8,by+(R()-.5)*5,6+R()*6);if(R()<.4)tr(cityTree(),h?sx0-4:sx0+sg*3.4,h?sy0+sg*3.4:sy0-4,5+R()*4);for(let k=0;k<3;k++)if(R()<.6)tr(5,h?x-ax/2+k*3:x-sg*(l/2+.8),h?y-sg*(ay/2+.8):y-ay/2+k*3,.9+R()*.6);return true};
  // Agencia (0), garaje (1) o taller (2): patio amplio al sur, edificio al norte
  const siteBlock=(s,xa,ya,xb,yb)=>{const T=s[0],cx=(xa+xb)/2,w=xb-xa,l=yb-ya,F=c.fu,yn=ya+l*.62;c.site.push(s);rect(F,xa,ya,xb,yb,0);const col=[[.12,.3,.55],[.75,.36,.06],[.1,.42,.22],[.55,.07,.05],[.2,.24,.3]][T],AG=T===0||T===4,TS=T===4?6:T,wht=[.85,.85,.83];
    const P=(x0_,y0_,x1_,y1_,h,tone,k=3)=>{const x=(x0_+x1_)/2,y=(y0_+y1_)/2;c.b[k].push(x,y,0,x1_-x0_,h,y1_-y0_,0,...tone);c.bld.push([x,y,(x1_-x0_)/2,(y1_-y0_)/2,h]);occ.push([x,y,x1_-x0_+1,y1_-y0_+1]);pl(x,y,h,x1_-x0_+.4,.7,y1_-y0_+.4,...col)};
    if(T===3){ // parada de camiones: surtidores techados al sur, tienda y estacionamiento al norte
      const gx=cx,gy=(b_(s)+.3)*BY;for(const g of[-21,0,21])for(const o of[-4.6,4.6]){pl(gx+g,gy+o,0,3.2,.22,1.1,.6,.6,.58);for(const e of[-.8,.8])pl(gx+g+e,gy+o,.22,.8,1.75,.55,.86,.86,.84),pl(gx+g+e,gy+o,1.4,.6,.35,.58,.04,.05,.06);if(o>0){pl(gx+g,gy+o,.2,.4,5.6,.4,.75,.76,.77);c.bld.push([gx+g,gy+o,.35,.35,5.6])}}
      c.bld.push([gx,gy,27,6.3,6.6,5.4]);pl(gx,gy,5.6,54,.9,12.5,...col);pl(gx,gy,5.5,54.2,.35,12.7,.85,.85,.83);for(const g of[-18,-6,6,18])c.lamp.push(gx+g,gy,5.4);
      P(cx-20,yb-15,cx+20,yb-2.5,5,wht);c.b[4].push(cx,yb-8.75,0,40.4,4.2,12.9,0,1,1,1);c.sgB.push(cx,yb-15.2,5.1,13,2.2,.2,0,3,1,0,gx,gy-6.4,5.55,8,1.05,.12,0,3,1,0);
      pole(xa+3,ya+3,0,14,()=>{pl(xa+3,ya+3,0,.6,14,.6,.5,.51,.52);pl(xa+3,ya+3,9.4,.7,4.2,8.6,...col)});c.sgB.push(xa+2.5,ya+3,9.6,.12,3.8,8.2,0,3,0,0,xa+3.5,ya+3,9.6,.12,3.8,8.2,0,3,0,0);
      for(let k=0;k<5;k++)for(const g of[1,-1]){const X=g>0?xb-6-k*4.6:xa+6+k*4.6;if(Math.abs(X-cx)<22)continue;rect(c.fx,X-2.2,yb-20,X-2.05,yb-3,2);if(hash(a_(s),k*2+(g>0?1:0),63)<.6){c.big.push(X,yb-10.5,0,1,1,1,-Math.PI/2,...CC_[hash(a_(s),k,64)*CC_.length|0]);c.bld.push([X,yb-10.5,1.3,7,4])}}
      for(const x of[xa+w*.25,xa+w*.75])pole(x,yb-1,0,9,()=>{pl(x,yb-1,0,.24,9,.24,.3,.31,.32);c.lamp.push(x,yb-2,8.8)});occ.push([cx,(ya+yb)/2,w,l]);return}
    const HM=T===1&&!s[4],x1=HM?cx-14:xa+w*.1,x2=HM?cx+4:AG?xb-w*.3:xb-w*.24;P(x1,yn,x2,yb-3,T===2?7:9,wht);P(x2+1.5,yn+2,HM?x2+12:xb-w*.06,yb-3,AG?9.6:HM?4.6:6.4,[1,1,1],T===0?0:1);roofBits((x1+x2)/2,(yn+yb)/2,9,HM?11:w*.4,l*.2,HM?2:5);
    // portones
    const n=HM?2:T===2?4:7,d=(x2-x1)/n;for(let k=0;k<n;k++){const x=x1+d*(k+.5);pl(x,yn-.06,AG?1.1:0,d*.66,AG?3.2:4.6,.14,...(T===2?[.05,.05,.06]:[.62,.63,.64]));pl(x,yn-.05,AG?4.4:4.7,d*.74,.25,.2,...col);for(let q=1;q<5&&T!==2;q++)pl(x,yn-.14,(AG?1.1:0)+q*.8,d*.66,.05,.05,.4,.4,.41);
      if(AG){pl(x-d*.36,yn-.25,.6,.3,.7,.4,.05,.05,.05);pl(x+d*.36,yn-.25,.6,.3,.7,.4,.05,.05,.05);if(hash(a_(s),k,61)<.5){c.big.push(x,yn-7.4,0,1,1,1,-Math.PI/2,...CC_[hash(a_(s),k,62)*CC_.length|0]);c.bld.push([x,yn-7.4,1.3,7,4])}}
      if(!AG){rect(c.fx,x-d*.42,yn-15,x-d*.42+.15,yn-1,3);rect(c.fx,x+d*.42-.15,yn-15,x+d*.42,yn-1,3)}
      if(T===2&&k%2===0){for(let q=0;q<4;q++)pl(x+d*.42,yn-1.2,q*.28,1,.27,1,.03,.03,.03)}}
    if(T===1){for(let k=0;k<2;k++){pl(xa+6+k*3.4,yb-9,0,2.8,3.4,8,.75,.76,.77);c.bld.push([xa+6+k*3.4,yb-9,1.4,4,3.4])}}
    // zona marcada en el patio
    const zx=(s[1]+.5)*BX,zy=(s[2]+.3)*BY,Zw=13,Zh=4.2;for(const g of[1,-1]){rect(c.fx,zx-Zw,zy+g*Zh-.15,zx+Zw,zy+g*Zh+.15,3);rect(c.fx,zx+g*Zw-.15,zy-Zh,zx+g*Zw+.15,zy+Zh,3)}for(let k=-5;k<6;k++)flat_(c.fx,[zx+k*2.2-.9,zy-Zh+.5,zx+k*2.2-.55,zy-Zh+.5,zx+k*2.2+.25,zy-Zh+2,zx+k*2.2-.1,zy-Zh+2],3);
    // letrero alto, cerca y luces
    pole(xa+3,ya+3,0,11,()=>{pl(xa+3,ya+3,0,.5,11,.5,.5,.51,.52);pl(xa+3,ya+3,7.4,.7,4.2,8.6,...col)});c.sgB.push(xa+2.5,ya+3,7.6,.12,3.8,8.2,0,TS,0,0,xa+3.5,ya+3,7.6,.12,3.8,8.2,0,TS,0,0,(x1+x2)/2,yn-.2,T===2?5.2:6.2,13,2.2,.2,0,TS,1,0);
    for(let x=xa+1;x<xb;x+=4){sm(x+2,yb-.6,0,4,1.8,.06,.5,.52,.53);sm(x,yb-.6,0,.1,2,.1,.4,.41,.42)}
    for(const x of[xa+w*.3,xa+w*.7])pole(x,ya+2,0,9,()=>{pl(x,ya+2,0,.24,9,.24,.3,.31,.32);pl(x,ya+3,8.8,.3,.15,2.4,.3,.31,.32);c.lamp.push(x,ya+4,8.8)});
    for(let k=0;k<4;k++)car(xb-5,ya+l*.42+k*3.1-6,Math.PI,k%3);occ.push([zx,zy,40,l*.5]);for(let k=0;k<4;k++)tr(cityTree(),xa+w*.86+k*3,ya+1.6,5)};
  const a_=s=>s[1]*7+s[2],b_=s=>s[2];
  // ---- Manzanas ----
  for(let i=0;i<2;i++)for(let j=0;j<3;j++){const a=I0+i,b=J0+j,bx=a*BX,by=b*BY,cx=bx+BX/2,cy=by+BY/2;urban(cx,cy);const d=U[0],tall=U[1],pop=U[2];if(d<.12)continue;
    const t=[edge(0,a,b),edge(0,a,b+1),edge(1,a,b),edge(1,a+1,b)],mg=e=>e?WT[e]+(e===1?.4:e===3?3:0):1,ya=by+mg(t[0]),yb=by+BY-mg(t[1]),xa=bx+mg(t[2]),xb=bx+BX-mg(t[3]),w=xb-xa,l=yb-ya,z=hash(a,b,9),z2=hash(a,b,10),any4=t.some(q=>q);
    let cut=false;for(const p of[0,.5,1])for(const q of[0,.5,1])if(dist(S,xa+w*p,ya+l*q)<4)cut=true;
    const core=tall>30,com=core||d>.46&&pop>15000||tall>13||d>.7;
    const site=siteM.get(a*4096+b);if(site){siteBlock(site,xa,ya,xb,yb);continue}
    const lq=lmM.get(a*4096+b);if(lq!==undefined&&typeof Landmark!=='undefined'){const D=Landmark.L[lq],X=cx,Y=cy;rect(c.fu,xa,ya,xb,yb,1);c.lm.push([lq,X,Y]);if(D[0]==='arco')for(const g of[1,-1])c.bld.push([X+g*50,Y,5,5,20]);else if(D[0]==='obelisco')c.bld.push([X-34,Y,6,6,90],[X+22,Y,26,13,25]);else c.bld.push([X,Y,D[4],D[5],D[6]]);occ.push([X,Y,w,l]);for(let k=0;k<14;k++)for(const g of[ya+3,yb-3])if(Math.abs(xa+w*(k+.5)/14-X)>4)tr(cityTree(),xa+w*(k+.5)/14,g,6);for(const g of[1,-1])for(const h of[1,-1])pole(X+g*w*.36,Y+h*l*.4,0,7,()=>{pl(X+g*w*.36,Y+h*l*.4,0,.2,7,.2,.2,.21,.22);c.lamp.push(X+g*w*.36,Y+h*l*.4,7)});c.ped.push([xa+4,ya+6,xb-4,ya+6,7],[xa+4,yb-6,xb-4,yb-6,7]);continue}
    if(!any4){for(let n=0;n<16;n++)tr(cityTree(),xa+R()*w,ya+R()*l,7+R()*8);continue}
    if(cut){ // manzana cortada por una autopista: se llena con lo que quepa
      if(core)pave(xa,ya,xb,yb);
      const tries=com?44:14;for(let n=0;n<tries;n++){const s=com?14+R()*14:0,s2=com?12+R()*12:0,x=xa+s/2+1+R()*(w-s-2),y=ya+s2/2+1+R()*(l-s2-2);
        if(core)tower(x,y,s,s2,Math.max(10,tall*(.2+R()*.6)));else if(com)shop(x,y,s,s2,R()*3|0);else{const sd=dist(S,x,y-14)<dist(S,x,y+14)?0:1;if(dist(S,x,y)>4)house(x,y,sd,7)}}
      // lo que sobra: estacionamientos y jardines, nunca concreto vacío
      if(com){const nx=Math.floor(w/17),ny=Math.floor(l/11);for(let p=0;p<nx;p++)for(let q=0;q<ny;q++){const x=xa+w*(p+.5)/nx,y=ya+l*(q+.5)/ny;if(!clear(x,y,15,9,.5))continue;if(R()<.6)lot(x-w/nx/2+.3,y-l/ny/2+.3,x+w/nx/2-.3,y+l/ny/2-.3,.7);else for(let k=0;k<4;k++)tr(R()<.4?5:cityTree(),x+(R()-.5)*12,y+(R()-.5)*7,R()<.4?1.6:6+R()*4)}}
      for(let n=0;n<12;n++)tr(cityTree(),xa+R()*w,ya+R()*l,6+R()*6);continue}
    if(z<.045&&d>.25){pave(xa,cy-1.3,xb,cy+1.3);pave(cx-1.3,ya,cx+1.3,yb);pave(cx-8,cy-8,cx+8,cy+8);pl(cx,cy,0,4,.6,4,.5,.5,.48);pl(cx,cy,.6,1.4,1.8,1.4,.45,.45,.44);for(let k=0;k<8;k++)sm(cx+Math.cos(k*.785)*7,cy+Math.sin(k*.785)*7,0,1.7,.5,.5,.3,.18,.1,k*.785+1.57);occ.push([cx,cy,17,17]);for(let k=0;k<34;k++){const x=xa+3+R()*(w-6),y=ya+3+R()*(l-6);if(Math.abs(x-cx)>3&&Math.abs(y-cy)>3)tr(cityTree(),x,y,8+R()*7)}c.ped.push([xa,cy,xb,cy,3],[cx,ya,cx,yb,3]);continue}
    if(core){pave(xa,ya,xb,yb);if(z<.1){lot(xa+1,ya+1,xb-1,yb-1,.75);continue}
      const nx=tall>90&&z<.4?2:3+(z2>.6),ny=tall>90&&z<.22?1:2;
      for(let p=0;p<nx;p++)for(let q=0;q<ny;q++){const lw=w/nx,ll=l/ny,sx=lw-1-R()*3,sy=ll-1-R()*3,x=xa+lw*(p+.5),y=ya+ll*(q+.5);if(R()<.05){for(let k=0;k<4;k++)tr(cityTree(),x+(k%2-.5)*9,y+((k>>1)-.5)*9,7);continue}tower(x,y,sx,sy,Math.max(13,tall*(.22+Math.pow(R(),1.6)*.95)))}}
    else if(com){pave(xa,ya,xb,yb);
      if(z<.13&&gas(xa+17,ya+14)){lot(xa+40,ya+2,xb-2,yb-26,.4);shop((xa+40+xb)/2,yb-12,w-46,18,0);continue}
      if(z<.3){lot(xa+3,ya+3,xb-3,ya+l*.52,.62);let x=xa+3;while(x<xb-14){const s=Math.min(xb-3-x,16+R()*16);shop(x+s/2,yb-l*.2,s-.4,l*.34,R()<.2?1:0);x+=s}pl(xa+5,ya+4,0,.5,8,.5,.3,.3,.3);c.adv.push(xa+5,ya+4,7,5,3,.4,0,1,1,1);continue}
      // frente continuo de tiendas en los dos lados largos, con patio o estacionamiento en medio
      for(const s of[0,1]){let x=xa+.5;while(x<xb-9){const q=Math.min(xb-.5-x,11+R()*13);if(q<8)break;const dp=l*(.27+R()*.08),fl=1+(R()*(1+tall/6+d*2.4)|0);shop(x+q/2,s?yb-dp/2-.4:ya+dp/2+.4,q-.3,dp,R()<.16?0:fl);x+=q}}
      if(R()<.6)lot(xa+w*.12,cy-l*.13,xa+w*.88,cy+l*.13,.5);else for(let k=0;k<7;k++)tr(cityTree(),xa+w*(k+.5)/7,cy,7+R()*3)}
    else if(z<.075&&pop>20000){pave(xa,ya,xb,yb);for(let k=0;k<2;k++){const x=xa+w*(k*.5+.25);if(put(3,x,ya+l*.68,w*.44,l*.5,0,8+R()*4,.75+R()*.3,.78+R()*.25,.8+R()*.25)){roofBits(x,ya+l*.68,8.5,w*.4,l*.4,3);for(let q=0;q<5;q++){const X1=x-w*.17+q*w*.085;sm(X1,ya+l*.43-.05,.9,3,3.2,.15,.75,.75,.73);if(R()<.4){c.big.push(X1,ya+l*.43-7.4,0,1,1,1,-Math.PI/2,...CC_[R()*CC_.length|0]);c.bld.push([X1,ya+l*.43-7.4,1.3,7,4]);occ.push([X1,ya+l*.43-7,3,14])}}}}lot(xa+2,ya+2,xa+w*.3,ya+l*.3,.6)}
    else if(z<.12&&d>.3){ // escuela o iglesia con su campo
      if(z2<.5){if(put(1,cx,ya+l*.3,w*.6,l*.3,0,7.4,.95,.9,.85))roofBits(cx,ya+l*.3,7.4,w*.5,l*.2,5);lot(xa+2,ya+2,xa+18,yb-2,.6);pave(cx-10,yb-24,cx+16,yb-6,COL.asf);for(const s of[-10,16])pl(cx+s,yb-15,0,.2,3.4,.2,.6,.3,.1)}
      else if(put(2,cx,cy,13,26,0,8,.9,.89,.85)){c.roof.push(cx,cy,8,27,6,14,Math.PI/2,.22,.2,.2);c.b[2].push(cx,cy-16,0,6,15,6,0,.9,.89,.85);c.bld.push([cx,cy-16,3,3,15]);for(let k=0;k<3;k++)pl(cx,cy-16,15+k*2.6,4.6-k*1.6,2.6,4.6-k*1.6,.2,.19,.2);pl(cx,cy-16,22.8,.15,2,.15,.8,.75,.5);occ.push([cx,cy,16,46]);lot(xb-20,ya+4,xb-3,yb-4,.35)}for(let k=0;k<12;k++)tr(cityTree(),xa+R()*w,ya+R()*l,7+R()*6)}
    else{const dp=l*.22;for(const s of[0,1]){if(!t[s])continue;const n=d>.3?7:d>.2?6:5,st=w/n;for(let k=0;k<n;k++){if(R()<(d>.2?.05:.2)){tr(cityTree(),xa+st*(k+.5),(s?yb-12:ya+12),8+R()*5);continue}house(xa+st*(k+.5)-2,s?yb:ya,s,dp)}}
      if(!t[0]&&!t[1])for(const s of[2,3])if(t[s])for(let k=0;k<4;k++)house(s===2?xa:xb,ya+l*(k+.5)/4,s,8);
      for(let k=0;k<9;k++)if(R()<.8)tr(cityTree(),xa+w*(k+.5)/9+(R()-.5)*6,cy+(R()-.5)*8,6+R()*7)}}
  // Calles, de menor a mayor
  for(const pass of[3,1,4,2])for(const[ns,x,y,e]of E)if(e===pass){const w=WT[e],k=COL.e[e],q=ns?BY:BX,r=Math.round(q/VT)*VT;ns?strip(x,y,x,y+q,1,0,1,0,w,k,0,r):strip(x,y,x+q,y,0,-1,0,-1,w,k,0,r)}
  const node=(i,j)=>{const n=Math.max(...[edge(1,i,j),edge(1,i,j-1)].map(e=>WT[e])),e=Math.max(...[edge(0,i,j),edge(0,i-1,j)].map(e=>WT[e]));return[n,e]};
  // placa con el nombre de la calle que cruza
  const nmS=(x,y,z,a,n)=>c.spd.push([x,y,z-1.7,a,-(24+((n%8)+8)%8),2.1,2.6]);
  const stopS=(x,y,rot)=>{if(dist(S,x,y)>.25&&landAt(x,y)>4)pole(x,y,0,2.5,()=>c.stop.push(x,y,0,1,1,1,rot,1,1,1))};
  for(let i=0;i<2;i++)for(let j=0;j<3;j++){const a=I0+i,b=J0+j,[wx,wy]=node(a,b);if(!wx||!wy)continue;const x=a*BX,y=b*BY,far=dist(S,x,y),F=c.fx,L=legs(a,b),big=wx>8&&wy>8,sg=signal(a,b)&&far>1;
    rect(F,x-wx,y-wy,x+wx,y+wy,0);const Q=2.7;
    if(big){ // aceras en las esquinas y en los lados sin calle
      for(const sx of[1,-1])for(const sy of[1,-1])rect(F,x+sx*(wx-Q),y+sy*(wy-Q),x+sx*wx,y+sy*wy,1);
      if(!L[0])rect(F,x-wx,y-wy,x+wx,y-wy+Q,1);if(!L[1])rect(F,x-wx,y+wy-Q,x+wx,y+wy,1);if(!L[2])rect(F,x-wx,y-wy,x-wx+Q,y+wy,1);if(!L[3])rect(F,x+wx-Q,y-wy,x+wx,y+wy,1);
      // cebras y líneas de alto
      const zb=(n,len,f)=>{const m=Math.floor(len/.95),o=(len-(m-1)*.95)/2;for(let k=0;k<m;k++)f(o+k*.95)};
      for(const s of[1,-1]){if(L[s>0?1:0]){zb(0,(wx-Q)*2,o=>rect(F,x-wx+Q+o-.24,y+s*(wy-.2),x-wx+Q+o+.24,y+s*(wy-2.5),2));const xa=x-s*(wx-Q-.2),xb=x-s*.35;rect(F,xa,y+s*(wy+1),xb,y+s*(wy+1.5),2)}
        if(L[s>0?3:2]){zb(0,(wy-Q)*2,o=>rect(F,x+s*(wx-.2),y-wy+Q+o-.24,x+s*(wx-2.5),y-wy+Q+o+.24,2));const ya=y+s*(wy-Q-.2),yb=y+s*.35;rect(F,x+s*(wx+1),ya,x+s*(wx+1.5),yb,2)}}}
    if(sg){c.sig.push([x,y,wx,wy,a,b]);if(camera(a,b))for(const g of[1,-1]){const X=x+g*(wx+.6),Y=y+g*(wy+7);if(dist(S,X,Y)>1)pole(X,Y,0,3.6,()=>{pl(X,Y,0,.18,3.6,.18,.6,.62,.64);pl(X,Y,3.5,.55,.5,.8,.75,.76,.78);pl(X,Y-g*.42,3.6,.3,.3,.06,.02,.02,.03);pl(X,Y,2.5,.9,.7,.06,.92,.92,.9);pl(X,Y-g*.04,2.72,.5,.26,.03,.06,.07,.09)})}
      for(const[sx,sy]of[[1,1],[-1,-1],[1,-1],[-1,1]]){const mx_=x+sx*sigO(wx),my_=y+sy*sigO(wy);pole(mx_,my_,0,6.4,()=>{pl(mx_,my_,0,.45,.6,.45,.4,.4,.39);pl(mx_,my_,0,.2,6.4,.2,.13,.14,.14);
          if(sx===sy){pl(mx_-sx*wx*.34,my_,6,wx*.68,.16,.16,.13,.14,.14);pl(mx_-sx*wx*.6,my_,5.1,.42,1.25,.34,.5,.38,.03);pl(mx_-sx*wx*.6,my_,5.17,.32,1.11,.38,.02,.02,.022);pl(mx_-sx*wx*.6,my_,4.95,.7,1.55,.05,.02,.02,.02);pl(mx_,my_-sy*.02,2.95,.4,1.1,.36,.5,.38,.03);pl(mx_,my_-sy*.02,3.01,.3,.98,.4,.02,.02,.022);nmS(mx_-sx*1.5,my_-sy*.12,5.05,sy>0?-Math.PI/2:Math.PI/2,b)}else{pl(mx_,my_-sy*wy*.34,6,.16,.16,wy*.68,.13,.14,.14);pl(mx_,my_-sy*wy*.6,5.1,.34,1.25,.42,.5,.38,.03);pl(mx_,my_-sy*wy*.6,5.17,.38,1.11,.32,.02,.02,.022);pl(mx_,my_-sy*wy*.6,4.95,.05,1.55,.7,.02,.02,.02);pl(mx_,my_,2.95,.36,1.1,.4,.5,.38,.03);pl(mx_,my_,3.01,.4,.98,.3,.02,.02,.022);nmS(mx_-sx*.12,my_-sy*1.5,5.05,sx>0?Math.PI:0,a+3)}})}}
    else if(far>2){const ix_=big?-.7:.9; // alto solo donde de verdad hay que parar, mirando al que llega
      if(ctl(1,a,b)==='stop'){if(L[0])stopS(x+wx+ix_,y-wy-1.6,0);if(L[1])stopS(x-wx-ix_,y+wy+1.6,Math.PI)}
      if(ctl(0,a,b)==='stop'){if(L[2])stopS(x-wx-1.6,y-wy-ix_,-Math.PI/2);if(L[3])stopS(x+wx+1.6,y+wy+ix_,Math.PI/2)}}}
  hwy(3);hwy(2);hwy(1);hwy(0);
  // Bocas de unión: borra la línea de borde donde una vía entra en otra, y pinta la línea de alto
  const qd=(q,k,h)=>h<.06?flat_(c.fx,q,0):flat_(c.fe,q,0,h+.08);
  {const seen=new Set;for(const k of[0,1,2])for(const[p,a,b,f,id,q,s]of hw[k]){const ch=chains[s.id];for(const e of[0,1]){if(!(e?id===ch.n1-1&&q===s.N-1:id===ch.n0&&q===0))continue;const o=e?b:a,x=p[o],y=p[o+1],h=s.h[e?q+1:q],dx=p[o+2]*(e?1:-1),dy=p[o+3]*(e?1:-1);let bst=null;
      for(let i=0;i<S.length;i+=SS){if(S[i+9]===s.id||S[i+5]===3)continue;const ax=S[i],ay=S[i+1],ex=S[i+2]-ax,ey=S[i+3]-ay,L=Math.hypot(ex,ey),t_=cl(((x-ax)*ex+(y-ay)*ey)/(L*L),0,1),d=Math.hypot(x-ax-t_*ex,y-ay-t_*ey);if(d<9&&(!bst||d<bst[0]))bst=[d,ax+t_*ex,ay+t_*ey,ex/L,ey/L,S[i+4],S[i+5]]}
      const w=s.w[e?q+1:q];if(!bst){ // no llega a tocar: se une a lo que haya a menos de 20 m; si no hay nada, se cierra con barreras
        let far=null,ramp=false;for(let i=0;i<S.length;i+=SS){if(S[i+9]===s.id)continue;const ax=S[i],ay=S[i+1],ex=S[i+2]-ax,ey=S[i+3]-ay,t_=cl(((x-ax)*ex+(y-ay)*ey)/(ex*ex+ey*ey+1e-6),0,1),d=Math.hypot(x-ax-t_*ex,y-ay-t_*ey);if(d>21||Math.abs(S[i+6]+(S[i+7]-S[i+6])*t_-h)>1.25)continue;if(S[i+5]===3)ramp=true;else if((h<.6||d<S[i+4]+2)&&(!far||d<far[0]))far=[d,ax+t_*ex,ay+t_*ey,S[i+4]]}
        const gd=h<.6?gridDist(x,y):99,nx_=-dy*w,ny_=dx*w;if(far){const l=far[0]||1,qx=-(far[2]-y)/l*w,qy=(far[1]-x)/l*w;qd([x-nx_-dx*2,y-ny_-dy*2,x+nx_-dx*2,y+ny_-dy*2,far[1]+qx,far[2]+qy,far[1]-qx,far[2]-qy],0,h);continue}
        if(gd<10){const l=Math.max(0,gd)+3;qd([x-nx_-dx,y-ny_-dy,x+nx_-dx,y+ny_-dy,x+nx_+dx*l,y+ny_+dy*l,x-nx_+dx*l,y-ny_+dy*l],0,h);continue}
        if(!ramp){c.end.push([x,y,Math.atan2(dy,dx),w,h])}continue}
      const[,X,Y,ux,uy,W_,K]=bst,sn=Math.abs(dx*uy-dy*ux);if(sn<.35)continue;const m=w/sn+(h<.06?3.5:0),sd=(-dx*uy+dy*ux)*-1>0?1:-1,vx=-dx,vy=-dy,near_=W_-(K===0?10.4:K===1?5.4:4.4),i0=near_/sn,i1=(W_+1.2)/sn;
      qd([X+vx*i0-ux*m,Y+vy*i0-uy*m,X+vx*i0+ux*m,Y+vy*i0+uy*m,X+vx*i1+ux*m,Y+vy*i1+uy*m,X+vx*i1-ux*m,Y+vy*i1-uy*m],0,h);
      if(h<.4){const B=(W_+3)/sn,rx=vy,ry=-vx,px=X+vx*B-rx*(w+1.4),py=Y+vy*B-ry*(w+1.4);pole(px,py,0,2.5,()=>c.stop.push(px,py,0,1,1,1,Math.atan2(vy,vx)+Math.PI/2,1,1,1));const b1=(W_+1.6)/sn,b2=b1+.5;flat_(c.fx,[X+vx*b1-rx*(w-.4),Y+vy*b1-ry*(w-.4),X+vx*b1-rx*.3,Y+vy*b1-ry*.3,X+vx*b2-rx*.3,Y+vy*b2-ry*.3,X+vx*b2-rx*(w-.4),Y+vy*b2-ry*(w-.4)],2)}}}
   // carretera × carretera a nivel, y calle × carretera a nivel
   const xp=(x,y,ux,uy,hu,vx,vy,hv,h)=>{const sn=Math.abs(ux*vy-uy*vx);if(sn<.3)return;const a=(hv+.8)/sn,b=(hu+.8)/sn;qd([x-ux*a-vx*b,y-uy*a-vy*b,x+ux*a-vx*b,y+uy*a-vy*b,x+ux*a+vx*b,y+uy*a+vy*b,x-ux*a+vx*b,y-uy*a+vy*b],0,h)};
   for(let i=0;i<S.length;i+=SS){if(S[i+5]===3)continue;for(let j=i+SS;j<S.length;j+=SS){if(S[j+5]===3||S[i+9]===S[j+9]||!cross(S[i],S[i+1],S[i+2],S[i+3],S[j],S[j+1],S[j+2],S[j+3]))continue;const ax=S[i+2]-S[i],ay=S[i+3]-S[i+1],bx=S[j+2]-S[j],by=S[j+3]-S[j+1],z_=ax*by-ay*bx,t_=((S[j]-S[i])*by-(S[j+1]-S[i+1])*bx)/z_,u_=((S[j]-S[i])*ay-(S[j+1]-S[i+1])*ax)/z_,ha=S[i+6]+(S[i+7]-S[i+6])*t_,hb=S[j+6]+(S[j+7]-S[j+6])*u_;if(Math.abs(ha-hb)>1)continue;const x=S[i]+ax*t_,y=S[i+1]+ay*t_;if(x<x0||x>=x0+C||y<y0||y>=y0+C)continue;const la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);xp(x,y,ax/la,ay/la,S[i+4],bx/lb,by/lb,S[j+4],Math.max(ha,hb));
       if(Math.max(ha,hb)<.4)c.xsig.push([x,y,Math.atan2(ay,ax),Math.atan2(by,bx),S[i+4],S[j+4]])}
     if(S[i+5]===2&&S[i+6]<.4&&S[i+7]<.4)for(const[ns,x,y,e]of E){const X1=ns?x:x+BX,Y1=ns?y+BY:y;if(!cross(x,y,X1,Y1,S[i],S[i+1],S[i+2],S[i+3]))continue;const dx=S[i+2]-S[i],dy=S[i+3]-S[i+1],L=Math.hypot(dx,dy),t_=((ns?x:y)-S[i+(ns?0:1)])/((ns?dx:dy)||1e-6);xp(S[i]+dx*t_,S[i+1]+dy*t_,dx/L,dy/L,S[i+4],ns?0:1,ns?1:0,WT[e],0);
       for(const g of[1,-1]){const o=(S[i+4]+2.2)/Math.max(.4,Math.abs(ns?dx:dy)/L),px=S[i]+dx*t_+(ns?g*(WT[e]+.9):-g*o),py=S[i+1]+dy*t_+(ns?-g*o:-g*(WT[e]+.9));stopS(px,py,ns?(g>0?0:Math.PI):(g>0?-Math.PI/2:Math.PI/2))}}}}
  // extremo en la frontera: barrera de «camino cerrado»
  for(const[x,y,a,w,h]of c.end){const nx=-Math.sin(a),ny=Math.cos(a);for(let o=-w+1;o<w;o+=2.2){pl(x+nx*o,y+ny*o,h,2,.95,.5,.75,.73,.7,a+Math.PI/2)}for(const o of[-w*.5,w*.5]){pl(x+nx*o,y+ny*o,h+1.1,w*.8,.35,.1,.85,.2,.05,a+Math.PI/2);pl(x+nx*o,y+ny*o,h+1.6,w*.8,.35,.1,.9,.9,.88,a+Math.PI/2)}c.rail.push([x-nx*w,y-ny*w,h-.5,h+2.4,nx,ny,w*2])}
  // ---- Vías elevadas: tablero, muros, terraplenes, pilares y barandas ----
  // ¿Hay otra vía a la misma altura aquí? (para dejar libre la unión con una rampa)
  const near2=(x,y,h,id,m)=>{for(let i=0;i<S.length;i+=SS){if(S[i+9]===id)continue;const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1);if(Math.hypot(x-ax-t*dx,y-ay-t*dy)<S[i+4]+m&&Math.abs(S[i+6]+(S[i+7]-S[i+6])*t-h)<1.3)return true}return false};
  const below=(x,y,h,id,m,g=4)=>{for(let i=0;i<S.length;i+=SS){if(S[i+9]===id)continue;const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1);if(Math.hypot(x-ax-t*dx,y-ay-t*dy)<S[i+4]+m&&h-(S[i+6]+(S[i+7]-S[i+6])*t)>g)return true}return false};
  {const ep=[],eu=[],ei=[],en=[],sp=[],sc=[],si=[],sn=[],CN=st_=>[.42,.41,.39],V3=(P,x,y,z)=>P.push(x-x0,z,-(y-y0));
   const face=(a,b,c1,d,col)=>{const o=sp.length/3;for(const q of[a,b,c1,d])V3(sp,...q);const ux=b[0]-a[0],uy=b[2]-a[2],uz=-(b[1]-a[1]),vx=d[0]-a[0],vy=d[2]-a[2],vz=-(d[1]-a[1]);let X=uy*vz-uz*vy,Y=uz*vx-ux*vz,Z=ux*vy-uy*vx;const l=Math.hypot(X,Y,Z)||1;for(let k=0;k<4;k++){sn.push(X/l,Y/l,Z/l);sc.push(...col)}si.push(o,o+1,o+2,o,o+2,o+3)};
   const tq=[0,0,0];
   for(const k of[3,2,1,0])for(const[p,a,b,f,id,q,s]of hw[k]){const ha=s.h[q],hb=s.h[q+1];if(ha<.06&&hb<.06)continue;const w=(s.w[q]+s.w[q+1])/2,wa=s.w[q],wb=s.w[q+1],A=[p[a],p[a+1]],B=[p[b],p[b+1]],na=[p[a+3],-p[a+2]],nb=[p[b+3],-p[b+2]],mx_=(A[0]+B[0])/2,my_=(A[1]+B[1])/2,hm=(ha+hb)/2,L=Math.hypot(B[0]-A[0],B[1]-A[1]),an=Math.atan2(B[1]-A[1],B[0]-A[0]),lift=[.05,.04,.03,.015][k];
     const P=(E,n,o,z)=>[E[0]+n[0]*o,E[1]+n[1]*o,z];
     {const o=ep.length/3,c_=COL.h[k];for(const[E,n,h,l,W_]of[[A,na,ha,p[a+4]*f,wa],[B,nb,hb,p[b+4]*f,wb]])for(const sd of[-1,1]){V3(ep,...P(E,n,sd*W_,h+lift));eu.push(c_[sd<0?0:1]/AW,l/VT);en.push(0,1,0)}ei.push(o,o+1,o+3,o,o+3,o+2)}
     const wet_=landAt(mx_,my_)<16,u=urban(mx_,my_),over=hm>4.4&&(below(mx_,my_,hm,s.id,7)||gridDist(mx_,my_)<w+4||below(A[0],A[1],ha,s.id,5)||below(B[0],B[1],hb,s.id,5)),open=wet_||over||u>.15&&hm>3.4,dk=Math.min(1.1,hm*.6+.12);
     for(const sd of[-1,1]){const q1=sd>0,LP=(v,o)=>[A[0]+(B[0]-A[0])*v+(na[0]+(nb[0]-na[0])*v)*sd*o,A[1]+(B[1]-A[1])*v+(na[1]+(nb[1]-na[1])*v)*sd*o],HZ=v=>ha+(hb-ha)*v,WZ=v=>wa+(wb-wa)*v,
         J=(v0,v1)=>[v0,(v0+v1)/2,v1].some(v=>{const e=LP(v,WZ(v)+.3);return near2(e[0],e[1],HZ(v),s.id,.35)});
       const pt=(v,o,z)=>{const e=LP(v,WZ(v)+o);return[e[0],e[1],HZ(v)+z]},fc=(a,b,c1,d,col)=>q1?face(a,b,c1,d,col):face(b,a,d,c1,col);
       // baranda por tramos cortos: solo se abre exactamente donde entra otra vía
       const any=[0,.2,.4,.6,.8].some(v=>J(v,v+.2)),nS=any?12:1;let join=any,open_=false;if(hm>(k===3?.6:.35))for(let u=0;u<nS;u++){const v0=u/nS,v1=(u+1)/nS;if(any&&J(v0,v1)){open_=true;continue}const p0=open_||u>0&&J((u-1)/nS,v0),p1=any&&(u===nS-1||J(v1,v1+1/nS));open_=false;
         if(hm>.35){fc(pt(v0,.3,-.1),pt(v1,.3,-.1),pt(v1,.3,.95),pt(v0,.3,.95),[.44,.43,.41]);fc(pt(v1,-.02,0),pt(v0,-.02,0),pt(v0,-.02,.95),pt(v1,-.02,.95),[.5,.49,.47]);fc(pt(v0,.3,.95),pt(v1,.3,.95),pt(v1,-.02,.95),pt(v0,-.02,.95),[.55,.54,.52]);
           if(any){fc(pt(v0,-.02,0),pt(v0,.3,0),pt(v0,.3,.95),pt(v0,-.02,.95),[.5,.49,.47]);fc(pt(v1,.3,0),pt(v1,-.02,0),pt(v1,-.02,.95),pt(v1,.3,.95),[.5,.49,.47])}}
         const a=pt(v0,.15,0),b=pt(v1,.15,0),l=Math.hypot(b[0]-a[0],b[1]-a[1]),hh=(a[2]+b[2])/2;if(l>.4)c.rail.push([a[0],a[1],open&&hm>4.4?hh-1.4:-.5,hh+2.4,(b[0]-a[0])/l,(b[1]-a[1])/l,l]);if(p0)c.bld.push([a[0],a[1],.18,.18,hh+1.5,hh-1.6]);if(p1)c.bld.push([b[0],b[1],.18,.18,hh+1.5,hh-1.6])}
       const wall=(z0a,z0b,z1a,z1b,o,col)=>q1?face(P(A,na,sd*o,z0a),P(B,nb,sd*o,z0b),P(B,nb,sd*o,z1b),P(A,na,sd*o,z1a),col):face(P(B,nb,sd*o,z0b),P(A,na,sd*o,z0a),P(A,na,sd*o,z1a),P(B,nb,sd*o,z1b),col);
       if(open)wall(ha-dk,hb-dk,ha,hb,w+.3,[.36,.355,.34]);
       else if(u>.1||k===3&&join)wall(0,0,ha,hb,w+.3,[.4,.39,.37]);
       else{satAt(mx_,my_,tq);const gl=tq.map((v,i)=>Math.pow(Math.pow(cl(v,.03,1),.62)*[.93,1,.84][i],2.2)),o1=w+.3;const za=ha*1.75,zb=hb*1.75;q1?face(P(A,na,sd*(o1+za),0),P(B,nb,sd*(o1+zb),0),P(B,nb,sd*o1,hb),P(A,na,sd*o1,ha),gl):face(P(B,nb,sd*(o1+zb),0),P(A,na,sd*(o1+za),0),P(A,na,sd*o1,ha),P(B,nb,sd*o1,hb),gl)}}
     if(open){ // losa por debajo, vigas y pilares
       face(P(A,na,w+.3,ha-dk),P(A,na,-w-.3,ha-dk),P(B,nb,-w-.3,hb-dk),P(B,nb,w+.3,hb-dk),[.2,.2,.19]);
       for(const o of k===0?[-9,-3,3,9]:[-3,3])pl(mx_+na[0]*o,my_+na[1]*o,hm-dk-.75,L+.3,.8,.6,.3,.3,.29,an);
       if((q+(id&1))%2===0&&hm>2.6){const X=A[0],Y=A[1],bad=x=>{const px=X+na[0]*x,py=Y+na[1]*x;return gridDist(px,py)<1.2||below(px,py,ha,s.id,1.6,1)};const cols=k===0?[-8,0,8]:k===3?[0]:[-3.4,3.4];let any=false;for(const o of cols){if(bad(o))continue;any=true;const px=X+na[0]*o,py=Y+na[1]*o;pl(px,py,wet_?-1:0,1.25,ha-dk-1.4+(wet_?1:0),1.25,.42,.41,.39,an);c.bld.push([px,py,.75,.75,ha-dk-1])}if(any)pl(X,Y,ha-dk-1.5,1.5,1.0,w*1.7,.4,.39,.37,an)}}
     // puente colgante en los tramos largos sobre agua
     const sg=k<2&&wet_&&chains[s.id].sp;if(sg)for(const[l0,l1]of sg){const la=s.l0+p[a+4],lb=s.l0+p[b+4],D=l1-l0;if(la<l0||la>l1)continue;const t0=l0+D*.22,t1=l0+D*.78,TH=Math.min(58,16+D*.085),ch=l=>l<t0?(TH-2)*Math.max(0,(l-l0)/(t0-l0)):l>t1?(TH-2)*Math.max(0,(l1-l)/(l1-t1)):3+(TH-5)*Math.pow((l-(t0+t1)/2)/((t1-t0)/2),2);
       for(const sd of[-1,1]){const o=sd*(w+.9),X=A[0]+na[0]*o,Y=A[1]+na[1]*o,X2=B[0]+nb[0]*o,Y2=B[1]+nb[1]*o,ca=ch(la),cb=ch(lb);for(const g of[-.18,0,.18])c.wire.push(X,Y,ha+ca+g,X2,Y2,hb+cb+g);const cl_=Math.hypot(X2-X,Y2-Y);for(let r=0;r<3;r++){const t=r/3,cz=ca+(cb-ca)*t;c.wire.push(X+(X2-X)*t,Y+(Y2-Y)*t,ha+.8,X+(X2-X)*t,Y+(Y2-Y)*t,ha+cz)}
         for(const T of[t0,t1])if(la<=T&&lb>T){pl(X,Y,-1,2.6,ha+TH+1,2.2,.42,.1,.06,an);c.bld.push([X,Y,1.4,1.4,ha+TH])}}
       for(const T of[t0,t1])if(la<=T&&lb>T)for(const z of[8,TH*.55,TH-3])pl(A[0],A[1],ha+z,1.6,1.8,w*2+3,.42,.1,.06,an)}}
   if(ei.length)c.el={pos:new Float32Array(ep),uv:new Float32Array(eu),nor:new Float32Array(en),ix:new Uint32Array(ei)};if(si.length)c.st={pos:new Float32Array(sp),col:new Float32Array(sc),nor:new Float32Array(sn),ix:new Uint32Array(si)}}

  // Una avenida que cruza una autopista abre la barrera central
  for(const[ns,x,y,e]of E)if(e===2||e===3)for(let k=0;k<0;k+=SS)if(S[k+4]>7){const X1=ns?x:x+BX,Y1=ns?y+BY:y;if(!cross(x,y,X1,Y1,S[k],S[k+1],S[k+2],S[k+3]))continue;const dx=S[k+2]-S[k],dy=S[k+3]-S[k+1],q=ns?(x-S[k])/dx:(y-S[k+1])/dy,px=ns?x:S[k]+dx*q,py=ns?S[k+1]+dy*q:y,L=Math.hypot(dx,dy),cs=Math.abs(ns?dx:dy)/L;if(cs<.35)continue;const h=Math.min(34,S[k+4]/cs),w=WT[e];ns?quad([px-w,py-h,px+w,py-h,px+w,py+h,px-w,py+h],[COL.asf[0],0,COL.asf[1],0,COL.asf[1],20,COL.asf[0],20]):quad([px-h,py-w,px+h,py-w,px+h,py+w,px-h,py+w],[COL.asf[0],0,COL.asf[1],0,COL.asf[1],20,COL.asf[0],20])}
  c.road=ri.length?{pos:new Float32Array(rp),uv:new Float32Array(ru),ix:rp.length/3>65000?new Uint32Array(ri):new Uint16Array(ri)}:null;
  // ---- Aceras: farolas, árboles, autos estacionados, mobiliario y peatones ----
  for(const[ns,x,y,e]of E){if(e===3)continue;const l=ns?BY:BX,W=WT[e],at=(q,o)=>ns?[x+o,y+q]:[x+q,y+o];
    if(e>1){for(let q=20,n=0;q<l-14;q+=e===2?27:32,n++)for(const s of[1,-1]){if(e===4&&n%2===(s>0?1:0))continue;const[a,b]=at(q,s*(W-.9));if(dist(S,a,b)<3)continue;const[h,v]=at(q,s*(W-2)),[g,u]=at(q,s*(W-3));
        pole(a,b,0,7.4,()=>{pl(a,b,0,.3,.5,.3,.12,.13,.13);pl(a,b,0,.16,7.4,.16,.12,.13,.13);pl(h,v,7.3,ns?2.4:.3,.14,ns?.3:2.4,.12,.13,.13);c.lamp.push(g,u,7.25)})}
      for(let q=14;q<l-12;q+=5.6)for(const s of[1,-1]){const z=R(),[a,b]=at(q,s*(W-1));if(dist(S,a,b)<2)continue;if(z<.2&&!(conif&&R()<.3))tr(cityTree(),a,b,5+R()*3);else if(z<.25)sm(a,b,0,.55,1,.55,.1,.16,.12);else if(z<.28)sm(a,b,0,.28,.75,.28,.5,.05,.03);else if(z<.31)sm(a,b,0,ns?.5:1.7,.5,ns?1.7:.5,.3,.18,.1);else if(z<.325){sm(a,b,2.3,ns?1.5:4,.12,ns?4:1.5,.1,.12,.14);sm(ns?a+s*.6:a,ns?b:b+s*.6,0,ns?.08:4,2.3,ns?4:.08,.25,.32,.36);sm(a,b,.4,ns?.5:3,.1,ns?3:.5,.3,.2,.12)}else if(z<.335)sm(a,b,0,.5,1.25,.5,.04,.1,.3);
        if(e===4&&q>18&&q<l-18&&R()<.5){const[g,u]=at(q,s*(W-3.75));car(g,u,(ns?Math.PI/2:0)+(s>0?0:Math.PI))}}
      for(const s of[1,-1]){const A=at(8,s*(W-1.5)),B=at(l-8,s*(W-1.5));c.ped.push([A[0],A[1],B[0],B[1],e===2?3:4])}}
    else{const s=hash(x,y,12)<.5?1:-1;for(let q=16;q<l-14;q+=6)if(R()<.16){const[g,u]=at(q,s*(W-1.75));car(g,u,(ns?Math.PI/2:0)+(s>0?0:Math.PI))}
      let pv=null;for(let q=14;q<l-8;q+=ns?28:33){const[a,b]=at(q,-s*(W+.5));if(dist(S,a,b)<3){pv=null;continue}const[h,v]=at(q,-s*(W-.6)),[g,u]=at(q,-s*(W-1.6)),lp=(q/14|0)%2===1||!pv;pole(a,b,0,8,()=>{pl(a,b,0,.24,8.4,.24,.2,.13,.08);pl(a,b,7.7,ns?1.6:.14,.14,ns?.14:1.6,.2,.13,.08);if(lp){pl(h,v,7.2,ns?2.2:.12,.1,ns?.12:2.2,.2,.2,.2);c.lamp.push(g,u,7.1)}});
        if(pv)for(const o of[-.65,.65]){const e=ns?[o,0]:[0,o];for(let k=0;k<4;k++){const A=k/4,B=(k+1)/4,sg=v_=>7.85-2.2*v_*(1-v_);c.wire.push(pv[0]+(a-pv[0])*A+e[0],pv[1]+(b-pv[1])*A+e[1],sg(A),pv[0]+(a-pv[0])*B+e[0],pv[1]+(b-pv[1])*B+e[1],sg(B))}}pv=[a,b]}
      if(hash(x,y,13)<.55){const A=at(8,s*(W+1)),B=at(l-8,s*(W+1));c.ped.push([A[0],A[1],B[0],B[1],1])}}}
  for(const[ns,x,y,e]of E){if(e===1&&hash(x,y,21)>.22||e!==1&&hash(x,y,21)>.4)continue;const l=ns?BY:BX,s=hash(x,y,22)<.5?1:-1,q=l*.36,o=WT[e]+(e===1||e===3?1:-.5),a=ns?x+s*o:x+q,b=ns?y+q:y-s*o;if(dist(S,a,b)>2)pole(a,b,0,2.7,()=>{pl(a,b,0,.07,2.7,.07,.5,.51,.52);c.spd.push([a,b,0,(ns?Math.PI/2:0)+(s>0?0:Math.PI),SL[e]])})}
  // Más señales en la ciudad: semáforo adelante, cruce de peatones, escuela, no estacionar, bicicletas, hospital, alto adelante
  for(const[ns,x,y,e,i,j]of E)for(const s of[1,-1]){const l=ns?BY:BX,h=hash(x+s,y,41),h2=hash(x,y+s,42),ni=ns?i:i+(s>0?1:0),nj=ns?j+(s>0?1:0):j,sg=signal(ni,nj),al=!sg&&ctl(ns,ni,nj)==='stop',L=[];if(sg&&h<.42)L.push([.5,7]);else if(al&&h<.3)L.push([.46,19]);if(e!==3){if(h2<.2&&WT[e]>8)L.push([.74,6]);else if(h2<.32&&e===1)L.push([.62,8]);else if(h2<.46&&e!==1)L.push([.27,9]);else if(h2<.54)L.push([.3,17]);else if(h2<.57&&e===2)L.push([.3,16]);else if(h2<.66&&e===2)L.push([.8,15])}
    for(const[f,k]of L){const q=s>0?l*f:l*(1-f),o=WT[e]+(e===1||e===3?1:-.5),a=ns?x+s*o:x+q,b=ns?y+q:y-s*o;if(dist(S,a,b)>2&&landAt(a,b)>8)pole(a,b,0,2.8,()=>{pl(a,b,0,.07,2.8,.07,.5,.51,.52);c.spd.push([a,b,0,(ns?Math.PI/2:0)+(s>0?0:Math.PI),-k,k===9||k===15||k===16?.7:1,k===9||k===15||k===16?.88:1.25])})}}
  // ---- Autopistas: barandas, postes con cable, letreros y vallas ----
  for(const k of[0,1,2])for(const[p,a,b,f,id,q,sm_]of hw[k]){const x=(p[a]+p[b])/2,y=(p[a+1]+p[b+1])/2,L=Math.hypot(p[b]-p[a],p[b+1]-p[a+1]),an=Math.atan2(p[b+1]-p[a+1],p[b]-p[a]),nx=p[a+3],ny=-p[a+2],w=sm_.w[q],u=urban(x,y),ld_=landAt(x,y),z0=sm_.h[q],up=z0>.6||sm_.h[q+1]>.6;
    if(k<2&&!up)for(const s of[1,-1]){const X=x+nx*s*(w+.5),Y=y+ny*s*(w+.5);if(near2(X,Y,0,sm_.id,1.6)||[a,b].some(o=>near2(p[o]+p[o+3]*s*w,p[o+1]-p[o+2]*s*w,0,sm_.id,2))||gridDist(X,Y)<2||hash(id,q>>3,s+2)<.35&&u<.2)continue;pl(X,Y,.42,L+.4,.32,.09,.5,.51,.52,an);for(const r of[-.33,0,.33])sm(X+Math.cos(an)*L*r,Y+Math.sin(an)*L*r,0,.12,.7,.12,.35,.35,.35);c.rail.push([p[a]+nx*s*(w+.5),p[a+1]+ny*s*(w+.5),-.5,2.2,(p[b]-p[a])/L,(p[b+1]-p[a+1])/L,L])}
    if(k===0||up&&k===1){if(q%2===0&&(u>.12||up&&z0>3)){const o=k?w-.4:0,X=p[a]+nx*o,Y=p[a+1]+ny*o;if(!near2(X,Y,z0,sm_.id,1))pole(X,Y,z0,10,()=>{pl(X,Y,z0,.5,1.1,.5,.5,.49,.47);pl(X,Y,z0,.2,10,.2,.4,.41,.42);pl(p[a]+nx*(o?o-1.5:0),p[a+1]+ny*(o?o-1.5:0),z0+9.9,o?3:5,.16,.3,.4,.41,.42,an+Math.PI/2);c.lamp.push(p[a]+nx*(o?o-2.6:2.5),p[a+1]+ny*(o?o-2.6:2.5),z0+9.8);if(!o)c.lamp.push(p[a]-nx*2.5,p[a+1]-ny*2.5,z0+9.8)})}}
    else if(!up&&q%2===0&&u<.12){const X=p[a]+nx*(w+5),Y=p[a+1]+ny*(w+5);const okP=(x_,y_)=>dist(S,x_,y_)>2&&landAt(x_,y_)>18&&gridDist(x_,y_)>1.5&&urban(x_,y_)<.12;if(okP(X,Y)){const z=groundAt(c,X,Y),n=Math.min(q+2,p.length/5-1)*5;pole(X,Y,z,9,()=>{pl(X,Y,z-.3,.26,9.3,.26,.22,.15,.1);pl(X,Y,z+8.2,2.4,.14,.16,.22,.15,.1,an+Math.PI/2)});
        const X2=p[n]+p[n+3]*(w+5),Y2=p[n+1]-p[n+2]*(w+5);if(n===a+10&&sm_.h[n/5]<.6&&okP(X2,Y2)&&X2>x0-40&&X2<x0+C+40&&Y2>y0-40&&Y2<y0+C+40){for(const o of[-1.05,0,1.05])for(let r=0;r<4;r++){const A=r/4,B=(r+1)/4,sg=v=>8.35-4*v*(1-v)*1.1;c.wire.push(X+(X2-X)*A+nx*o,Y+(Y2-Y)*A+ny*o,z+sg(A),X+(X2-X)*B+nx*o,Y+(Y2-Y)*B+ny*o,z+sg(B))}}}}
    if(hash(id,q,23)<.045){const s=hash(id,q,24)<.5?1:-1,o=up?w-.3:w+1.8,X=x+nx*s*o,Y=y+ny*s*o;if(up?!near2(X,Y,z0,sm_.id,2):dist(S,X,Y)>.8&&gridDist(X,Y)>3)pole(X,Y,z0,2.7,()=>{pl(X,Y,z0,.07,2.7,.07,.5,.51,.52);c.spd.push([X,Y,z0,an+(s>0?0:Math.PI),limit(k,u)])})}
    // curvas, incorporaciones, animales, piso mojado y carril de camiones
    {const N_=p.length/5-1,cr=(m,n)=>p[m*5+2]*p[n*5+3]-p[m*5+3]*p[n*5+2];for(const s of[1,-1]){const h=hash(id*2+(s>0?1:0),q,61),n=s>0?Math.min(N_,q+4):Math.max(0,q-4),t_=cr(q,n);const K_=sm_.k;let k=0;if(Math.abs(t_)>.24&&h<.5)k=t_>0?11:10;else if(K_<2&&h<.07&&rampS.some(r=>(r[0]-x)*(r[0]-x)+(r[1]-y)*(r[1]-y)<8100))k=12;else if(h>.985&&u<.06&&forest>.3)k=13;else if(h>.972&&h<.98)k=20;else if(K_===0&&h>.955&&h<.97)k=22;else if(K_===2&&h>.94&&h<.952)k=23;if(!k)continue;const o=up?w-.3:w+1.8,X=x+nx*s*o,Y=y+ny*s*o,z=k===22?1.35:1.2;if(up?!near2(X,Y,z0,sm_.id,2):dist(S,X,Y)>.8&&gridDist(X,Y)>3)pole(X,Y,z0,3,()=>{pl(X,Y,z0,.08,3,.08,.5,.51,.52);c.spd.push([X,Y,z0+.15,an+(s>0?0:Math.PI),-k,z,z*1.25])})}}
    // letreros verdes: uno por tramo largo, nunca varios seguidos
    const L0=sm_.l0||cum(chains[sm_.id])[id-chains[sm_.id].n0],LP0=L0+p[a+4],cel=Math.floor(LP0/420),pos_=cel*420+30+hash(sm_.id,cel,15)*340,sgOn=pos_>=LP0&&pos_<L0+p[b+4]&&hash(sm_.id,cel,16)<(k===0?.62:.45),hs=sgOn?hash(sm_.id,cel,17)*.05:.06+hash(id,q,15)*.94;if(sgOn){const s=hs*1e4%2<1?1:-1,o=up?w-.35:w+(k===0?4.5:3),X=x+nx*s*o,Y=y+ny*s*o;if(up?!near2(X,Y,z0,sm_.id,2.5):dist(S,X,Y)>1.5&&gridDist(X,Y)>4&&clear(X,Y,6,6))c.sgn.push([X,Y,an+(s>0?0:Math.PI),k,sm_.id,z0])}
    else if(up)continue;else if(hs>.985&&u<.5){const s=hs>.9925?1:-1,X=x+nx*s*(w+13),Y=y+ny*s*(w+13);if(clear(X,Y,12,8,6)&&gridDist(X,Y)>7){const z=groundAt(c,X,Y);for(const o of[-3,3])pl(X+nx*o,Y+ny*o,z,.4,7,.4,.2,.2,.21);c.adv.push(X,Y,z+6.4,12,5.4,.5,an+Math.PI/2,1,1,1)}}
    else if(k!==1&&u<.1&&hs>.4&&hs<.408&&!c.hill){const s=hs>.404?1:-1;gas(x+nx*s*(w+24),y+ny*s*(w+24))}}
  // Turbinas eólicas en las llanuras, bombas de petróleo, silos, antenas
  if(urban(mx,my)<.02&&desert<.75){const plain=lon<-92&&lon>-105&&lat>30&&amp<.2,oil=(lon<-94.5&&lon>-104.5&&lat>28&&lat<37.5)||(lon<-118&&lat<36&&lat>34.5)||(lon<-101&&lat>46.5),q=hash(ix>>2,iy>>2,51),z=hash(ix,iy,52),X=x0+40+R()*176,Y=y0+40+R()*176,ok=dist(S,X,Y)>30&&gridDist(X,Y)>26&&landAt(X,Y)>40;
    if(ok&&plain&&q<.16&&z<.7){const g=groundAt(c,X,Y);c.wind.push([X,Y,g,hash(ix,iy,53)*6.28]);pl(X,Y,g-1,2.1,30,2.1,.8,.81,.82);pl(X,Y,g+29,1.5,26,1.5,.8,.81,.82);c.bld.push([X,Y,1.1,1.1,g+50])}
    else if(ok&&oil&&q>.7&&z<.5&&!c.hill){for(const o of[0,26]){const x=X+o,y=Y;if(dist(S,x,y)<8||gridDist(x,y)<8)continue;pl(x,y,0,7,.3,2.4,.35,.34,.32);pl(x,y,0,.35,4,.35,.12,.12,.13);pl(x,y,3.9,7.2,.45,.5,.5,.08,.05);pl(x+3.4,y,2.8,.7,1.9,.6,.5,.08,.05);pl(x-3,y,.3,1.6,1.8,1.4,.12,.12,.13);c.bld.push([x,y,3.6,1.2,4])}}
    else if(ok&&farm&&z>.86&&!c.hill){for(let k=0;k<3;k++){const x=X+k*7;pl(x,Y,0,5,11,5,.68,.7,.72);pl(x,Y,0,5,11,5,.68,.7,.72,Math.PI/4);pl(x,Y,11,3.4,1.4,3.4,.55,.57,.6,Math.PI/8);c.bld.push([x,Y,2.8,2.8,11])}}
    else if(ok&&z<.03){const g=groundAt(c,X,Y);for(let k=0;k<5;k++)pl(X,Y,g+k*9,1.5-k*.22,9,1.5-k*.22,k%2?.8:.62,k%2?.8:.08,k%2?.78:.05);c.beacon.push(X,Y,g+45.5);c.bld.push([X,Y,.9,.9,g+45])}}
  for(const[p,a,b,f,id,q,s]of hw[3]){const ch=chains[s.id];if(id!==ch.n0||q!==0)continue;const h=s.h[0];let host=false;for(let i=0;i<S.length;i+=SS)if(S[i+5]<2&&Math.abs(S[i+6]-h)<1.2){const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t_=cl(((p[0]-ax)*dx+(p[1]-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1);if(Math.hypot(p[0]-ax-t_*dx,p[1]-ay-t_*dy)<S[i+4]+2)host=true}
    if(host)c.sgn.push([p[0]+p[3]*6.2,p[1]-p[2]*6.2,Math.atan2(p[3],p[2]),9,s.id,h])}
  // Peajes y básculas sobre la interestatal
  for(const t of tollM.get(ix*4096+iy)||[]){const[ty,id,x,y,tx,ty_]=t,nx=ty_,ny=-tx,an=Math.atan2(ty_,tx),W_=HW[0]+1.6;c.toll.push(t);for(const g of[1,-1]){const X=x+nx*g*W_,Y=y+ny*g*W_;pl(X,Y,0,1,1.1,1,.5,.49,.47,an);pl(X,Y,0,.55,7.6,.55,.62,.63,.64,an);c.bld.push([X,Y,.45,.45,7.6])}pl(x,y,6.9,.5,.7,W_*2,.62,.63,.64,an);pl(x,y,7.6,.12,.1,W_*2,.5,.51,.52,an);
    for(const g of[1,-1]){for(const o of[4.6,8.4]){pl(x+nx*g*o,y+ny*g*o,6.2,.35,.55,.9,.1,.11,.12,an);pl(x+nx*g*o,y+ny*g*o,5.95,.5,.25,.35,ty?.75:.1,ty?.45:.45,.12,an)}const s=g>0?0:Math.PI,d=g>0?1:-1;c.sgB.push(x+nx*g*7-tx*d*.4,y+ny*g*7-ty_*d*.4,7.0,.14,1.7,7.4,an,4+ty,1,0);
      if(ty){for(let k=0;k<6;k++)flat_(c.fx,(()=>{const o=5.2+(k%2)*3.2,u=-4+(k>>1)*3;const A=(p,q)=>[x+tx*d*p+nx*g*q,y+ty_*d*p+ny*g*q];return[...A(u,o),...A(u,o+2.6),...A(u+.8,o+2.6),...A(u+.8,o)]})(),4)}
}}
  // Torre de agua del pueblo
  if(hash(ix,iy,16)<.12&&urban(mx,my)>.12&&urban(mx,my)<.35&&clear(mx+20,my+18,9,9)){const X=mx+20,Y=my+18;for(const[a,b]of[[3,3],[-3,3],[3,-3],[-3,-3]])pl(X+a,Y+b,0,.4,20,.4,.6,.62,.64);pl(X,Y,0,1,20,1,.6,.62,.64);pl(X,Y,20,9,6,9,.72,.76,.78);pl(X,Y,26,6.5,1.5,6.5,.72,.76,.78);pl(X,Y,20,9,6,9,.72,.76,.78,Math.PI/4);occ.push([X,Y,10,10])}
  // Granjas
  // Campos de cultivo en franjas, con pacas; o potrero con vacas y cerca
  const fieldS=new Set;if(farm&&!c.hill&&urban(mx,my)<.02){const fz=hash(ix>>1,iy>>1,33);if(fz<.5){const k=5+(hash(ix>>1,iy>>1,34)*3|0);for(let i=0;i<16;i++)for(let j=0;j<16;j++){const X=x0+i*16+8,Y=y0+j*16+8;if((iy&1)===0&&j<1||(ix&1)===0&&i<1)continue;if(dist(S,X,Y)<22||gridDist(X,Y)<20||landAt(X,Y)<34)continue;fieldS.add(i*16+j);rect(c.fu,X-8,Y-8,X+8,Y+8,k)}if(k===6)for(let n=0;n<14;n++){const X=x0+R()*C,Y=y0+R()*C;if(fieldS.has(Math.floor((X-x0)/16)*16+Math.floor((Y-y0)/16)))pl(X,Y,0,1.3,1.15,2.4,.52,.38,.12,R()*3)}}
   else if(fz<.78){const X=x0+60+R()*136,Y=y0+60+R()*136;if(dist(S,X,Y)>42&&gridDist(X,Y)>40&&landAt(X,Y)>60){const cc_=[[.03,.025,.022],[.3,.14,.06],[.75,.73,.68],[.16,.08,.04]],n=6+R()*9|0,b=R()*4|0;for(let k=0;k<n;k++)c.cow.push(X+(R()-.5)*52,Y+(R()-.5)*44,0,1,1,1,R()*6.28,...cc_[R()<.6?b:R()*4|0]);for(const[ax,ay,bx,by]of[[-32,-28,32,-28],[32,-28,32,28],[32,28,-32,28],[-32,28,-32,-28]]){const l=Math.hypot(bx-ax,by-ay),m=l/4|0,an=Math.atan2(by-ay,bx-ax);for(let q=0;q<m;q++)sm(X+ax+(bx-ax)*q/m,Y+ay+(by-ay)*q/m,0,.12,1.2,.12,.3,.22,.14);for(const h of[.5,.95])sm(X+(ax+bx)/2,Y+(ay+by)/2,h,l,.08,.06,.34,.26,.17,an)}}}}
  if(farm&&R()<.2&&urban(mx,my)<.03){const x=x0+50+R()*150,y=y0+50+R()*150;if(gridDist(x,y)>30&&free(x,y,26)&&!c.hill){put(3,x,y,16,24,0,7,.62,.16,.12);c.roof.push(x,y,7,17,4,25,0,.4,.4,.42);if(put(2,x+30,y-8,11,9,0,5.8,.95,.94,.9))c.roof.push(x+30,y-8,5.8,12,2.6,10,0,.3,.28,.27);for(let k=0;k<5;k++)tr(cityTree(),x+20+R()*30,y+12+R()*15,8+R()*5)}}
  // Vegetación según el satélite y la región
  const nT=Math.round((24+135*forest+34*amp)*(1-desert*.7)*(arid?.3:1)*(farm&&forest<.6?.45:1)),nB=Math.round(16+46*desert+20*forest);
  for(let k=0;k<nT+nB;k++){const x=x0+R()*C,y=y0+R()*C;if(urban(x,y)>.1)continue;const g=noise(x/70,y/70,60);if(k<nT&&forest<.8&&g<.42&&R()<.75)continue;if(gridDist(x,y)<4||dist(S,x,y)<4.5||landAt(x,y)<14||fieldS.has(Math.floor((x-x0)/16)*16+Math.floor((y-y0)/16)))continue;const z=groundAt(c,x,y);if(z>185&&k<nT&&R()<.8)continue;
    let kind,s;if(k>=nT){kind=desert>.45&&lat<34.8&&lon<-108.8&&lon>-115.6&&R()<.3?4:5;s=kind===4?4+R()*4:1+R()*1.8}
    else if(palm&&R()<(lat<28.5?.55:.3)){kind=3;s=9+R()*5}else if(conif||amp>.35&&west&&!arid||z>90&&!arid&&R()<.7||(lat<34.5&&lon>-95&&R()<.4)){kind=R()<.86?2:0;s=10+R()*11}else{kind=R()<.55?0:1;s=8+R()*8}
    const v=.75+R()*.45;if(kind<5)c.tree.push([x,y,z,s]);c.veg[kind].push(x,y,z-.35,s,s*(.9+R()*.3),s,R()*6.28,v*(.9+R()*.2),v,v*(.85+R()*.2))}
  // Hierba junto a las vías
  for(let k=0;k<260;k++){const x=x0+R()*C,y=y0+R()*C,d=Math.min(dist(S,x,y),gridDist(x,y));if(d<1.2||d>45||urban(x,y)>.35||landAt(x,y)<12||fieldS.has(Math.floor((x-x0)/16)*16+Math.floor((y-y0)/16)))continue;const s=.45+R()*.8;c.veg[6].push(x,y,groundAt(c,x,y)-.05,s*1.6,s,s*1.6,R()*6.28,.5+R()*.35,.5+R()*.35,.48+R()*.32)}
  for(const s of c.site){const xa=s[1]*BX,ya=s[2]*BY,H=(x,y)=>x>xa&&x<xa+BX&&y>ya+13&&y<ya+BY;c.veg=c.veg.map((v,k)=>{const o=[];for(let i=0;i<v.length;i+=10)if(!H(v[i],v[i+1]))for(let q=0;q<10;q++)o.push(v[i+q]);return o});c.tree=c.tree.filter(q=>!H(q[0],q[1]))}
  // Última revisión: nada plantado sobre el asfalto ni dentro de un edificio
  {const inB=(x,y)=>c.bld.some(b=>b[2]>1&&!(b[5]>2)&&Math.abs(b[0]-x)<b[2]+.2&&Math.abs(b[1]-y)<b[3]+.2),onR=(x,y)=>{for(let i=0;i<S.length;i+=SS){if(Math.min(S[i+6],S[i+7])>.6)continue;const ax=S[i],ay=S[i+1],dx=S[i+2]-ax,dy=S[i+3]-ay,t_=cl(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-6),0,1),d=Math.hypot(x-ax-t_*dx,y-ay-t_*dy);if(d<S[i+4]-.2&&(S[i+5]!==0||d>1.2))return true}return gridDist(x,y)<-2.9};
   c.brk=c.brk.filter(q=>{if(q[2]>.6||!inB(q[0],q[1])&&!onR(q[0],q[1]))return true;for(let i=q[4];i<q[5];i+=10)c.plain[i+3]=c.plain[i+4]=c.plain[i+5]=0;for(let i=q[6];i<q[7];i+=3)c.lamp[i+2]=-99;if(q[8]>=0)c.spd[q[8]][2]=-99;if(q[9]>=0)c.stop[q[9]+3]=c.stop[q[9]+4]=c.stop[q[9]+5]=0;return false});
   const bad=new Set;c.tree=c.tree.filter(q=>{if(!inB(q[0],q[1])&&gridDist(q[0],q[1])>-3)return true;bad.add(q[0]+','+q[1]);return false});if(bad.size)c.veg=c.veg.map(v=>{const o=[];for(let i=0;i<v.length;i+=10)if(!bad.has(v[i]+','+v[i+1]))for(let q=0;q<10;q++)o.push(v[i+q]);return o})}
  for(const k of['big','cow'])c[k]=new Float32Array(c[k]);
  for(const k in c.b)c.b[k]=new Float32Array(c.b[k]);c.roof=new Float32Array(c.roof);c.plain=new Float32Array(c.plain);c.veg=c.veg.map(v=>new Float32Array(v));c.lamp=new Float32Array(c.lamp);c.small=new Float32Array(c.small);c.car=c.car.map(v=>new Float32Array(v));c.stop=new Float32Array(c.stop);c.sgB=new Float32Array(c.sgB);for(const k of['fu','fx','fe'])c[k]=c[k].length?new Float32Array(c[k]):null;c.adv=new Float32Array(c.adv);
  return c}
const GZ=[0,0,0];
function groundAt(c,x,y){GZ[1]=GZ[2]=0;const h=c&&c.hill;if(!h)return 0;const u=cl((x-c.x0)/16,0,15.999),v=cl((y-c.y0)/16,0,15.999),i=u|0,j=v|0,a=u-i,b=v-j,k=j*17+i,p=h[k],q=h[k+1],r=h[k+17],s=h[k+18];
  // mismos triángulos que la malla
  if(a>=b){GZ[1]=(q-p)/16;GZ[2]=(s-q)/16;return p+(q-p)*a+(s-q)*b}GZ[1]=(s-r)/16;GZ[2]=(r-p)/16;return p+(s-r)*a+(r-p)*b}
async function load(prog){
  const[t,a,b,c]=await Promise.all([fetch('map.json').then(r=>r.json()),px('land.png'),px('relief.png'),px('sat.png')]);
  M=t;M.elev=await fetch('elev.json').then(r=>r.ok?r.json():null).catch(()=>null);cut=M.elev&&M.elev.cut?new Set(M.elev.cut):null;{let p_=0;if(cut){cut=new Set;for(const d of M.elev.cut)cut.add(p_+=d)}}{const q=await fetch('sites.json').then(r=>r.ok?r.json():null).catch(()=>null);if(q){for(const[k,a,b]of q.l||[])lmM.set(a*4096+b,k);tolls=q.t||[];for(const t of tolls){const k=Math.floor(t[2]/C)*4096+Math.floor(t[3]/C);tollM.has(k)?tollM.get(k).push(t):tollM.set(k,[t])}sites=q.s;siteM=new Map(q.s.map((s,i)=>[s[1]*4096+s[2],[...s,i]]))}}land=a;rel=b;sat=c;prog&&prog();await new Promise(r=>setTimeout(r,20));index();indexCities();return M}
const fw=(lon,lat)=>{const p=Math.sqrt(K-2*n*Math.sin(lat*D))/n,a=n*(lon+96)*D;return[RE*p*Math.sin(a)-M.x0,RE*(r0-p*Math.cos(a))-M.y0]};
return{dist,get tolls(){return tolls},dock,dockL,lmM,legs,ctl,siteZone,get sites(){return sites},setSites:v=>{sites=v;siteM=new Map(v.map((s,i)=>[s[1]*4096+s[2],[...s,i]]))},camera,sigO,limit,SL,fw,raw,ek,tieNode,edgeX,base,cross,cum,hzAt,segs,SS,HS,COL,C,WT,signal,phase,sample,pieceChain:i=>pr[i],pieceN:()=>pr.length,pieces,gridDist,load,gen,groundAt,GZ,nearest,near,urban,landAt,satAt,lonlat,edge,COL,AW,VT,HW,BX,BY,noise,fbm,hash,rng,ss,cl,U,get M(){return M},get chains(){return chains},get land(){return land},get sat(){return sat}}
})();
