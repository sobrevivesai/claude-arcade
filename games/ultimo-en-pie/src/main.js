// Último en Pie — battle royale: sala de espera, avión, paracaídas, botín, zona y el último que queda gana
import * as THREE from 'three';
import { createWorld, WATER_Y } from './world.js';
import { WEAPONS, MELEE, HEALS, THROWS, GEAR, ATTS, AMMO, info, lootTable, stackFor, magSize } from './items.js';
import { mulberry, clamp, lerp, lerpAng, angDiff, store, pickWeighted } from './util.js';
import { makeCharacter, animateCharacter, setGear, setHeld, gunModel, meleeModel, throwModel, itemModel, crateModel, planeModel } from './models.js';
import * as INV from './inventory.js';
import { makeZone, SPEEDS } from './zone.js';
import { unlockAudio, sfx, sfxShot, setListener, setVolume, setLoops } from './audio.js';
import { createBots } from './bots.js';
import * as UI from './ui.js';

// ---------- configuración ----------
export const DEFAULT_CFG = { bots: 24, size: 'normal', zone: 'normal', loot: 'normal', dif: 'normal' };
export const SIZES = { chica: 700, normal: 1000, grande: 1300 };
const LOOT_P = { poca: 0.45, normal: 0.68, mucha: 0.9 };
const opts = Object.assign({ sens: 1, fov: 75, quality: matchMedia('(pointer: coarse)').matches ? 0 : 1, vol: 0.7, view: 'tpp', invertY: false }, store.get('opts', {}));
setVolume(opts.vol);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;

