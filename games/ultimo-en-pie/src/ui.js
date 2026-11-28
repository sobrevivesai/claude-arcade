// Último en Pie — interfaz: HUD, inventario con arrastrar y soltar, mapa, configuración y pantallas
import * as THREE from 'three';
import { WEAPONS, MELEE, GEAR, HEALS, THROWS, ATTS, AMMO, ATT_SLOTS, info, magSize, fitsAtt } from './items.js';
import { itemModel, gunModel } from './models.js';
import { esc, clamp, store } from './util.js';

const $ = id => document.getElementById(id);
let G, A, INV;
export const touch = { move: null, look: null, fire: false, ads: false, jump: false };
const open = { inv: false, map: false, cfg: false, pause: false };
export const anyOpen = () => open.inv || open.map || open.cfg || open.pause;
export const invOpen = () => open.inv;
export const mapOpen = () => open.map;

// ---------- íconos de objetos (se dibujan una vez con three) ----------
const icons = new Map(); let iconR = null, iconScene = null, iconCam = null;
export function icon(k) {
  if (icons.has(k)) return icons.get(k);
  try {
    if (!iconR) {
      iconR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); iconR.setSize(112, 112); iconR.setClearColor(0, 0);
      iconScene = new THREE.Scene(); iconScene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 3, 2); iconScene.add(d);
      iconCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    }
    const it = info(k);
    let m = it.cat === 'weapon' ? gunModel(k) : itemModel(k);
    const g = new THREE.Group(); g.add(m); iconScene.add(g);
    if (it.cat === 'weapon') { m.rotation.set(0, Math.PI / 2, 0); } else if (it.cat === 'melee') { m.rotation.set(Math.PI / 2, 0, Math.PI / 4); }
    else g.rotation.set(0.6, 0.7, 0);
    const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z) * 0.62;
    iconCam.left = c.x - r; iconCam.right = c.x + r; iconCam.top = c.y + r; iconCam.bottom = c.y - r; iconCam.position.set(c.x, c.y, c.z + 10); iconCam.lookAt(c); iconCam.updateProjectionMatrix();
    iconR.render(iconScene, iconCam);
    const url = iconR.domElement.toDataURL(); iconScene.remove(g); icons.set(k, url); return url;
  } catch { icons.set(k, ''); return ''; }
}
const img = k => { const u = icon(k); return u ? `<img src="${u}" alt="">` : ''; };

export function init(g, api) {
  G = g; A = api; INV = api.INV;
  document.body.insertAdjacentHTML('beforeend', HTML);
  if (api.IS_TOUCH) document.body.classList.add('touch');
  // inventario: arrastrar y soltar
  setupDrag();
  $('inv').addEventListener('contextmenu', e => { e.preventDefault(); const el = e.target.closest('[data-src]'); if (el) quick(el, true); });
  $('cfgBox').addEventListener('input', onCfgInput); $('cfgBox').addEventListener('change', onCfgInput);
  $('cfgBox').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'btnGo') { A.hostStart(); } if (b.dataset.tab) { cfgTab = b.dataset.tab; renderCfg(); } if (b.id === 'cfgClose') toggleCfg(false); });
  $('pause').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'pResume') togglePause(false); if (b.id === 'pOpts') { togglePause(false); cfgTab = 'opts'; toggleCfg(true); } if (b.id === 'pHelp') $('help').hidden = false; });
  $('help').addEventListener('click', () => { $('help').hidden = true; });
  $('waitBar').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'wCfg') toggleCfg(); if (b.id === 'wGo') A.hostStart(); });
  $('death').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'dSpect') G.nextSpect(); });
  $('lockHint').addEventListener('click', () => G.relock());
  $('map').addEventListener('click', e => { const r = $('mapCv').getBoundingClientRect(); const p = mapToWorld((e.clientX - r.left) * mapDPR, (e.clientY - r.top) * mapDPR); if (p) { G.marker = G.marker && Math.hypot(G.marker.x - p.x, G.marker.z - p.z) < 30 ? null : p; } });
  $('map').addEventListener('contextmenu', e => { e.preventDefault(); G.marker = null; });
  if (api.IS_TOUCH) setupTouch();
}

// ---------- pantallas simples ----------
export function showLoading(t) { $('loading').hidden = false; $('loading').textContent = t; }
export function hideLoading() { $('loading').hidden = true; }
export function toast(t, ms = 2200) { const e = $('toast'); e.innerHTML = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); }
export function feed(html) { const f = $('feed'); const d = document.createElement('div'); d.innerHTML = html; f.prepend(d); while (f.children.length > 5) f.lastChild.remove(); setTimeout(() => d.remove(), 7000); }
let hitT = 0;
export function hitMarker(head) { const h = $('hitm'); h.classList.toggle('head', !!head); h.classList.add('on'); hitT = 0.15; }
let hurtK = 0;
export function hurt(k) { hurtK = Math.min(1, hurtK + k); }
const dmgDirs = [];
export function dmgDir(a) { dmgDirs.push({ a, t: 1.2 }); }
export function lockHint(on) { $('lockHint').hidden = !on || G.phase === 'end'; }
export function showWaitHelp() { if (!store.get('seenHelp', false)) { $('help').hidden = false; store.set('seenHelp', true); } }

// ---------- abrir / cerrar ----------
function setOpen(k, v) {
  open[k] = v; document.body.classList.toggle('ui', anyOpen());
  if (anyOpen()) G.releaseLock(); else G.relock();
  lockHint(!anyOpen() && !A.IS_TOUCH && !document.pointerLockElement);
}
export function toggleInv(v) { v = v ?? !open.inv; if (v) { closeAll(); } setOpen('inv', v); $('inv').hidden = !v; if (v) renderInv(); }
export function toggleMap(v) { v = v ?? !open.map; if (v) closeAll(); setOpen('map', v); $('map').hidden = !v; if (v) drawBigMap(); }
export function toggleCfg(v) { v = v ?? !open.cfg; if (v) closeAll(); setOpen('cfg', v); $('cfg').hidden = !v; if (v) renderCfg(); }
export function togglePause(v) { v = v ?? !open.pause; if (v) closeAll(); setOpen('pause', v); $('pause').hidden = !v; }
export function closeAll() { for (const k of Object.keys(open)) { open[k] = false; } for (const id of ['inv', 'map', 'cfg', 'pause']) $(id).hidden = true; document.body.classList.remove('ui'); }

