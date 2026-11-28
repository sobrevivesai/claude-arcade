// Gambeta Pro — estadio, jugadores, pelota y cámara de transmisión de TV
import * as THREE from 'three';
import { HL, HW, GOAL_HW, GOAL_H, ANIM } from './sim.js';
import { clamp, lerp, angDiff } from './util.js';

const BOXG = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, ...o })); return mats.get(k); };
function box(w, h, d, c, x, y, z, parent) { const m = new THREE.Mesh(BOXG, typeof c === 'object' ? c : mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m; }

export function createRenderer(canvas, opts) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, opts.low ? 1 : 1.5));
  renderer.shadowMap.enabled = !opts.low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 900);
  const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x3a5a2a, 1.3); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(-40, 90, 60); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 50, bottom: -50, near: 10, far: 250 }); sun.shadow.bias = -0.0005;
  scene.add(sun);
  let night = false;
  function setNight(n) {
    night = n;
    scene.background = new THREE.Color(n ? 0x0b1020 : 0x8fb8e0); scene.fog = new THREE.Fog(scene.background, 160, 420);
    hemi.intensity = n ? 0.8 : 1.3; sun.intensity = n ? 1.3 : 1.9; sun.color.set(n ? 0xdfe8ff : 0xfff4e0);
    sun.position.set(n ? 0 : -40, n ? 120 : 90, n ? 10 : 60);
    for (const l of lightHeads) l.material = mat(n ? 0xffffee : 0xcfd6dd, n ? { emissive: 0xffffcc } : {});
  }
  const lightHeads = [];
  // ---------- cancha ----------
  const tex = (() => {
    const c = document.createElement('canvas'), S = 16; c.width = 125 * S; c.height = 84 * S; const x = c.getContext('2d');
    const ox = 10 * S, oy = 8 * S, Lp = 105 * S, Wp = 68 * S;
    x.fillStyle = '#2f7a2f'; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 18; i++) { x.fillStyle = i % 2 ? '#3a8a35' : '#327f30'; x.fillRect(ox - 10 * S + i * 125 / 18 * S, 0, 125 / 18 * S + 1, c.height); }
    // ruido de pasto
    for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; x.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3); }
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 0.13 * S;
    const R = (a, b, w, h) => x.strokeRect(ox + (a + 52.5) * S, oy + (b + 34) * S, w * S, h * S);
    R(-52.5, -34, 105, 68);
    x.beginPath(); x.moveTo(ox + 52.5 * S, oy); x.lineTo(ox + 52.5 * S, oy + Wp); x.stroke();
    x.beginPath(); x.arc(ox + 52.5 * S, oy + 34 * S, 9.15 * S, 0, Math.PI * 2); x.stroke();
    for (const s of [-1, 1]) {
      const gx = s * 52.5;
      R(s < 0 ? -52.5 : 52.5 - 16.5, -20.16, 16.5, 40.32); R(s < 0 ? -52.5 : 52.5 - 5.5, -9.16, 5.5, 18.32);
      const px = ox + (gx - s * 11 + 52.5) * S; x.fillStyle = '#fff'; x.beginPath(); x.arc(px, oy + 34 * S, 0.25 * S, 0, 7); x.fill();
      x.beginPath(); x.arc(px, oy + 34 * S, 9.15 * S, s < 0 ? -0.93 : Math.PI - 0.93, s < 0 ? 0.93 : Math.PI + 0.93); x.stroke();
      for (const cz of [-34, 34]) { x.beginPath(); x.arc(ox + (gx + 52.5) * S, oy + (cz + 34) * S, 1 * S, 0, 7); x.stroke(); }
    }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ox + 52.5 * S, oy + 34 * S, 0.25 * S, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(125, 84), new THREE.MeshLambertMaterial({ map: tex }));
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
  const around = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), mat(0x2a5a28)); around.rotation.x = -Math.PI / 2; around.position.y = -0.02; scene.add(around);
  // arcos
  const goals = new THREE.Group(); scene.add(goals);
  const white = mat(0xf4f4f4);
  const netMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.x = s * HL; goals.add(g);
    for (const z of [-GOAL_HW, GOAL_HW]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, GOAL_H, 8), white); p.position.set(0, GOAL_H / 2, z); p.castShadow = true; g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, GOAL_HW * 2, 8), white); bar.rotation.x = Math.PI / 2; bar.position.y = GOAL_H; bar.castShadow = true; g.add(bar);
    const pts = [], D = 2.2 * s;
    for (let z = -GOAL_HW; z <= GOAL_HW + 0.01; z += 0.35) { pts.push(0, GOAL_H, z, D, GOAL_H * 0.75, z, D, GOAL_H * 0.75, z, D, 0, z); }
    for (let y = 0; y <= GOAL_H; y += 0.3) { const dd = y > GOAL_H * 0.75 ? D * (GOAL_H - y) / (GOAL_H * 0.25) : D; pts.push(dd, y, -GOAL_HW, dd, y, GOAL_HW); pts.push(0, y, -GOAL_HW, dd, y, -GOAL_HW, 0, y, GOAL_HW, dd, y, GOAL_HW); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(ng, netMat));
    // banderines
    for (const z of [-HW, HW]) { const f = new THREE.Group(); f.position.set(0, 0, z); g.add(f); box(0.04, 1.5, 0.04, 0xffe14a, 0, 0.75, 0, f); box(0.02, 0.35, 0.45, s > 0 ? 0xff4a3a : 0xffe14a, 0, 1.3, 0.22, f); }
  }
  // carteles de publicidad (marcas inventadas)
  const adTex = (() => {
    const ads = [['MATE COLA', '#c8202b', '#fff'], ['YERBA SOL', '#1d8a45', '#ffe14a'], ['GAMBETA PRO', '#111', '#f2c21b'], ['ALFAJORES TITO', '#5a2a12', '#fff'], ['RADIO GOL 99.9', '#1f4fb5', '#fff'], ['COLECTIVOS RAYO', '#f2c21b', '#111'], ['CLAUDE ARCADE', '#d97757', '#fff'], ['PIZZERÍA EL 10', '#111', '#ff6a3a']];
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64; const x = c.getContext('2d');
    ads.forEach(([t, bg, fg], i) => { const w = 256; x.fillStyle = bg; x.fillRect(i * w, 0, w, 64); x.fillStyle = fg; x.font = '800 30px Arial Narrow, Arial'; x.textAlign = 'center'; x.fillText(t, i * w + w / 2, 43); });
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const adMat = new THREE.MeshBasicMaterial({ map: adTex });
  const addBoard = (x, z, len, rotY) => { const tx = adTex.clone(); tx.needsUpdate = true; tx.repeat.set(len / 96, 1); tx.offset.x = Math.random(); const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.9, 0.12), [mat(0x222222), mat(0x222222), mat(0x222222), mat(0x222222), new THREE.MeshBasicMaterial({ map: tx }), new THREE.MeshBasicMaterial({ map: tx })]); m.position.set(x, 0.45, z); m.rotation.y = rotY; scene.add(m); };
  addBoard(0, -HW - 4, 120, 0); addBoard(0, HW + 4.5, 120, 0); addBoard(-HL - 5, 0, 76, Math.PI / 2); addBoard(HL + 5, 0, 76, Math.PI / 2);
  void adMat;
  // tribunas con gente
  const crowd = []; const crowdG = new THREE.BoxGeometry(0.5, 0.75, 0.4);
  const fans = new THREE.InstancedMesh(crowdG, new THREE.MeshLambertMaterial(), 9000); fans.count = 0; scene.add(fans);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  function stand(cx, cz, len, rows, rot, depthDir) {
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = rot; scene.add(g);
    for (let r = 0; r < rows; r++) box(len, 0.9, 1.1, r % 2 ? 0x585d66 : 0x4b5058, 0, 0.45 + r * 0.9 + 1, (r * 1.1 + 0.5) * depthDir, g);
    box(len, rows * 0.9 + 2, 0.6, 0x3a3e45, 0, (rows * 0.9 + 2) / 2, (rows * 1.1 + 0.6) * depthDir, g); // pared de atrás
    const roof = box(len + 2, 0.4, rows * 1.1 + 3, 0x6c737c, 0, rows * 0.9 + 6.5, (rows * 1.1 / 2) * depthDir, g); roof.castShadow = false;
    g.updateMatrixWorld();
    for (let r = 0; r < rows; r++) for (let i = 0; i < len / 0.62; i++) {
      if (Math.random() < 0.12 || fans.count >= 9000) continue;
      const lx = -len / 2 + 0.3 + i * 0.62 + (Math.random() - 0.5) * 0.15, ly = 0.9 + r * 0.9 + 1.35, lz = (r * 1.1 + 0.55) * depthDir;
      const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(g.matrixWorld);
      const k = fans.count++;
      crowd.push({ k, x: v.x, y: v.y, z: v.z, ph: Math.random() * 6.28, side: cx < 0 ? 0 : cx > 0 ? 1 : (Math.random() < 0.5 ? 0 : 1) });
      dummy.position.copy(v); dummy.rotation.y = rot; dummy.updateMatrix(); fans.setMatrixAt(k, dummy.matrix);
    }
  }
  stand(0, -HW - 8, 112, 14, 0, -1); stand(0, HW + 9, 112, 10, 0, 1); stand(-HL - 9, 0, 70, 12, Math.PI / 2, 1); stand(HL + 9, 0, 70, 12, -Math.PI / 2, 1);
  function paintCrowd(teams) {
    for (const f of crowd) {
      const T = teams[f.side], r = Math.random();
      col.set(r < 0.45 ? T.c : r < 0.6 ? T.t : r < 0.8 ? '#e8e0d0' : r < 0.9 ? '#3a3a3a' : '#c49a7a');
      fans.setColorAt(f.k, col);
    }
    fans.instanceColor.needsUpdate = true;
  }
  let cheer = 0, cheerSide = -1;
  function crowdTick(t, dt) {
    cheer = Math.max(0, cheer - dt * 0.25);
    if (cheer <= 0.01) return;
    for (const f of crowd) {
      const jump = (cheerSide < 0 || f.side === cheerSide ? cheer : cheer * 0.15) * Math.max(0, Math.sin(t * 9 + f.ph)) * 0.35;
      dummy.position.set(f.x, f.y + jump, f.z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); fans.setMatrixAt(f.k, dummy.matrix);
    }
    fans.instanceMatrix.needsUpdate = true;
  }
  // torres de luz
  for (const [x, z] of [[-HL - 12, -HW - 14], [HL + 12, -HW - 14], [-HL - 12, HW + 14], [HL + 12, HW + 14]]) {
    box(0.8, 36, 0.8, 0x777d85, x, 18, z, scene);
    const h = box(6, 3, 0.6, 0xcfd6dd, x, 37, z, scene); h.lookAt(0, 0, 0); lightHeads.push(h);
  }
  setNight(false);

  // ---------- jugadores ----------
  function numTex(n, shirt, ink) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = shirt; x.fillRect(0, 0, 64, 64); x.fillStyle = ink; x.font = '800 44px Arial Black, Arial'; x.textAlign = 'center'; x.fillText(n, 32, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const SKIN = [0xe8b896, 0xc69072, 0x8d5a3c, 0xf1c9a5, 0xa8714f, 0x6b4430], HAIR = [0x2a1a10, 0x111111, 0x5a3a1a, 0xc9a050, 0x3a2a1a];
  function makePlayer(p, T) {
    const root = new THREE.Group();
    const gk = p.role === 'GK', shirt = gk ? T.k : T.c, skin = SKIN[(p.id * 7 + T.abbr.charCodeAt(0)) % SKIN.length], hair = HAIR[(p.id * 3) % HAIR.length];
    const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
    const legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.11, 0, 0); hips.add(leg);
      box(0.17, 0.3, 0.19, gk ? 0x222222 : T.s, 0, -0.13, 0, leg);
      const thigh = box(0.13, 0.22, 0.14, skin, 0, -0.38, 0, leg); void thigh;
      const knee = new THREE.Group(); knee.position.y = -0.48; leg.add(knee);
      box(0.13, 0.36, 0.14, T.m, 0, -0.2, 0, knee); box(0.15, 0.08, 0.27, 0x1a1a1a, 0, -0.42, 0.05, knee);
      legs.push({ leg, knee });
    }
    const torso = new THREE.Group(); torso.position.y = 0.02; hips.add(torso);
    const nm = numTex(p.num, shirt, gk ? '#111' : T.t);
    const tmats = [mat(shirt), mat(shirt), mat(shirt), mat(shirt), new THREE.MeshLambertMaterial({ map: nm }), mat(shirt)];
    const tb = new THREE.Mesh(BOXG, tmats); tb.scale.set(0.42, 0.56, 0.24); tb.position.y = 0.3; tb.castShadow = true; torso.add(tb);
    const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
    const head = new THREE.Group(); head.position.y = 0.14; neck.add(head);
    box(0.22, 0.25, 0.23, skin, 0, 0, 0, head); box(0.235, 0.08, 0.24, hair, 0, 0.11, -0.01, head);
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.27, 0.52, 0); torso.add(sh);
      box(0.12, 0.2, 0.13, shirt, 0, -0.09, 0, sh);
      const el = new THREE.Group(); el.position.y = -0.2; sh.add(el); box(0.1, 0.32, 0.11, gk ? 0xe6e6e6 : skin, 0, -0.15, 0, el);
      arms.push({ sh, el });
    }
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // sombrita (barata y queda bien)
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; root.add(sh);
    root.userData = { hips, legs, torso, arms, neck };
    scene.add(root);
    return root;
  }
  function animPlayer(m, s, dt, t) {
    const u = m.userData, sp = s.sp;
    const ph = s.run * 1.9, k = Math.min(1, sp / 6);
    let lean = 0;
    u.hips.rotation.set(0, 0, 0); u.hips.position.y = 0.92; m.rotation.z = 0; m.rotation.x = 0;
    for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1; u.legs[i].leg.rotation.x = Math.sin(ph + (i ? Math.PI : 0)) * 0.9 * k; u.legs[i].knee.rotation.x = Math.max(0, Math.sin(ph + (i ? Math.PI : 0) + 1.2)) * 1.2 * k + 0.05; void sg; }
    for (let i = 0; i < 2; i++) { u.arms[i].sh.rotation.set(-Math.sin(ph + (i ? Math.PI : 0)) * 0.8 * k, 0, (i ? 1 : -1) * 0.12); u.arms[i].el.rotation.x = -0.6 * k - 0.15; }
    lean = k * 0.18;
    switch (s.a) {
      case ANIM.KICK: { const q = clamp(1 - s.at / 0.35, 0, 1); u.legs[1].leg.rotation.x = Math.sin(q * Math.PI) * -1.6 + 0.4; u.legs[1].knee.rotation.x = q < 0.5 ? 1.2 : 0.2; u.arms[0].sh.rotation.z = -0.9; lean = 0.1; break; }
      case ANIM.SLIDE: u.hips.position.y = 0.3; u.hips.rotation.x = 1.2; u.legs[0].leg.rotation.x = -0.4; u.legs[1].leg.rotation.x = -1.4; u.legs[1].knee.rotation.x = 0; u.arms[0].sh.rotation.z = -1.2; lean = 0; break;
      case ANIM.DOWN: u.hips.position.y = 0.18; u.hips.rotation.x = 1.45; lean = 0; break;
      case ANIM.DIVEL: case ANIM.DIVER: { const sgn = s.a === ANIM.DIVEL ? 1 : -1, q = clamp(1 - s.at / 1.1, 0, 1); u.hips.position.y = 0.92 - q * 0.45; m.rotation.x = 0; u.hips.rotation.z = sgn * Math.min(1.35, q * 3); u.arms[0].sh.rotation.set(0, 0, -2.6); u.arms[1].sh.rotation.set(0, 0, 2.6); lean = 0; break; }
      case ANIM.CELEB: { const q = Math.sin(t * 10); u.arms[0].sh.rotation.set(0, 0, -2.6 + q * 0.2); u.arms[1].sh.rotation.set(0, 0, 2.6 - q * 0.2); u.hips.position.y = 0.92 + Math.max(0, q) * 0.15 * (sp < 1 ? 1 : 0); break; }
      case ANIM.HOLD: u.arms[0].sh.rotation.set(-1.2, 0, 0.3); u.arms[1].sh.rotation.set(-1.2, 0, -0.3); break;
      case ANIM.THROW: u.arms[0].sh.rotation.set(-3, 0, 0); u.arms[1].sh.rotation.set(-3, 0, 0); break;
    }
    u.torso.rotation.x = lean;
  }
  // ---------- pelota ----------
  const ballTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fafafa'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#1a1a1a'; for (let i = 0; i < 14; i++) { const cx = (i * 37) % 256, cy = 16 + ((i * 53) % 100); x.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; x.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 11); } x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11 * 1.5, 16, 12), new THREE.MeshLambertMaterial({ map: ballTex })); ball.castShadow = true; scene.add(ball);
  const ballSh = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false })); ballSh.rotation.x = -Math.PI / 2; ballSh.position.y = 0.025; scene.add(ballSh);
  // ---------- cámara de TV ----------
  const CAMS = { amplia: { h: 34, d: 70, fov: 26, look: 0.5 }, normal: { h: 22, d: 46, fov: 29, look: 0.45 }, cerca: { h: 13, d: 28, fov: 34, look: 0.35 } };
  let camX = 0, camZ = 0, camMode = 'normal';
  function updateCamera(bx, bz, dt, mode) {
    const C = CAMS[mode || camMode] || CAMS.normal;
    camX += (clamp(bx, -HL + 12, HL - 12) - camX) * Math.min(1, dt * 2.6);
    camZ += (bz - camZ) * Math.min(1, dt * 1.6);
    camera.position.set(camX * 0.92, C.h, C.d + camZ * C.look);
    camera.lookAt(camX, 0, camZ * 0.7 + 2);
    if (camera.fov !== C.fov) { camera.fov = C.fov; camera.updateProjectionMatrix(); }
    sun.target.position.set(camX, 0, 0); sun.target.updateMatrixWorld(); sun.position.set(camX - 40, 90, 60);
  }
  function setCam(m) { camMode = m; }
  // ---------- partido: arma los 22 jugadores ----------
  let pm = [];
  function setupTeams(teams, players) {
    for (const m of pm) scene.remove(m); pm = players.map(p => makePlayer(p, teams[p.team]));
    paintCrowd(teams);
  }
  const _v = new THREE.Vector3();
  function project(x, y, z) { _v.set(x, y, z).project(camera); return [(_v.x + 1) / 2 * innerWidth, (1 - _v.y) / 2 * innerHeight, _v.z < 1]; }
  // s: [{x,z,face,a,at,sp,run}], b: {x,y,z}
  function draw(state, dt, t) {
    if (state) {
      state.p.forEach((s, i) => { const m = pm[i]; if (!m) return; m.position.set(s.x, 0, s.z); m.rotation.y = -s.face + Math.PI / 2; animPlayer(m, s, dt, t); });
      ball.position.set(state.b.x, state.b.y * 1 + 0.06, state.b.z); ballSh.position.set(state.b.x, 0.025, state.b.z);
      const s2 = Math.hypot(state.b.vx || 0, state.b.vz || 0); ball.rotation.x += (state.b.vz || 0) * dt * 6; ball.rotation.z -= (state.b.vx || 0) * dt * 6; void s2;
      ballSh.scale.setScalar(Math.max(0.4, 1 - state.b.y / 8));
    }
    crowdTick(t, dt);
    renderer.render(scene, camera);
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  return { scene, camera, draw, updateCamera, setCam, setupTeams, project, setNight, cheer: (k, side) => { cheer = Math.max(cheer, k); cheerSide = side; }, renderer };
}