// ---------- render ----------
const renderer = new THREE.WebGLRenderer({ antialias: opts.quality >= 1, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, opts.quality >= 1 ? 1.5 : 1));
renderer.shadowMap.enabled = opts.quality >= 1; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement); renderer.domElement.id = 'cv';
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xa9c9e2);
scene.background = SKY; scene.fog = new THREE.Fog(SKY, 120, 650);
const camera = new THREE.PerspectiveCamera(opts.fov, 1, 0.05, 2500); scene.add(camera);
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x6a6a4a, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.1); sun.position.set(120, 200, 80); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 500 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
// cielo: degradé grande
{
  const g = new THREE.SphereGeometry(2000, 24, 12), c = [], top = new THREE.Color(0x5d93c9), mid = new THREE.Color(0xa9c9e2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 2000; const col = mid.clone().lerp(top, Math.max(0, y)); c.push(col.r, col.g, col.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -1; camera.add(sky); sky.position.set(0, 0, 0);
}
function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- estado ----------
const G = {
  phase: 'wait', // wait | count | match | end
  cfg: { ...DEFAULT_CFG }, opts, seed: 1234, world: null, zone: null, t0: 0, isHost: true, online: false, myId: 'solo', myName: 'Vos', mySlot: 0,
  players: new Map(), // id -> remoto
  ground: new Map(), // id -> objeto en el piso
  crates: new Map(),
  kills: 0, place: 0, alive: 0, feed: [], spect: null, plane: null, winner: null,
  me: null, botViews: new Map(), perf: { logic: 0, render: 0 },
};
window.__uep = G;
const me = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, boost: 0, mode: 'wait', onGround: true, crouch: false, sprint: false,
  inv: INV.newInventory(), fireT: 0, reloadT: 0, reloadFor: null, switchT: 0, healT: 0, healK: null, healDur: 0, swing: 0, meleeT: 0, ads: false, adsK: 0,
  recoil: 0, bloom: 0, stepT: 0, fallVy: 0, lastHitBy: null, ch: null, deadAt: 0, swim: false, chuteOpen: false, waitRespawn: 0, dmgDirs: [], zoneT: 0, view: opts.view,
};
G.me = me;
const ME_H = 1.8, ME_HC = 1.2, ME_R = 0.33;
const PLANE_Y = 420, PLANE_V = 42;

// ---------- entrada ----------
const K = {}; const mouse = { l: false, r: false, dx: 0, dy: 0 };
let locked = false;
const canvas = renderer.domElement;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  unlockAudio();
  if (!K[e.code]) onKey(e.code, e);
  K[e.code] = true;
  if (['Tab', 'Space', 'AltLeft', 'KeyM', 'ControlLeft'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { K[e.code] = false; if (e.code === 'KeyM' && UI.mapOpen()) { /* mapa se cierra con M otra vez */ } });
document.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  unlockAudio();
  if (!locked && !IS_TOUCH && !UI.anyOpen()) { canvas.requestPointerLock?.(); }
  if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true;
  if (e.button === 0 && (me.mode === 'dead' || me.mode === 'spect')) nextSpect();
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('mousemove', e => { if (locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } else { if (!(e.buttons & 1)) mouse.l = false; if (!(e.buttons & 2)) mouse.r = false; } });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (!locked) { mouse.l = mouse.r = false; } UI.lockHint(!locked && !UI.anyOpen() && !IS_TOUCH); });
addEventListener('blur', () => { for (const k in K) K[k] = false; mouse.l = mouse.r = false; });
canvas.addEventListener('wheel', e => { if (me.mode === 'ground' && !UI.anyOpen()) cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
function releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }
G.releaseLock = releaseLock; G.relock = () => { if (!IS_TOUCH && !UI.anyOpen()) canvas.requestPointerLock?.(); };

function onKey(code, e) {
  if (code === 'Tab') { if (me.mode === 'ground' || me.mode === 'wait') UI.toggleInv(); return; }
  if (code === 'KeyM') { UI.toggleMap(); return; }
  if (code === 'Escape') { if (UI.anyOpen()) UI.closeAll(); else UI.togglePause(); return; }
  if (code === 'KeyP' && G.phase === 'wait') { UI.toggleCfg(); return; }
  if (UI.anyOpen() && code !== 'KeyF') return;
  if (code === 'KeyV') { me.view = me.view === 'tpp' ? 'fpp' : 'tpp'; }
  if (code === 'KeyF') interact();
  if (code === 'KeyR') startReload();
  if (code === 'KeyB') toggleFireMode();
  if (code === 'KeyC' || code === 'ControlLeft') me.crouch = !me.crouch;
  if (code === 'Digit1') selectSlot('p0'); if (code === 'Digit2') selectSlot('p1'); if (code === 'Digit3') selectSlot('pistol'); if (code === 'Digit4') selectSlot('melee');
  if (code === 'Digit5' || code === 'KeyG') selectThrow();
  if (code === 'KeyX') selectSlot('melee');
  if (code === 'Digit7') useHeal('vendas'); if (code === 'Digit8') useHeal('botiquin'); if (code === 'Digit9') useHeal('kitmedico');
  if (code === 'Digit0') useHeal(INV.count(me.inv, 'bebida') ? 'bebida' : 'analgesico');
  if (code === 'KeyK' && G.phase === 'wait') { me.hp = 0; die(null, null); }
}

// ---------- red ----------
const send = (t, d, o) => { if (G.online) Arcade.send(t, d, o); };
const isHost = () => G.isHost;
function nameOf(id) {
  if (id === G.myId) return G.myName;
  const p = G.players.get(id); if (p) return p.name;
  const b = G.botViews.get(id); if (b) return b.name;
  return '¿?';
}
G.nameOf = nameOf;

// ---------- mundo ----------
let lootRng = null;
function buildWorld(seed, sizeKey) {
  if (G.world) { scene.remove(G.world.group); G.world.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  for (const g of G.ground.values()) if (g.mesh) scene.remove(g.mesh);
  G.ground.clear(); for (const c of G.crates.values()) scene.remove(c.mesh); G.crates.clear();
  cellIdx.clear();
  G.seed = seed;
  G.world = createWorld({ seed, size: SIZES[sizeKey] || 1000, quality: opts.quality });
  G.world.buildMeshes(scene, { quality: opts.quality });
  G.zone = makeZone(seed, G.world, SPEEDS[G.cfg.zone] || 1);
  UI.setWorld(G.world);
  // botín
  lootRng = mulberry(seed * 7 + 3);
  const table = lootTable(), pBase = LOOT_P[G.cfg.loot] || 0.68;
  let n = 0;
  G.world.lootPoints.forEach((lp, i) => {
    if (lootRng() > pBase * Math.min(1.2, lp.tier)) return;
    const cnt = lootRng() < 0.3 + (lp.tier > 1 ? 0.3 : 0) ? 2 : 1;
    for (let c = 0; c < cnt; c++) {
      let k = pickWeighted(lootRng, table);
      // en la base militar sale mejor equipo
      if (lp.tier > 1 && lootRng() < 0.4) k = pickWeighted(lootRng, table.filter(([kk]) => (WEAPONS[kk] && WEAPONS[kk].rarity <= 7) || (GEAR[kk] && GEAR[kk].lvl >= 2) || ATTS[kk]));
      const it = info(k), a = lootRng() * Math.PI * 2, r = c * 0.6;
      const p = { x: lp.x + Math.cos(a) * r, y: lp.y, z: lp.z + Math.sin(a) * r };
      addGround({ id: 'L' + (n++), k, n: stackFor(k) * (it.cat === 'ammo' ? 1 : 1), p, ...(it.cat === 'weapon' ? { ammo: 0 } : {}) }, false);
      if (it.cat === 'weapon') addGround({ id: 'L' + (n++), k: WEAPONS[k].ammo, n: AMMO[WEAPONS[k].ammo].stack, p: { x: p.x + 0.5, y: p.y, z: p.z + 0.3 } }, false);
    }
  });
  // sala de espera: armas infinitas para practicar
  const WK = ['ak', 'm4', 'escopeta', 'mp5', 'kar', 'sks', 'pistola', 'sarten', 'granada'];
  G.world.waitLoot.forEach((lp, i) => {
    const k = WK[i % WK.length];
    addGround({ id: 'W' + i, k, n: info(k).cat === 'throw' ? 3 : 1, p: lp, inf: true, ...(WEAPONS[k] ? { ammo: WEAPONS[k].mag } : {}) }, false);
    if (WEAPONS[k]) addGround({ id: 'Wa' + i, k: WEAPONS[k].ammo, n: 90, p: { x: lp.x + 0.6, y: lp.y, z: lp.z }, inf: true }, false);
  });
  UI.mapDirty();
}

// ---------- objetos en el piso ----------
const CELLSZ = 32, cellIdx = new Map();
const cellKey = (x, z) => Math.floor(x / CELLSZ) + ',' + Math.floor(z / CELLSZ);
function addGround(g, net = true) {
  if (G.ground.has(g.id)) return;
  g.p = { x: g.p.x, y: g.p.y, z: g.p.z };
  if (!g.c) g.p.y = G.world.groundAt(g.p.x, g.p.z, g.p.y + 0.3);
  G.ground.set(g.id, g);
  const ck = cellKey(g.p.x, g.p.z); let s = cellIdx.get(ck); if (!s) cellIdx.set(ck, s = new Set()); s.add(g.id); g.ck = ck;
  if (net) send('add', { items: [strip(g)] });
}
const strip = g => { const o = { id: g.id, k: g.k, n: g.n, p: [Math.round(g.p.x * 100) / 100, Math.round(g.p.y * 100) / 100, Math.round(g.p.z * 100) / 100] }; for (const f of ['ammo', 'att', 'dur', 'c']) if (g[f] != null) o[f] = g[f]; return o; };
const unstrip = o => ({ ...o, p: { x: o.p[0], y: o.p[1], z: o.p[2] } });
function removeGround(id) {
  const g = G.ground.get(id); if (!g) return;
  if (g.mesh) scene.remove(g.mesh);
  cellIdx.get(g.ck)?.delete(id); G.ground.delete(id);
  if (g.c) { const c = G.crates.get(g.c); if (c) { c.items.delete(id); if (!c.items.size) { scene.remove(c.mesh); G.crates.delete(g.c); } } }
}
function nearby(p, r) {
  const out = [];
  for (let cx = Math.floor((p.x - r) / CELLSZ); cx <= Math.floor((p.x + r) / CELLSZ); cx++) for (let cz = Math.floor((p.z - r) / CELLSZ); cz <= Math.floor((p.z + r) / CELLSZ); cz++) {
    const s = cellIdx.get(cx + ',' + cz); if (!s) continue;
    for (const id of s) { const g = G.ground.get(id); if (g && Math.hypot(g.p.x - p.x, g.p.z - p.z) <= r && Math.abs(g.p.y - p.y) < 2.6) out.push(g); }
  }
  return out;
}
G.nearby = () => nearby(me.pos, 2.6).sort((a, b) => (a.c ? 1 : 0) - (b.c ? 1 : 0));
// dibujar solo lo que está cerca
let lootVisT = 0;
const shown = new Set();
function updateLootMeshes(dt) {
  lootVisT -= dt; if (lootVisT > 0) return; lootVisT = 0.35;
  const R = 70, p = camera.position, want = new Set();
  for (let cx = Math.floor((p.x - R) / CELLSZ); cx <= Math.floor((p.x + R) / CELLSZ); cx++) for (let cz = Math.floor((p.z - R) / CELLSZ); cz <= Math.floor((p.z + R) / CELLSZ); cz++) {
    const s = cellIdx.get(cx + ',' + cz); if (s) for (const id of s) want.add(id);
  }
  for (const id of shown) if (!want.has(id)) { const g = G.ground.get(id); if (g && g.mesh) { scene.remove(g.mesh); } shown.delete(id); }
  for (const id of want) {
    const g = G.ground.get(id); if (!g || g.c) continue;
    if (!g.mesh) { g.mesh = itemModel(g.k); g.mesh.position.set(g.p.x, g.p.y + 0.02, g.p.z); g.mesh.rotation.y = (id.charCodeAt(id.length - 1) * 1.7) % 6.28; g.mesh.traverse(o => { o.castShadow = false; }); }
    if (!shown.has(id)) { scene.add(g.mesh); shown.add(id); }
  }
}
// pedir agarrar (el host decide, así dos no agarran lo mismo)
const pending = new Set();
function requestTake(g, n, prefer) {
  if (g.inf) { grant(g, n, prefer); return; }
  if (isHost()) { const got = hostTake(g.id, n, G.myId); if (got) grant(g, got, prefer); return; }
  if (pending.has(g.id)) return; pending.add(g.id);
  send('take', { id: g.id, n, s: prefer }, { to: Arcade.ctx.hostId });
  setTimeout(() => pending.delete(g.id), 1500);
}
G.requestTake = requestTake;
function hostTake(id, n, by) {
  const g = G.ground.get(id); if (!g) return 0;
  const got = Math.min(n, g.n);
  if (got >= g.n) { removeGround(id); send('gone', { id, by, n: got }); }
  else { g.n -= got; send('gone', { id, by, n: got, left: g.n }); }
  return got;
}
G.hostTake = hostTake;
// me dieron el objeto: lo meto en el inventario
function grant(g, n, prefer) {
  const it = { ...g, n };
  const r = INV.pickUp(me.inv, it, prefer);
  if (r.taken < n) { const left = { k: g.k, n: n - r.taken }; if (g.ammo != null) left.ammo = g.ammo; if (!g.inf) dropItems([left]); if (r.full) UI.toast('🎒 No entra en la mochila'); }
  if (r.drops.length) dropItems(r.drops);
  if (r.taken) { sfx('pick'); afterInvChange(); }
}
function dropItems(list, at) {
  const p = at || me.pos, items = [];
  for (const d of list) {
    const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.5;
    const g = { id: G.myId + ':' + (dropN++), k: d.k, n: d.n || 1, p: { x: p.x + Math.cos(a) * r, y: p.y + 0.5, z: p.z + Math.sin(a) * r } };
    for (const f of ['ammo', 'att', 'dur']) if (d[f] != null) g[f] = d[f];
    addGround(g, false); items.push(strip(G.ground.get(g.id)));
  }
  if (items.length) { send('add', { items }); sfx('drop'); }
}
let dropN = 0;
G.dropItems = dropItems;
function afterInvChange() { UI.renderInv(); updateMyModel(); }
G.afterInvChange = afterInvChange;

// ---------- mi personaje ----------
function updateMyModel() {
  if (!me.ch) return;
  const w = INV.held(me.inv);
  setHeld(me.ch, INV.heldKey(me.inv), w ? w.att : null);
  setGear(me.ch, me.inv.helmet ? GEAR[me.inv.helmet.k].lvl : 0, me.inv.vest ? GEAR[me.inv.vest.k].lvl : 0, me.inv.bag ? GEAR[me.inv.bag.k].lvl : 0);
  buildViewModel();
}
// arma en primera persona
const vm = new THREE.Group(); camera.add(vm); let vmKey = '';
function buildViewModel() {
  const w = INV.held(me.inv), k = INV.heldKey(me.inv) + JSON.stringify(w ? w.att : {});
  if (k === vmKey) return; vmKey = k;
  while (vm.children.length) vm.remove(vm.children[0]);
  const key = INV.heldKey(me.inv); if (!key || key === 'punos') return;
  const it = info(key);
  const m = it.cat === 'weapon' ? gunModel(key, w.att) : it.cat === 'melee' ? meleeModel(key) : throwModel(key);
  m.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = o.material.clone(); o.material.depthTest = true; } });
  m.scale.setScalar(0.45); vm.add(m); vm.userData.m = m;
}
function selectSlot(s) {
  if (me.mode !== 'ground' && me.mode !== 'wait') return;
  const has = s === 'melee' || (s === 'p0' && me.inv.prim[0]) || (s === 'p1' && me.inv.prim[1]) || (s === 'pistol' && me.inv.pistol);
  if (!has || me.inv.sel === s) return;
  me.inv.sel = s; me.switchT = 0.55; me.reloadT = 0; cancelHeal(); sfx('equip'); afterInvChange();
}
G.selectSlot = selectSlot;
function selectThrow() {
  const ks = Object.keys(THROWS).filter(k => INV.count(me.inv, k));
  if (!ks.length) return;
  if (me.inv.sel === 'throw') { const i = ks.indexOf(me.inv.throwSel); me.inv.throwSel = ks[(i + 1) % ks.length]; }
  else { me.inv.throwSel = ks.includes(me.inv.throwSel) ? me.inv.throwSel : ks[0]; me.inv.sel = 'throw'; }
  me.switchT = 0.4; cancelHeal(); sfx('equip'); afterInvChange();
}
function cycleWeapon(d) {
  const order = ['p0', 'p1', 'pistol', 'melee'].filter(s => s === 'melee' || (s === 'pistol' ? me.inv.pistol : me.inv.prim[+s[1]]));
  const i = order.indexOf(me.inv.sel); selectSlot(order[(i + d + order.length) % order.length]);
}
function toggleFireMode() { const w = INV.held(me.inv); if (!w || !WEAPONS[w.k].auto) return; w.mode = w.mode === 'auto' ? 'single' : 'auto'; UI.toast(w.mode === 'auto' ? 'Automático' : 'Tiro a tiro', 900); sfx('click'); }
function startReload() {
  const w = INV.held(me.inv); if (!w || me.reloadT > 0) return;
  const W = WEAPONS[w.k], mag = magSize(w.k, w.att);
  if (w.ammo >= mag || !INV.count(me.inv, W.ammo)) return;
  cancelHeal(); me.reloadT = W.perShell ? W.reload : W.reload; me.reloadFor = w; sfx(W.perShell ? 'shell' : 'reload');
}
function finishReload() {
  const w = me.reloadFor; me.reloadFor = null; if (!w || w !== INV.held(me.inv)) return;
  const W = WEAPONS[w.k], mag = magSize(w.k, w.att);
  if (W.perShell) {
    if (w.ammo < mag && INV.takeBag(me.inv, W.ammo, 1)) w.ammo++;
    if (w.ammo < mag && INV.count(me.inv, W.ammo)) { me.reloadT = W.reload; me.reloadFor = w; sfx('shell'); }
  } else { const need = mag - w.ammo; w.ammo += INV.takeBag(me.inv, W.ammo, need); }
  UI.renderInv();
}
// curas
function useHeal(k) {
  if (me.mode !== 'ground' || !INV.count(me.inv, k) || me.healT > 0) return;
  const h = HEALS[k];
  if (h.cat === 'heal' && me.hp >= h.max) { UI.toast(h.max < 100 ? 'Con esto no podés curarte más de 75' : 'Tenés la vida llena', 1400); return; }
  me.healT = h.t; me.healDur = h.t; me.healK = k; me.reloadT = 0; sfx('heal');
}
G.useHeal = useHeal;
function cancelHeal() { if (me.healT > 0) { me.healT = 0; me.healK = null; } }
function finishHeal() {
  const k = me.healK, h = HEALS[k]; me.healK = null;
  if (!INV.takeBag(me.inv, k, 1)) return;
  if (h.cat === 'heal') me.hp = h.set ? Math.max(me.hp, h.max) : Math.min(h.max, me.hp + h.hp);
  else me.boost = Math.min(100, me.boost + h.boost);
  sfx('healdone'); UI.renderInv();
}

