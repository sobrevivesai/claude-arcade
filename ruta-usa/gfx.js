// Texturas pintadas por código y los 6 estilos gráficos
const Styles=[
 {id:'dia',name:'Mediodía de verano',note:'Sol alto, robles verdes, torres de vidrio y ladrillo',sw:['#3f7fc4','#a9cdea','#5f7d3c'],
  sun:[.45,.78,.38],sunC:0xfff1dc,sunI:2.5,hemi:[0xbfd8f5,0x6f6a55,.75],top:[38,92,168],mid:[112,165,218],hor:[196,216,230],cloud:.46,cloudC:[255,255,255],fog:.00135,exp:.82,
  ground:[1,1,1],rough:.92,leaf:[[74,104,38],[92,118,44],[40,72,44]],trunk:'#4c3d2d',grass:[112,128,58],tower:'vidrio',mid_:'ladrillo',house:'tablas',tint:'#8fb2cc'},
 {id:'sur',name:'Atardecer del suroeste',note:'Hora dorada, palmeras, estuco, adobe y polvo en el aire',sw:['#4b5d8f','#f0a35e','#b0734a'],
  sun:[-.86,.2,.42],sunC:0xffa860,sunI:2.3,hemi:[0xa9a4c8,0x8a5a3c,.62],top:[58,80,132],mid:[188,148,140],hor:[250,186,118],cloud:.4,cloudC:[255,176,120],fog:.00165,exp:.86,
  ground:[1.14,.98,.78],rough:.95,leaf:[[122,112,48],[138,118,52],[74,86,48]],trunk:'#5b4330',grass:[176,146,78],tower:'piedra',mid_:'estuco',house:'adobe',tint:'#d9a679',lit:.35},
 {id:'lluvia',name:'Lluvia del Pacífico',note:'Asfalto mojado con reflejos, abetos oscuros y cielo cerrado',sw:['#5c6770','#98a4ab','#2f4636'],
  sun:[.3,.85,-.4],sunC:0xc9d6e2,sunI:.65,hemi:[0xb4c2cc,0x4a5048,1.05],top:[92,104,114],mid:[128,140,148],hor:[166,176,182],cloud:.95,cloudC:[176,186,192],fog:.0026,exp:.95,
  ground:[.72,.82,.72],rough:.2,wet:1,leaf:[[52,78,36],[60,84,40],[26,50,36]],trunk:'#2e2620',grass:[78,104,48],tower:'vidrio',mid_:'ladrillo',house:'madera',tint:'#6f8794',precip:'rain',lit:.5,head:1},
 {id:'nieve',name:'Invierno nevado',note:'Nieve en campos y techos, árboles desnudos y pinos blancos',sw:['#8aa3bd','#e4ecf2','#c2ccd3'],
  sun:[.72,.34,.5],sunC:0xffe6cb,sunI:1.75,hemi:[0xc9dcf2,0xaab4c0,.95],top:[96,134,176],mid:[162,188,210],hor:[222,228,232],cloud:.72,cloudC:[240,243,247],fog:.0021,exp:.8,
  ground:[1,1,1],snow:.88,rough:.7,leaf:[[0,0,0],[0,0,0],[44,66,54]],bare:1,trunk:'#4b4038',grass:[168,154,120],tower:'piedra',mid_:'ladrillo',house:'madera',tint:'#9fb3c4',precip:'snow',lit:.25},
 {id:'noche',name:'Noche de ciudad',note:'Ventanas encendidas, farolas, faros y cielo estrellado',sw:['#0b1230','#26304f','#f3b45a'],
  sun:[-.4,.7,-.5],sunC:0x9db2e2,sunI:.7,hemi:[0x5a6ca8,0x3a3440,.95],top:[6,9,24],mid:[16,22,46],hor:[52,48,62],cloud:.28,cloudC:[44,46,66],fog:.0016,exp:1.12,
  ground:[.9,.95,1],rough:.55,leaf:[[52,76,34],[60,82,38],[28,52,36]],trunk:'#2e2822',grass:[80,96,48],tower:'vidrio',mid_:'panel',house:'tablas',tint:'#3b4a66',night:1,lit:1.5,head:1},
 {id:'otono',name:'Otoño con niebla',note:'Hojas rojas y doradas, casas de piedra y niebla baja al amanecer',sw:['#a8b0b4','#e6cfae','#b5551f'],
  sun:[.8,.26,-.42],sunC:0xffd2a0,sunI:1.9,hemi:[0xc6ccd2,0x7a624a,.85],top:[126,148,170],mid:[190,194,194],hor:[232,214,190],cloud:.6,cloudC:[246,230,212],fog:.0036,exp:.86,
  ground:[1.3,1,.72],rough:.8,leaf:[[176,78,28],[196,138,40],[48,66,40]],trunk:'#3d3128',grass:[158,130,66],tower:'piedra',mid_:'ladrillo',house:'madera',tint:'#b4a28c',lit:.4,head:1}];

