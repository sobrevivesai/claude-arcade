// Último en Pie — modelos hechos con cajitas: personajes, armas, objetos del piso, avión, paracaídas
import * as THREE from 'three';
import { WEAPONS, info } from './items.js';

const mats = new Map();
export function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts); let m = mats.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, ...opts }); mats.set(k, m); }
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8), SPH = new THREE.SphereGeometry(0.5, 10, 8);
export function box(w, h, d, color, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(BOX, mat(color)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true;
  if (parent) parent.add(m); return m;
}
export function cyl(r, h, color, x, y, z, parent, axis = 'y') {
  const m = new THREE.Mesh(CYL, mat(color)); m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); m.castShadow = true;
  if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (parent) parent.add(m); return m;
}

// ---------- armas (miran hacia -Z, la empuñadura en el origen) ----------
const METAL = 0x2a2c2f, DARK = 0x1c1d1f;
export function gunModel(key, att = {}) {
  const g = new THREE.Group(), w = WEAPONS[key];
  if (!w) return meleeModel(key);
  const body = w.color;
  const C = w.cls;
  if (C === 'pistol') {
    box(0.045, 0.07, 0.2, METAL, 0, 0.05, -0.06, g); box(0.04, 0.12, 0.05, DARK, 0, -0.02, 0.0, g).rotation.x = 0.25;
    if (key === 'revolver') { cyl(0.035, 0.06, METAL, 0, 0.045, -0.04, g, 'z'); cyl(0.014, 0.16, METAL, 0, 0.065, -0.17, g, 'z'); }
  } else {
    const len = C === 'smg' ? 0.42 : C === 'sg' ? 0.75 : C === 'sr' ? 0.95 : 0.7;
    box(0.06, 0.09, len * 0.5, C === 'sr' || C === 'dmr' || key === 'ak' ? body : METAL, 0, 0.04, -len * 0.18, g); // cajón
    box(0.05, 0.11, 0.05, DARK, 0, -0.03, 0.01, g).rotation.x = 0.3; // empuñadura
    box(0.055, 0.08, C === 'smg' ? 0.14 : 0.26, C === 'ar' && key !== 'ak' ? METAL : body, 0, 0.03, 0.2, g); // culata
    cyl(0.014, len * 0.55, METAL, 0, 0.06, -len * 0.43 - len * 0.22, g, 'z'); // caño
    if (C === 'ar' || C === 'smg' || C === 'dmr') box(0.045, (C === 'smg' ? 0.13 : 0.17), 0.06, DARK, 0, -0.06, -len * 0.12, g).rotation.x = -0.25; // cargador
    if (C === 'sg') box(0.05, 0.05, 0.26, body, 0, 0.0, -len * 0.55, g); // corredera
    if (key === 'ak') box(0.062, 0.05, 0.22, body, 0, 0.03, -len * 0.45, g);
    if (!att.scope) box(0.01, 0.025, 0.01, DARK, 0, 0.1, -len * 0.62, g); // alza
    if (att.scope) {
      const s = att.scope, L = s === 'punto' ? 0.08 : s === 'x2' ? 0.14 : s === 'x4' ? 0.2 : 0.28;
      cyl(s === 'punto' ? 0.022 : 0.028, L, DARK, 0, 0.125, -len * 0.18, g, 'z');
      box(0.02, 0.03, 0.04, DARK, 0, 0.095, -len * 0.18, g);
    }
    if (att.muzzle) cyl(att.muzzle === 'silenciador' ? 0.024 : 0.02, att.muzzle === 'silenciador' ? 0.18 : 0.07, DARK, 0, 0.06, -len * 1.03 - 0.05, g, 'z');
    if (att.grip) box(0.03, 0.08, 0.03, DARK, 0, -0.02, -len * 0.42, g);
    if (att.mag && (C === 'ar' || C === 'smg' || C === 'dmr')) box(0.046, 0.08, 0.065, DARK, 0, -0.16, -len * 0.1, g).rotation.x = -0.35;
    g.userData.muzzleZ = -len * 1.03 - (att.muzzle === 'silenciador' ? 0.2 : att.muzzle ? 0.1 : 0);
  }
  g.userData.muzzleZ = g.userData.muzzleZ ?? -0.18;
  return g;
}
export function meleeModel(key) {
  const g = new THREE.Group();
  if (key === 'sarten') { cyl(0.13, 0.03, 0x2d2d2d, 0, 0, -0.38, g); box(0.03, 0.025, 0.28, 0x3a2a1e, 0, 0, -0.12, g); }
  else if (key === 'machete') { box(0.012, 0.06, 0.45, 0xb9bec4, 0, 0, -0.3, g); box(0.03, 0.035, 0.12, 0x3a2a1e, 0, 0, 0, g); }
  return g;
}
export function throwModel(key) {
  const g = new THREE.Group();
  if (key === 'granada') { const s = new THREE.Mesh(SPH, mat(0x3d4a2c)); s.scale.setScalar(0.09); g.add(s); box(0.03, 0.04, 0.03, 0x777777, 0, 0.055, 0, g); }
  else { cyl(0.035, 0.12, 0x5a6a73, 0, 0, 0, g); box(0.03, 0.02, 0.03, 0x888888, 0, 0.07, 0, g); }
  return g;
}