// ---------- interactuar (F) ----------
function interact() {
  if (me.mode === 'plane') { jumpOut(); return; }
  if (me.mode === 'fall') { openChute(); return; }
  if (me.mode !== 'ground' && me.mode !== 'wait') return;
  const g = closestLoot(); if (g) requestTake(g, g.n);
}
function closestLoot() {
  // lo que estoy mirando (o lo más cercano)
  const list = nearby(me.pos, 2.4); if (!list.length) return null;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  let best = null, bs = -1e9;
  for (const g of list) { if (g.c) continue; const dx = g.p.x - me.pos.x, dz = g.p.z - me.pos.z, d = Math.hypot(dx, dz) || 0.01; const cat = info(g.k).cat, pri = cat === 'weapon' && ![me.inv.prim[0], me.inv.prim[1], me.inv.pistol].some(w => w && w.k === g.k) ? 1.2 : cat === 'weapon' ? -0.6 : cat === 'helmet' || cat === 'vest' || cat === 'bag' ? 0.9 : cat === 'ammo' ? 0 : 0.4; const s = (dx * fx + dz * fz) / d * 1.5 - d + pri; if (s > bs) { bs = s; best = g; } }
  return best;
}
G.closestLoot = closestLoot;

// ---------- avión y caída ----------
function planePos(mt, out = new THREE.Vector3()) {
  const P = G.plane; const t = clamp(mt * PLANE_V / P.len, 0, 1);
  return out.set(P.ax + (P.bx - P.ax) * t, PLANE_Y, P.az + (P.bz - P.az) * t);
}
G.planePos = planePos;
function setupPlane() {
  const r = mulberry(G.seed * 13 + 1), a = r() * Math.PI * 2, H = G.world.HALF * 1.25, off = (r() - 0.5) * G.world.HALF * 0.8;
  const ax = Math.cos(a) * H - Math.sin(a) * off, az = Math.sin(a) * H + Math.cos(a) * off;
  const bx = -Math.cos(a) * H - Math.sin(a) * off, bz = -Math.sin(a) * H + Math.cos(a) * off;
  G.plane = { ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), yaw: Math.atan2(-(bx - ax), -(bz - az)) };
  if (!planeMesh) { planeMesh = planeModel(); scene.add(planeMesh); }
  planeMesh.visible = true; planeMesh.rotation.y = G.plane.yaw;
}
let planeMesh = null;
function jumpOut() {
  if (me.mode !== 'plane') return;
  const mt = matchTime(); if (mt < 2) return;
  me.mode = 'fall'; me.vel.set(-Math.sin(G.plane.yaw) * 20, 0, -Math.cos(G.plane.yaw) * 20); planePos(mt, me.pos); me.pos.y -= 6;
  me.chuteOpen = false; sfx('chute'); UI.toast('🪂 Saltaste. W para bajar más rápido, F abre el paracaídas', 2600);
}
function openChute() { if (me.mode === 'fall' && me.pos.y - G.world.height(me.pos.x, me.pos.z) < 360) { me.mode = 'chute'; sfx('chute'); } }

// ---------- tiempo de partida ----------
const matchTime = () => (performance.now() - G.t0) / 1000;
G.matchTime = matchTime;