const Gfx=(()=>{
const R0=s=>World.rng(s),cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',{willReadFrequently:true})]};
const rgb=(a,k=1)=>`rgb(${a.map(v=>Math.max(0,Math.min(255,v*k))|0)})`;
function tex(c,o={}){const t=c.data?new THREE.DataTexture(c.data,c.width,c.height,THREE.RGBAFormat):new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=o.clamp?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;if(!o.lin)t.encoding=THREE.sRGBEncoding;t.anisotropy=o.an||4;
  if(c.data){t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter}t.needsUpdate=true;return t}
function speck(g,w,h,n,a,r,s=2){for(let i=0;i<n;i++){const v=r()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${a*r()})`;g.fillRect(r()*w,r()*h,s*r()+.6,s*r()+.6)}}
// Suelo: solo claro/oscuro; el color viene del satélite
function ground(){const N=256,[c,g]=cv(N,N),d=g.createImageData(N,N);
  const per=(x,y,f,s)=>{const w=q=>((q%f)+f)%f,X=x/N*f,Y=y/N*f,i=X|0,j=Y|0,u=World.ss(0,1,X-i),v=World.ss(0,1,Y-j),h=(a,b)=>World.hash(w(a),w(b),s);return(h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const v=165+90*(per(x,y,8,1)*.3+per(x,y,32,2)*.35+per(x,y,96,3)*.35-.2)+World.hash(x,y,4)*28,k=(y*N+x)*4;d.data[k]=d.data[k+1]=d.data[k+2]=Math.min(255,v);d.data[k+3]=255}
  g.putImageData(d,0,0);return tex(c,{an:8})}
function waves(){const N=128,[c,g]=cv(N,N),d=g.createImageData(N,N),T=Math.PI*2/N,h=(x,y)=>Math.sin((x*2+y*3)*T)+Math.sin((x*5-y*2)*T+1)*.6+Math.sin((x*3+y*9)*T+2)*.35+Math.sin((x*11-y*7)*T)*.25+Math.sin((x*17+y*13)*T+4)*.15;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=(y*N+x)*4;d.data[k]=128+(h(x-1,y)-h(x+1,y))*70;d.data[k+1]=128+(h(x,y-1)-h(x,y+1))*70;d.data[k+2]=235;d.data[k+3]=255}g.putImageData(d,0,0);return tex(c,{lin:1})}
// Atlas de carreteras
function roads(st){const W=4096,H=512,s=W/World.AW,v=H/World.VT,[c,g]=cv(W,H),r=R0(5),X=m=>m*s;
  const base=st.wet?[52,55,58]:st.snow?[104,106,109]:st.id==='sur'?[112,104,97]:[86,87,88];
  g.fillStyle=rgb(base);g.fillRect(0,0,W,H);
  for(let i=0;i<2600;i++){const k=r();g.fillStyle=`rgba(${k<.5?'0,0,0':'255,255,255'},${.05*r()})`;const a=r()*30+4;g.fillRect(r()*W,r()*H,a,a*.6)}
  speck(g,W,H,90000,.2,r,2.4);
  const line=(x,w,col,dash)=>{g.fillStyle=col;if(!dash)g.fillRect(X(x),0,X(w),H);else for(let q=0;q<H;q+=12*v)g.fillRect(X(x),q,X(w),3.4*v)};
  const wt='rgba(232,232,226,.88)',ye='rgba(226,170,42,.92)',conc=st.snow?'#c3c8cc':st.wet?'#74787a':'#8b877e';
  const track=(x,w)=>{const q=g.createLinearGradient(X(x),0,X(x+w),0);for(const[p,a]of[[0,0],[.22,.12],[.36,0],[.64,0],[.78,.12],[1,0]])q.addColorStop(p,st.snow?`rgba(50,52,56,${a*2.4})`:`rgba(0,0,0,${a})`);g.fillStyle=q;g.fillRect(X(x),0,X(w),H)};
  const crack=(x,w,n)=>{g.strokeStyle='rgba(25,25,25,.45)';for(let i=0;i<n;i++){g.lineWidth=1+r();let a=X(x+r()*w),b=r()*H;g.beginPath();g.moveTo(a,b);for(let k=0;k<7;k++)g.lineTo(a=Math.max(X(x),Math.min(X(x+w),a+(r()-.5)*30)),b+=r()*26);g.stroke()}};
  const edgeSnow=(x,w,d)=>{if(!st.snow)return;const q=g.createLinearGradient(X(x),0,X(x+w),0);q.addColorStop(0,'rgba(236,240,244,.95)');q.addColorStop(d/w,'rgba(236,240,244,0)');q.addColorStop(1-d/w,'rgba(236,240,244,0)');q.addColorStop(1,'rgba(236,240,244,.95)');g.fillStyle=q;g.fillRect(X(x),0,X(w),H)};
  // autopista: dos calzadas y barrera central
  for(const q of[3,6.8,16.4,20.2])track(q,3.8);crack(1,25,10);line(2.6,.18,wt);line(6.7,.15,wt,1);line(10.6,.18,ye);line(16.2,.18,ye);line(20.1,.15,wt,1);line(24.1,.18,wt);
  g.fillStyle=conc;g.fillRect(X(12.6),0,X(1.8),H);g.fillStyle='rgba(0,0,0,.35)';g.fillRect(X(12.4),0,X(.25),H);g.fillRect(X(14.35),0,X(.3),H);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(X(13.3),0,X(.4),H);edgeSnow(0,27,2.2);
  // carretera federal de 4 carriles
  for(const q of[28.6,32,35.8,39.2])track(q,3.3);crack(28.5,14,8);line(28.4,.15,wt);line(31.9,.13,wt,1);line(35.25,.13,ye);line(35.62,.13,ye);line(39,.13,wt,1);line(42.4,.15,wt);edgeSnow(28,15,1.5);
  // estatal de 2 carriles
  track(45,3.7);track(49.2,3.7);crack(44.4,9,12);line(44.7,.14,wt);line(48.78,.12,ye);line(49.1,.12,ye,1);line(53.1,.14,wt);edgeSnow(44,10,1.4);
  const walk=(x,w)=>{g.fillStyle=conc;g.fillRect(X(x),0,X(w),H);for(let i=0;i<500;i++){const k=r()<.5?0:255;g.fillStyle=`rgba(${k},${k},${k},${.1*r()})`;g.fillRect(X(x)+r()*X(w),r()*H,3,3)}g.fillStyle='rgba(0,0,0,.24)';for(let q=0;q<H;q+=v*1.5)g.fillRect(X(x),q,X(w),1.4);if(st.snow){g.fillStyle='rgba(236,240,244,.55)';g.fillRect(X(x),0,X(w),H)}};
  const curb=(x,s)=>{g.fillStyle='rgba(0,0,0,.42)';g.fillRect(X(x),0,X(.14),H);g.fillStyle='rgba(255,255,255,.32)';g.fillRect(X(x-s*.16),0,X(.16),H)};
  const oil=(x,w,n)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(20,20,20,${.03+r()*.07})`;g.beginPath();g.ellipse(X(x+r()*w),r()*H,8+r()*22,10+r()*34,0,0,7);g.fill()}},patch=(x,w,n)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${r()<.5?'40,40,42':'150,150,150'},${.06+r()*.1})`;g.fillRect(X(x+r()*w*.8),r()*H,X(.6+r()*1.8),v*(1+r()*3))}};
  // calle con aceras (17 m), avenida (24 m), residencial (12 m)
  oil(58,11,14);patch(58,11,7);track(60.4,3.2);track(63.6,3.2);crack(58,11,14);walk(55,2.6);walk(69.4,2.6);curb(57.6,1);curb(69.3,-1);line(63.28,.1,ye);line(63.62,.1,ye);line(59.9,.08,'rgba(230,230,225,.5)',1);line(67,.08,'rgba(230,230,225,.5)',1);
  oil(76,18,16);patch(76,18,9);for(const q of[77,80.8,85.6,89.4])track(q,3.6);crack(76,18,14);walk(73,2.7);walk(94.3,2.7);curb(75.7,1);curb(94.2,-1);line(80.7,.12,wt,1);line(84.7,.12,ye);line(85.15,.12,ye);line(89.2,.12,wt,1);
  patch(107.6,10.8,9);oil(108,10,8);track(109.6,3);track(113.4,3);crack(108,10,18);g.fillStyle=conc;g.fillRect(X(107),0,X(.55),H);g.fillRect(X(118.45),0,X(.55),H);curb(107.55,1);curb(118.35,-1);edgeSnow(107,12,1.4);
  // camino rural
  g.fillStyle=st.snow?'#b9bfc4':st.wet?'#5c5245':'#94836a';g.fillRect(X(98),0,X(8),H);for(let i=0;i<7000;i++){const k=r()<.5?0:255;g.fillStyle=`rgba(${k},${k},${k},${.22*r()})`;g.fillRect(X(98)+r()*X(8),r()*H,3,2.5)}track(98.6,3.4);track(102,3.4);edgeSnow(98,8,1.6);
  // rampa de un carril
  oil(162,8,6);patch(161.4,9,5);track(163.7,4);crack(161.5,9,9);line(162.6,.15,ye);line(168.6,.15,wt);edgeSnow(161,10,1.4);
  // cruce con cebras: 9 m = lado completo
  {const x0=X(120),y0=.2*v,w=X(9),h=9*v;g.fillStyle='rgba(0,0,0,.14)';g.fillRect(x0,y0,w,h);g.fillStyle=wt;const n=12;for(let i=1;i<n;i++){const p=.17+.66*i/n;for(const e of[.03,.9]){g.fillRect(x0+w*(p-.015),y0+h*e,w*.03,h*.07);g.fillRect(x0+w*e,y0+h*(p-.015),w*.07,h*.03)}}
   g.fillStyle=conc;for(const a of[0,1])for(const b of[0,1]){g.save();g.beginPath();g.rect(x0,y0,w,h);g.clip();g.beginPath();g.ellipse(x0+a*w,y0+b*h,w*.15,h*.15,0,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=2;g.stroke();g.restore()}}
  // estacionamiento, plaza y entrada de garaje
  oil(135,16,40);patch(135,16,6);g.fillStyle=wt;for(let q=0;q<H;q+=v*2.6667){g.fillRect(X(135),q-1,X(5),2.2);g.fillRect(X(146),q-1,X(5),2.2)}if(st.snow){g.fillStyle='rgba(236,240,244,.35)';g.fillRect(X(135),0,X(16),H)}
  walk(152,4);if(!st.snow){g.fillStyle='rgba(60,56,50,.25)';g.fillRect(X(152),0,X(4),H)}g.fillStyle='rgba(0,0,0,.2)';g.fillRect(X(153.95),0,2,H);g.fillStyle=st.snow?'#d5dade':st.wet?'#8b8e8f':'#b8b3a8';g.fillRect(X(156.6),0,X(3.4),H);g.fillStyle='rgba(0,0,0,.2)';for(let q=0;q<H;q+=v*4)g.fillRect(X(156.6),q,X(3.4),2);
  const t=tex(c,{an:16});t.flipY=false;return t}
// Fachadas: cada material lleva 4 estilos de 8×8 ventanas; el dibujo mezcla las celdas al azar por edificio y por ventana
const WALL={vidrio:[74,88,100],bronce:[92,78,62],verde:[70,98,92],bandas:[188,186,178],reticula:[206,202,192],piedra:[176,164,144],ladrillo:[138,82,64],crema:[188,164,128],pardo:[104,74,62],estuco:[206,178,142],panel:[150,152,156],tablas:[214,212,204],madera:[150,138,122],adobe:[190,140,102],metal:[172,176,180],arena:[186,172,146],bloque:[158,156,150]};
function facade1(kind,st,seed){const N=512,q=64,r=R0(seed),[c,g]=cv(N,N),[m,k]=cv(N,N),[e,l]=cv(N,N);k.fillStyle='rgb(0,225,0)';k.fillRect(0,0,N,N);l.fillStyle='#000';l.fillRect(0,0,N,N);
  const wall=kind==='ladrillo'&&st.id==='otono'?[124,78,58]:WALL[kind],brick=kind==='ladrillo'||kind==='crema'||kind==='pardo',glass=kind==='vidrio'||kind==='bronce'||kind==='verde',rib=kind==='bandas',sheet=kind==='metal'||kind==='arena',small=kind==='tablas'||kind==='madera'||kind==='adobe';
  g.fillStyle=rgb(wall);g.fillRect(0,0,N,N);
  if(brick)for(let j=0;j<96;j++)for(let i=-1;i<48;i++){const y=j*5.3333,x=i*10.6667+(j%2)*5.3333;g.fillStyle=rgb(wall,.76+r()*.44);g.fillRect(x,y,9.7,4.4)}
  if(kind==='tablas'||kind==='madera')for(let y=0;y<N;y+=8){g.fillStyle=`rgba(0,0,0,${.12+r()*.1})`;g.fillRect(0,y,N,1.6);g.fillStyle=`rgba(255,255,255,${r()*.1})`;g.fillRect(0,y+2,N,4)}
  if(sheet)for(let x=0;x<N;x+=8){g.fillStyle='rgba(0,0,0,.16)';g.fillRect(x,0,3,N);g.fillStyle='rgba(255,255,255,.14)';g.fillRect(x+3,0,2,N)}
  if(kind==='piedra'||kind==='bloque')for(let y=0;y<N;y+=16)for(let x=(y/16%2)*16-16;x<N;x+=32){g.fillStyle=rgb(wall,.9+r()*.2);g.fillRect(x,y,31,15)}
  if(kind==='panel'||kind==='reticula')for(let j=0;j<8;j++)for(let i=0;i<8;i++){g.fillStyle=rgb(wall,.94+r()*.1);g.fillRect(i*q+1,j*q+1,q-2,q-2)}
  speck(g,N,N,9000,.1,r,3);
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){if(sheet&&(j%2||i%4!==1))continue;if(kind==='bloque'&&(j%2||i%2))continue;if(small&&(i%2===(j>>1&1)))continue;
    const pr=kind==='crema'?2:1,pad=glass?2:rib?0:kind==='estuco'?15:kind==='reticula'?8:kind==='pardo'?19:14;
    for(let z=0;z<pr;z++){const W_=q-2*pad,w=pr===2?W_/2-3:W_,x=i*q+pad+z*(W_/2+3),y=j*q+(glass?2:rib?16:kind==='reticula'?9:kind==='pardo'?8:12),h=glass?q-14:rib?31:kind==='reticula'?43:kind==='pardo'?44:38,arch=kind==='piedra'&&j%2===0;
    if(!glass&&!rib){g.fillStyle='rgba(0,0,0,.42)';g.fillRect(x-3,y-3,w+6,h+5);g.fillStyle=kind==='tablas'?'#f2efe8':rgb(wall,1.24);g.fillRect(x-4,y+h+1,w+8,4);if(brick){g.fillStyle=kind==='crema'?rgb(wall,.7):rgb([196,186,168],.85);g.fillRect(x-4,y-7,w+8,4.5)}if(kind==='piedra'){g.fillStyle=rgb(wall,1.12);g.fillRect(i*q,j*q,8,q)}if(kind==='reticula'){g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x-3,y-3,w+6,7)}}
    const T_=kind==='bronce'?'#b59a74':kind==='verde'?'#86b8a6':st.tint,t=new THREE.Color(T_),a=g.createLinearGradient(x,y,x+w*.3,y+h),v=.5+r()*.5,C=z=>rgb([t.r*255,t.g*255,t.b*255],z);a.addColorStop(0,C(v));a.addColorStop(.5,C(v*.62));a.addColorStop(1,C(v*.38));g.fillStyle=a;g.fillRect(x,y,w,h);
    // cortinas, persianas y aire acondicionado
    const cu=r();if(cu<.22){g.fillStyle=`rgba(${r()<.6?'230,222,205':'150,166,178'},${.25+r()*.4})`;g.fillRect(x,y,w,h*(.2+r()*.6))}else if(cu<.34&&!glass){g.fillStyle='rgba(236,230,214,.6)';g.fillRect(x,y,w*.24,h);g.fillRect(x+w*.76,y,w*.24,h)}else if(cu<.42){g.fillStyle='rgba(235,235,230,.45)';for(let n=0;n<h*.7;n+=4)g.fillRect(x,y+n,w,2)}
    if(brick&&r()<.13){g.fillStyle='#8f9496';g.fillRect(x+w*.2,y+h-11,w*.6,13);g.fillStyle='#4c5052';for(let n=0;n<4;n++)g.fillRect(x+w*.24,y+h-9+n*2.7,w*.52,1.1)}
    if(glass){g.fillStyle='rgba(20,24,28,.6)';g.fillRect(i*q-1.5,j*q,3,q);g.fillRect(i*q+q/2-1,j*q,2,q-12);g.fillStyle=rgb(kind==='bronce'?[104,88,68]:kind==='verde'?[84,106,98]:[88,96,104],.7+r()*.3);g.fillRect(i*q,j*q+q-12,q,12)}
    else if(rib){g.fillStyle='rgba(30,34,38,.8)';for(const n of[0,21,42])g.fillRect(i*q+n,y,2,h);g.fillRect(i*q,y-2,q,2.5);g.fillStyle='rgba(0,0,0,.16)';g.fillRect(i*q,y+h,q,3)}
    else{g.fillStyle=kind==='pardo'||kind==='reticula'?'rgba(40,40,42,.9)':'rgba(240,238,230,.78)';if(pr===1&&kind!=='pardo')g.fillRect(x+w/2-1.5,y,3,h);g.fillRect(x,y+h*(kind==='pardo'?.33:.5)-1,w,2.5)}
    if(arch){g.fillStyle=rgb(wall,1.02);g.beginPath();g.moveTo(x-1,y-1);g.lineTo(x+w+1,y-1);g.lineTo(x+w+1,y+13);g.quadraticCurveTo(x+w/2,y-13,x-1,y+13);g.fill()}
    k.fillStyle=glass||rib?'rgb(0,34,120)':'rgb(0,50,40)';k.fillRect(x,y,w,h);
    if(r()<(glass?.4:.34)){const b=.5+r()*.5,cq=r()<.62?[255,196,118]:r()<.6?[255,232,196]:[190,214,255];l.fillStyle=rgb(cq,b);l.fillRect(x+1,y+1,w-2,h-2);l.fillStyle='rgba(0,0,0,.45)';if(r()<.5)l.fillRect(x,y,w,h*r()*.5);if(!glass&&!rib)l.fillRect(x+w/2-1.5,y,3,h)}}}
  return[c,m,e]}
function facade(kinds,st,seed){const[c,g]=cv(1024,1024),[m,k]=cv(512,512),[e,l]=cv(512,512);kinds.forEach((K,i)=>{const F=facade1(K,st,seed+i*17),x=i%2,y=i>>1;g.drawImage(F[0],x*512,y*512);k.drawImage(F[1],x*256,y*256,256,256);l.drawImage(F[2],x*256,y*256,256,256)});return{map:tex(c,{an:8}),rm:tex(m,{lin:1}),em:tex(e)}}
const FK=st=>[[st.tower==='piedra'?'reticula':'vidrio','bandas','bronce','verde'].map((k,i)=>st.tower==='piedra'&&i===2?'piedra':k),[st.mid_,'crema','pardo',st.mid_==='estuco'?'ladrillo':'piedra'],[st.house,st.house==='tablas'?'madera':'tablas','estuco','ladrillo'],['metal','arena','bloque','panel']];
// Plantas: tarjetas pintadas hoja a hoja. El borde transparente guarda el color medio para que no salga un halo negro.
function plant(kind,st,seed){const W=256,H=256,r=R0(seed),[c,g]=cv(W,H),X=W/2;let L=st.leaf[kind===0?0:kind===1?1:2];const snow=st.snow;g.lineCap='round';
  const leaf=(x,y,s,k,col=L)=>{const hue=.85+r()*.3;g.fillStyle=rgb([col[0]*k*hue,col[1]*k,col[2]*k*(.8+r()*.4)]);g.beginPath();g.ellipse(x,y,s,s*.55,r()*3.2,0,7);g.fill()};
  const branch=(x,y,a,l,w,d,f)=>{const x2=x+Math.cos(a)*l,y2=y-Math.sin(a)*l;g.strokeStyle=st.trunk;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+x2)/2+(r()-.5)*l*.2,(y+y2)/2,x2,y2);g.stroke();
    if(snow&&w>1&&d<5){g.strokeStyle='rgba(240,244,248,.9)';g.lineWidth=w*.4;g.beginPath();g.moveTo(x,y-w*.4);g.lineTo(x2,y2-w*.4);g.stroke()}
    if(d<=0||l<5){f&&f(x2,y2);return}const n=d>3?3:2+(r()<.5);for(let i=0;i<n;i++)branch(x2,y2,a+(i-(n-1)/2)*(.55+r()*.2)+(r()-.5)*.35,l*(.68+r()*.16),w*.64,d-1,f)};
  if(kind<2){const tips=[];branch(X,H,Math.PI/2+(r()-.5)*.1,kind?62:52,kind?9:12,st.bare?6:4,(x,y)=>tips.push([x,y]));
    if(!st.bare){const bl=[],cy=kind?96:98,rx=kind?74:104,ry=kind?88:80;for(let i=0;i<46;i++){const a=r()*6.28,d=Math.sqrt(r());bl.push([X+Math.cos(a)*d*rx*.82,cy+Math.sin(a)*d*ry*.8,16+r()*20])}bl.sort((a,b)=>b[1]-a[1]);
      for(const[bx,by,br]of bl)for(let i=0;i<95;i++){const a=r()*6.28,d=Math.sqrt(r())*br,x=bx+Math.cos(a)*d,y=by+Math.sin(a)*d*.8,up=(by-y)/br,k=.52+.42*(1-by/200)+.38*up+(x-X)/900;leaf(x,y,2.2+r()*3,Math.max(.28,k*(.8+r()*.4)))}}}
  else if(kind===2){g.fillStyle=st.trunk;g.fillRect(X-4,H-40,8,40);for(let y=H-18;y>8;y-=5.5){const f=(H-18-y)/(H-26),w=(1-f)*74*(.82+r()*.3)+3;for(let i=0;i<34+w*1.3;i++){const u=(r()*2-1),x=X+u*w,yy=y+Math.abs(u)*w*.26+(r()-.5)*7,k=(.5+.5*f)*(.62+r()*.6)*(1.05-Math.abs(u)*.15);g.strokeStyle=rgb(L,k*1.25);g.lineWidth=1.6+r()*1.4;g.beginPath();g.moveTo(x,yy);g.lineTo(x+u*8+(r()-.5)*4,yy+5+r()*4);g.stroke()}
      if(snow)for(let i=0;i<w*.8;i++){const u=r()*2-1;g.fillStyle=`rgba(${232+r()*20|0},${238+r()*14|0},246,.95)`;g.beginPath();g.ellipse(X+u*w*.94,y+Math.abs(u)*w*.26-2,3+r()*5,1.6+r()*1.8,u*.35,0,7);g.fill()}}}
  else if(kind===3){const G=[86,108,48].map((v,i)=>v*(st.leaf[2][1]/72)*(st.id==='otono'?[1.3,1,.8][i]:1));let px=X,py=H;for(let i=0;i<38;i++){g.fillStyle=rgb([122,102,80],.7+r()*.4);g.fillRect(px-4,py-5,8,5.4);py-=4.6;px+=.22}
    for(let i=0;i<30;i++){const a=i/30*6.28+r()*.2,l=52+r()*30,dx=Math.cos(a)*l,k=.55+r()*.6;for(let t=0;t<1;t+=.03){const x=px+dx*t,y=py-Math.sin(a)*l*.42*t-26*t+72*t*t*(.6+.4*Math.abs(Math.cos(a)));g.strokeStyle=rgb(G,k*(1.1-t*.3));g.lineWidth=1.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx*.06,y+11*(1-t*.5));g.stroke()}}
    if(snow){g.fillStyle='rgba(240,244,248,.8)';for(let i=0;i<60;i++){g.beginPath();g.ellipse(px+(r()-.5)*90,py-14+r()*16,5,2,0,0,7);g.fill()}}}
  else if(kind===4){const G=[88,108,66],arm=(x,y0,y1,w)=>{for(let q=-w;q<w;q+=1.6){const k=.5+.55*Math.sqrt(1-(q/w)**2)+(Math.abs(q%5)<1.6?-.16:.08);g.strokeStyle=rgb(G,k+q/w*.12);g.lineWidth=1.9;g.beginPath();g.moveTo(x+q,y0);g.lineTo(x+q,y1+w*(1-Math.sqrt(1-(q/w)**2)));g.stroke()}};
    arm(X,H,22,15);g.strokeStyle=rgb(G,.8);g.lineWidth=18;for(const[s,a,b]of[[-1,150,80],[1,170,62]]){g.beginPath();g.moveTo(X,a+14);g.quadraticCurveTo(X+s*42,a+16,X+s*42,a-12);g.stroke();arm(X+s*42,a-8,b,10)}
    if(snow){g.fillStyle='#eef2f6';for(const[a,b,w]of[[X,24,14],[X-42,82,10],[X+42,64,10]]){g.beginPath();g.ellipse(a,b,w,6,0,0,7);g.fill()}}}
  else if(kind===5){const G=st.bare?[120,104,84]:st.id==='sur'?[128,122,74]:L.map((v,i)=>v*1.1+st.leaf[0][i]*.3);if(st.bare)for(let i=0;i<9;i++)branch(X+(r()-.5)*40,H,1.57+(r()-.5)*1.5,54,3,3);else for(let i=0;i<1500;i++){const a=r()*3.14,d=Math.sqrt(r()),x=X+Math.cos(a)*d*112,y=H-Math.sin(a)*d*150*(.8+.2*Math.sin(x*.08));leaf(x,y,3+r()*4,.42+.62*(H-y)/160*(.7+r()*.5),G)}
    if(snow){g.fillStyle='rgba(238,243,247,.95)';for(let i=0;i<70;i++){const a=.5+r()*2.1;g.beginPath();g.ellipse(X+Math.cos(a)*90,H-Math.sin(a)*118,9,4,0,0,7);g.fill()}}}
  else{for(let i=0;i<150;i++){const x=16+r()*(W-32),l=70+r()*170,b=(r()-.5)*70;g.strokeStyle=rgb(st.grass,.5+r()*.75);g.lineWidth=1.6+r()*2;g.beginPath();g.moveTo(x,H);g.quadraticCurveTo(x+b*.2,H-l*.6,x+b,H-l);g.stroke()}}
  const d=g.getImageData(0,0,W,H),p=d.data;let a=0,b=0,q=0,n=1;for(let i=0;i<p.length;i+=4)if(p[i+3]>200){a+=p[i];b+=p[i+1];q+=p[i+2];n++}
  const o=new Uint8Array(p.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,j=((H-1-y)*W+x)*4,A=p[i+3];o[j]=A>30?p[i]:a/n;o[j+1]=A>30?p[i+1]:b/n;o[j+2]=A>30?p[i+2]:q/n;o[j+3]=A}
  return tex({data:o,width:W,height:H},{clamp:1})}
// Cielo completo con nubes; también sirve de reflejo en vidrio, agua y asfalto mojado
function sky(st){const W=1024,H=512,[c,g]=cv(W,H),d=g.createImageData(W,H),p=d.data,r=R0(3),s=st.sun,l=Math.hypot(...s),sx=s[0]/l,sy=s[1]/l,sz=s[2]/l,ss=World.ss,sc=new THREE.Color(st.sunC);
  const G=512,N=new Float32Array(G*G);for(let y=0;y<G;y++)for(let x=0;x<G;x++){let v=0,a=.5,f=6;for(let o=0;o<5;o++){const X=x/G*f,Y=y/G*f,i=X|0,j=Y|0,u=ss(0,1,X-i),w=ss(0,1,Y-j),h=(A,B)=>World.hash(A%f,B%f,70+o);v+=a*((h(i,j)*(1-u)+h(i+1,j)*u)*(1-w)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*w);a*=.5;f*=2}N[y*G+x]=v}
  const nz=(x,y)=>{x=((x%G)+G)%G;y=((y%G)+G)%G;const i=x|0,j=y|0,u=x-i,v=y-j,k=(i+1)%G,m=(j+1)%G;return(N[j*G+i]*(1-u)+N[j*G+k]*u)*(1-v)+(N[m*G+i]*(1-u)+N[m*G+k]*u)*v};
  for(let y=0;y<H;y++){const th=(y+.5)/H*Math.PI,dy=Math.cos(th),q=Math.sin(th);for(let x=0;x<W;x++){const ph=(x+.5)/W*2*Math.PI,dx=-Math.cos(ph)*q,dz=Math.sin(ph)*q,k=(y*W+x)*4,e=Math.max(0,dy),a=Math.pow(1-e,5),b=Math.pow(1-e,1.8),mu=Math.max(0,dx*sx+dy*sy+dz*sz);
    for(let i=0;i<3;i++){let v=st.top[i]+(st.mid[i]-st.top[i])*b;v+=(st.hor[i]-v)*a;const sk=[sc.r,sc.g,sc.b][i]*255;v+=(sk-v)*(Math.pow(mu,8)*.28+Math.pow(mu,90)*.5)*(st.night?.35:st.wet?.1:1);p[k+i]=v}
    if(dy>.01){const z=60/(dy+.09),n=nz(dx*z*1.1+90,dz*z*1.1),n2=nz(dx*z*1.1+90+sx*9,dz*z*1.1+sz*9),al=ss(.66-st.cloud*.42,.86-st.cloud*.3,n)*ss(.01,.13,dy)*.95,li=Math.max(.55,Math.min(1.18,1+(n-n2)*2.4-(n-.5)*.7));for(let i=0;i<3;i++){const v=(st.cloudC[i]*.86+st.hor[i]*.14)*li;p[k+i]+=(v-p[k+i])*al}
      if(st.night&&al<.2&&World.hash(x,y,9)>.9978){const v=120+World.hash(y,x,8)*135;p[k]=p[k+1]=v;p[k+2]=Math.min(255,v+20)}}
    else{const f=Math.min(1,-dy*3);for(let i=0;i<3;i++)p[k+i]=st.hor[i]*(1-f*.55)}
    p[k+3]=255}}
  g.putImageData(d,0,0);const t=tex(c,{an:1});t.mapping=THREE.EquirectangularReflectionMapping;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;return t}
function glow(){const[c,g]=cv(128,128),q=g.createRadialGradient(64,64,0,64,64,64);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.12,'rgba(255,255,255,.62)');q.addColorStop(.4,'rgba(255,255,255,.14)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,128,128);return tex(c,{clamp:1})}
// Planta baja comercial: escaparates, toldos y letreros inventados
const SH=['CAFÉ LUNA','PIZZA','FARMACIA','HARDWARE','BOOKS','DELI 24H','TACOS','BANK','LAUNDRY','BAKERY','GROCERY','BARBER','DINER','OPTICAL','MUSIC','PHO','FLOWERS','GYM','TOYS','SUSHI','LIQUOR','PAWN','SHOES','VET','NAILS','DENTAL','PIZZERÍA SOL','COLMADO','PHONE FIX','CYCLES','BURGERS','WINGS','THAI','RAMEN','ICE CREAM','JEWELRY','TAILOR','PRINT SHOP','FURNITURE','ANTIQUES','CLEANERS','BRIDAL','GAMES','TRAVEL','INSURANCE','CARNICERÍA','SALON','GARDEN'];
function shops(st,seed){const N=1024,H_=2048,q=128,r=R0(seed),[c,g]=cv(N,H_),[m,k]=cv(N/2,H_/2),[e,l]=cv(N/2,H_/2);k.scale(.5,.5);l.scale(.5,.5);k.fillStyle='rgb(0,220,0)';k.fillRect(0,0,N,H_);l.fillStyle='#000';l.fillRect(0,0,N,H_);let s=0;const P=['#8e1f1c','#1f4e79','#1e5e3c','#b06a12','#2b2b2e','#6b2f5b','#0f6b6b','#a33d1a','#264d3a','#5a1f2e','#d0a020','#2d6fa8'];
  for(let j=0;j<16;j++){let i=0;while(i<8){const n=Math.min(8-i,r()<.3?1:r()<.7?2:3),x=i*q,w=n*q,y=j*q,col=P[r()*P.length|0],wl=['#7d5a49','#a89a86','#5b5d60','#8c8f90','#c2b8a4','#3f4a52','#9b6b4e','#d6d0c2'][r()*8|0],nm=SH[s++%SH.length];g.fillStyle=wl;g.fillRect(x,y,w,q);speck(g,0,0,0,0,r);
    g.fillStyle='#17191b';g.fillRect(x+6,y+42,w-12,q-50);const a=g.createLinearGradient(x,y+42,x+40,y+q);a.addColorStop(0,'#9fb4bf');a.addColorStop(.35,'#46545c');a.addColorStop(1,'#20282c');g.fillStyle=a;g.fillRect(x+9,y+45,w-18,q-58);
    for(let z=0;z<n*5;z++){g.fillStyle=`hsla(${r()*360},45%,${35+r()*35}%,.55)`;const h=8+r()*26;g.fillRect(x+12+r()*(w-40),y+q-16-h,6+r()*16,h)}
    g.fillStyle='#17191b';for(let z=1;z<n*2;z++)g.fillRect(x+z*q/2-2,y+42,4,q-50);g.fillStyle='#0f1214';g.fillRect(x+w-46,y+48,34,q-52);g.fillStyle='#6f8590';g.fillRect(x+w-42,y+52,26,q-62);
    g.fillStyle=col;g.fillRect(x+4,y+6,w-8,30);g.fillStyle='#f6f1e4';g.font=`700 ${n===1?17:23}px "Hanken Grotesk",Arial,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(nm,x+w/2,y+22,w-18);
    if(r()<.5){for(let z=0;z<w-8;z+=16){g.fillStyle=z/16%2?'#efe9dc':col;g.beginPath();g.moveTo(x+4+z,y+36);g.lineTo(x+4+Math.min(z+16,w-8),y+36);g.lineTo(x+4+Math.min(z+16,w-8),y+54);g.lineTo(x+4+z,y+54);g.fill()}}
    k.fillStyle='rgb(0,40,40)';k.fillRect(x+9,y+56,w-18,q-68);const on=r()<.8;if(on){l.fillStyle=r()<.6?'#ffd59a':'#e8f0ff';l.globalAlpha=.75;l.fillRect(x+9,y+56,w-18,q-68);l.globalAlpha=1;l.fillStyle='#ffe9c4';l.font=g.font;l.textAlign='center';l.textBaseline='middle';l.fillText(nm,x+w/2,y+22,w-18)}
    i+=n}}
  return{map:tex(c,{an:8}),rm:tex(m,{lin:1}),em:tex(e)}}
