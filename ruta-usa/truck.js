
// Física pura: dos cuerpos rígidos 3D (tractor y remolque) unidos por la quinta rueda. Unidades SI.
// Mundo: x, y en el suelo, z arriba. Cuerpo: x adelante, y izquierda, z arriba, origen en su centro de gravedad.
const G=9.81,RAD=Math.PI/180,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const T={WB:5.875,R:.5,mu:.75,lock:360,maxDeg:44.6,fd:2.28,eff:.9,cdA:6,crr:.006,
  gears:Array.from({length:12},(_,i)=>14.93**((11-i)/11)),rev:12.9,Tmax:2508,P:376600,
  kpin:11.57,tandem:1.245};
const SIDE=[1,-1];
// kg: carga dentro del remolque (0 a 20887). solo: tractor sin remolque
const UPG={brk:1,bal:0};
function build(kg=20887,solo=false){if(kg===true)kg=20887;if(kg===false)kg=0;
  const q=kg/20887,loaded=q>.35,mt=8600,ms=solo?1:6800+kg,ht=(solo?1.44:.85)-UPG.bal,hs=1.6-.06*q-UPG.bal;
  const cg=4700/mt*T.WB,d=.356;                       // CG del tractor y quinta rueda, desde el centro del tándem
  const back=solo?7:(6800*7.1+kg*6.23)/(6800+kg),rear=ms*back/T.kpin,pin=solo?0:ms-rear;
  const fs=(4700+pin*d/T.WB)/2,fd=(mt+pin-2*fs)/4,ft=rear/4;
  const W=[];
  const add=(b,x,y,load,o)=>{const k=o.k;W.push({b,x,y,h:b?hs:ht,load,k,c:o.c,sag:load*G/k,cap:o.cap,steer:!!o.s,drive:!!o.d,w:o.w})};
  const S=T.WB-cg;
  for(const y of SIDE)add(0,S,y*1.03,fs,{k:215000,c:9500,cap:2720,s:1,w:.3});
  for(const x of[.6475,-.6475])for(const y of SIDE)add(0,x-cg,y*.984,fd,{k:350000,c:15000,cap:3855,d:1,w:.62});
  if(!solo)for(const x of[.6225,-.6225])for(const y of SIDE)add(1,back-T.kpin+x,y*.984,ft,{k:350000,c:15000,cap:3855,w:.62});
  const pts=[[],[]],box=(b,x0,x1,z0,z1,w)=>{for(const x of[x0,x1])for(const z of[z0,z1])for(const y of SIDE)pts[b].push([x,y*w/2,z-(b?hs:ht)])};
  const sx=x=>x+S;                                    // medidas del tractor desde el eje delantero
  box(0,sx(1.315),sx(-.4),.45,1.9,2.2);box(0,sx(-.4),sx(-3.715),.6,3.9,2.45);
  if(!solo)box(1,back+.91,back-15.24,1.2,4.11,2.59);
  // Puntos que chocan con los edificios
  const wp=[[],[]];for(const x of[1.315,-.4,-1.9,-3.715])for(const y of SIDE)wp[0].push([x+S,y*1.2,1.05-ht]);
  if(!solo)for(let x=.91;x>-15.3;x-=2.3)for(const y of SIDE)wp[1].push([back+x,y*1.29,1.3-hs]);
  const rc=[[S+1.42,S-7.1,1.22],solo?[S+1.42,S-7.1,1.22]:[back+.91,back-15.24,1.3]];   // caja sólida de cada cuerpo: frente, atrás, medio ancho
  return{loaded,kg,solo,nb:solo?1:2,W,pts,wp,rc,h:[ht,solo?ht:hs],m:[mt,ms],S,back,I:[[9000,45000,45000],[11000+19000*q,160000+457000*q,160000+457000*q]],
    hp:[d-cg,1.194-ht],hq:[back,1.194-hs],total:solo?mt:mt+ms};
}
// El mundo rellena esto: altura del suelo con su pendiente, y edificios cercanos [cx,cy,mitadX,mitadY,alto]
const Env={g:new Float64Array(3),ground(x,y){return 0},walls:[],rails:[],
  // Suelo bajo cada rueda (0-9) y cada cuerpo (10-11), como plano: el juego elige el nivel correcto una vez por cuadro
  pl:null,at(i,x,y){const P=this.pl;if(!P)return this.ground(x,y);const o=i*5,g=this.g;g[1]=P[o+3];g[2]=P[o+4];return P[o+2]+(x-P[o])*g[1]+(y-P[o+1])*g[2]}};