// ---------- objetos en el piso ----------
export function itemModel(key) {
  const it = info(key); if (!it) return box(0.2, 0.2, 0.2, 0xff00ff);
  let g;
  switch (it.cat) {
    case 'weapon': g = gunModel(key); g.rotation.z = Math.PI / 2; g.scale.setScalar(1.25); g.position.y = 0.06; { const p = new THREE.Group(); p.add(g); return p; }
    case 'melee': g = meleeModel(key); { const p = new THREE.Group(); g.rotation.x = -Math.PI / 2; g.rotation.z = Math.PI / 2; g.position.y = 0.03; p.add(g); return p; }
    case 'ammo': g = new THREE.Group(); box(0.26, 0.14, 0.18, { a9: 0x7a6a2a, a45: 0x6a5a3a, a556: 0x3f5f3a, a762: 0x6a3a2a, a12: 0x8a2a2a }[key] || 0x555555, 0, 0.07, 0, g); box(0.27, 0.03, 0.19, 0x2a2a2a, 0, 0.13, 0, g); return g;
    case 'helmet': g = new THREE.Group(); { const s = new THREE.Mesh(SPH, mat([0, 0x6a7350, 0x4a5a6a, 0x2f3a2a][it.lvl])); s.scale.set(0.3, 0.22, 0.32); s.position.y = 0.11; g.add(s); } return g;
    case 'vest': g = new THREE.Group(); box(0.46, 0.08, 0.52, [0, 0x8a8a6a, 0x4a5a6a, 0x2f3a2a][it.lvl], 0, 0.04, 0, g); box(0.3, 0.03, 0.3, 0x2a2a2a, 0, 0.09, 0, g); return g;
    case 'bag': g = new THREE.Group(); box(0.4, 0.22, 0.3, [0, 0x8a7a5a, 0x5a6a4a, 0x3a4a5a][it.lvl], 0, 0.11, 0, g); box(0.3, 0.08, 0.32, 0x3a3a3a, 0, 0.25, 0, g); return g;
    case 'heal': g = new THREE.Group(); if (key === 'vendas') { cyl(0.07, 0.1, 0xeeeeee, 0, 0.05, 0, g); cyl(0.07, 0.1, 0xeeeeee, 0.15, 0.05, 0, g); } else { box(key === 'kitmedico' ? 0.4 : 0.3, 0.12, 0.22, key === 'kitmedico' ? 0xd8d8d8 : 0xe9e1cf, 0, 0.06, 0, g); box(0.1, 0.13, 0.03, 0xd02020, 0, 0.06, 0, g); box(0.03, 0.13, 0.1, 0xd02020, 0, 0.06, 0, g); } return g;
    case 'boost': g = new THREE.Group(); if (key === 'bebida') cyl(0.045, 0.16, 0x2a8ad0, 0, 0.08, 0, g); else { cyl(0.05, 0.11, 0xf0f0f0, 0, 0.055, 0, g); cyl(0.052, 0.03, 0xd02020, 0, 0.12, 0, g); } return g;
    case 'throw': g = throwModel(key); g.position.y = 0.08; { const p = new THREE.Group(); p.add(g); return p; }
    case 'att': g = new THREE.Group(); if (it.slot === 'scope') cyl(0.04, key === 'x8' ? 0.34 : key === 'x4' ? 0.26 : 0.14, DARK, 0, 0.05, 0, g, 'z'); else if (it.slot === 'muzzle') cyl(0.03, 0.18, DARK, 0, 0.03, 0, g, 'z'); else if (it.slot === 'mag') box(0.05, 0.2, 0.07, DARK, 0, 0.04, 0, g).rotation.z = Math.PI / 2; else box(0.05, 0.12, 0.05, DARK, 0, 0.06, 0, g); return g;
  }
  return box(0.2, 0.2, 0.2, 0xff00ff);
}
// caja de un jugador eliminado
export function crateModel() {
  const g = new THREE.Group();
  box(0.9, 0.55, 0.65, 0x6b5a3a, 0, 0.28, 0, g); box(0.95, 0.06, 0.7, 0x4a3d28, 0, 0.56, 0, g);
  box(0.92, 0.08, 0.04, 0x8a7a4a, 0, 0.3, 0.33, g);
  return g;
}