// ---------- configuración (sala de espera) ----------
let cfgTab = 'match';
const CFG_FIELDS = [
  ['bots', 'Bots', 'range', 0, 60], ['size', 'Tamaño de la isla', 'sel', { chica: 'Chica (700 m)', normal: 'Normal (1 km)', grande: 'Grande (1,3 km)' }],
  ['zone', 'Velocidad de la zona', 'sel', { rapida: 'Rápida', normal: 'Normal', lenta: 'Lenta' }], ['loot', 'Cantidad de botín', 'sel', { poca: 'Poca', normal: 'Normal', mucha: 'Mucha' }],
  ['dif', 'Puntería de los bots', 'sel', { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }],
];
const OPT_FIELDS = [
  ['sens', 'Sensibilidad del mouse', 'range', 0.2, 3, 0.05], ['fov', 'Campo de visión', 'range', 60, 100, 1], ['vol', 'Volumen', 'range', 0, 1, 0.05],
  ['view', 'Vista', 'sel', { tpp: '3ª persona', fpp: '1ª persona' }], ['quality', 'Gráficos', 'sel', { 0: 'Rápidos (sin sombras)', 1: 'Lindos (con sombras)' }], ['invertY', 'Invertir mouse vertical', 'chk'],
];
export function renderCfg() {
  if (!G) return;
  renderWaitBar();
  if (!open.cfg) return;
  const host = G.isHost;
  const field = (src, [k, label, type, a, b, st], dis) => {
    const v = src[k];
    if (type === 'range') return `<label><span>${label} <b>${k === 'sens' || k === 'vol' ? (+v).toFixed(2) : v}</b></span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${st || 1}" value="${v}" ${dis ? 'disabled' : ''}></label>`;
    if (type === 'sel') return `<label><span>${label}</span><select data-k="${k}" ${dis ? 'disabled' : ''}>${Object.entries(a).map(([o, t]) => `<option value="${o}" ${String(v) === o ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    if (type === 'chk') return `<label class="chk"><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''}><span>${label}</span></label>`;
  };
  $('cfgBox').innerHTML = `<div class="tabs"><button data-tab="match" class="${cfgTab === 'match' ? 'on' : ''}">Partida</button><button data-tab="opts" class="${cfgTab === 'opts' ? 'on' : ''}">Mis opciones</button><button id="cfgClose" class="x">✕</button></div>` +
    (cfgTab === 'match' ? `<div class="fields" data-src="cfg">${CFG_FIELDS.map(f => field(G.cfg, f, !host)).join('')}</div>${host ? `<button id="btnGo" class="go" ${G.phase !== 'wait' ? 'disabled' : ''}>▶ Empezar partida</button>` : '<p class="hint">La partida la configura y la arranca el host.</p>'}`
      : `<div class="fields" data-src="opts">${OPT_FIELDS.map(f => field(A.opts, f, false)).join('')}</div>`);
}
function onCfgInput(e) {
  const el = e.target; if (!el.dataset.k) return;
  const src = el.closest('[data-src]').dataset.src, k = el.dataset.k;
  let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
  if (src === 'cfg') { if (!G.isHost) return; G.cfg[k] = v; store.set('cfg', G.cfg); A.send('cfg', { cfg: G.cfg }); }
  else { if (k === 'quality') v = +v; A.opts[k] = v; A.saveOpts(); if (k === 'quality' || k === 'fov') A.applyQuality(); if (k === 'view') G.me.view = v; }
  const lab = el.closest('label')?.querySelector('b'); if (lab) lab.textContent = k === 'sens' || k === 'vol' ? (+v).toFixed(2) : v;
  if (e.type === 'change') renderWaitBar();
}
function renderWaitBar() {
  const w = $('waitBar'); w.hidden = G.phase !== 'wait';
  if (G.phase !== 'wait') return;
  const n = 1 + G.players.size;
  w.innerHTML = `<b>SALA DE ESPERA</b><span>${n} jugador${n > 1 ? 'es' : ''} · ${G.cfg.bots} bots · isla ${G.cfg.size}</span><button id="wCfg">⚙️ Configuración (P)</button>${G.isHost ? '<button id="wGo" class="go">▶ Empezar</button>' : '<i>Esperando al host…</i>'}`;
}

// ---------- inventario ----------
const rarityC = k => { const it = info(k); if (!it) return ''; if (it.lvl === 3 || k === 'kar' || k === 'x8' || k === 'kitmedico') return 'r3'; if (it.lvl === 2 || it.rarity <= 5) return 'r2'; return ''; };
function itemLabel(g) {
  const it = info(g.k);
  return `<div class="it ${rarityC(g.k)}" ${g.attrs || ''}>${img(g.k)}<span class="nm">${esc(it.name)}</span>${g.n > 1 ? `<b class="n">${g.n}</b>` : ''}${g.extra || ''}</div>`;
}
export function renderInv() {
  if (!open.inv) { renderAmmo(); return; }
  const inv = G.me.inv;
  // cerca
  const near = G.nearby();
  const crates = new Map();
  let nh = '';
  for (const g of near) {
    if (g.c) { if (!crates.has(g.c)) crates.set(g.c, []); crates.get(g.c).push(g); continue; }
    nh += itemLabel({ k: g.k, n: g.n, attrs: `data-src="near" data-id="${esc(g.id)}"` });
  }
  for (const [cid, list] of crates) {
    const c = G.crates.get(cid);
    nh += `<div class="crate">📦 ${esc(c ? c.name : 'Caja')}</div>` + list.map(g => itemLabel({ k: g.k, n: g.n, attrs: `data-src="near" data-id="${esc(g.id)}"` })).join('');
  }
  $('invNear').innerHTML = nh || '<p class="empty">No hay nada cerca</p>';
  // mochila
  const cap = INV.capacity(inv), u = INV.used(inv);
  $('capBar').style.width = Math.min(100, u / cap * 100) + '%'; $('capTxt').textContent = `${Math.round(u)} / ${cap}`;
  const order = ['ammo', 'heal', 'boost', 'throw', 'att'];
  const items = Object.entries(inv.bagItems).sort((a, b) => order.indexOf(info(a[0]).cat) - order.indexOf(info(b[0]).cat));
  $('invBag').innerHTML = items.map(([k, n]) => itemLabel({ k, n, attrs: `data-src="bag" data-k="${k}"`, extra: HEALS[k] ? `<small class="key">${HEALS[k].key}</small>` : '' })).join('') || '<p class="empty">Mochila vacía</p>';
  // equipo
  const gear = s => { const e = inv[s]; const lab = { helmet: 'Casco', vest: 'Chaleco', bag: 'Mochila' }[s]; if (!e) return `<div class="slot gear empty" data-drop="gear" data-slot="${s}"><small>${lab}</small></div>`; const G2 = GEAR[e.k]; const dur = G2.dur ? `<i class="dur" style="width:${clamp(e.dur / G2.dur * 100, 0, 100)}%"></i>` : ''; return `<div class="slot gear ${rarityC(e.k)}" data-src="gear" data-slot="${s}" data-drop="gear">${img(e.k)}<small>${esc(G2.name)}</small>${dur}</div>`; };
  $('invGear').innerHTML = gear('helmet') + gear('vest') + gear('bag');
  const wcard = (slot, w, label) => {
    if (!w) return `<div class="wcard empty" data-drop="wslot" data-slot="${slot}"><small>${label}</small></div>`;
    const W = WEAPONS[w.k];
    const atts = W.cls === 'sg' && false ? '' : ATT_SLOTS.map(([as, an]) => {
      const can = Object.values(ATTS).some(a => a.slot === as && a.fits.includes(W.cls)); if (!can) return '';
      const a = w.att[as];
      return a ? `<div class="att" data-src="att" data-slot="${slot}" data-as="${as}" data-drop="att" title="${esc(ATTS[a].name)}">${img(a)}</div>` : `<div class="att empty" data-drop="att" data-slot="${slot}" data-as="${as}"><small>${an}</small></div>`;
    }).join('');
    return `<div class="wcard ${G.me.inv.sel === slot ? 'sel' : ''}" data-src="wslot" data-slot="${slot}" data-drop="wslot"><div class="wtop"><b>${label}</b><span>${esc(W.name)}</span><em>${w.ammo} / ${INV.count(inv, W.ammo)} ${AMMO[W.ammo].name}</em></div>${img(w.k)}<div class="atts">${atts}</div></div>`;
  };
  $('invW').innerHTML = wcard('p0', inv.prim[0], '1') + wcard('p1', inv.prim[1], '2') + wcard('pistol', inv.pistol, '3') +
    `<div class="row2"><div class="slot ${inv.melee !== 'punos' ? '' : 'empty'}" ${inv.melee !== 'punos' ? 'data-src="melee"' : ''} data-drop="melee">${inv.melee !== 'punos' ? img(inv.melee) + `<small>4 · ${esc(MELEE[inv.melee].name)}</small>` : '<small>4 · Cuerpo a cuerpo</small>'}</div>` +
    `<div class="slot ${inv.throwSel ? '' : 'empty'}">${inv.throwSel ? img(inv.throwSel) + `<small>5 · ${esc(THROWS[inv.throwSel].name)} ×${INV.count(inv, inv.throwSel)}</small>` : '<small>5 · Arrojable</small>'}</div></div>`;
  renderAmmo();
}
// acción rápida (clic derecho o clic simple)
function quick(el, right) {
  const inv = G.me.inv, src = el.dataset.src;
  if (src === 'near') { const g = G.ground.get(el.dataset.id); if (g) A.requestTake(g, g.n); }
  else if (src === 'bag') {
    const k = el.dataset.k, it = info(k);
    if (it.cat === 'heal' || it.cat === 'boost') { A.useHeal(k); toggleInv(false); return; }
    if (it.cat === 'att') { for (const s of ['p0', 'p1', 'pistol']) if (INV.attach(inv, k, s)) { A.sfx('equip'); A.afterInvChange(); return; } toast('No le va a ninguna de tus armas'); return; }
    if (right) dropBag(k, INV.count(inv, k));
  } else if (src === 'att') { const d = INV.detach(inv, el.dataset.slot, el.dataset.as); if (d) A.dropItems([d]); A.sfx('equip'); A.afterInvChange(); }
  else if (src === 'wslot' && right) { const d = INV.dropWeapon(inv, el.dataset.slot); if (d) A.dropItems([d]); A.afterInvChange(); }
  else if (src === 'wslot' && !right) { A.selectSlot(el.dataset.slot); }
  else if (src === 'gear' && right) dropGear(el.dataset.slot);
  else if (src === 'melee' && right) { A.dropItems([{ k: inv.melee, n: 1 }]); inv.melee = 'punos'; if (inv.sel === 'melee') { /* sigue con puños */ } A.afterInvChange(); }
}
function dropBag(k, n) { const t = INV.takeBag(G.me.inv, k, n); if (t) { A.dropItems([{ k, n: t }]); A.afterInvChange(); } }
function dropGear(s) {
  const inv = G.me.inv, e = inv[s]; if (!e) return;
  inv[s] = null;
  if (INV.used(inv) > INV.capacity(inv) + 1e-6) { inv[s] = e; toast('Primero sacá cosas de la mochila'); return; }
  A.dropItems([{ k: e.k, n: 1, dur: e.dur }]); A.afterInvChange();
}
// arrastrar y soltar
let drag = null;
function setupDrag() {
  const root = $('inv');
  root.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const el = e.target.closest('[data-src]'); if (!el) return;
    drag = { el, x: e.clientX, y: e.clientY, moved: false, ghost: null, shift: e.shiftKey || e.ctrlKey };
    e.preventDefault();
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.moved = true; const gimg = drag.el.querySelector('img');
      drag.ghost = document.createElement('div'); drag.ghost.className = 'ghost'; drag.ghost.innerHTML = gimg ? `<img src="${gimg.src}">` : '•'; document.body.append(drag.ghost);
      root.classList.add('dragging');
    }
    if (drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
    document.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    const t = drag.moved && document.elementFromPoint(e.clientX, e.clientY); const z = t && t.closest('[data-drop], .col'); if (z) z.classList.add('over');
  });
  addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null; if (d.ghost) d.ghost.remove(); root.classList.remove('dragging'); document.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    if (!d.moved) { quick(d.el, false); return; }
    const t = document.elementFromPoint(e.clientX, e.clientY); if (!t) return;
    const zone = t.closest('[data-drop]'), col = t.closest('.col');
    dropOn(d.el, zone, col ? col.dataset.col : null, d.shift);
  });
}
function dropOn(el, zone, col, half) {
  const inv = G.me.inv, src = el.dataset.src;
  if (src === 'near') {
    const g = G.ground.get(el.dataset.id); if (!g) return;
    if (col === 'near') return;
    let prefer = null; if (zone && zone.dataset.drop === 'wslot' && (zone.dataset.slot === 'p0' || zone.dataset.slot === 'p1')) prefer = +zone.dataset.slot[1];
    A.requestTake(g, half && g.n > 1 ? Math.ceil(g.n / 2) : g.n, prefer);
    return;
  }
  if (col === 'near') { // soltar al piso
    if (src === 'bag') { const n = INV.count(inv, el.dataset.k); dropBag(el.dataset.k, half && n > 1 ? Math.ceil(n / 2) : n); }
    else if (src === 'wslot') { const d = INV.dropWeapon(inv, el.dataset.slot); if (d) A.dropItems([d]); A.afterInvChange(); }
    else if (src === 'att') { const w = el.dataset.slot === 'pistol' ? inv.pistol : inv.prim[+el.dataset.slot[1]]; const k = w && w.att[el.dataset.as]; if (k) { delete w.att[el.dataset.as]; A.dropItems([{ k, n: 1 }]); A.afterInvChange(); } }
    else if (src === 'gear') dropGear(el.dataset.slot);
    else if (src === 'melee') quick(el, true);
    return;
  }
  if (src === 'bag' && zone && (zone.dataset.drop === 'att' || zone.dataset.drop === 'wslot')) {
    const k = el.dataset.k; if (info(k).cat !== 'att') return;
    if (INV.attach(inv, k, zone.dataset.slot)) { A.sfx('equip'); A.afterInvChange(); } else toast('Ese accesorio no le va a esa arma');
    return;
  }
  if (src === 'att' && (col === 'bag' || (zone && zone.dataset.drop === 'att'))) {
    if (zone && zone.dataset.drop === 'att' && zone.dataset.slot !== el.dataset.slot) { // pasar a la otra arma
      const w = el.dataset.slot === 'pistol' ? inv.pistol : inv.prim[+el.dataset.slot[1]], k = w && w.att[el.dataset.as];
      if (k) { INV.detach(inv, el.dataset.slot, el.dataset.as); if (!INV.attach(inv, k, zone.dataset.slot)) toast('No le va a esa arma'); A.afterInvChange(); }
      return;
    }
    const d = INV.detach(inv, el.dataset.slot, el.dataset.as); if (d) A.dropItems([d]); A.afterInvChange(); return;
  }
  if (src === 'wslot' && zone && zone.dataset.drop === 'wslot') { // cambiar 1 ↔ 2
    const a = el.dataset.slot, b = zone.dataset.slot;
    if ((a === 'p0' || a === 'p1') && (b === 'p0' || b === 'p1') && a !== b) { [inv.prim[0], inv.prim[1]] = [inv.prim[1], inv.prim[0]]; if (inv.sel === 'p0') inv.sel = 'p1'; else if (inv.sel === 'p1') inv.sel = 'p0'; A.afterInvChange(); }
  }
}