// ---------- disparos ----------
const bullets = [];
const tracerGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.85 });
const flashMat = new THREE.SpriteMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
function eyeHeight() { return me.crouch ? 1.05 : 1.6; }
function aimDir(out) {
  return out.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch));
}
function tryFire(dt) {
  const w = INV.held(me.inv);
  if (me.switchT > 0 || me.healT > 0) return;
  if (me.inv.sel === 'throw') { if (mouse.l && !me.throwHeld) { me.throwHeld = true; throwNade(); } if (!mouse.l) me.throwHeld = false; return; }
  if (!w) { if (mouse.l && me.meleeT <= 0) meleeSwing(); return; }
  const W = WEAPONS[w.k];
  if (!mouse.l) { me.trig = false; return; }
  if (me.fireT > 0) return;
  if (!W.auto || w.mode === 'single') { if (me.trig) return; }
  me.trig = true;
  if (me.reloadT > 0) { if (W.perShell && w.ammo > 0) { me.reloadT = 0; me.reloadFor = null; } else return; }
  if (w.ammo <= 0) { sfx('empty'); me.fireT = 0.25; startReload(); return; }
  w.ammo--; me.fireT = 60 / W.rpm;
  if (G.phase === 'wait' && me.inv.prim.concat([me.inv.pistol]).includes(w)) { /* en la sala de espera se recarga gratis */ }
  // origen y dirección: desde la cámara hacia lo que apunta la mira
  const sil = w.att.muzzle === 'silenciador';
  const camDir = _v.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const eye = _v3.set(me.pos.x, me.pos.y + eyeHeight(), me.pos.z);
  let aimT = G.world.raycast(camera.position, camDir, 900);
  if (!isFinite(aimT)) aimT = 900;
  const aimP = _v2.copy(camera.position).addScaledVector(camDir, aimT);
  const origin = firstPerson() ? camera.position.clone() : eye.clone().addScaledVector(_v.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)), 0.25);
  const dir = aimP.clone().sub(origin).normalize();
  const moving = Math.hypot(me.vel.x, me.vel.z) > 1;
  let spread = W.spread * (me.ads ? 0.18 : 1) * (moving ? 1.7 : 1) * (me.crouch ? 0.8 : 1) * (me.onGround ? 1 : 3) + me.bloom;
  const pellets = W.pellets || 1;
  for (let i = 0; i < pellets; i++) {
    const d = dir.clone(), s = spread * Math.PI / 180 * (W.pellets ? 1 : 0.5);
    d.x += (Math.random() - 0.5) * 2 * s; d.y += (Math.random() - 0.5) * 2 * s; d.z += (Math.random() - 0.5) * 2 * s; d.normalize();
    spawnBullet(origin, d, w.k, G.myId, true);
    if (i === 0) send('shot', { o: [origin.x, origin.y, origin.z].map(v => Math.round(v * 100) / 100), d: [d.x, d.y, d.z].map(v => Math.round(v * 1000) / 1000), w: w.k, s: sil ? 1 : 0 }, { volatile: true });
  }
  sfxShot(W.cls, sil, null);
  // retroceso
  const rk = W.recoil * (w.att.grip ? 0.72 : 1) * (w.att.muzzle === 'compensador' ? 0.82 : 1) * (me.crouch ? 0.85 : 1);
  me.recoil += rk * 0.011; me.yaw += (Math.random() - 0.5) * rk * 0.006; me.bloom = Math.min(3, me.bloom + rk * 0.12);
  flash(origin, dir);
  UI.renderAmmo();
  if (w.ammo === 0 && INV.count(me.inv, W.ammo)) setTimeout(startReload, 250);
}
let flashSprite = null, flashT = 0;
function flash(o, d) {
  if (!flashSprite) { flashSprite = new THREE.Sprite(flashMat); flashSprite.scale.setScalar(0.35); scene.add(flashSprite); }
  flashSprite.position.copy(o).addScaledVector(d, 0.9); flashSprite.visible = true; flashT = 0.04;
}
function spawnBullet(o, d, wk, owner, real) {
  const W = WEAPONS[wk], line = new THREE.Line(tracerGeo, tracerMat);
  line.position.copy(o); scene.add(line);
  bullets.push({ p: o.clone(), v: d.clone().multiplyScalar(W.vel), wk, owner, real, life: 0, dist: 0, line });
}
G.spawnBullet = spawnBullet;
// cápsula (cilindro) de un objetivo: devuelve {t, part} si el segmento la cruza
function hitCylinder(a, b, x, y, z, h, r) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
  let t = L2 > 1e-9 ? ((x - a.x) * dx + (z - a.z) * dz) / L2 : 0; t = clamp(t, 0, 1);
  const px = a.x + dx * t - x, pz = a.z + dz * t - z;
  if (px * px + pz * pz > r * r) return null;
  // entrada aproximada al cilindro
  const back = Math.sqrt(Math.max(0, r * r - (px * px + pz * pz))) / Math.sqrt(L2 || 1);
  const te = clamp(t - back, 0, 1), hy = a.y + (b.y - a.y) * te;
  if (hy < y || hy > y + h) { const hy2 = a.y + (b.y - a.y) * t; if (hy2 < y || hy2 > y + h) return null; return { t, y: hy2 - y }; }
  return { t: te, y: hy - y };
}
function targetsList() {
  // todos los cuerpos a los que se les puede pegar (menos el mío)
  const list = [];
  for (const [id, p] of G.players) if (p.alive && p.pos) list.push({ id, x: p.pos.x, y: p.pos.y, z: p.pos.z, h: p.crouch ? ME_HC : ME_H, human: true });
  for (const [id, b] of G.botViews) if (b.alive) list.push({ id, x: b.pos.x, y: b.pos.y, z: b.pos.z, h: b.crouch ? ME_HC : ME_H, bot: true });
  return list;
}
G.targetsList = targetsList;
function stepBullets(dt) {
  const tl = bullets.length ? targetsList() : null;
  for (let i = bullets.length - 1; i >= 0; i--) {
    const B = bullets[i], W = WEAPONS[B.wk];
    const a = B.p.clone(); B.v.y -= 9.8 * dt; const b = a.clone().addScaledVector(B.v, dt); const segL = a.distanceTo(b);
    const d = b.clone().sub(a).divideScalar(segL || 1);
    let tw = G.world.raycast(a, d, segL, true), hitT = tw < Infinity ? tw / segL : Infinity, hit = null;
    if (B.real) for (const T of tl) {
      if (T.id === B.owner) continue;
      const r = hitCylinder(a, b, T.x, T.y, T.z, T.h, 0.36);
      if (r && r.t < hitT) { hitT = r.t; hit = { T, y: r.y }; }
    }
    B.dist += segL * Math.min(1, hitT); B.life += dt;
    if (hitT <= 1) {
      const hp = a.clone().lerp(b, hitT);
      if (hit) {
        const T = hit.T, top = T.h, part = hit.y > top - 0.32 ? 'head' : hit.y < top * 0.48 ? 'legs' : 'body';
        const fall = B.dist > W.range ? Math.max(0.55, 1 - (B.dist - W.range) / (W.range * 3)) : 1;
        const mult = part === 'head' ? (W.cls === 'sr' ? 2.5 : 2.1) : part === 'legs' ? 0.8 : 1;
        const dmg = Math.round(W.dmg * mult * fall * 10) / 10;
        if (B.owner === G.myId) { UI.hitMarker(part === 'head'); sfx(part === 'head' ? 'head' : 'hit'); dealDamage(T.id, dmg, part, B.wk, G.myId, a); }
        else if (isHost() && B.owner.startsWith('b')) dealDamage(T.id, dmg, part, B.wk, B.owner, a);
        puff(hp, 0xb02020);
      } else puff(hp, 0xc8b898);
      removeBullet(i); continue;
    }
    B.p.copy(b); B.line.position.copy(b); B.line.lookAt(b.clone().add(d)); B.line.scale.z = Math.min(8, segL * 0.6);
    if (B.life > 2.2) removeBullet(i);
  }
}
function removeBullet(i) { scene.remove(bullets[i].line); bullets.splice(i, 1); }
// un poco de polvo/sangre donde pega
const puffs = [];
const puffGeo = new THREE.SphereGeometry(0.08, 5, 4);
function puff(p, color) {
  if (camera.position.distanceTo(p) > 120) return;
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
    m.position.copy(p); scene.add(m);
    puffs.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2), t: 0.45 });
  }
}
function stepPuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) { const P = puffs[i]; P.t -= dt; P.m.position.addScaledVector(P.v, dt); P.v.y -= 6 * dt; P.m.material.opacity = Math.max(0, P.t * 2); P.m.scale.setScalar(1 + (0.45 - P.t) * 3); if (P.t <= 0) { scene.remove(P.m); P.m.material.dispose(); puffs.splice(i, 1); } }
}
// daño: si el blanco es mío lo aplico; si es de otro le aviso; si es un bot lo aplica el host
function dealDamage(id, dmg, part, wk, by, from) {
  if (id === G.myId) { takeDamage(dmg, part, wk, by, from); return; }
  if (id.startsWith('b')) { if (isHost()) bots.damage(id, dmg, part, wk, by, from); else send('hit', { to: id, dmg, part, w: wk, by, f: from ? [from.x, from.y, from.z] : null }, { to: Arcade.ctx.hostId }); return; }
  send('hit', { to: id, dmg, part, w: wk, by, f: from ? [from.x, from.y, from.z] : null }, { to: id });
}
G.dealDamage = dealDamage;
function takeDamage(dmg, part, wk, by, from) {
  if (me.mode !== 'ground' && me.mode !== 'wait' && me.mode !== 'chute' && me.mode !== 'fall') return;
  if (me.hp <= 0) return;
  if (Arcade.admin && Arcade.admin.get('uep.god')) return;
  let d = dmg;
  const armor = part === 'head' ? me.inv.helmet : part === 'body' ? me.inv.vest : null;
  if (armor && wk !== 'zone' && wk !== 'fall') { const A = GEAR[armor.k]; d *= 1 - A.red; armor.dur -= dmg * 0.6; if (armor.dur <= 0) { if (part === 'head') me.inv.helmet = null; else me.inv.vest = null; UI.toast('🛡️ Se rompió tu ' + A.name.toLowerCase()); updateMyModel(); } UI.renderInv(); }
  me.hp = Math.max(0, me.hp - d);
  if (wk !== 'zone') { sfx('hurt'); UI.hurt(Math.min(1, d / 40)); }
  if (from) { const ang = Math.atan2(from.x - me.pos.x, from.z - me.pos.z); UI.dmgDir(ang - Math.atan2(-Math.sin(me.yaw), -Math.cos(me.yaw))); }
  if (by && by !== G.myId) me.lastHitBy = by;
  cancelHeal();
  if (me.hp <= 0) die(by, wk, part === 'head');
}
// melee
function meleeSwing() {
  const M = MELEE[me.inv.melee] || MELEE.punos; me.meleeT = 1 / M.rate; me.swing = 1; sfx('melee');
  const o = new THREE.Vector3(me.pos.x, me.pos.y + eyeHeight() - 0.2, me.pos.z), d = aimDir(new THREE.Vector3());
  const b = o.clone().addScaledVector(d, M.range);
  for (const T of targetsList()) {
    const r = hitCylinder(o, b, T.x, T.y, T.z, T.h, 0.45);
    if (r) { const part = r.y > T.h - 0.32 ? 'head' : 'body'; dealDamage(T.id, M.dmg * (part === 'head' ? 1.5 : 1), part, me.inv.melee, G.myId, o); UI.hitMarker(part === 'head'); sfx(me.inv.melee === 'sarten' ? 'pan' : 'hit'); send('fx', { k: 'melee', p: [o.x, o.y, o.z] }, { volatile: true }); return; }
  }
}
// granadas
const nades = [];
const nadeGeo = new THREE.SphereGeometry(0.09, 8, 6);
function throwNade() {
  const k = me.inv.throwSel; if (!k || !INV.takeBag(me.inv, k, 1)) return;
  const d = aimDir(new THREE.Vector3()); d.y += 0.18; d.normalize();
  const p = new THREE.Vector3(me.pos.x, me.pos.y + eyeHeight(), me.pos.z).addScaledVector(d, 0.6);
  const v = d.multiplyScalar(19).add(new THREE.Vector3(me.vel.x * 0.5, 0, me.vel.z * 0.5));
  const id = G.myId + 'n' + (dropN++);
  spawnNade(id, k, p, v, THROWS[k].fuse, G.myId);
  send('nade', { id, k, p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], f: THROWS[k].fuse });
  sfx('pin'); me.swing = 1;
  if (!INV.count(me.inv, k)) { const ks = Object.keys(THROWS).filter(q => INV.count(me.inv, q)); me.inv.throwSel = ks[0] || null; if (!ks.length) me.inv.sel = me.inv.prim[0] ? 'p0' : me.inv.prim[1] ? 'p1' : me.inv.pistol ? 'pistol' : 'melee'; }
  afterInvChange();
}
function spawnNade(id, k, p, v, fuse, by) {
  const m = new THREE.Mesh(nadeGeo, new THREE.MeshLambertMaterial({ color: k === 'granada' ? 0x3d4a2c : 0x5a6a73 })); m.position.copy(p); scene.add(m);
  nades.push({ id, k, p: p.clone(), v: v.clone(), t: fuse, by, m });
}
G.spawnNade = spawnNade;
const smokes = [];
function stepNades(dt) {
  for (let i = nades.length - 1; i >= 0; i--) {
    const n = nades[i]; n.t -= dt; n.v.y -= 14 * dt;
    const L = n.v.length() * dt;
    if (L > 0) { const d = n.v.clone().normalize(), t = G.world.raycast(n.p, d, L + 0.1); if (t < L + 0.1) { // rebote
      const gy = G.world.groundAt(n.p.x, n.p.z, n.p.y + 0.2);
      if (n.p.y - gy < 0.3 && n.v.y < 0) { n.v.y *= -0.3; n.v.x *= 0.6; n.v.z *= 0.6; } else { n.v.x *= -0.4; n.v.z *= -0.4; n.v.y *= 0.5; }
    } else n.p.addScaledVector(n.v, dt); }
    const g = G.world.groundAt(n.p.x, n.p.z, n.p.y + 0.2); if (n.p.y < g + 0.09) { n.p.y = g + 0.09; n.v.multiplyScalar(0.7); n.v.y = Math.abs(n.v.y) * 0.3; }
    n.m.position.copy(n.p);
    if (n.t <= 0) { explode(n); scene.remove(n.m); nades.splice(i, 1); }
  }
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i]; s.t -= dt; const k = Math.min(1, (22 - s.t) / 2.5);
    s.parts.forEach((m, j) => { m.scale.setScalar((3 + j % 3) * k); m.material.opacity = Math.min(0.85, s.t / 3) * 0.85; m.position.y += dt * 0.08; });
    if (s.t <= 0) { s.parts.forEach(m => scene.remove(m)); smokes.splice(i, 1); }
  }
}
const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(235,235,235,1)'); g.addColorStop(1, 'rgba(235,235,235,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function explode(n) {
  if (n.k === 'humo') {
    sfx('smoke', n.p);
    const parts = [];
    for (let j = 0; j < 14; j++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xd8d8d8, transparent: true, depthWrite: false })); s.position.set(n.p.x + (Math.random() - 0.5) * 6, n.p.y + 0.5 + Math.random() * 2.5, n.p.z + (Math.random() - 0.5) * 6); scene.add(s); parts.push(s); }
    smokes.push({ p: n.p.clone(), t: 22, parts }); G.smokes = smokes; return;
  }
  sfx('boom', n.p); boomFx(n.p);
  const R = 8;
  const hurt = (id, x, y, z) => {
    const d = Math.hypot(x - n.p.x, y + 0.9 - n.p.y, z - n.p.z); if (d > R) return;
    if (!G.world.visible(n.p.clone().setY(n.p.y + 0.3), new THREE.Vector3(x, y + 1, z))) return;
    const dmg = 130 * Math.pow(1 - d / R, 1.3); if (dmg < 1) return;
    dealDamage(id, dmg, 'nade', 'granada', n.by, n.p);
  };
  if (me.mode === 'ground' || me.mode === 'wait') { const d = Math.hypot(me.pos.x - n.p.x, me.pos.y + 0.9 - n.p.y, me.pos.z - n.p.z); if (d <= R && G.world.visible(n.p.clone().setY(n.p.y + 0.3), new THREE.Vector3(me.pos.x, me.pos.y + 1, me.pos.z))) takeDamage(130 * Math.pow(1 - d / R, 1.3), 'nade', 'granada', n.by, n.p); }
  if (isHost()) for (const b of bots.list) if (b.alive) hurt(b.id, b.pos.x, b.pos.y, b.pos.z);
  const dd = camera.position.distanceTo(n.p); if (dd < 40) shake = Math.max(shake, (1 - dd / 40) * 0.6);
}
let shake = 0;
function boomFx(p) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.9 }));
  m.position.copy(p); scene.add(m); const t0 = performance.now();
  const tick = () => { const k = (performance.now() - t0) / 450; if (k >= 1) { scene.remove(m); return; } m.scale.setScalar(1 + k * 6); m.material.opacity = 0.9 * (1 - k); requestAnimationFrame(tick); }; tick();
  for (let i = 0; i < 3; i++) puff(p.clone().add(new THREE.Vector3(0, 0.5, 0)), 0x555555);
}