// Vallas y letreros con marcas inventadas: 2×4
function ads(){const[c,g]=cv(1024,1024),A=[['ROAD DINER','Desayuno todo el día','#8e1f1c','#ffe9b8'],['MOTEL SOL','Habitaciones libres','#12324f','#ffcf5a'],['GAS & GO','Diésel · Café · Duchas','#0f5c3f','#ffffff'],['BIG BURGER','Salida 12','#d6741a','#2a1407'],['TIRE KING','Llantas para camión','#1d1f22','#ffd400'],['BBQ PIT','Humo lento, 14 horas','#4a1a12','#f7d9a8'],['LAKE RESORT','A 20 minutos','#1b6f8a','#ffffff'],['TRUCK STOP','Abierto 24 horas','#f0c419','#1b1b1b']];
  A.forEach(([a,b,f,t],i)=>{const x=i%2*512,y=(i>>1)*256;const q=g.createLinearGradient(x,y,x+512,y+256);q.addColorStop(0,f);q.addColorStop(1,'#'+new THREE.Color(f).multiplyScalar(.6).getHexString());g.fillStyle=q;g.fillRect(x,y,512,256);g.fillStyle=t;g.globalAlpha=.16;g.beginPath();g.arc(x+430,y+190,120,0,7);g.fill();g.globalAlpha=1;g.font='800 74px "Hanken Grotesk",Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(a,x+256,y+106,470);g.font='600 36px "Hanken Grotesk",Arial,sans-serif';g.fillText(b,x+256,y+182,450);g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=6;g.strokeRect(x+9,y+9,494,238)});return tex(c,{an:8})}
// Letrero verde de autopista
function sign(c,g,road,L){g.clearRect(0,0,512,256);g.fillStyle='#0b5a3a';g.beginPath();g.roundRect?g.roundRect(2,2,508,252,22):g.rect(2,2,508,252);g.fill();g.strokeStyle='#f2f4f0';g.lineWidth=7;g.beginPath();g.roundRect?g.roundRect(11,11,490,234,16):g.rect(11,11,490,234);g.stroke();
  g.fillStyle='#f4f6f2';g.textBaseline='middle';let y=L.length?48:128;if(road){g.font='700 '+(L.length?40:58)+'px "Hanken Grotesk",Arial,sans-serif';g.textAlign='left';g.fillText(road,32,y,448)}g.font='600 50px "Hanken Grotesk",Arial,sans-serif';L.forEach(([n,d],i)=>{const Y=118+i*74;g.textAlign='left';g.fillText(n,32,Y,436-g.measureText(d).width);g.textAlign='right';g.fillText(d,480,Y)})}
// Baldosa de 8 m: rojo = grano del asfalto, verde = concreto con juntas cada 2 m
function tile(){const N=512,[c,g]=cv(N,N),d=g.createImageData(N,N),r=R0(9),n1=new Float32Array(N*N);for(let i=0;i<N*N;i++)n1[i]=r();const F=(k,seed)=>{const q=R0(seed),G=Array.from({length:k*k},()=>q()),s=t=>t*t*(3-2*t);return(x,y)=>{const a=x/N*k,b=y/N*k,i=a|0,j=b|0,u=s(a-i),v=s(b-j),A=(m,n)=>G[(n%k)*k+m%k];return(A(i,j)*(1-u)+A(i+1,j)*u)*(1-v)+(A(i,j+1)*(1-u)+A(i+1,j+1)*u)*v}},f1=F(6,3),f2=F(23,4),f3=F(90,5);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,o=i*4,m=f1(x,y)*.4+f2(x,y)*.35+f3(x,y)*.25,j=x%128<2||y%128<2;d.data[o]=255*Math.min(1,.42+.4*m+.3*(n1[i]-.5)+(n1[(y>>1)*N+(x>>1)]>.978?.3:0));d.data[o+1]=255*(j?.45:Math.min(1,.62+.3*m+.12*(n1[i]-.5)));d.data[o+2]=128;d.data[o+3]=255}g.putImageData(d,0,0);const t=tex(c,{an:8});t.encoding=THREE.LinearEncoding;t.needsUpdate=true;return t}
return{FK,tile,shops,ads,sign,cv,tex,ground,waves,roads,facade,plant,sky,glow}})();