// ---------- HUD ----------
export function renderAmmo() {
  if (!G) return;
  const inv = G.me.inv, w = INV.held(inv);
  const slot = (s, label, has, txt, sel) => `<div class="ws ${sel ? 'sel' : ''} ${has ? '' : 'none'}"><b>${label}</b><span>${txt}</span></div>`;
  const wn = s => { const x = s === 'pistol' ? inv.pistol : inv.prim[+s[1]]; return x ? WEAPONS[x.k].name : '—'; };
  $('wslots').innerHTML = slot('p0', 1, inv.prim[0], wn('p0'), inv.sel === 'p0') + slot('p1', 2, inv.prim[1], wn('p1'), inv.sel === 'p1') + slot('pistol', 3, inv.pistol, wn('pistol'), inv.sel === 'pistol') + slot('melee', 4, true, MELEE[inv.melee].name, inv.sel === 'melee') + slot('throw', 5, inv.throwSel, inv.throwSel ? THROWS[inv.throwSel].name + ' ×' + INV.count(inv, inv.throwSel) : '—', inv.sel === 'throw');
  if (w) { const W = WEAPONS[w.k]; $('ammo').innerHTML = `<b>${w.ammo}</b><span>/ ${INV.count(inv, W.ammo)}</span><small>${W.auto ? (w.mode === 'auto' ? 'AUTO' : 'TIRO') : 'TIRO'}</small>`; $('ammo').classList.toggle('low', w.ammo <= Math.ceil(magSize(w.k, w.att) * 0.2)); }
  else $('ammo').innerHTML = '';
  const eq = (k, lvl, frac) => `<div class="eq ${lvl ? '' : 'none'}">${k}<b>${lvl || ''}</b>${frac != null ? `<i style="height:${frac * 100}%"></i>` : ''}</div>`;
  $('equip').innerHTML = eq('⛑️', inv.helmet ? GEAR[inv.helmet.k].lvl : 0, inv.helmet ? inv.helmet.dur / GEAR[inv.helmet.k].dur : null) + eq('🦺', inv.vest ? GEAR[inv.vest.k].lvl : 0, inv.vest ? inv.vest.dur / GEAR[inv.vest.k].dur : null) + eq('🎒', inv.bag ? GEAR[inv.bag.k].lvl : 0, null);
  const heals = ['vendas', 'botiquin', 'kitmedico', 'bebida', 'analgesico'].filter(k => INV.count(inv, k));
  $('heals').innerHTML = heals.map(k => `<div class="hl">${img(k)}<b>${INV.count(inv, k)}</b><small>${HEALS[k].key}</small></div>`).join('');
}
export function renderTop() {
  if (!G) return;
  const alive = G.phase === 'match' || G.phase === 'end' ? G.countAlive() : 1 + G.players.size;
  $('topR').innerHTML = `<div><b>${alive}</b><small>${G.phase === 'wait' ? 'EN LA SALA' : 'VIVOS'}</small></div>${G.phase !== 'wait' ? `<div><b>${G.kills}</b><small>BAJAS</small></div>` : ''}`;
  renderWaitBar();
}
const fmtT = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let topT = 0;
export function frame(dt, info2) {
  if (!G || !G.world) return;
  const me = G.me;
  // vida y aguante
  $('hpBar').style.width = me.hp + '%'; $('hpBar').className = me.hp < 25 ? 'low' : me.hp < 75 ? 'mid' : '';
  $('hpGhost').style.width = Math.max(parseFloat($('hpGhost').style.width) || 100, me.hp) - dt * 30 + '%';
  if (parseFloat($('hpGhost').style.width) < me.hp) $('hpGhost').style.width = me.hp + '%';
  $('boost').style.width = me.boost + '%';
  const showHud = me.mode === 'ground' || me.mode === 'wait';
  $('hud').classList.toggle('air', !showHud);
  // curando / recargando
  const prog = $('prog');
  if (me.healT > 0) { prog.hidden = false; prog.querySelector('i').style.width = (1 - me.healT / me.healDur) * 100 + '%'; prog.querySelector('span').textContent = `Usando ${HEALS[me.healK].name}… ${me.healT.toFixed(1)}`; }
  else if (me.reloadT > 0 && me.reloadFor) { const W = WEAPONS[me.reloadFor.k]; prog.hidden = false; prog.querySelector('i').style.width = (1 - me.reloadT / W.reload) * 100 + '%'; prog.querySelector('span').textContent = 'Recargando…'; }
  else prog.hidden = true;
  // indicación de qué hacer
  let pr = '';
  if (me.mode === 'plane') pr = G.matchTime() < 2 ? 'Preparándose…' : '<kbd>F</kbd> Saltar del avión';
  else if (me.mode === 'fall') pr = `<kbd>F</kbd> Abrir paracaídas · <kbd>W</kbd> + mirar abajo para caer más rápido · ${Math.round(me.pos.y - G.world.height(me.pos.x, me.pos.z))} m`;
  else if (me.mode === 'chute') pr = `${Math.round(me.pos.y - G.world.height(me.pos.x, me.pos.z))} m`;
  else if (showHud && !anyOpen()) { const g = G.closestLoot(); if (g) pr = `<kbd>F</kbd> Agarrar ${esc(info(g.k).name)}${g.n > 1 ? ' ×' + g.n : ''}`; else if (G.nearby().some(x => x.c)) pr = '<kbd>Tab</kbd> Revisar la caja'; }
  if (me.mode === 'spect') { const t = G.players.get(G.spectId) || null; pr = 'Mirando · <kbd>clic</kbd> para cambiar'; void t; }
  $('prompt').innerHTML = pr; $('prompt').hidden = !pr;
  // mira
  const w = INV.held(me.inv), W = w && WEAPONS[w.k];
  const scoped = me.adsK > 0.9 && w && w.att.scope && ATTS[w.att.scope].zoom >= 4;
  $('scope').hidden = !scoped;
  const reddot = me.adsK > 0.9 && w && w.att.scope && !scoped;
  $('reddot').hidden = !reddot;
  const sp = W ? (W.spread * (me.ads ? 0.18 : 1) * (Math.hypot(me.vel.x, me.vel.z) > 1 ? 1.7 : 1) * (me.onGround ? 1 : 3) + me.bloom) * 4 + 4 : 4;
  const ch = $('cross'); ch.hidden = !showHud || scoped || (me.adsK > 0.5 && me.view !== 'tpp' && !reddot && false) || anyOpen(); ch.style.setProperty('--s', Math.min(40, sp) + 'px'); ch.classList.toggle('dot', !W || me.adsK > 0.5);
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitm').classList.remove('on'); }
  hurtK = Math.max(0, hurtK - dt * 0.8); $('hurt').style.opacity = hurtK + (me.hp < 25 && me.hp > 0 ? 0.25 + Math.sin(performance.now() / 200) * 0.1 : 0);
  // zona
  let zt = '';
  if (G.phase === 'match' || G.phase === 'end') {
    const z = G.zone.at(G.matchTime());
    const out = me.mode === 'ground' && Math.hypot(me.pos.x - z.x, me.pos.z - z.z) > z.r;
    if (z.state === 'pre') zt = `La zona aparece en ${fmtT(z.left)}`;
    else if (z.state === 'wait') zt = `⏳ La zona se achica en ${fmtT(z.left)}`;
    else if (z.state === 'shrink') zt = `🔵 Se está achicando · ${fmtT(z.left)}`;
    if (out) zt += ' · <b class="warn">¡Estás afuera!</b>';
    if (z.state !== lastZoneState && z.state === 'wait' && z.phase >= 0) { A.sfx('alert'); toast('🗺️ Nueva zona marcada en el mapa (M)', 2600); }
    lastZoneState = z.state;
  } else if (G.phase === 'count') zt = `El avión sale en ${Math.ceil(-G.matchTime())}…`;
  $('zoneT').innerHTML = zt; $('zoneT').hidden = !zt;
  // brújula y mapita
  drawCompass(); drawMini();
  // flechas de daño
  const dd = $('dmgdirs'); let h = '';
  for (let i = dmgDirs.length - 1; i >= 0; i--) { const d = dmgDirs[i]; d.t -= dt; if (d.t <= 0) { dmgDirs.splice(i, 1); continue; } h += `<i style="transform:rotate(${-d.a}rad);opacity:${Math.min(1, d.t)}"></i>`; }
  dd.innerHTML = h;
  topT -= dt; if (topT <= 0) { topT = 0.5; renderTop(); if (open.inv) renderInvNearOnly(); }
  if (open.map) drawBigMap();
  // nombre del espectado
  $('fps').textContent = info2 && store.get('showFps', false) ? Math.round(info2.fps) + ' fps' : '';
}
let lastZoneState = null, lastNearKey = '';
function renderInvNearOnly() { const k = G.nearby().map(g => g.id + g.n).join(); if (k !== lastNearKey) { lastNearKey = k; renderInv(); } }