// ---------- muerte ----------
function die(by, wk, hs) {
  if (me.mode === 'dead' || me.mode === 'spect') return;
  me.hp = 0; cancelHeal();
  if (G.phase === 'wait') { me.mode = 'dead'; me.waitRespawn = 2.5; UI.toast('💀 Reaparecés en un toque…', 2000); send('dead', { id: G.myId, by, w: wk, hs: hs ? 1 : 0, wait: 1 }); return; }
  me.mode = 'dead'; me.deadAt = performance.now();
  // mi caja con todo lo que tenía
  const items = INV.dumpAll(me.inv), cid = 'C' + G.myId + (dropN++);
  const crate = makeCrate(cid, { x: me.pos.x, y: me.pos.y, z: me.pos.z }, items.map((it, i) => ({ id: cid + ':' + i, ...it })), G.myName);
  send('crate', { id: cid, p: [me.pos.x, me.pos.y, me.pos.z], n: G.myName, items: [...crate.items].map(id => strip(G.ground.get(id))) });
  const place = countAlive();
  send('dead', { id: G.myId, by, w: wk, hs: hs ? 1 : 0 });
  onDeath(G.myId, by, wk, hs);
  G.place = place;
  me.inv = INV.newInventory(); updateMyModel();
  UI.showDeath(place, by ? nameOf(by) : null, G.kills);
  spectTarget = by && by !== G.myId ? by : null;
  releaseLock();
}
function makeCrate(cid, p, items, name) {
  const m = crateModel(); const gy = G.world.groundAt(p.x, p.z, p.y + 0.5); m.position.set(p.x, gy, p.z); scene.add(m);
  const c = { id: cid, p: { x: p.x, y: gy, z: p.z }, items: new Set(), mesh: m, name };
  G.crates.set(cid, c);
  for (const it of items) { const g = { ...it, p: { x: p.x, y: gy + 0.3, z: p.z }, c: cid }; G.ground.set(g.id, g); const ck = cellKey(p.x, p.z); let s = cellIdx.get(ck); if (!s) cellIdx.set(ck, s = new Set()); s.add(g.id); g.ck = ck; c.items.add(g.id); }
  if (!c.items.size) { scene.remove(m); G.crates.delete(cid); }
  return c;
}
G.makeCrate = makeCrate;
function onDeath(id, by, wk, hs) {
  (G.deaths = G.deaths || []).push(wk);
  const killer = by ? nameOf(by) : null, victim = nameOf(id);
  const wn = wk === 'zone' ? 'la zona' : wk === 'fall' ? 'una caída' : wk === 'granada' ? 'granada' : wk ? (info(wk) ? info(wk).name : wk) : '';
  UI.feed(killer && by !== id ? `<b>${esc(killer)}</b> <i>${esc(wn)}${hs ? ' 🎯' : ''}</i> ${esc(victim)}` : `${esc(victim)} <i>murió por ${esc(wn || 'algo')}</i>`);
  if (by === G.myId && id !== G.myId) { G.kills++; sfx('kill'); UI.toast(`🎯 Eliminaste a ${esc(victim)}`, 1800); }
  const p = G.players.get(id); if (p) p.alive = false;
  if (spectTarget === id) spectTarget = by && by !== id ? by : null;
  UI.renderTop();
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function countAlive() {
  let n = (me.mode !== 'dead' && me.mode !== 'spect' && G.phase === 'match') ? 1 : 0;
  for (const p of G.players.values()) if (p.alive && p.inMatch) n++;
  for (const b of G.botViews.values()) if (b.alive) n++;
  return n;
}
G.countAlive = countAlive;
let spectTarget = null;
function nextSpect() {
  const ids = [...G.players.entries()].filter(([, p]) => p.alive).map(([id]) => id).concat([...G.botViews.entries()].filter(([, b]) => b.alive).map(([id]) => id));
  if (!ids.length) return; const i = ids.indexOf(spectTarget); spectTarget = ids[(i + 1) % ids.length]; me.mode = 'spect'; UI.hideDeath();
}
G.nextSpect = nextSpect;

// ---------- bots (los maneja el host) ----------
const bots = createBots({ G, THREE, scene, addGround, makeCharacter, animateCharacter, setGear, setHeld, send, sfxShot, spawnBullet, dealDamage, onDeath, makeCrate, strip, hostTake, nearby, matchTime, planePos, spawnNade, info });
G.bots = bots;

// ---------- jugadores remotos ----------
function remoteOf(id) {
  let p = G.players.get(id);
  if (!p) {
    const pl = (Arcade.players || []).find(q => q.id === id);
    p = { id, name: pl ? pl.name : 'Jugador', slot: pl ? pl.slot : 1, buf: [], pos: new THREE.Vector3(), yaw: 0, alive: true, inMatch: G.phase === 'match', ch: makeCharacter(pl ? pl.slot : 1), last: 0, label: null };
    scene.add(p.ch); G.players.set(id, p);
    p.label = UI.nameSprite(p.name); scene.add(p.label);
  }
  return p;
}
function updateRemotes(dt) {
  const now = performance.now();
  for (const p of G.players.values()) {
    const B = p.buf; if (!B.length) { p.ch.visible = false; p.label.visible = false; continue; }
    const t = now - 110; let s = B[B.length - 1].s, k = 1, a = null;
    for (let i = B.length - 1; i > 0; i--) if (B[i - 1].t <= t) { a = B[i - 1].s; s = B[i].s; k = clamp((t - B[i - 1].t) / Math.max(1, B[i].t - B[i - 1].t), 0, 1); break; }
    const x = a ? lerp(a.x, s.x, k) : s.x, y = a ? lerp(a.y, s.y, k) : s.y, z = a ? lerp(a.z, s.z, k) : s.z;
    p.pos.set(x, y, z); p.yaw = a ? lerpAng(a.ry, s.ry, k) : s.ry;
    const f = s.f || 0; p.crouch = !!(f & 1); p.alive = !(f & 16) && s.m !== 'dead';
    const vis = p.alive && s.m !== 'plane' && now - p.last < 5000;
    p.ch.visible = vis; p.ch.position.set(x, y, z); p.ch.rotation.y = p.yaw;
    setHeld(p.ch, s.h, s.a); setGear(p.ch, s.g ? s.g[0] : 0, s.g ? s.g[1] : 0, s.g ? s.g[2] : 0);
    animateCharacter(p.ch, { move: Math.min(1, (s.sp || 0) / 4), speed: s.sp || 0, crouch: p.crouch, pitch: s.rx || 0, air: !!(f & 2), chute: !!(f & 4), dive: !!(f & 8), swing: s.sw || 0 }, dt);
    p.label.visible = vis && G.phase === 'wait'; p.label.position.set(x, y + 2.25, z);
  }
}

// ---------- mensajes ----------
function setupNet() {
  Arcade.on('st', (s, from) => {
    const p = remoteOf(from); const now = performance.now();
    p.buf.push({ t: now, s }); if (p.buf.length > 12) p.buf.shift(); p.last = now;
    if (s.m && s.m !== 'dead') p.inMatch = G.phase === 'match' && s.m !== 'wait';
  });
  Arcade.on('cfg', (d, from) => { if (from !== Arcade.ctx.hostId || !d) return; Object.assign(G.cfg, d.cfg || {}); UI.renderCfg(); });
  Arcade.on('go', (d, from) => { if (from !== Arcade.ctx.hostId || !d) return; Object.assign(G.cfg, d.cfg); startMatch(d.seed, d.mt); });
  Arcade.on('clk', (d, from) => { if (from !== Arcade.ctx.hostId || G.phase !== 'match') return; const want = performance.now() - d.mt * 1000; if (Math.abs(want - G.t0) > 250) G.t0 += (want - G.t0) * 0.5; });
  Arcade.on('shot', (d, from) => {
    if (!d || !WEAPONS[d.w]) return;
    const o = new THREE.Vector3(...d.o), dir = new THREE.Vector3(...d.d);
    spawnBullet(o, dir, d.w, from, false); sfxShot(WEAPONS[d.w].cls, !!d.s, o);
  });
  Arcade.on('hit', (d, from) => {
    if (!d) return;
    const f = d.f ? new THREE.Vector3(...d.f) : null, dmg = clamp(+d.dmg || 0, 0, 300);
    const by = from === Arcade.ctx.hostId && typeof d.by === 'string' && d.by.startsWith('b') ? d.by : from;
    if (d.to === G.myId) takeDamage(dmg, d.part, d.w, by, f);
    else if (isHost() && typeof d.to === 'string' && d.to.startsWith('b')) bots.damage(d.to, dmg, d.part, d.w, by, f);
  });
  Arcade.on('dead', (d, from) => {
    if (!d) return;
    if (d.wait) { UI.feed(`${esc(nameOf(d.id))} <i>reaparece</i>`); return; }
    onDeath(d.id, d.by, d.w, d.hs);
  });
  Arcade.on('crate', d => { if (!d || G.crates.has(d.id)) return; makeCrate(d.id, { x: d.p[0], y: d.p[1], z: d.p[2] }, d.items.map(unstrip), d.n); });
  Arcade.on('take', (d, from) => {
    if (!isHost() || !d) return; const g = G.ground.get(d.id);
    if (!g) { send('gone', { id: d.id, by: null, n: 0 }, { to: from }); return; }
    hostTake(d.id, Math.max(1, d.n | 0), from);
  });
  Arcade.on('gone', d => {
    if (!d) return; const g = G.ground.get(d.id);
    if (d.by === G.myId && g) { const copy = { ...g }; if (d.left != null) g.n = d.left; else removeGround(d.id); pending.delete(d.id); if (d.n) grant(copy, d.n, null); return; }
    pending.delete(d.id);
    if (!g) return; if (d.left != null) g.n = d.left; else removeGround(d.id);
    UI.renderInv();
  });
  Arcade.on('add', d => { if (!d || !Array.isArray(d.items)) return; for (const it of d.items) addGround(unstrip(it), false); UI.renderInv(); });
  Arcade.on('nade', (d, from) => { if (!d) return; spawnNade(d.id, d.k, new THREE.Vector3(...d.p), new THREE.Vector3(...d.v), d.f, from); });
  Arcade.on('fx', d => { if (d && d.k === 'melee') sfx('melee', { x: d.p[0], y: d.p[1], z: d.p[2] }); });
  Arcade.on('bots', (d, from) => { if (from === Arcade.ctx.hostId && !isHost()) bots.applySnapshot(d); });
  Arcade.on('bdead', (d, from) => { if (from === Arcade.ctx.hostId && !isHost()) bots.applyDeath(d); });
  Arcade.on('win', (d, from) => { if (from === Arcade.ctx.hostId && d) showWin(d); });
  Arcade.on('hi', (d, from) => {
    if (!isHost()) return;
    send('cfg', { cfg: G.cfg }, { to: from });
    if (G.phase === 'match' || G.phase === 'count') send('go', { seed: G.seed, cfg: G.cfg, mt: matchTime() }, { to: from });
  });
  Arcade.onPlayerLeft(id => {
    const p = G.players.get(id); if (!p) return;
    if (p.alive && G.phase === 'match') UI.feed(`${esc(p.name)} <i>se fue</i>`);
    scene.remove(p.ch); scene.remove(p.label); G.players.delete(id); UI.renderTop();
  });
  Arcade.onHostChanged(id => {
    const was = G.isHost; G.isHost = id === G.myId;
    if (G.isHost && !was) { bots.adopt(); UI.toast('👑 Ahora sos el host', 2000); }
    UI.renderCfg();
  });
}

// ---------- flujo de la partida ----------
function placeInWait() {
  const W = G.world.WAIT, a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 14;
  me.pos.set(W.x + Math.cos(a) * r, 0, W.z + Math.sin(a) * r); me.pos.y = G.world.groundAt(me.pos.x, me.pos.z) + 0.1;
  me.vel.set(0, 0, 0); me.mode = 'wait'; me.hp = 100; me.yaw = a + Math.PI;
}
export function hostStart() {
  if (!isHost() || G.phase !== 'wait') return;
  const seed = Math.floor(Math.random() * 1e9);
  send('go', { seed, cfg: G.cfg, mt: -10 });
  startMatch(seed, -10);
}
G.hostStart = hostStart;
function startMatch(seed, mt) {
  UI.closeAll(); UI.showLoading('Armando la isla…');
  setTimeout(() => {
    buildWorld(seed, G.cfg.size);
    G.t0 = performance.now() - mt * 1000;
    G.phase = mt < 0 ? 'count' : 'match';
    setupPlane();
    me.inv = INV.newInventory(); me.hp = 100; me.boost = 0; G.kills = 0; G.winner = null; G.place = 0;
    for (const p of G.players.values()) { p.alive = true; p.inMatch = true; }
    if (isHost()) bots.spawnAll(G.cfg.bots, G.cfg.dif, seed);
    me.mode = mt > 5 ? 'spect' : 'plane'; planePos(Math.max(0, mt), me.pos);
    updateMyModel(); UI.hideLoading(); UI.renderTop(); UI.hideDeath();
    if (me.mode === 'spect') UI.toast('La partida ya empezó: mirás como espectador', 3000);
  }, 50);
}
function resetToWait() {
  G.phase = 'wait'; G.winner = null; bots.clear();
  for (const p of G.players.values()) { p.alive = true; p.inMatch = false; }
  for (const b of bullets.splice(0)) scene.remove(b.line);
  if (planeMesh) planeMesh.visible = false;
  buildWorld(G.seed, G.cfg.size); me.inv = INV.newInventory(); placeInWait(); updateMyModel();
  UI.hideDeath(); UI.renderTop(); UI.renderCfg();
}
G.resetToWait = resetToWait;
G.dbg = () => ({ mouse: { ...mouse }, locked, open: UI.anyOpen(), sw: me.switchT, fireT: me.fireT, mode: me.mode, held: INV.heldKey(me.inv), trig: me.trig });
// para pruebas: adelantar la partida sin dibujar
G.sim = sec => { const t = performance.now(); for (let i = 0; i < sec * 20; i++) { G.t0 -= 50; if (G.phase === 'count' && matchTime() >= 0) G.phase = 'match'; stepMe(0.05); stepBullets(0.05); stepNades(0.05); if (isHost()) bots.step(0.05); checkEnd(); } return performance.now() - t; };
function checkEnd() {
  if (!isHost() || G.phase !== 'match' || G.winner || G.noEnd) return;
  if (matchTime() < 5) return;
  const humans = [];
  if (me.mode !== 'dead' && me.mode !== 'spect') humans.push(G.myId);
  for (const [id, p] of G.players) if (p.alive && p.inMatch) humans.push(id);
  const botsAlive = bots.list.filter(b => b.alive);
  const total = humans.length + botsAlive.length;
  if (total <= 1 || humans.length === 0) {
    const w = humans.length === 1 && botsAlive.length === 0 ? { id: humans[0], name: nameOf(humans[0]), human: true } : humans.length === 0 && botsAlive.length ? { id: botsAlive[0].id, name: botsAlive.length === 1 ? botsAlive[0].name : null, human: false, bots: botsAlive.length } : { id: null, name: null };
    send('win', w); showWin(w);
  }
}
function showWin(w) {
  if (G.winner) return; G.winner = w; G.phase = 'end'; releaseLock();
  const mine = w.id === G.myId;
  UI.showEnd(w, mine, G.kills, mine ? 1 : G.place || countAlive() + 1);
  if (!G.online) return; // solo: la pantalla final vuelve sola a la sala de espera
  if (isHost()) setTimeout(() => Arcade.end({ winners: w.human && w.id ? [w.id] : [], text: w.human && w.id ? `👑 ${w.name} quedó último en pie` : 'Ganaron los bots esta vez' }), 10000);
}

// ---------- simulación de mi personaje ----------
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
function firstPerson() { return me.mode === 'ground' || me.mode === 'wait' ? (me.view === 'fpp' || me.adsK > 0.5) : false; }
function moveInput() {
  let f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), s = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
  if (UI.touch.move) { f = -UI.touch.move.y; s = UI.touch.move.x; }
  if (UI.anyOpen() && !UI.invOpen()) { f = 0; s = 0; }
  return { f, s };
}
function stepMe(dt) {
  const W = G.world; if (!W) return;
  // mirar
  const sens = 0.0022 * opts.sens * (me.ads ? 0.6 / Math.max(1, adsZoom() * 0.6) : 1);
  me.yaw -= mouse.dx * sens; me.pitch -= mouse.dy * sens * (opts.invertY ? -1 : 1); mouse.dx = mouse.dy = 0;
  if (UI.touch.look) { me.yaw -= UI.touch.look.dx * 0.005 * opts.sens; me.pitch -= UI.touch.look.dy * 0.005 * opts.sens; UI.touch.look.dx = UI.touch.look.dy = 0; }
  // retroceso que se recupera solo
  me.pitch += me.recoil * dt * 14; me.recoil *= Math.pow(0.0005, dt); me.bloom *= Math.pow(0.05, dt);
  me.pitch = clamp(me.pitch, -1.45, 1.45);
  const mi = moveInput();
  _fwd.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); _right.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
  const mt = matchTime();
  if (me.mode === 'plane') {
    planePos(mt, me.pos); if (mt > 2 && mt * PLANE_V >= G.plane.len - 5) jumpOut(); if (mt * PLANE_V > G.plane.len) jumpOut();
    return;
  }
  if (me.mode === 'dead' || me.mode === 'spect') {
    if (G.phase === 'wait' && me.mode === 'dead') { me.waitRespawn -= dt; if (me.waitRespawn <= 0) { placeInWait(); me.hp = 100; } }
    return;
  }
  if (me.mode === 'fall' || me.mode === 'chute') {
    const chute = me.mode === 'chute', gy = W.groundAt(me.pos.x, me.pos.z, me.pos.y);
    const dive = !chute && mi.f > 0 && me.pitch < -0.5;
    const vyT = chute ? (mi.f > 0 ? -7.5 : -4.8) : dive ? -66 : -46;
    const hMax = chute ? (mi.f > 0 ? 12 : 7) : dive ? 30 : 20;
    me.vel.y += (vyT - me.vel.y) * Math.min(1, dt * (chute ? 2 : 1.2));
    const want = _v.copy(_fwd).multiplyScalar(mi.f).addScaledVector(_right, mi.s);
    if (want.lengthSq() > 1) want.normalize();
    const hv = _v2.set(me.vel.x, 0, me.vel.z);
    hv.lerp(want.multiplyScalar(hMax), Math.min(1, dt * (chute ? 0.9 : 0.6)));
    if (!chute && mi.f === 0 && mi.s === 0) hv.multiplyScalar(Math.pow(0.6, dt));
    me.vel.x = hv.x; me.vel.z = hv.z;
    me.pos.addScaledVector(me.vel, dt);
    if (!chute && me.pos.y - gy < 120) { me.mode = 'chute'; sfx('chute'); }
    if (me.pos.y <= gy + 0.05) { me.pos.y = gy; me.mode = 'ground'; me.vel.set(me.vel.x * 0.2, 0, me.vel.z * 0.2); sfx('land'); if (G.phase === 'match') UI.toast('¡A buscar armas!', 1500); }
    setLoops(0, chute ? 0.25 : 0.9);
    return;
  }
  // en el piso
  const held = INV.held(me.inv);
  me.ads = !!(mouse.r || UI.touch.ads) && !!held && me.switchT <= 0 && me.reloadT <= 0 && !me.swim && !UI.anyOpen();
  me.adsK += ((me.ads ? 1 : 0) - me.adsK) * Math.min(1, dt * 14);
  me.sprint = !!K.ShiftLeft && mi.f > 0 && !me.ads && !me.crouch && me.healT <= 0 && me.reloadT <= 0;
  let speed = me.sprint ? 6.3 : me.crouch ? 2.5 : 4.6;
  if (me.ads) speed = Math.min(speed, me.crouch ? 1.8 : 3); if (me.healT > 0) speed = Math.min(speed, 2.2);
  if (me.boost > 60) speed *= 1.06;
  const water = W.height(me.pos.x, me.pos.z) < WATER_Y - 1.25 && me.pos.y < WATER_Y - 0.6;
  me.swim = water; if (me.swim) { speed = 2.8; me.crouch = false; }
  const want = _v.copy(_fwd).multiplyScalar(mi.f).addScaledVector(_right, mi.s);
  if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(speed);
  const acc = me.onGround || me.swim ? 40 : 7;
  me.vel.x += clamp(want.x - me.vel.x, -acc * dt, acc * dt); me.vel.z += clamp(want.z - me.vel.z, -acc * dt, acc * dt);
  if (me.swim) { me.vel.y += ((WATER_Y - 1.2 - me.pos.y) * 4 - me.vel.y) * Math.min(1, dt * 5); }
  else {
    if ((K.Space || UI.touch.jump) && me.onGround && !me.jumpHeld) { if (me.crouch) me.crouch = false; else { me.vel.y = 5.4; sfx('jump'); } me.jumpHeld = true; }
    if (!K.Space && !UI.touch.jump) me.jumpHeld = false;
    me.vel.y -= 15 * dt;
  }
  const vy0 = me.vel.y;
  const r = W.collide(me.pos, me.vel, ME_R, me.crouch ? ME_HC : ME_H, dt);
  if (r.onGround) {
    if (!me.onGround && vy0 < -4) sfx('land');
    if (!me.onGround && vy0 < -12 && G.phase !== 'wait') takeDamage((-vy0 - 12) * 8, 'fall', 'fall', null, null);
    me.vel.y = 0;
  }
  me.onGround = r.onGround;
  // pasos
  const hs = Math.hypot(me.vel.x, me.vel.z);
  if (me.onGround && hs > 1.5 && !me.crouch) { me.stepT -= dt * hs; if (me.stepT <= 0) { me.stepT = 2.2; sfx('step'); } }
  // timers de armas
  me.fireT -= dt; me.meleeT -= dt; me.swing = Math.max(0, me.swing - dt * 4);
  if (me.switchT > 0) me.switchT -= dt;
  if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) finishReload(); }
  if (me.healT > 0) { me.healT -= dt; if (me.healT <= 0) finishHeal(); }
  if (IS_TOUCH) mouse.l = UI.touch.fire;
  if (!UI.anyOpen() && !me.swim && (locked || IS_TOUCH || G.testFire)) tryFire(dt);
  // en la sala de espera la munición no se acaba
  if (G.phase === 'wait' && held && INV.count(me.inv, WEAPONS[held.k].ammo) < 30) INV.addBag(me.inv, WEAPONS[held.k].ammo, 30);
  // aguante (boost): cura de a poco y se gasta
  if (me.boost > 0) { me.boost = Math.max(0, me.boost - dt * 0.7); if (me.hp < 100 && me.hp > 0) me.hp = Math.min(100, me.hp + dt * (me.boost > 60 ? 1.2 : me.boost > 20 ? 0.8 : 0.4)); }
  // zona
  if (G.phase === 'match') {
    const z = G.zone.at(mt);
    if (Math.hypot(me.pos.x - z.x, me.pos.z - z.z) > z.r) { me.zoneT += dt; takeDamage(z.dps * dt, 'zone', 'zone', null, null); if (me.zoneT > 1) { me.zoneT = 0; sfx('zone'); } }
  }
  setLoops(0, 0);
}
function adsZoom() { const w = INV.held(me.inv); if (!w) return 1; const s = w.att.scope; return s ? ATTS[s].zoom : 1.15; }
G.adsZoom = adsZoom;

