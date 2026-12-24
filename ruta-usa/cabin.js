// Interior de la cabina. Ejes del tractor: x adelante (0 = eje delantero), y arriba desde el suelo, z a la derecha.
const Cabin=(()=>{
const lin=h=>{const c=new THREE.Color(h).convertSRGBToLinear();return[c.r,c.g,c.b]},M4=(x,y,z,rx=0,ry=0,rz=0)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(1,1,1));
const DK=lin(0x4b4e54),DK2=lin(0x34373c),MID=lin(0x73777d),TAN=lin(0x8d7b66),LGT=lin(0xa79d8e),SEAT=lin(0x514c48),SEAT2=lin(0x8a745e),WOOD=lin(0x8a5a34),CHR=lin(0xb9bcc0),BLK=lin(0x08090a),RED=lin(0xc02018),YEL=lin(0xe0a800),RUB=lin(0x232427),CLO=lin(0xb3aa9c),BLUE=lin(0x2d4766);
const EYE=[-2.0,2.64,-.45];
// Caja con aristas biseladas
function rb(x0,x1,y0,y1,z0,z1,b=.012){const X=(x1-x0)/2,Y=(y1-y0)/2,Z=(z1-z0)/2;b=Math.min(b,X*.9,Y*.9,Z*.9);const s=new THREE.Shape(),x=X-b,y=Y-b;s.moveTo(-x,-y);s.lineTo(x,-y);s.lineTo(x,y);s.lineTo(-x,y);s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:2*(Z-b),bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:2,curveSegments:1});g.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2-(Z-b));return g}
// Perfil (x,y) extendido a lo ancho
function prof(P,z0,z1,smooth=true){const s=new THREE.Shape();P.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:z1-z0-.02,bevelEnabled:true,bevelThickness:.01,bevelSize:.008,bevelSegments:2});g.translate(0,0,z0+.01);return g}
function bar(a,b,r,n=8){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),g=new THREE.CylinderGeometry(r,r,d.length(),n);g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),new THREE.Vector3(1,1,1)));return g}
const beam=(a,b,w,h)=>{const g=bar(a,b,.5,4);return g};
// Une piezas con la luz ya calculada: entra por el parabrisas y las ventanas, y se oscurece hacia el piso
const CLS=[SEAT,SEAT2,TAN,BLUE,WOOD,DK,DK2];
function bake(L){const P=[],K=[],I=[],Q=[],Z=[];const n=new THREE.Vector3,p=new THREE.Vector3;for(let[g,c,m,em=0]of L){if(g.index)g=g.toNonIndexed();if(m)g.applyMatrix4(m);const a=g.attributes.position,N=g.attributes.normal;for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i);n.fromBufferAttribute(N,i);P.push(p.x,p.y,p.z);let k;if(em)k=em;else{const f=Math.max(0,n.x*.55+n.y*.75),sd=Math.max(0,Math.abs(n.z)*.5+n.y*.2),h=Math.min(1,Math.max(0,(p.y-1.2)/1)),fr=Math.min(1,Math.max(0,(p.x+3.4)/2.4));k=(.2+.62*f+.3*sd+.12*Math.max(0,-n.x))*(.3+.7*h)*(.45+.55*fr);if(n.y<-.5)k=.34*(.5+.5*fr)}K.push(c[0]*k,c[1]*k,c[2]*k);Q.push(CLS.indexOf(c));Z.push(k)}}
  const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(P,3));q.setAttribute('color',new THREE.Float32BufferAttribute(K,3));q.userData={Q:Int8Array.from(Q),Z:Float32Array.from(Z)};return q}