// ---------- brújula ----------
function drawCompass() {
  const c = $('compass'), x = c.getContext('2d'), Wd = c.width, H = c.height;
  x.clearRect(0, 0, Wd, H);
  const yaw = G.me.mode === 'spect' ? 0 : G.me.yaw, head = ((-yaw * 180 / Math.PI) % 360 + 360) % 360, span = 120;
  x.font = '600 13px Barlow, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.strokeStyle = 'rgba(255,255,255,.7)';
  for (let d = Math.floor((head - span / 2) / 5) * 5; d <= head + span / 2; d += 5) {
    const px = Wd / 2 + (d - head) / span * Wd, dd = (d % 360 + 360) % 360;
    x.beginPath(); x.moveTo(px, H - 4); x.lineTo(px, H - (dd % 15 === 0 ? 12 : 7)); x.stroke();
    if (dd % 45 === 0) { const L = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' }[dd]; x.fillStyle = dd === 0 ? '#ffd23a' : '#fff'; x.fillText(L, px, 13); x.fillStyle = '#fff'; }
    else if (dd % 15 === 0) { x.globalAlpha = 0.7; x.fillText(dd, px, 13); x.globalAlpha = 1; }
  }
  if (G.marker) { const a = Math.atan2(G.marker.x - G.me.pos.x, -(G.marker.z - G.me.pos.z)) * 180 / Math.PI; let dd = ((a - head) % 360 + 540) % 360 - 180; if (Math.abs(dd) < span / 2) { const px = Wd / 2 + dd / span * Wd; x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(px, H - 2); x.lineTo(px - 5, H - 10); x.lineTo(px + 5, H - 10); x.fill(); } }
  x.fillStyle = '#fff'; x.fillRect(Wd / 2 - 1, H - 16, 2, 16);
  $('heading').textContent = Math.round(head);
}

// ---------- mapas ----------
let mapImg = null, world = null;
export function setWorld(w) { world = w; mapImg = null; }
export function mapDirty() { mapImg = null; }
const MAPR = () => world.HALF * 1.12; // lo que muestra el mapa (radio)
function buildMapImg() {
  const N = 640, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const d = x.createImageData(N, N), R = MAPR();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = -R + i / N * R * 2, wz = -R + j / N * R * 2, h = world.height(wx, wz), o = (j * N + i) * 4;
    let r, g, b;
    if (h < -0.4) { const k = clamp(-h / 14, 0, 1); r = 70 - k * 30; g = 130 - k * 40; b = 165 - k * 30; }
    else if (h < 1.6) { r = 214; g = 198; b = 146; }
    else { const k = clamp(h / 40, 0, 1); r = 112 + k * 40; g = 150 + k * 10 - (h > 28 ? 25 : 0); b = 80 + k * 30; }
    const shade = clamp(1 + (world.height(wx - 3, wz - 3) - h) * 0.06, 0.75, 1.2);
    d.data[o] = r * shade; d.data[o + 1] = g * shade; d.data[o + 2] = b * shade; d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  x.fillStyle = 'rgba(60,55,50,.85)';
  for (const B of world.buildings) { const px = (B.x - B.w / 2 + R) / (2 * R) * N, pz = (B.z - B.d / 2 + R) / (2 * R) * N; x.fillRect(px, pz, Math.max(1.5, B.w / (2 * R) * N), Math.max(1.5, B.d / (2 * R) * N)); }
  // grilla de 100 m
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1;
  for (let v = -Math.floor(R / 100) * 100; v <= R; v += 100) { const p = (v + R) / (2 * R) * N; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, N); x.moveTo(0, p); x.lineTo(N, p); x.stroke(); }
  mapImg = c;
}
let mapDPR = 1, mapView = null;
function mapToWorld(px, py) { if (!mapView) return null; const { ox, oy, s, R } = mapView; return { x: (px - ox) / s - R, z: (py - oy) / s - R }; }
function drawOverlay(x, toPx, scale, big) {
  const me = G.me;
  // zona
  if (G.phase === 'match' || G.phase === 'end') {
    const z = G.zone.at(G.matchTime());
    if (z.state !== 'pre') { x.save(); x.beginPath(); x.rect(-1e4, -1e4, 3e4, 3e4); const [cx, cy] = toPx(z.x, z.z); x.arc(cx, cy, z.r * scale, 0, Math.PI * 2, true); x.fillStyle = 'rgba(40,90,230,.28)'; x.fill('evenodd'); x.restore(); x.strokeStyle = '#3a7bff'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, z.r * scale, 0, Math.PI * 2); x.stroke(); }
    if (z.next && z.next.r > 0) { const [nx, ny] = toPx(z.next.x, z.next.z); x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(nx, ny, z.next.r * scale, 0, Math.PI * 2); x.stroke(); }
    // recorrido del avión
    if (G.plane && G.matchTime() * 42 < G.plane.len + 50) { const [ax, ay] = toPx(G.plane.ax, G.plane.az), [bx, by] = toPx(G.plane.bx, G.plane.bz); x.setLineDash([8, 6]); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 2; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.setLineDash([]); const p = G.planePos(Math.max(0, G.matchTime())); const [px, py] = toPx(p.x, p.z); x.font = '16px sans-serif'; x.textAlign = 'center'; x.fillText('✈️', px, py + 5); }
  }
  if (big) { x.font = '600 13px Barlow, sans-serif'; x.textAlign = 'center'; for (const t of world.towns) { const [tx, ty] = toPx(t.x, t.z); x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(t.name.toUpperCase(), tx, ty - 10); x.fillStyle = '#fff'; x.fillText(t.name.toUpperCase(), tx, ty - 10); } }
  // marcador
  if (G.marker) { const [mx, my] = toPx(G.marker.x, G.marker.z); x.fillStyle = '#ffd23a'; x.beginPath(); x.arc(mx, my, 5, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1.5; x.stroke(); }
  // yo
  const sp = me.mode === 'spect' ? null : me.pos;
  if (sp) { const [px, py] = toPx(sp.x, sp.z); x.save(); x.translate(px, py); x.rotate(-me.yaw); x.fillStyle = '#ffd23a'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -8); x.lineTo(5.5, 6); x.lineTo(0, 3); x.lineTo(-5.5, 6); x.closePath(); x.fill(); x.stroke(); x.restore(); }
}
function drawBigMap() {
  if (!world) return; if (!mapImg) buildMapImg();
  const c = $('mapCv'); mapDPR = Math.min(2, devicePixelRatio || 1);
  const size = Math.min(innerWidth - 40, innerHeight - 60); c.style.width = c.style.height = size + 'px'; c.width = c.height = Math.round(size * mapDPR);
  const x = c.getContext('2d'), N = c.width, R = MAPR(), s = N / (2 * R);
  x.drawImage(mapImg, 0, 0, N, N);
  mapView = { ox: 0, oy: 0, s, R };
  drawOverlay(x, (wx, wz) => [(wx + R) * s, (wz + R) * s], s, true);
}
function drawMini() {
  if (!world) return; if (!mapImg) buildMapImg();
  const c = $('mini'), x = c.getContext('2d'), N = c.width, R = MAPR(), me = G.me;
  const span = me.mode === 'plane' || me.mode === 'fall' ? 900 : me.mode === 'chute' ? 400 : 260;
  const cx = me.pos.x, cz = me.pos.z, s = N / span, iw = mapImg.width / (2 * R);
  x.fillStyle = '#2e5f80'; x.fillRect(0, 0, N, N);
  x.drawImage(mapImg, (cx - span / 2 + R) * iw, (cz - span / 2 + R) * iw, span * iw, span * iw, 0, 0, N, N);
  drawOverlay(x, (wx, wz) => [(wx - cx) * s + N / 2, (wz - cz) * s + N / 2], s, false);
}