// ---------- cámara ----------
const camTarget = new THREE.Vector3();
let camDist = 3.2;
function updateCamera(dt) {
  const W = G.world; if (!W) return;
  let fov = opts.fov;
  let target = null, yaw = me.yaw, pitch = me.pitch;
  if (me.mode === 'spect' || (me.mode === 'dead' && G.phase !== 'wait')) {
    // espectador: sigue a alguien
    let t = spectTarget && (G.players.get(spectTarget) || G.botViews.get(spectTarget));
    if (!t || !t.alive) { t = [...G.players.values()].find(p => p.alive) || [...G.botViews.values()].find(b => b.alive); if (t) spectTarget = t.id; }
    if (t) { target = camTarget.set(t.pos.x, t.pos.y + 1.6, t.pos.z); yaw = t.yaw; pitch = -0.25; }
    else target = camTarget.set(me.pos.x, me.pos.y + 3, me.pos.z);
    vm.visible = false;
    placeOrbit(target, yaw, pitch, 4.5);
  } else if (me.mode === 'plane') {
    target = camTarget.copy(me.pos); placeOrbit(target, me.yaw, me.pitch - 0.25, 42); vm.visible = false;
  } else if (me.mode === 'fall' || me.mode === 'chute') {
    target = camTarget.set(me.pos.x, me.pos.y + 1.2, me.pos.z); placeOrbit(target, me.yaw, me.pitch, me.mode === 'chute' ? 7 : 5); vm.visible = false;
  } else {
    const eye = camTarget.set(me.pos.x, me.pos.y + (me.swim ? 1.5 : eyeHeight()), me.pos.z);
    if (firstPerson()) {
      camera.position.copy(eye).addScaledVector(_fwd, 0.12);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      const z = me.adsK > 0.5 ? adsZoom() : 1; fov = opts.fov / (me.adsK > 0.5 ? Math.max(1.15, z) : 1);
      vm.visible = !me.swim && me.adsK < 0.95 || (me.adsK >= 0.95 && z < 3.5);
    } else {
      // tercera persona: atrás y a la derecha, sin atravesar paredes
      const back = _v.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const side = _v2.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const pivot = eye.clone().addScaledVector(side, 0.55).add(new THREE.Vector3(0, 0.22, 0));
      const d = back.clone(); const want = 3.1;
      const hit = W.raycast(pivot, d, want + 0.3);
      camDist = Math.min(want, isFinite(hit) ? Math.max(0.4, hit - 0.3) : want);
      camera.position.copy(pivot).addScaledVector(d, camDist);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      vm.visible = false;
    }
  }
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.5); }
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 18); camera.updateProjectionMatrix(); }
  // arma en primera persona: balanceo + mira
  if (vm.visible && vm.userData.m) {
    const t = performance.now() / 1000, hs = Math.hypot(me.vel.x, me.vel.z), bob = Math.sin(t * hs * 1.6) * 0.012 * Math.min(1, hs / 4) * (1 - me.adsK);
    const w = INV.held(me.inv), pistol = w && WEAPONS[w.k].cls === 'pistol';
    const sightY = w ? (w.att.scope ? 0.125 : pistol ? 0.08 : 0.1) : 0;
    const hip = new THREE.Vector3(0.13, -0.13 + bob, -0.3), ads = new THREE.Vector3(0, -sightY * 0.45, w && w.att.scope ? -0.16 : -0.21);
    vm.position.lerpVectors(hip, ads, me.adsK);
    vm.position.z += me.recoil * 0.6 + (me.fireT > 0 ? 0.01 : 0); vm.position.y -= me.switchT * 0.4 + (me.reloadT > 0 ? 0.08 : 0) + (me.healT > 0 ? 0.3 : 0);
    vm.rotation.set(me.swing * -0.8, 0, 0);
  }
  // fog y distancia según altura
  const alt = camera.position.y - W.height(camera.position.x, camera.position.z);
  const farQ = opts.quality >= 1 ? 1 : 0.7;
  scene.fog.near = (alt > 60 ? 400 : 160) * farQ; scene.fog.far = (alt > 60 ? 1700 : 700) * farQ;
  // sombra que sigue a la cámara
  sun.target.position.set(camera.position.x, 0, camera.position.z); sun.position.set(camera.position.x + 60, 160, camera.position.z + 40);
  setListener(camera.position.x, camera.position.y, camera.position.z, yaw);
  G.camPos = camera.position;
}
function placeOrbit(target, yaw, pitch, dist) {
  const back = _v.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.position.copy(target).addScaledVector(back, dist);
  const gy = G.world.height(camera.position.x, camera.position.z) + 0.5; if (camera.position.y < gy) camera.position.y = gy;
  camera.lookAt(target);
}