// ---------- personaje ----------
export const SHIRTS = [0x3a6ea5, 0xb03a3a, 0x3a8a4a, 0xc9a227, 0x7a4ab0, 0xd06a2a, 0x2aa0a0, 0xc04a8a, 0x555555, 0x8a6a4a];
const SKINS = [0xe8b896, 0xc69072, 0x8d5a3c, 0xf1c9a5, 0xa8714f];
export function makeCharacter(slot = 0) {
  const root = new THREE.Group();
  const shirt = SHIRTS[slot % SHIRTS.length], pants = [0x2e3440, 0x4a4a3a, 0x3a4a5a, 0x5a4a3a][slot % 4], skin = SKINS[slot % SKINS.length];
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.12, 0, 0); hips.add(leg);
    box(0.17, 0.48, 0.2, pants, 0, -0.24, 0, leg);
    const knee = new THREE.Group(); knee.position.y = -0.48; leg.add(knee);
    box(0.16, 0.44, 0.18, pants, 0, -0.22, 0, knee); box(0.18, 0.1, 0.28, 0x2b2420, 0, -0.44, -0.04, knee);
    legs.push({ leg, knee });
  }
  const torso = new THREE.Group(); torso.position.y = 0.05; hips.add(torso);
  box(0.46, 0.62, 0.26, shirt, 0, 0.32, 0, torso);
  const neck = new THREE.Group(); neck.position.y = 0.66; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.14; neck.add(head);
  box(0.24, 0.27, 0.26, skin, 0, 0, 0, head); box(0.25, 0.08, 0.27, 0x3a2a1a, 0, 0.12, 0.01, head);
  box(0.04, 0.03, 0.01, 0x111111, -0.06, 0.02, -0.131, head); box(0.04, 0.03, 0.01, 0x111111, 0.06, 0.02, -0.131, head);
  // brazos: el derecho y el izquierdo agarran el arma
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.3, 0.56, 0); torso.add(sh);
    box(0.14, 0.34, 0.15, shirt, 0, -0.17, 0, sh);
    const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
    box(0.12, 0.3, 0.13, skin, 0, -0.15, 0, el);
    arms.push({ sh, el });
  }
  const gunMount = new THREE.Group(); gunMount.position.set(0.2, 0.5, -0.24); torso.add(gunMount);
  // equipo visible
  const helmet = new THREE.Group(); head.add(helmet);
  const vest = new THREE.Group(); torso.add(vest);
  const bag = new THREE.Group(); torso.add(bag);
  const chute = parachuteModel(); chute.visible = false; chute.position.y = 2.2; root.add(chute);
  root.userData = { hips, legs, torso, neck, head, arms, gunMount, helmet, vest, bag, chute, gunKey: null, walk: 0, gear: '' };
  return root;
}
export function setGear(ch, helmetLvl, vestLvl, bagLvl) {
  const u = ch.userData, k = helmetLvl + ',' + vestLvl + ',' + bagLvl; if (u.gear === k) return; u.gear = k;
  for (const g of [u.helmet, u.vest, u.bag]) while (g.children.length) g.remove(g.children[0]);
  const HC = [0, 0x6a7350, 0x4a5a6a, 0x2f3a2a];
  if (helmetLvl) { const s = new THREE.Mesh(SPH, mat(HC[helmetLvl])); s.scale.set(0.3, 0.2, 0.31); s.position.y = 0.1; s.castShadow = true; u.helmet.add(s); }
  if (vestLvl) { box(0.5, 0.42, 0.32, HC[vestLvl], 0, 0.36, 0, u.vest); }
  if (bagLvl) { const s = [0, 0.34, 0.4, 0.46][bagLvl]; box(0.36, s, 0.2, [0, 0x8a7a5a, 0x5a6a4a, 0x3a4a5a][bagLvl], 0, 0.62 - s / 2, 0.22, u.bag); }
}
export function setHeld(ch, key, att) {
  const u = ch.userData, k = key + JSON.stringify(att || {}); if (u.gunKey === k) return; u.gunKey = k;
  while (u.gunMount.children.length) u.gunMount.remove(u.gunMount.children[0]);
  if (!key || key === 'punos') return;
  const it = info(key);
  const m = it.cat === 'weapon' ? gunModel(key, att || {}) : it.cat === 'melee' ? meleeModel(key) : throwModel(key);
  if (it.cat === 'weapon' && WEAPONS[key].cls === 'pistol') m.position.set(-0.05, 0.05, -0.15);
  u.gunMount.add(m);
}
// pose: {move (0..1), speed, crouch, pitch, air, aim, swim, dead, chute, swing}
export function animateCharacter(ch, p, dt) {
  const u = ch.userData;
  u.walk += dt * (p.speed || 0) * 1.7;
  const sw = Math.sin(u.walk) * Math.min(1, p.move || 0);
  const cr = p.crouch ? 1 : 0;
  u.hips.position.y = 0.95 - cr * 0.38 - (p.dead ? 0.6 : 0);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    u.legs[i].leg.rotation.x = p.air ? (i ? -0.5 : 0.3) : sw * 0.7 * s - cr * 1.1;
    u.legs[i].knee.rotation.x = p.air ? 0.6 : Math.max(0, -sw * s) * 0.9 + cr * 1.7;
  }
  u.torso.rotation.x = cr * 0.25 + (p.dead ? -1.3 : 0);
  const pitch = p.pitch || 0;
  u.neck.rotation.x = pitch * 0.5;
  const armed = !!u.gunMount.children.length && !p.chute;
  // brazos: con arma apuntan para adelante siguiendo la mirada
  if (p.chute) { u.arms[0].sh.rotation.set(Math.PI * 0.85, 0, -0.2); u.arms[1].sh.rotation.set(Math.PI * 0.85, 0, 0.2); u.arms[0].el.rotation.x = 0; u.arms[1].el.rotation.x = 0; }
  else if (armed) {
    u.arms[1].sh.rotation.set(-Math.PI / 2 + pitch - (p.swing || 0) * 1.2, 0, 0); u.arms[1].el.rotation.x = -0.2;
    u.arms[0].sh.rotation.set(-Math.PI / 2 + pitch + 0.1, 0.55, 0); u.arms[0].el.rotation.x = -0.6;
    u.gunMount.rotation.x = pitch;
  } else {
    const swg = p.swing || 0;
    u.arms[0].sh.rotation.set(-sw * 0.6 - (swg > 0 ? 0 : 0), 0, -0.08); u.arms[1].sh.rotation.set(sw * 0.6 - swg * 1.6, 0, 0.08);
    u.arms[0].el.rotation.x = -0.3; u.arms[1].el.rotation.x = -0.3 - swg * 0.5;
  }
  u.chute.visible = !!p.chute;
  ch.rotation.z = p.dead ? 0 : 0;
  if (p.dive) { u.hips.rotation.x = -1.2; } else u.hips.rotation.x = 0;
}
export function parachuteModel() {
  const g = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshLambertMaterial({ color: 0xe25b3a, side: THREE.DoubleSide }));
  canopy.scale.set(1.2, 0.55, 0.8); canopy.position.y = 2.2; g.add(canopy);
  const lineM = new THREE.LineBasicMaterial({ color: 0x333333 });
  const pts = []; for (const [x, z] of [[-2.6, -1.6], [2.6, -1.6], [-2.6, 1.6], [2.6, 1.6]]) pts.push(new THREE.Vector3(0, -0.7, 0), new THREE.Vector3(x, 2.2, z));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineM));
  return g;
}
export function planeModel() {
  const g = new THREE.Group();
  const C = 0x9aa4ab;
  const f = new THREE.Mesh(CYL, mat(C)); f.scale.set(4, 30, 4); f.rotation.x = Math.PI / 2; g.add(f);
  const nose = new THREE.Mesh(SPH, mat(C)); nose.scale.set(4, 4, 6); nose.position.z = -15; g.add(nose);
  box(34, 0.6, 5, C, 0, 0.4, -1, g); box(12, 0.5, 3, C, 0, 1.2, 13, g); box(0.5, 6, 4, C, 0, 4, 13.5, g);
  for (const x of [-8, 8, -14, 14]) cyl(0.9, 3.5, 0x6a7278, x, -0.4, -2.2, g, 'z');
  for (let i = 0; i < 8; i++) box(0.1, 0.6, 0.8, 0x223344, 2.02, 0.6, -10 + i * 2.6, g), box(0.1, 0.6, 0.8, 0x223344, -2.02, 0.6, -10 + i * 2.6, g);
  return g;
}