function make(gpsCanvas){
  const root=new THREE.Group,mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}),L=[],A=(g,c,m,e)=>L.push([g,c,m,e]);
  // --- Tablero ---
  const DP=[[-.4,1.9],[-.42,2.0],[-.62,2.035],[-.86,2.02],[-.97,1.975],[-1.0,1.9],[-.965,1.78],[-.9,1.64],[-.86,1.46],[-.7,1.38],[-.45,1.38]];
  A(prof(DP,-1.09,1.09),DK);A(prof([[-.99,1.93],[-1.01,1.92],[-1.008,1.885],[-.985,1.88]],.42,1.05),WOOD);A(prof([[-.999,1.955],[-1.012,1.952],[-1.012,1.944],[-.995,1.944]],.3,1.07),CHR);
  for(let k=0;k<4;k++)A(rb(-.44,-.43,2.004,2.012,-.9+k*.5,-.55+k*.5,.002),BLK);            // rejillas del parabrisas
  for(let k=0;k<26;k++)A(rb(-.5,-.455,2.018,2.024,-.95+k*.075,-.9+k*.075,.002),BLK);
  // guantera y costura
  A(rb(-1.0,-.93,1.62,1.84,.5,1.02,.02),DK2);A(rb(-1.012,-.995,1.79,1.81,.7,.82,.005),CHR);
  // capilla de instrumentos y su marco
  A(prof([[-.72,2.03],[-.76,2.12],[-.86,2.155],[-1.02,2.15],[-1.045,2.135],[-1.03,2.115],[-.99,2.1],[-.965,1.9],[-.8,1.9]],-.69,-.225),DK2);
  A(rb(-1.02,-.955,1.86,1.9,-.69,-.225,.01),DK2);A(rb(-1.02,-.955,1.86,2.13,-.705,-.68,.01),DK2);A(rb(-1.02,-.955,1.86,2.13,-.235,-.21,.01),DK2);
  // rejillas de aire
  const vent=(x,y,z,w,h,ry)=>{const m=M4(x,y,z,0,ry,0),q=(g,c)=>A(g,c,m.clone());q(rb(-.012,.02,-h/2-.008,h/2+.008,-w/2-.008,w/2+.008,.006),CHR);q(rb(-.02,.01,-h/2,h/2,-w/2,w/2,.003),BLK);for(let k=0;k<5;k++)q(rb(-.03,-.008,-h/2+(k+.5)*h/5-.003,-h/2+(k+.5)*h/5+.003,-w/2,w/2,.001),MID);q(rb(-.036,-.02,-.01,.01,-.008,.008,.003),CHR)};
  vent(-1.0,1.94,-.9,.17,.075,.12);vent(-1.0,1.87,.62,.2,.0001+.07,0);vent(-1.0,1.87,.93,.2,.07,-.1);
  // --- Panel central girado hacia el conductor ---
  const PC=M4(-1.07,1.88,.0,0,-.42,.16),pc=(g,c,m,e)=>A(g,c,(m?PC.clone().multiply(m):PC.clone()),e);
  pc(rb(-.03,.12,-.36,.165,-.2,.2,.02),DK2);pc(rb(-.045,-.025,-.052,.15,-.175,.175,.008),BLK);                          // marco de la pantalla
  pc(rb(-.038,-.028,-.066,-.062,-.18,.18,.001),CHR);
  // teclas basculantes con luz piloto
  for(let r=0;r<2;r++)for(let k=0;k<8;k++){const z=-.158+k*.045,y=-.1-r*.052;pc(rb(-.042,-.026,y-.021,y+.021,z-.019,z+.019,.004),MID);pc(rb(-.048,-.038,y+.001,y+.018,z-.015,z+.015,.003),lin(0x5a5d62));pc(rb(-.0445,-.04,y-.014,y-.009,z-.005,z+.005,.001),(r*8+k)%5===1?lin(0x37d06a):lin(0xdfe6ee),null,(r*8+k)%5===1?.9:.35)}
  // perillas del clima
  for(let k=0;k<3;k++){const c=new THREE.CylinderGeometry(.024,.027,.03,20);c.rotateZ(Math.PI/2);pc(c,CHR,M4(-.045,-.21,-.12+k*.12));const d=new THREE.CylinderGeometry(.02,.02,.034,20);d.rotateZ(Math.PI/2);pc(d,DK2,M4(-.045,-.21,-.12+k*.12));pc(rb(-.064,-.06,-.202,-.192,-.1215+k*.12,-.1185+k*.12,.001),lin(0xffffff),null,.8)}
  // frenos de aire: rombo amarillo (tractor) y octágono rojo (remolque)
  for(const[z,c,n]of[[-.1,YEL,4],[.02,RED,8]]){const k=new THREE.CylinderGeometry(.034,.034,.022,n);k.rotateZ(Math.PI/2);if(n===8)k.rotateX(Math.PI/8);pc(k,c,M4(-.075,-.295,z));const s=new THREE.CylinderGeometry(.011,.013,.05,12);s.rotateZ(Math.PI/2);pc(s,CHR,M4(-.05,-.295,z));pc(rb(-.034,-.026,-.34,-.252,z-.046,z+.046,.006),DK)}
  pc(rb(-.042,-.026,-.33,-.262,.085,.17,.006),BLK);pc(rb(-.045,-.04,-.3,-.292,.095,.16,.001),lin(0x9fd2ff),null,.5);
  // consola baja con portavasos
  A(rb(-1.25,-.85,1.28,1.46,-.12,.3,.03),DK2);for(const z of[0,.17]){const c=new THREE.CylinderGeometry(.045,.04,.07,18,1,true);A(c,BLK,M4(-1.12,1.45,z));const t=new THREE.TorusGeometry(.045,.005,6,20);t.rotateX(Math.PI/2);A(t,CHR,M4(-1.12,1.467,z))}{const c=new THREE.CylinderGeometry(.036,.028,.12,16);A(c,lin(0xe8e2d5),M4(-1.12,1.5,.17));const d=new THREE.CylinderGeometry(.038,.038,.012,16);A(d,lin(0x3a2214),M4(-1.12,1.562,.17))}
  // --- Piso, pedales, túnel ---
  A(rb(-3.6,-.5,1.2,1.24,-1.1,1.1),RUB);for(let k=0;k<12;k++)A(rb(-1.7,-.8,1.24,1.246,-.85+k*.065,-.82+k*.065,.002),DK2);
  for(const[z,w,h]of[[-.28,.055,.16],[-.45,.08,.09]]){A(rb(-.012,.012,-h/2,h/2,-w/2,w/2,.006),RUB,M4(-.86,1.38,z,0,0,-.5));A(bar([-.84,1.4,z],[-.72,1.55,z],.01),CHR)}
  // --- Puertas ---
  for(const s of[1,-1]){const Z=(a,b)=>s>0?[a,b]:[-b,-a],bx=(x0,x1,y0,y1,a,b,c,r)=>A(rb(x0,x1,y0,y1,...Z(a,b),r),c);
    bx(-1.93,-.5,1.22,2.04,1.1,1.16,DK,.012);bx(-1.88,-.98,1.9,2.02,1.075,1.105,DK2,.015);bx(-1.82,-1.02,1.62,1.86,1.08,1.11,TAN,.02);bx(-1.8,-1.12,1.55,1.62,1.0,1.1,DK2,.02);bx(-1.78,-1.35,1.612,1.632,1.02,1.09,TAN,.008);
    bx(-1.8,-1.05,1.26,1.42,1.03,1.1,DK2,.015);bx(-1.32,-1.18,1.7,1.735,1.055,1.08,CHR,.01);for(let k=0;k<4;k++)bx(-1.3+k*.045,-1.268+k*.045,1.625,1.637,1.035,1.075,k<2?MID:lin(0x6a6d72),.003);
    for(let i=0;i<7;i++)for(let j=0;j<7;j++)if(Math.hypot(i-3,j-3)<3.4)bx(-1.75+i*.022,-1.742+i*.022,1.29+j*.017,1.297+j*.017,1.024,1.032,BLK,.001);
    // marco de ventana, montante A y B, asidero
    A(bar([-.52,2.02,s*1.1],[-1.2,2.96,s*1.09],.022),RUB);A(bar([-.52,2.03,s*1.1],[-1.92,2.03,s*1.1],.016),RUB);A(bar([-1.92,2.03,s*1.1],[-1.92,2.98,s*1.09],.02),RUB);A(bar([-1.28,2.96,s*1.09],[-1.92,2.98,s*1.09],.018),RUB);
    {const g=rb(-.05,.05,-.02,1.12,-.045,.045,.02);A(g,LGT,M4(-.44,1.98,s*1.07,0,0,.66))}{const g=rb(-.02,.025,.0,.62,-.02,.02,.01);A(g,DK2,M4(-.66,2.13,s*1.045,0,0,.66))}
    bx(-2.12,-1.9,1.24,3.02,1.02,1.14,LGT,.03);bx(-3.6,-2.1,1.24,2.35,1.06,1.15,TAN,.01);bx(-3.6,-2.1,2.35,3.4,1.06,1.15,CLO,.01);
    // cinturón
    bx(-2.03,-1.99,1.5,2.9,1.0,1.015,BLK,.004);
    // cortina recogida
    for(let k=0;k<5;k++){const c=new THREE.CylinderGeometry(.03,.034,.95,8);A(c,BLUE,M4(-2.18-k*.045,2.5,s*(1.0+(k%2)*.02)))}}
  // --- Techo ---
  A(rb(-3.6,-1.18,3.03,3.07,-1.12,1.12),CLO);A(rb(-1.28,-1.1,2.93,3.05,-1.12,1.12,.03),LGT);
  A(rb(-1.72,-1.26,2.94,3.04,-1.02,1.02,.03),LGT);for(const[a,b]of[[-.98,-.52],[-.46,.0],[.06,.5],[.56,.98]])A(rb(-1.735,-1.7,2.955,3.02,a,b,.01),MID);
  for(const z of[-.45,.5]){A(rb(-1.27,-1.24,2.8,2.945,z-.27,z+.27,.012),lin(0x7d7466));A(bar([-1.255,2.94,z-.28],[-1.255,2.94,z+.28],.008),CHR)}
  // radio CB con micrófono y luz de lectura
  A(rb(-1.76,-1.5,2.885,2.945,-.2,.02,.008),BLK);A(rb(-1.768,-1.758,2.9,2.93,-.17,-.09,.002),lin(0xff7a2a),null,.8);for(const z of[-.06,-.02]){const c=new THREE.CylinderGeometry(.01,.012,.02,12);c.rotateZ(Math.PI/2);A(c,CHR,M4(-1.77,2.915,z))}
  A(rb(-1.8,-1.75,2.77,2.84,.045,.095,.012),BLK);{const c=new THREE.CatmullRomCurve3([[-1.76,2.9,.0],[-1.8,2.83,.02],[-1.79,2.72,.05],[-1.78,2.7,.075],[-1.775,2.77,.07]].map(p=>new THREE.Vector3(...p)));A(new THREE.TubeGeometry(c,24,.005,5),BLK)}
  for(const z of[-.45,.45])A(rb(-1.62,-1.5,2.93,2.945,z-.05,z+.05,.004),lin(0xfff0d0),null,.9);
  // --- Asientos ---
  for(const z of[-.45,.52]){const a=z<0?-2.12:-2.15,S=(x0,x1,y0,y1,z0,z1,c,r,m)=>A(rb(x0,x1,y0,y1,z0,z1,r),c,m);
    S(a-.02,a+.5,1.26,1.5,z-.2,z+.2,DK2,.02);S(a-.02,a+.52,1.52,1.68,z-.25,z+.25,SEAT,.05);S(a+.05,a+.47,1.665,1.695,z-.16,z+.16,SEAT2,.02);S(a+.42,a+.56,1.5,1.66,z-.24,z+.24,SEAT,.06);
    const m=M4(a,1.62,z,0,0,.16);S(-.13,.03,0,.78,-.25,.25,SEAT,.05,m.clone());S(-.03,.05,.08,.7,-.15,.15,SEAT2,.03,m.clone());for(const q of[1,-1])S(-.06,.09,.1,.68,q*.2-.045,q*.2+.045,SEAT,.04,m.clone());S(-.12,.01,.8,1.02,-.13,.13,SEAT,.05,m.clone());for(const q of[1,-1]){A(bar([-.05,.76,q*.05],[-.05,.84,q*.05],.007),CHR,m.clone());S(-.02,.36,.27,.33,q*.3-.035,q*.3+.035,DK2,.02,m.clone())}}
  // --- Litera ---
  A(rb(-3.55,-2.75,1.24,1.75,-1.06,1.06,.02),TAN);A(rb(-3.55,-2.72,1.75,1.95,-1.05,1.05,.06),BLUE);A(rb(-3.5,-3.0,1.93,2.04,-1.0,-.5,.05),lin(0xd9d5cc));A(rb(-3.62,-3.56,1.24,3.05,-1.12,1.12),CLO);A(rb(-3.55,-2.95,2.6,3.0,-1.05,1.05,.02),TAN);for(const z of[-.52,0,.52])A(rb(-2.955,-2.94,2.64,2.96,z-.24,z+.24,.01),LGT);
  // --- Columna y palancas ---
  A(bar([-.9,1.62,-.45],[-1.27,1.955,-.45],.045,14),DK2);A(bar([-1.17,1.89,-.45],[-1.2,1.94,-.68],.008),BLK);A(bar([-1.17,1.89,-.45],[-1.2,1.95,-.22],.008),BLK);for(const z of[-.68,-.22])A(rb(-.02,.02,-.01,.01,-.03,.03,.006),MID,M4(-1.2,1.945,z));
  // --- Limpiaparabrisas y espejos por fuera ---
  for(const z of[-.55,.35]){A(bar([-.34,2.0,z-.2],[-.4,2.07,z+.36],.005),BLK);A(bar([-.36,2.045,z-.1],[-.41,2.1,z+.42],.007),BLK)}
  for(const s of[1,-1]){A(rb(-.62,-.44,2.04,2.76,s*1.46-.16,s*1.46+.16,.04),DK2);A(bar([-.55,2.7,s*1.1],[-.55,2.7,s*1.4],.016),BLK);A(bar([-.55,2.1,s*1.1],[-.55,2.1,s*1.4],.016),BLK)}
  const m=new THREE.Mesh(bake(L),mat);m.renderOrder=10;root.add(m);
  // --- Volante ---
  const wh=new THREE.Group,ws=new THREE.Group,W=[],w=(g,c,m,e)=>W.push([g,c,m,e]);wh.position.set(-1.29,1.985,-.45);wh.rotation.z=.86;wh.add(ws); // eje del volante hacia el conductor
  {const t=new THREE.TorusGeometry(.235,.0165,12,56);t.rotateX(Math.PI/2);w(t,lin(0x46484d));for(const a of[.55,2.6,3.75,5.7]){const q=new THREE.TorusGeometry(.235,.0178,10,12,.5);q.rotateX(Math.PI/2);q.rotateY(a);w(q,lin(0x6b5744))}
   const hub=new THREE.CylinderGeometry(.075,.088,.045,24);w(hub,DK2);const cap=new THREE.SphereGeometry(.076,20,8,0,6.3,0,1.2);cap.scale(1,.35,1);w(cap,MID,M4(0,.012,0));const em=new THREE.TorusGeometry(.024,.004,8,20);em.rotateX(Math.PI/2);w(em,CHR,M4(0,.043,0));
   for(const a of[Math.PI/2,-Math.PI/2,Math.PI]){const g=rb(.06,.228,-.012,.008,-.022,.022,.006);g.rotateY(a);w(g,DK2);if(a!==Math.PI)for(let k=0;k<4;k++){const b=rb(.092+(k>>1)*.034,.12+(k>>1)*.034,.006,.013,-.017+(k&1)*.018,-.002+(k&1)*.018,.002);b.rotateY(a);w(b,k===1?lin(0x9fb6c9):lin(0x6e7278))}}}
  const wm=new THREE.Mesh(bake(W.map(([g,c,m,e])=>{if(g.index)g=g.toNonIndexed();if(m)g.applyMatrix4(m);g.translate(-1.29,1.955+.35,-.45);return[g,c,null,e]})),mat);wm.geometry.translate(1.29,-1.955-.35,.45);wm.renderOrder=10;ws.add(wm);root.add(wh);
  // --- Pantallas ---
  const scr=(cv)=>{const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.anisotropy=4;return t};
  const cc=document.createElement('canvas');cc.width=640;cc.height=232;const cg=cc.getContext('2d'),ct=scr(cc),gt=scr(gpsCanvas);
  const sm=t=>new THREE.MeshBasicMaterial({map:t,fog:false,toneMapped:false});
  const clu=new THREE.Mesh(new THREE.PlaneGeometry(.435,.158),sm(ct));clu.position.set(-1.0,1.99,-.455);clu.rotation.set(0,-Math.PI/2,0);clu.rotateX(-.22);clu.renderOrder=10;root.add(clu);
  const gps=new THREE.Mesh(new THREE.PlaneGeometry(.335,.2094*.92),sm(gt));gps.matrixAutoUpdate=false;gps.matrix.copy(PC).multiply(M4(-.0475,.049,0,0,-Math.PI/2,0));gps.renderOrder=10;root.add(gps);
  // --- Espejos con reflejo real ---
  const mt=[0,1].map(()=>new THREE.WebGLRenderTarget(160,320)),mir=[-1,1].map((s,i)=>{mt[i].texture.encoding=THREE.sRGBEncoding;const g=new THREE.PlaneGeometry(.27,.64),u=g.attributes.uv;for(let k=0;k<u.count;k++)u.setX(k,1-u.getX(k));const q=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:mt[i].texture,fog:false,toneMapped:false}));q.position.set(-.632,2.4,s*1.46);q.rotation.y=-Math.PI/2+s*.24;q.renderOrder=10;root.add(q);return q});
  const mc=new THREE.PerspectiveCamera(34,.5,.5,420);let mi=0;
  const v=new THREE.Vector3,d=new THREE.Vector3;
  function mirrors(R,scene,o,n,S){mi^=1;const s=mi?1:-1;mc.position.set(-.75,2.45,s*1.5);n.localToWorld(mc.position);v.set(-30,.1,s*4.6);n.localToWorld(v);mc.up.set(0,1,0).applyQuaternion(o.quaternion);mc.lookAt(v);root.visible=false;const au=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;R.setRenderTarget(mt[mi]);R.render(scene,mc);R.setRenderTarget(null);R.shadowMap.autoUpdate=au;root.visible=true}
  // Cuadro digital
  const arc=(g,x,y,r,f,c,w)=>{g.lineWidth=w;g.strokeStyle='#26313c';g.beginPath();g.arc(x,y,r,2.35,7.07);g.stroke();g.strokeStyle=c;g.beginPath();g.arc(x,y,r,2.35,2.35+4.72*Math.max(.001,Math.min(1,f)));g.stroke()};
  function cluster(q){const g=cg,F='"Hanken Grotesk",Arial,sans-serif';g.fillStyle='#070b10';g.fillRect(0,0,640,232);g.textAlign='center';g.textBaseline='middle';
    arc(g,112,116,86,q.kmh/140,q.lim&&q.kmh>q.lim+4?'#ff4a3a':'#3fb4ff',13);for(let k=0;k<=7;k++){const a=2.35+4.72*k/7;g.fillStyle='#8da0b2';g.font='600 17px '+F;g.fillText(k*20,112+Math.cos(a)*63,116+Math.sin(a)*63)}g.fillStyle='#fff';g.font='700 46px '+F;g.fillText(Math.round(q.kmh),112,116);g.font='500 14px '+F;g.fillStyle='#8da0b2';g.fillText('km/h',112,148);
    arc(g,528,116,86,q.rpm/2300,q.rpm>1900?'#ff4a3a':'#7be08a',13);for(let k=0;k<=4;k++){const a=2.35+4.72*k*500/2300;g.fillStyle='#8da0b2';g.font='600 17px '+F;g.fillText(k*5,528+Math.cos(a)*63,116+Math.sin(a)*63)}g.fillStyle='#fff';g.font='700 40px '+F;g.fillText(q.gear,528,112);g.font='500 13px '+F;g.fillStyle='#8da0b2';g.fillText('rpm ×100',528,146);
    const bl=q.blink;for(const[s,x]of[[-1,236],[1,404]]){g.fillStyle=(q.sig===s||q.sig===2)&&bl?'#34e06a':'#1a242d';g.beginPath();g.moveTo(x+s*20,28);g.lineTo(x,12);g.lineTo(x,22);g.lineTo(x-s*18,22);g.lineTo(x-s*18,34);g.lineTo(x,34);g.lineTo(x,44);g.fill()}
    if(q.lim){g.fillStyle='#f6f6f2';g.fillRect(302,8,36,42);g.fillStyle='#111';g.font='600 8px '+F;g.fillText('LÍMITE',320,17);g.font='800 19px '+F;g.fillText(q.lim,320,35)}
    g.textAlign='left';const row=(y,a,f,c,t)=>{g.font='600 18px '+F;g.fillStyle='#8da0b2';g.fillText(a,214,y);g.fillStyle='#1d2731';g.fillRect(280,y-7,76,14);g.fillStyle=c;g.fillRect(280,y-7,76*Math.max(0,Math.min(1,f)),14);g.fillStyle='#e8eef4';g.fillText(t,364,y)};
    row(78,'Diésel',q.fuel,q.fuel<.15?'#ff4a3a':'#ffb02e',Math.round(q.fuel*100)+'%');row(102,'Aire',q.air,'#3fb4ff',Math.round(q.air*8.6)+' bar');row(126,'Estado',1-q.dmg,q.dmg>.5?'#ff4a3a':q.dmg>.2?'#ffb02e':'#7be08a',Math.round(100-q.dmg*100)+'%');
    g.font='600 18px '+F;g.fillStyle='#8da0b2';g.fillText('Carga',214,152);g.fillStyle='#e8eef4';g.fillText(q.load,280,152);
    g.font='700 17px '+F;let x=214;for(const[t,on,c]of[['P',q.park,'#ff4a3a'],['ABS',q.abs,'#ffb02e'],['LUCES',q.lights,'#5fa8ff'],['MOTOR',q.dmg>.6,'#ff4a3a']]){g.fillStyle=on?c:'#25303a';g.fillText(t,x,190);x+=g.measureText(t).width+14}
    ct.needsUpdate=true}
  // Tapicería, luces de ambiente y adornos
  const TH=[[0x514c48,0x8a745e,0x8d7b66,0x2d4766,0x8a5a34,0x4b4e54,0x34373c],[0x232427,0x8e1c18,0x3a3b3f,0x7a1713,0x1d1e20,0x3a3c41,0x26282c],[0xb9ab95,0xd8cdb8,0xc9bca6,0x6d5a45,0x9c6b3c,0x7b6d5d,0x4a4138],[0x1f2f4a,0x4f78b0,0x3a4d6a,0x1c3156,0x8c9299,0x39424e,0x272d36],[0x3b2a1e,0xa8622c,0x7c4a26,0x3f5b3a,0xb07a3a,0x4a3d33,0x2f2722]].map(a=>a.map(lin));
  const LEDC=[0,0x2f8bff,0xff2a2a,0x34e06a,0xff8a1f,0xc04dff],led=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0,fog:false,toneMapped:false}));{const P=[];for(const g of[rb(-1.022,-1.014,1.842,1.85,.24,1.06,.002),rb(-1.022,-1.014,1.79,1.798,-1.06,-.72,.002),rb(-1.9,-1.0,1.872,1.878,1.076,1.082,.001),rb(-1.9,-1.0,1.872,1.878,-1.082,-1.076,.001)]){const q=g.index?g.toNonIndexed():g;P.push(...q.attributes.position.array)}led.geometry.setAttribute('position',new THREE.Float32BufferAttribute(P,3));led.renderOrder=10;led.visible=false;root.add(led)}
  const AD=[null,()=>{const o=[];for(const[y,z,r]of[[-.17,.022,.3],[-.215,-.025,-.4]]){o.push([rb(-.02,.02,-.02,.02,-.02,.02,.004),lin(0xf2f2ee),M4(0,y,z,0,r,.2)],[bar([0,0,0],[0,y+.02,z],.0015,4),BLK]);for(const[a,b]of[[-.009,-.009],[.009,.009],[0,0]])o.push([rb(-.0225,-.02,-.004,.004,-.004,.004,.001),BLK,M4(0,y,z,0,r,.2).multiply(M4(0,a,b))])}return o},()=>{const s=new THREE.Shape();s.moveTo(-.07,0);s.lineTo(.07,0);s.lineTo(0,-.2);s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:.004,bevelEnabled:false});g.rotateY(Math.PI/2);return[[g,lin(0xb01712),M4(0,-.03,0)],[rb(-.004,.006,-.06,-.045,-.055,.055,.001),lin(0xf0c020)],[bar([0,0,0],[0,-.03,0],.002,4),BLK]]},()=>{const o=[[new THREE.CylinderGeometry(.03,.022,.045,14),lin(0xc05a28),M4(0,.022,0)]];for(let k=0;k<9;k++){const g=new THREE.SphereGeometry(.012,7,5);g.scale(1,2.6,.5);g.translate(0,.03,0);g.rotateZ(.55);g.rotateY(k*.7);o.push([g,lin(0x3f8a35),M4(0,.045,0)])}return o}],adG=new THREE.Group;let adM_=null;root.add(adG);
  const theme=q=>{const p=TH[q.th]||TH[0];for(const o of[m,wm]){const c=o.geometry.attributes.color,{Q,Z}=o.geometry.userData;for(let i=0;i<Q.length;i++)if(Q[i]>=0){const e=p[Q[i]],k=Z[i];c.array[i*3]=e[0]*k;c.array[i*3+1]=e[1]*k;c.array[i*3+2]=e[2]*k}c.needsUpdate=true}led.visible=!!q.led;led.material.color.set(LEDC[q.led]||0);if(adM_){adG.remove(adM_);adM_.geometry.dispose();adM_=null}if(AD[q.ad]){adM_=new THREE.Mesh(bake(AD[q.ad]().map(e=>[e[0].index?e[0].toNonIndexed():e[0],e[1],e[2],.8])),mat);adM_.renderOrder=10;adG.position.set(...(q.ad===3?[-.78,2.04,.42]:[-1.24,2.84,-.1]));adG.add(adM_)}};
  root.visible=false;
  return{theme,sway:(a,b)=>{if(adM_&&adG.position.y>2.5){adG.rotation.x+=(a-adG.rotation.x)*.12;adG.rotation.z+=(b-adG.rotation.z)*.12}else adG.rotation.set(0,0,0)},root,mat,wheel:ws,cluster,gps:()=>{gt.needsUpdate=true},mirrors,mir,mt,set light(k){mat.color.setScalar(k)}}}
return{make,EYE}})();