// ---------- muerte y final ----------
export function showDeath(place, killer, kills) {
  const d = $('death'); d.hidden = false;
  d.innerHTML = `<div class="box"><h2>Quedaste <b>#${place}</b></h2><p>${killer ? `Te eliminó <b>${esc(killer)}</b>` : 'Te eliminaste solo 🙃'} · ${kills} baja${kills === 1 ? '' : 's'}</p><button id="dSpect" class="go">👀 Mirar la partida</button><small>La partida termina cuando quede uno solo.</small></div>`;
}
export function hideDeath() { $('death').hidden = true; }
export function showEnd(w, mine, kills, place) {
  hideDeath(); closeAll();
  const d = $('end'); d.hidden = false;
  const title = mine ? '¡QUEDASTE ÚLTIMO EN PIE!' : w.human && w.name ? `Ganó ${esc(w.name)}` : w.bots ? (w.name ? `Ganó ${esc(w.name)} (bot)` : 'Los bots se quedaron con la isla') : 'Terminó la partida';
  d.innerHTML = `<div class="box ${mine ? 'win' : ''}"><h1>${title}</h1><p>${mine ? '👑 Ganaste la partida' : `Puesto #${place}`} · ${kills} baja${kills === 1 ? '' : 's'}</p><p class="cd">Volviendo en <b id="endCd">10</b>…</p></div>`;
  let n = 10; const iv = setInterval(() => { n--; const e = $('endCd'); if (e) e.textContent = Math.max(0, n); if (n <= 0) { clearInterval(iv); if (!G.online) { d.hidden = true; G.resetToWait && G.resetToWait(); } } }, 1000);
}