let V=build(true);
const mk=(x,y,z,yaw)=>({p:[x,y,z],q:[0,0,Math.sin(yaw/2),Math.cos(yaw/2)],v:[0,0,0],w:[0,0,0]});
function newState(x=0,y=0,yaw=0,dz=0){const L=V.back-V.hp[0];
  return{B:[mk(x,y,V.h[0]+dz,yaw),V.solo?mk(x,y,V.h[0]+dz,yaw):mk(x-L*Math.cos(yaw),y-L*Math.sin(yaw),V.h[1]+dz,yaw)],
  steer:0,max:T.maxDeg,gear:0,dir:1,shift:0,rpm:700,stop:0,boost:0,air:0,sp:0,lat:0,r:0,up:1,art:0,ay:0,imp:0,on:10,D:V.W.map(w=>w.h)}}
const roadTan=(s,max)=>{const u=s/T.lock;return Math.tan(-max*RAD*u*(.6+.4*u*u))};
// Hasta unos 75 km/h la dirección se limita para no volcar; desde unos 80 un volantazo a fondo lo tumba.
const maxAngle=(v,lat)=>{const q=clamp((v-21.5)/2.5,0,1);return Math.min(T.maxDeg,(Math.atan(T.WB*(.42+.33*q)*G/Math.max(v*v,1))+(v>3?Math.max(0,Math.atan(Math.abs(lat)/v)-.1):0))/RAD+2+3*q)};
const wheelAngle=(s,y,max)=>{const t=roadTan(s,max);return Math.atan(t/(1-y*t/T.WB))};
const M=[new Float64Array(9),new Float64Array(9)],F=[new Float64Array(6),new Float64Array(6)],O=[new Float64Array(3),new Float64Array(3)];
function axes(b,i){const[a,c,d,w]=b.q,R=M[i];
  R[0]=1-2*(c*c+d*d);R[1]=2*(a*c+d*w);R[2]=2*(a*d-c*w);R[3]=2*(a*c-d*w);R[4]=1-2*(a*a+d*d);R[5]=2*(c*d+a*w);R[6]=2*(a*d+c*w);R[7]=2*(c*d-a*w);R[8]=1-2*(a*a+c*c);
  for(let k=0;k<3;k++)O[i][k]=b.w[0]*R[k]+b.w[1]*R[3+k]+b.w[2]*R[6+k]}
function push(i,rx,ry,rz,x,y,z){const f=F[i];f[0]+=x;f[1]+=y;f[2]+=z;f[3]+=ry*z-rz*y;f[4]+=rz*x-rx*z;f[5]+=rx*y-ry*x}
function twist(i,x,y,z){const f=F[i];f[3]+=x;f[4]+=y;f[5]+=z}
// Impulso de choque: anula la velocidad de penetración en el punto de contacto, con fricción
function bump(s,i,nx,ny,px,py,pen,mu){const B=s.B[i],o=O[i],al=Math.abs(nx*M[i][0]+ny*M[i][1])>.75&&Math.abs(s.art)<.6,m=al?V.total:V.m[i],I=V.I[i][2],rx=px-B.p[0],ry=py-B.p[1],vx=B.v[0]-o[2]*ry,vy=B.v[1]+o[2]*rx,vn=vx*nx+vy*ny,tg=Math.min(1.6,Math.max(0,pen-.02)*9);if(vn>=tg)return;
  const rn=rx*ny-ry*nx,j=(tg-vn)/(1/m+rn*rn/I),tx=-ny,ty=nx,vt=vx*tx+vy*ty,rt=rx*ty-ry*tx,jt=clamp(-vt/(1/m+rt*rt/I),-mu*j,mu*j),X=nx*j+tx*jt,Y=ny*j+ty*jt,w=(rx*Y-ry*X)/I;
  B.v[0]+=X/m;B.v[1]+=Y/m;B.w[2]+=w;o[2]+=w;if(al&&!V.solo){const C=s.B[1-i];C.v[0]+=X/m;C.v[1]+=Y/m}
  for(const C of s.B){C.w[0]=clamp(C.w[0],-.6,.6);C.w[1]=clamp(C.w[1],-.35,.35);C.w[2]=clamp(C.w[2],-1.6,1.6)}if(-vn>s.imp)s.imp=-vn}