// ---------- mi modelo en el mundo ----------
function updateMyCharacter(dt) {
  const ch = me.ch; if (!ch) return;
  const show = me.mode !== 'plane' && me.mode !== 'dead' && me.mode !== 'spect' && !firstPerson();
  ch.visible = show;
  if (!show) return;
  ch.position.copy(me.pos); if (me.swim) ch.position.y = me.pos.y + 0.1;
  ch.rotation.y = me.yaw;
  const hs = Math.hypot(me.vel.x, me.vel.z);
  animateCharacter(ch, { move: Math.min(1, hs / 4), speed: hs, crouch: me.crouch, pitch: me.pitch, air: !me.onGround && me.mode === 'ground', chute: me.mode === 'chute', dive: me.mode === 'fall', swing: me.swing }, dt);
}

// ---------- red: mandar mi estado ----------
let sendT = 0, clkT = 0;
function sendState(dt) {
  sendT -= dt; if (sendT > 0) return; sendT = 1 / 15;
  if (!G.online) return;
  const w = INV.held(me.inv);
  const f = (me.crouch ? 1 : 0) | (!me.onGround ? 2 : 0) | (me.mode === 'chute' ? 4 : 0) | (me.mode === 'fall' ? 8 : 0) | (me.mode === 'dead' || me.mode === 'spect' ? 16 : 0) | (me.ads ? 32 : 0);
  const r2 = v => Math.round(v * 100) / 100;
  Arcade.send('st', {
    x: r2(me.pos.x), y: r2(me.pos.y + (me.swim ? 0.1 : 0)), z: r2(me.pos.z), ry: r2(me.yaw), rx: r2(me.pitch), f, m: me.mode, sp: r2(Math.hypot(me.vel.x, me.vel.z)),
    h: INV.heldKey(me.inv), a: w ? w.att : null, g: [me.inv.helmet ? GEAR[me.inv.helmet.k].lvl : 0, me.inv.vest ? GEAR[me.inv.vest.k].lvl : 0, me.inv.bag ? GEAR[me.inv.bag.k].lvl : 0], sw: r2(me.swing),
  }, { volatile: true });
  if (isHost() && G.phase === 'match') { clkT -= 1 / 15; if (clkT <= 0) { clkT = 3; Arcade.send('clk', { mt: matchTime() }, { volatile: true }); } }
}