// ---------- nombre arriba de la cabeza ----------
export function nameSprite(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d');
  x.font = '600 28px Barlow, sans-serif'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = 'rgba(0,0,0,.7)'; x.strokeText(name, 128, 34); x.fillStyle = '#fff'; x.fillText(name, 128, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(2, 0.375, 1); return s;
}

// ---------- celular ----------
function setupTouch() {
  const stickEl = $('tStick'), knob = stickEl.firstElementChild; let sid = null, s0 = null, lid = null, l0 = null;
  addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      if (t.target.closest('.tb, #inv, #map, #cfg, #pause, #waitBar, #death, #end, #help')) continue;
      if (t.clientX < innerWidth * 0.4 && sid == null) { sid = t.identifier; s0 = { x: t.clientX, y: t.clientY }; stickEl.hidden = false; stickEl.style.left = t.clientX + 'px'; stickEl.style.top = t.clientY + 'px'; touch.move = { x: 0, y: 0 }; }
      else if (lid == null) { lid = t.identifier; l0 = { x: t.clientX, y: t.clientY }; touch.look = touch.look || { dx: 0, dy: 0 }; }
    }
  }, { passive: true });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === sid) { const dx = clamp((t.clientX - s0.x) / 50, -1, 1), dy = clamp((t.clientY - s0.y) / 50, -1, 1); touch.move = { x: dx, y: dy }; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; G.me.sprint = dy < -0.95; }
      if (t.identifier === lid) { touch.look.dx += (t.clientX - l0.x) * 1.4; touch.look.dy += (t.clientY - l0.y) * 1.4; l0 = { x: t.clientX, y: t.clientY }; }
    }
  }, { passive: true });
  const end = e => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; touch.move = null; stickEl.hidden = true; knob.style.transform = ''; } if (t.identifier === lid) lid = null; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  const hold = (id, k) => { const b = $(id); b.addEventListener('touchstart', e => { touch[k] = true; e.preventDefault(); }, { passive: false }); b.addEventListener('touchend', e => { touch[k] = false; e.preventDefault(); }, { passive: false }); };
  hold('tFire', 'fire'); hold('tJump', 'jump');
  const tap = (id, fn) => $(id).addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false });
  tap('tAds', () => { touch.ads = !touch.ads; });
  tap('tCrouch', () => { G.me.crouch = !G.me.crouch; });
  tap('tReload', () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })));
  tap('tF', () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' })), 50); });
  tap('tInv', () => toggleInv()); tap('tMap', () => toggleMap());
  tap('tSwap', () => { const order = ['p0', 'p1', 'pistol', 'melee']; const i = order.indexOf(G.me.inv.sel); for (let k = 1; k <= 4; k++) { const s = order[(i + k) % 4]; if (s === 'melee' || (s === 'pistol' ? G.me.inv.pistol : G.me.inv.prim[+s[1]])) { A.selectSlot(s); break; } } });
  tap('tHeal', () => { for (const k of ['kitmedico', 'botiquin', 'vendas', 'analgesico', 'bebida']) if (INV.count(G.me.inv, k) && (HEALS[k].cat === 'boost' || G.me.hp < HEALS[k].max)) { A.useHeal(k); break; } });
  // soltar teclas falsas
  for (const id of ['tReload']) $(id).addEventListener('touchend', () => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' })));
}

const HTML = `
<div id="hud">
  <div id="compassWrap"><canvas id="compass" width="420" height="34"></canvas><b id="heading">0</b></div>
  <div id="topR"></div>
  <div id="feed"></div>
  <div id="zoneT" hidden></div>
  <div id="cross"><i></i><i></i><i></i><i></i></div>
  <div id="hitm"><i></i><i></i><i></i><i></i></div>
  <div id="reddot" hidden></div>
  <div id="scope" hidden></div>
  <div id="dmgdirs"></div>
  <div id="hurt"></div>
  <div id="prompt" hidden></div>
  <div id="prog" hidden><span></span><div><i></i></div></div>
  <div id="bottom">
    <div id="wslots"></div>
    <div id="ammo"></div>
    <div id="heals"></div>
    <div id="boostWrap"><i id="boost"></i></div>
    <div id="hpWrap"><i id="hpGhost"></i><i id="hpBar"></i></div>
  </div>
  <div id="equip"></div>
  <canvas id="mini" width="200" height="200"></canvas>
  <div id="fps"></div>
</div>
<div id="waitBar" hidden></div>
<div id="lockHint" hidden>Hacé clic para jugar · <b>Esc</b> menú · <b>P</b> configuración</div>
<div id="inv" hidden>
  <div class="col" data-col="near"><h3>CERCA</h3><div id="invNear" class="list"></div></div>
  <div class="col" data-col="bag"><h3>MOCHILA <span id="capTxt"></span></h3><div class="cap"><i id="capBar"></i></div><div id="invBag" class="list"></div></div>
  <div class="col eqc" data-col="eq"><h3>EQUIPO</h3><div id="invGear" class="gearrow"></div><h3>ARMAS</h3><div id="invW"></div>
  <p class="tip">Arrastrá para mover · clic derecho para la acción rápida (soltar, usar, poner) · Shift al arrastrar: la mitad · <b>Tab</b> cerrar</p></div>
</div>
<div id="map" hidden><canvas id="mapCv"></canvas><p>Clic: marcar un punto · clic derecho: borrar · <b>M</b> cerrar</p></div>
<div id="cfg" hidden><div id="cfgBox" class="box"></div></div>
<div id="pause" hidden><div class="box"><h2>Pausa</h2><button id="pResume" class="go">Volver al juego</button><button id="pOpts">⚙️ Opciones</button><button id="pHelp">❔ Controles</button><small>El juego no se frena: los demás siguen jugando.</small></div></div>
<div id="death" hidden></div>
<div id="end" hidden></div>
<div id="help" hidden><div class="box"><h2>Último en Pie</h2>
<p>Caés en una isla con nada. Juntá armas, protección y curas en las casas. La zona azul se achica: si te agarra afuera, te saca vida. El último que queda vivo gana.</p>
<div class="keys desk"><span><kbd>WASD</kbd> moverse</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espacio</kbd> saltar</span><span><kbd>C</kbd> agacharse</span><span><kbd>Clic</kbd> disparar</span><span><kbd>Clic der.</kbd> apuntar</span><span><kbd>R</kbd> recargar</span><span><kbd>F</kbd> agarrar / saltar / paracaídas</span><span><kbd>Tab</kbd> inventario</span><span><kbd>M</kbd> mapa</span><span><kbd>1-5</kbd> armas</span><span><kbd>7 8 9 0</kbd> curas</span><span><kbd>B</kbd> modo de disparo</span><span><kbd>V</kbd> 1ª / 3ª persona</span><span><kbd>G</kbd> granada</span><span><kbd>P</kbd> configuración</span></div>
<p class="mob">Palanca a la izquierda para moverte (para arriba a fondo corrés) · arrastrá a la derecha para mirar · botones para disparar, apuntar, saltar y agarrar.</p>
<button class="go">¡Vamos!</button></div></div>
<div id="tc"><div id="tStick" hidden><i></i></div>
<button class="tb" id="tFire">🔫</button><button class="tb" id="tAds">🎯</button><button class="tb" id="tJump">⤒</button><button class="tb" id="tCrouch">⤓</button><button class="tb" id="tReload">R</button><button class="tb" id="tF">F</button><button class="tb" id="tInv">🎒</button><button class="tb" id="tMap">🗺️</button><button class="tb" id="tSwap">🔁</button><button class="tb" id="tHeal">➕</button></div>
<div id="toast"></div>
<div id="loading">Cargando…</div>
`;