// Rectángulo completo del cuerpo contra muros, edificios, troncos y barandas
function collide(s,i){const B=s.B[i],m=M[i],R=V.rc[i],q=1/Math.hypot(m[0],m[1]),fx=m[0]*q,fy=m[1]*q,lx=-fy,ly=fx,hx=(R[0]-R[1])/2,hy=R[2],c=(R[0]+R[1])/2,X=B.p[0]+fx*c,Y=B.p[1]+fy*c,z0=B.p[2]-V.h[i];
  if(m[8]<.35)return;
  const deep=(nx,ny)=>{let b=1e9,x=0,y=0,n=0;for(const a of SIDE)for(const e of SIDE){const vx=fx*hx*a+lx*hy*e,vy=fy*hx*a+ly*hy*e,d=vx*nx+vy*ny;if(d<b-.12){b=d;x=vx;y=vy;n=1}else if(d<b+.12){x+=vx;y+=vy;n++}}return[X+x/n,Y+y/n,-b]};
  for(let k=0;k<Env.walls.length;k++){const L=Env.walls[k],dx=X-L[0],dy=Y-L[1];if(z0+.5>L[4]||z0+4<(L[5]||-9))continue;
    const px=L[2]+Math.abs(fx)*hx+Math.abs(lx)*hy-Math.abs(dx);if(px<=0)continue;const py=L[3]+Math.abs(fy)*hx+Math.abs(ly)*hy-Math.abs(dy);if(py<=0)continue;
    const df=dx*fx+dy*fy,pf=hx+Math.abs(fx)*L[2]+Math.abs(fy)*L[3]-Math.abs(df);if(pf<=0)continue;const dl=dx*lx+dy*ly,pl=hy+Math.abs(lx)*L[2]+Math.abs(ly)*L[3]-Math.abs(dl);if(pl<=0)continue;
    const p=Math.min(px,py,pf,pl);let nx,ny,P;if(p===px){nx=dx<0?-1:1;ny=0;P=deep(nx,ny)}else if(p===py){nx=0;ny=dy<0?-1:1;P=deep(nx,ny)}
    else{const g=p===pf?(df<0?-1:1):(dl<0?-1:1);nx=(p===pf?fx:lx)*g;ny=(p===pf?fy:ly)*g;P=[L[0]+(Math.abs(nx)<.02?0:Math.sign(nx)*L[2]),L[1]+(Math.abs(ny)<.02?0:Math.sign(ny)*L[3])]}
    bump(s,i,nx,ny,P[0],P[1],p,.35)}
  for(let k=0;k<Env.rails.length;k++){const L=Env.rails[k],tx=L[4],ty=L[5],qx=X-L[0],qy=Y-L[1],sd=-qx*ty+qy*tx;if(Math.abs(sd)>hx+1||z0+1.05<L[2]||z0+1.05>L[3])continue;const g=sd<0?-1:1,nx=-ty*g,ny=tx*g,P=deep(nx,ny),pen=P[2]-Math.abs(sd);if(pen<=0)continue;
    // el vértice que toca, y si no, el costado que barre el extremo del muro
    let al=(P[0]-L[0])*tx+(P[1]-L[1])*ty;if(al<-.2||al>L[6]+.2)continue;bump(s,i,nx,ny,P[0],P[1],pen,.22)}
}
function step(s,gas,brk,dt){
  const A=s.B[0],Bt=s.B[1];axes(A,0);axes(Bt,1);
  const R=M[0],Q=M[1],v=A.v;
  s.up=Math.min(R[8],Q[8]);s.sp=v[0]*R[0]+v[1]*R[1]+v[2]*R[2];s.lat=v[0]*R[3]+v[1]*R[4]+v[2]*R[5];s.r=A.w[2];
  const av=Math.abs(s.sp);s.max=maxAngle(av,s.lat);
  s.stop=av<.25?s.stop+dt:0;
  if(gas>.05&&s.dir<0&&s.stop>.2){s.dir=1;s.gear=V.loaded?1:3}
  if(brk>.05&&gas<.05&&s.dir>0&&s.stop>.5)s.dir=-1;
  let drive=s.dir>0?gas:brk;const want=s.dir>0?brk:gas;if(s.dir>0&&want>.05)drive=0;
  // freno de estacionamiento automático para no rodar en las pendientes
  const want2=gas<.03&&brk<.03&&av<.7?1:want;s.air+=(want2-s.air)*Math.min(1,dt/(want2>s.air?.22:.12));     // el aire tarda en llegar a los frenos
  // Motor diésel (tarda en cargar el turbo) y caja automatizada de 12 marchas que puede saltar cambios
  const K=T.fd/T.R*30/Math.PI,low=V.loaded?1:3;
  if(s.dir>0){s.shift=Math.max(0,s.shift-dt);
    if(s.gear<low)s.gear=low;
    if(!s.shift){const n=av*T.gears[s.gear]*K;
      if(n>1700&&s.gear<11&&drive>.1){let g=s.gear+1;while(g<11&&g<s.gear+3&&av*T.gears[g+1]*K>1150)g++;s.gear=g;s.shift=.45;s.boost*=.5}
      else if(n<950&&s.gear>low){while(s.gear>low&&av*T.gears[s.gear-1]*K<1500&&av*T.gears[s.gear]*K<1250)s.gear--;s.shift=.35}}
  }else s.shift=0;
  const g=(s.dir>0?T.gears[s.gear]:T.rev)*T.fd,wr=av*g/T.R*30/Math.PI;
  s.rpm=Math.max(wr,650+500*drive);
  s.boost+=(drive-s.boost)*Math.min(1,dt/(drive>s.boost?.6:.1));
  let Fd=0;
  if(!s.shift){const tq=Math.min(T.Tmax,T.P/(s.rpm*Math.PI/30))*clamp((1950-s.rpm)/100,0,1);
    Fd=drive>.05?tq*s.boost*g*T.eff/T.R*s.dir:-Math.sign(s.sp)*350*g/T.R*clamp((wr-700)/500,0,1)}
  collide(s,0);if(!V.solo)collide(s,1);
  F[0].fill(0);F[1].fill(0);F[0][2]=-V.m[0]*G;F[1][2]=-V.m[1]*G;
  const drag=.5*1.225*T.cdA*Math.hypot(v[0],v[1])*.5;for(let i=0;i<2;i++){F[i][0]-=drag*s.B[i].v[0];F[i][1]-=drag*s.B[i].v[1]}
  // Quinta rueda: une un punto de cada cuerpo; deja girar y cabecear, y transmite el balanceo
  if(!V.solo){const o=O[0],u=O[1],a=V.hp,b=V.hq;
    const r0=a[0]*R[0]+a[1]*R[6],r1=a[0]*R[1]+a[1]*R[7],r2=a[0]*R[2]+a[1]*R[8],q0=b[0]*Q[0]+b[1]*Q[6],q1=b[0]*Q[1]+b[1]*Q[7],q2=b[0]*Q[2]+b[1]*Q[8];
    const w=Bt.v,k=2e7,c=3e5;
    const X=k*(Bt.p[0]+q0-A.p[0]-r0)+c*(w[0]+u[1]*q2-u[2]*q1-v[0]-o[1]*r2+o[2]*r1),
          Y=k*(Bt.p[1]+q1-A.p[1]-r1)+c*(w[1]+u[2]*q0-u[0]*q2-v[1]-o[2]*r0+o[0]*r2),
          Z=k*(Bt.p[2]+q2-A.p[2]-r2)+c*(w[2]+u[0]*q1-u[1]*q0-v[2]-o[0]*r1+o[1]*r0);
    push(0,r0,r1,r2,X,Y,Z);push(1,q0,q1,q2,-X,-Y,-Z);
    // eje lateral del tractor perpendicular al eje vertical del remolque
    const e=R[3]*Q[6]+R[4]*Q[7]+R[5]*Q[8],nx=Q[7]*R[5]-Q[8]*R[4],ny=Q[8]*R[3]-Q[6]*R[5],nz=Q[6]*R[4]-Q[7]*R[3];
    const t=-(2.5e6*e+1.2e5*((u[0]-o[0])*nx+(u[1]-o[1])*ny+(u[2]-o[2])*nz));
    twist(1,t*nx,t*ny,t*nz);twist(0,-t*nx,-t*ny,-t*nz);
    // ángulo de articulación, con tope donde el remolque toca la cabina
    s.art=Math.atan2(Q[0]*R[3]+Q[1]*R[4]+Q[2]*R[5],Q[0]*R[0]+Q[1]*R[1]+Q[2]*R[2]);
    const lim=95*RAD,over=Math.abs(s.art)-lim,rel=u[2]-o[2];
    const y=(over>0?-Math.sign(s.art)*3e6*over-1.5e5*rel:0)-rel*4000;twist(1,0,0,y);twist(0,0,0,-y)}
  // Neumáticos y suspensión
  s.on=0;const tn=roadTan(s.steer,s.max);
  for(let i=0;i<V.W.length;i++){
    const W=V.W[i],b=W.b,m=M[b],B=s.B[b],o=O[b],uz=m[8],free=W.h+W.sag;
    if(uz<.3){s.D[i]=free;continue}
    const ax=W.x*m[0]+W.y*m[3],ay=W.x*m[1]+W.y*m[4],az=W.x*m[2]+W.y*m[5],hh=Env.at(i,B.p[0]+ax-m[6]*W.h,B.p[1]+ay-m[7]*W.h),gx=Env.g[1],gy=Env.g[2],D=(B.p[2]+az-hh)/uz;
    if(D>=free){s.D[i]=free;continue}
    s.D[i]=D;
    const def=free-D,ov=def-W.sag-.09;
    const N=Math.min(W.k*def-W.c*(B.v[2]+o[0]*ay-o[1]*ax)/uz+(ov>0?1.5e6*ov:0),2.5e5);
    if(N<=0)continue;s.on++;
    const rx=ax-m[6]*D,ry=ay-m[7]*D,rz=hh-B.p[2];
    let c=1,n=0;if(W.steer){const t=tn/(1-W.y*tn/T.WB);c=1/Math.sqrt(1+t*t);n=t*c}
    let dx=c*m[0]+n*m[3],dy=c*m[1]+n*m[4];const l=1/Math.hypot(dx,dy);dx*=l;dy*=l;
    const cx=B.v[0]+o[1]*rz-o[2]*ry,cy=B.v[1]+o[2]*rx-o[0]*rz,vl=cx*dx+cy*dy,vs=cy*dx-cx*dy;
    const max=T.mu*clamp(1.08-.08*N/(W.cap*G),.75,1.08)*N;
    const Fy=-max*Math.sin(1.3*Math.atan(8*Math.atan2(vs,Math.max(Math.abs(vl),1))));
    const res=Math.min((s.air*.66*UPG.brk*W.cap+T.crr*W.load)*G,W.load*Math.abs(vl)/dt*.25);
    const room=Math.sqrt(Math.max(0,max*max-Fy*Fy))*.95;       // ABS y control de tracción
    const Fx=clamp((W.drive?Fd/4:0)-Math.sign(vl)*res,-room,room);
    push(b,rx,ry,rz,Fx*dx-Fy*dy-N*gx,Fx*dy+Fy*dx-N*gy,N);
  }
  // Carrocería contra el suelo
  for(let i=0;i<V.nb;i++){const m=M[i],B=s.B[i],o=O[i],P=V.pts[i],k=i?1.2e6:7e5,c=i?4e4:2.5e4;
    const gh=Env.at(10+i,B.p[0],B.p[1]),flat=gh===0&&Env.g[1]===0&&Env.g[2]===0;
    if(m[8]>.93&&flat&&B.p[2]>V.h[i]-.15)continue;
    for(let j=0;j<P.length;j++){const p=P[j],rz=p[0]*m[2]+p[1]*m[5]+p[2]*m[8],rx=p[0]*m[0]+p[1]*m[3]+p[2]*m[6],ry=p[0]*m[1]+p[1]*m[4]+p[2]*m[7],pen=(flat?0:Env.at(10+i,B.p[0]+rx,B.p[1]+ry))-(B.p[2]+rz);if(pen<=0)continue;
      const N=Math.min(k*pen-c*(B.v[2]+o[0]*ry-o[1]*rx),4e5);if(N<=0)continue;
      const cx=B.v[0]+o[1]*rz-o[2]*ry,cy=B.v[1]+o[2]*rx-o[0]*rz,f=-.45*N/(Math.hypot(cx,cy)+.5);
      push(i,rx,ry,rz,f*cx,f*cy,N)}}
  // Integración
  for(let i=0;i<V.nb;i++){const B=s.B[i],f=F[i],m=M[i],I=V.I[i],w=B.w,q=B.q,p=w[0],o=w[1],r=w[2];
    if(i===V.nb-1)s.ay+=((f[0]*m[3]+f[1]*m[4])/V.m[1]/G-s.ay)*Math.min(1,dt*3);
    w[0]+=(f[3]*m[0]+f[4]*m[1]+f[5]*m[2]-(I[2]-I[1])*o*r)/I[0]*dt;
    w[1]+=(f[3]*m[3]+f[4]*m[4]+f[5]*m[5]-(I[0]-I[2])*p*r)/I[1]*dt;
    w[2]+=(f[3]*m[6]+f[4]*m[7]+f[5]*m[8]-(I[1]-I[0])*p*o)/I[2]*dt;
    for(let k=0;k<3;k++){B.v[k]+=f[k]/V.m[i]*dt;B.p[k]+=B.v[k]*dt}
    const h=dt/2,x=w[0]*h,y=w[1]*h,z=w[2]*h,a=q[0],b=q[1],c=q[2],e=q[3];
    const A1=a+e*x+b*z-c*y,B1=b+e*y+c*x-a*z,C1=c+e*z+a*y-b*x,D1=e-a*x-b*y-c*z,j=1/Math.hypot(A1,B1,C1,D1);
    q[0]=A1*j;q[1]=B1*j;q[2]=C1*j;q[3]=D1*j}
  if(V.solo){const a=s.B[0],b=s.B[1];for(let k=0;k<3;k++){b.p[k]=a.p[k];b.v[k]=a.v[k];b.w[k]=a.w[k]}for(let k=0;k<4;k++)b.q[k]=a.q[k];s.art=0}
}
const heading=b=>{const[a,c,d,w]=b.q;return Math.atan2(2*(a*c+d*w),1-2*(c*c+d*d))};
// El volante vuelve al centro solo si el camión se mueve
function selfCentre(s,dt){
  const f=Math.min(Math.abs(s.sp)/6,1),slip=s.sp>2?-Math.atan2(s.lat+s.r*V.S,s.sp)/RAD/s.max/.6*T.lock:0;
  s.steer=clamp(s.steer+(clamp(slip,-250,250)*.6-s.steer)*Math.min(1,5*f*dt),-T.lock,T.lock);
}