// ---------- zona (dibujo) ----------
let zoneMesh = null;
function updateZoneMesh() {
  if (!zoneMesh) {
    zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0x3a7bff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    scene.add(zoneMesh);
  }
  if (G.phase !== 'match' && G.phase !== 'end') { zoneMesh.visible = false; return; }
  const z = G.zone.at(matchTime()); zoneMesh.visible = z.state !== 'pre';
  zoneMesh.position.set(z.x, 150, z.z); zoneMesh.scale.set(Math.max(0.1, z.r), 600, Math.max(0.1, z.r));
}

// ---------- bucle ----------
let last = performance.now(), fpsAvg = 60;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; fpsAvg = fpsAvg * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
  if (!G.world) return;
  // cuenta regresiva antes del avión
  if (G.phase === 'count' && matchTime() >= 0) { G.phase = 'match'; sfx('go'); UI.toast('✈️ ¡Saltá cuando quieras con F!', 3000); }
  if (G.phase === 'count') { const s = Math.ceil(-matchTime()); if (s !== lastCount) { lastCount = s; sfx('countdown'); } }
  if (G.phase === 'count' || G.phase === 'match' || G.phase === 'end') {
    if (planeMesh) { const mt = Math.max(0, matchTime()); planePos(mt, planeMesh.position); planeMesh.visible = mt * PLANE_V < G.plane.len; }
    setLoops(me.mode === 'plane' ? 1 : planeMesh && planeMesh.visible ? Math.max(0, 1 - camera.position.distanceTo(planeMesh.position) / 500) * 0.6 : 0, me.mode === 'fall' ? 0.9 : me.mode === 'chute' ? 0.25 : 0);
  }
  const tA = performance.now();
  stepMe(dt);
  stepBullets(dt); stepNades(dt); stepPuffs(dt);
  if (flashSprite && flashT > 0) { flashT -= dt; if (flashT <= 0) flashSprite.visible = false; }
  if (isHost()) bots.step(dt); bots.render(dt);
  updateRemotes(dt);
  updateMyCharacter(dt);
  updateCamera(dt);
  updateLootMeshes(dt);
  updateZoneMesh();
  sendState(dt);
  checkEndT -= dt; if (checkEndT <= 0) { checkEndT = 0.5; checkEnd(); }
  UI.frame(dt, { fps: fpsAvg });
  const tB = performance.now();
  renderer.render(scene, camera);
  G.perf.logic = G.perf.logic * 0.95 + (tB - tA) * 0.05; G.perf.render = G.perf.render * 0.95 + (performance.now() - tB) * 0.05;
}
let checkEndT = 0, lastCount = 0;

// ---------- arranque ----------
(async () => {
  UI.init(G, { hostStart, INV, opts, saveOpts: () => { store.set('opts', opts); setVolume(opts.vol); }, applyQuality, IS_TOUCH, send, sfx, dropItems, requestTake, selectSlot, useHeal, afterInvChange, canvas });
  UI.showLoading('Cargando…');
  const ctx = await Arcade.ready();
  G.online = ctx.online; G.myId = ctx.me.id; G.myName = ctx.me.name; G.mySlot = ctx.me.slot || 0; G.isHost = !ctx.online || ctx.isHost;
  G.cfg = Object.assign({ ...DEFAULT_CFG }, store.get('cfg', {}));
  if (Arcade.admin) {
    Arcade.admin.define([{ id: 'uep.god', label: 'No me pueden matar', type: 'toggle' }, { id: 'uep.kit', label: 'Darme equipo nivel 3', type: 'button' }, { id: 'uep.zone', label: 'Ver la zona final', type: 'button' }]);
    Arcade.admin.on('uep.kit', () => { for (const k of ['casco3', 'chaleco3', 'mochila3']) INV.pickUp(me.inv, { k, n: 1 }); INV.pickUp(me.inv, { k: 'm4', n: 1, ammo: 30, att: { scope: 'x4', grip: 'empunadura', mag: 'cargador' } }); INV.addBag(me.inv, 'a556', 180); INV.addBag(me.inv, 'botiquin', 3); afterInvChange(); });
    Arcade.admin.on('uep.zone', () => { const c = G.zone && G.zone.circles[G.zone.circles.length - 2]; if (c) UI.toast(`Zona final cerca de (${c.x | 0}, ${c.z | 0})`, 4000); });
  }
  buildWorld(1234 + (ctx.roomCode ? ctx.roomCode.charCodeAt(0) : 0), 'normal');
  me.ch = makeCharacter(G.mySlot); scene.add(me.ch);
  placeInWait(); updateMyModel();
  if (G.online) { setupNet(); Arcade.send('hi', {}); }
  UI.hideLoading(); UI.renderCfg(); UI.renderTop(); UI.showWaitHelp();
  requestAnimationFrame(frame);
})();
function applyQuality() {
  renderer.shadowMap.enabled = opts.quality >= 1; renderer.setPixelRatio(Math.min(devicePixelRatio, opts.quality >= 1 ? 1.5 : 1)); resize();
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  camera.fov = opts.fov; camera.updateProjectionMatrix();
}
