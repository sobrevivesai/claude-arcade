// Gambeta Pro — la compu host es la tele; los celulares son joysticks; otra compu ve el partido y juega con el teclado
import { createMatch, HL, HW, ANIM } from './sim.js';
import { TEAMS, squad, teamOvr } from './teams.js';
import { clamp, esc, store } from './util.js';
import { unlock, sfx, crowdLevel, setVol } from './audio.js';
import { startPad } from './pad.js';

const $ = id => document.getElementById(id);
const COLS = ['#3d8bff', '#ff4a4a', '#ffd23a', '#3ad16a', '#c46aff', '#ff9a3a', '#3ad6d6', '#ff6ac8', '#ffffff'];
const LEN = { 2: 'Cortito (2 min por tiempo)', 4: 'Normal (4 min por tiempo)', 6: 'Largo (6 min por tiempo)' };
const DIFS = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };
const CAMS = { amplia: 'Amplia', normal: 'Normal (TV)', cerca: 'Cerca' };
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;

let ctx, role; // 'host' | 'pad' | 'pc'
let R = null; // renderer (host y pc)
const UI = { scr: 'title', cur: 0, ctrls: [], teams: store.get('teams', [0, 5]), opts: Object.assign({ len: 4, dif: 'normal', cam: 'normal', night: false }, store.get('opts', {})), res: null, msg: '' };

(async () => {
  ctx = await Arcade.ready();
  role = ctx.isHost || !ctx.online ? 'host' : isTouch ? 'pad' : 'pc';
  document.body.classList.add('r-' + role);
  if (role === 'pad') { startPad({ ctx }); return; }
  const { createRenderer } = await import('./render.js');
  R = createRenderer($('cv'), { low: isTouch });
  R.setupTeams(TEAMS.length ? [TEAMS[UI.teams[0]], TEAMS[UI.teams[1]]] : [], []);
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  if (role === 'host') hostMain(); else pcMain();
  requestAnimationFrame(frame);
})();

// ================= teclado (host y compu cliente) =================
const K = {};
addEventListener('keydown', e => { K[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
function keyInput() {
  const x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0), z = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0);
  return { x, z, a: K.KeyJ || K.Space || K.Enter ? 1 : 0, b: K.KeyK ? 1 : 0, c: K.KeyL ? 1 : 0, r: K.ShiftLeft || K.ShiftRight ? 1 : 0, p: K.Escape || K.KeyP ? 1 : 0, back: K.Backspace || K.Escape ? 1 : 0 };
}

// ================= HOST =================
const inputs = new Map(); // id control -> {x,z,a,b,c,r,p,back}
const prevIn = new Map(), latched = new Map(), lastCnt = new Map();
let sim = null, simAcc = 0, lastUiSent = '', uiT = 0, stT = 0, padT = 0, navT = new Map();
function ctrlName(id) { if (id === 'kb') return 'Teclado'; const p = (Arcade.players || []).find(q => q.id === id); return p ? p.name : 'Jugador'; }
function addCtrl(id, kind) {
  let c = UI.ctrls.find(q => q.id === id);
  if (!c) { c = { id, kind, name: ctrlName(id), side: 0, ready: false, col: COLS[UI.ctrls.length % COLS.length] }; UI.ctrls.push(c); }
  else c.kind = kind || c.kind;
  return c;
}
function hostMain() {
  addCtrl('kb', 'kb');
  if (ctx.online) {
    for (const p of ctx.players) if (p.id !== ctx.me.id) addCtrl(p.id, 'pad');
    Arcade.on('hi', (d, from) => { addCtrl(from, d && d.kind === 'pc' ? 'pc' : 'pad'); pushUi(true); });
    Arcade.on('in', (d, from) => {
      if (!d) return;
      // toques muy rápidos (apretar y soltar entre dos cuadros) no se pierden: se cuentan
      if (Array.isArray(d.n)) { const old = lastCnt.get(from) || d.n.map(() => 0), L = latched.get(from) || {}; ['a', 'b', 'c', 'p'].forEach((k, i) => { if ((d.n[i] | 0) > (old[i] | 0)) L[k] = 1; }); latched.set(from, L); lastCnt.set(from, d.n.slice()); }
      inputs.set(from, { x: clamp(+d.x || 0, -1, 1), z: clamp(+d.z || 0, -1, 1), a: d.b & 1, b: d.b >> 1 & 1, c: d.b >> 2 & 1, r: d.b >> 3 & 1, p: d.b >> 4 & 1, back: d.b >> 5 & 1 }); if (!UI.ctrls.some(c => c.id === from)) addCtrl(from, 'pad'); });
    Arcade.onPlayerLeft(id => { const c = UI.ctrls.find(q => q.id === id); if (c && sim) sim.setCtl(id, -1); UI.ctrls = UI.ctrls.filter(q => q.id !== id); inputs.delete(id); pushUi(true); });
  }
  // el host también usa el mouse en los menús
  $('menu').addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (a === 'item') { UI.cur = +el.dataset.i; menuSelect('kb'); }
    else if (a === 'team') { const s = +el.dataset.s, d = +el.dataset.d; UI.teams[s] = (UI.teams[s] + d + TEAMS.length) % TEAMS.length; if (UI.teams[0] === UI.teams[1]) UI.teams[s] = (UI.teams[s] + d + TEAMS.length) % TEAMS.length; store.set('teams', UI.teams); R.setupTeams([TEAMS[UI.teams[0]], TEAMS[UI.teams[1]]], []); sfx('menu'); }
    else if (a === 'side') { const c = UI.ctrls.find(q => q.id === el.dataset.id); if (c) { c.side = clamp(c.side + (+el.dataset.d), -1, 1); c.ready = false; sfx('menu'); } }
    else if (a === 'play') startMatch();
    else if (a === 'back') { UI.scr = 'title'; UI.cur = 0; sfx('back'); }
    else if (a === 'opt') { cycleOpt(el.dataset.k, 1); }
    renderMenu(); pushUi();
  });
  renderMenu();
}
const TITLE_ITEMS = [['play', 'PARTIDO AMISTOSO'], ['opts', 'OPCIONES'], ['exit', 'VOLVER A LA SALA']];
const OPT_ITEMS = [['len', 'Duración'], ['dif', 'Dificultad de la CPU'], ['cam', 'Cámara'], ['night', 'Horario'], ['back', 'Volver']];
const PAUSE_ITEMS = [['resume', 'SEGUIR JUGANDO'], ['cam', 'CAMBIAR CÁMARA'], ['quit', 'SALIR AL MENÚ']];
const END_ITEMS = [['again', 'REVANCHA'], ['menu', 'MENÚ PRINCIPAL'], ['exit', 'TERMINAR (VOLVER A LA SALA)']];
function cycleOpt(k, d) {
  const O = UI.opts;
  if (k === 'len') { const l = [2, 4, 6]; O.len = l[(l.indexOf(O.len) + d + 3) % 3]; }
  if (k === 'dif') { const l = Object.keys(DIFS); O.dif = l[(l.indexOf(O.dif) + d + 3) % 3]; }
  if (k === 'cam') { const l = Object.keys(CAMS); O.cam = l[(l.indexOf(O.cam) + d + 3) % 3]; }
  if (k === 'night') O.night = !O.night;
  if (k === 'back') { UI.scr = 'title'; UI.cur = 1; }
  R.setNight(O.night); store.set('opts', O); sfx('menu');
}
function itemsOf(scr) { return scr === 'title' ? TITLE_ITEMS : scr === 'opts' ? OPT_ITEMS : scr === 'pause' ? PAUSE_ITEMS : scr === 'end' ? END_ITEMS : []; }
function menuSelect(id) {
  const it = itemsOf(UI.scr)[UI.cur]; if (!it) return;
  const k = it[0]; sfx('ok');
  if (UI.scr === 'title') { if (k === 'play') { UI.scr = 'sides'; for (const c of UI.ctrls) c.ready = false; } if (k === 'opts') { UI.scr = 'opts'; UI.cur = 0; } if (k === 'exit') leaveToRoom(); }
  else if (UI.scr === 'opts') cycleOpt(k, 1);
  else if (UI.scr === 'pause') { if (k === 'resume') UI.scr = 'match'; if (k === 'cam') cycleOpt('cam', 1); if (k === 'quit') { sim = null; UI.scr = 'title'; UI.cur = 0; } }
  else if (UI.scr === 'end') { if (k === 'again') startMatch(); if (k === 'menu') { sim = null; UI.scr = 'sides'; for (const c of UI.ctrls) c.ready = false; } if (k === 'exit') leaveToRoom(); }
  void id;
}
function leaveToRoom() {
  if (!ctx.online) { UI.msg = 'Estás jugando solo: cerrá el juego con el botón de la plataforma.'; return; }
  const r = UI.res; const win = r ? (r.score[0] > r.score[1] ? -1 : r.score[1] > r.score[0] ? 1 : 0) : 0;
  const winners = win ? UI.ctrls.filter(c => c.side === win && c.id !== 'kb').map(c => c.id).concat(win && UI.ctrls.find(c => c.id === 'kb' && c.side === win) ? [ctx.me.id] : []) : [];
  Arcade.end({ winners, text: r ? `${TEAMS[UI.teams[0]].abbr} ${r.score[0]} - ${r.score[1]} ${TEAMS[UI.teams[1]].abbr}` : 'Partido terminado' });
}
// navegación de menús con cualquier control (joystick del celu o teclado)
function navigate(id, I, P) {
  const now = performance.now(), last = navT.get(id) || 0;
  const press = k => I[k] && !P[k];
  const items = itemsOf(UI.scr);
  const dirY = I.z < -0.6 ? -1 : I.z > 0.6 ? 1 : 0, dirX = I.x < -0.6 ? -1 : I.x > 0.6 ? 1 : 0;
  const was = (P.z < -0.6 ? -1 : P.z > 0.6 ? 1 : 0) * 10 + (P.x < -0.6 ? -1 : P.x > 0.6 ? 1 : 0);
  const fresh = dirY * 10 + dirX !== was || now - last > 320;
  if (UI.scr === 'sides') {
    const c = UI.ctrls.find(q => q.id === id); if (!c) return;
    if (dirX && fresh && !c.ready) { c.side = clamp(c.side + dirX, -1, 1); navT.set(id, now); sfx('menu'); }
    if (dirY && fresh && c.side && !c.ready) { const s = c.side < 0 ? 0 : 1; UI.teams[s] = (UI.teams[s] + dirY + TEAMS.length) % TEAMS.length; if (UI.teams[0] === UI.teams[1]) UI.teams[s] = (UI.teams[s] + dirY + TEAMS.length) % TEAMS.length; store.set('teams', UI.teams); R.setupTeams([TEAMS[UI.teams[0]], TEAMS[UI.teams[1]]], []); navT.set(id, now); sfx('menu'); }
    if (press('a')) { if (c.ready || (id === 'kb' && UI.ctrls.filter(q => q.side).every(q => q.ready || q === c))) { if (id === 'kb' || UI.ctrls.filter(q => q.side).every(q => q.ready)) { startMatch(); return; } } c.ready = !!c.side; sfx(c.side ? 'ok' : 'back'); if (c.side && UI.ctrls.filter(q => q.side).every(q => q.ready)) setTimeout(() => { if (UI.scr === 'sides' && UI.ctrls.filter(q => q.side).every(q => q.ready)) startMatch(); }, 700); }
    if (press('back') || press('b')) { if (c.ready) c.ready = false; else if (id === 'kb') { UI.scr = 'title'; UI.cur = 0; } sfx('back'); }
    return;
  }
  if (UI.scr === 'match') { if (press('p')) { UI.scr = 'pause'; UI.cur = 0; sfx('back'); } return; }
  if (!items.length) return;
  if (dirY && fresh) { UI.cur = (UI.cur + dirY + items.length) % items.length; navT.set(id, now); sfx('menu'); }
  if (UI.scr === 'opts' && dirX && fresh) { const k = items[UI.cur][0]; if (k !== 'back') cycleOpt(k, dirX); navT.set(id, now); }
  if (press('a')) menuSelect(id);
  if (press('back') || press('b') || (UI.scr === 'pause' && press('p'))) { if (UI.scr === 'opts') { UI.scr = 'title'; UI.cur = 1; } else if (UI.scr === 'pause') UI.scr = 'match'; sfx('back'); }
}
function startMatch() {
  const teams = UI.teams.slice();
  sim = createMatch({ teams, halfLen: UI.opts.len * 60, dif: UI.opts.dif, seed: Date.now() });
  for (const c of UI.ctrls) if (c.side) sim.setCtl(c.id, c.side < 0 ? 0 : 1);
  R.setupTeams([TEAMS[teams[0]], TEAMS[teams[1]]], sim.M.players);
  R.setNight(UI.opts.night);
  UI.scr = 'match'; UI.res = null; simAcc = 0;
  banner('¡A JUGAR!', `${TEAMS[teams[0]].name} vs ${TEAMS[teams[1]].name}`, 2200);
  sfx('whistle', { n: 1 });
  pushUi(true);
}
function pushUi(force) {
  if (!ctx.online) return;
  const s = JSON.stringify({ scr: UI.scr, cur: UI.cur, ctrls: UI.ctrls, teams: UI.teams, opts: UI.opts, res: UI.res, msg: UI.msg });
  if (!force && s === lastUiSent) return; lastUiSent = s;
  Arcade.send('ui', JSON.parse(s));
}
function snapshot() {
  const M = sim.M, r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  return {
    p: M.players.map(p => [r2(p.x), r2(p.z), r2(p.face), p.anim, r2(Math.max(0, p.animT)), r1(Math.hypot(p.vx, p.vz))]),
    b: [r2(M.ball.x), r2(M.ball.y), r2(M.ball.z), r1(M.ball.vx), r1(M.ball.vz)],
    s: M.score, c: Math.round(M.clock), h: M.half, st: M.state, hl: M.halfLen,
    cl: [...M.ctl.entries()].map(([id, c]) => [id, c.pid, c.charge >= 0 ? Math.round(c.charge * 100) : -1]),
  };
}
function hostFrame(dt) {
  // entradas
  inputs.set('kb', keyInput());
  const eff = new Map();
  for (const [id, I] of inputs) { const L = latched.get(id), E = { ...I }; if (L) { for (const k in L) E[k] = 1; latched.delete(id); } eff.set(id, E); const P = prevIn.get(id) || {}; navigate(id, E, P); prevIn.set(id, E); }
  if (sim && UI.scr === 'match') {
    for (const [id, c] of sim.M.ctl) { const I = eff.get(id); if (I) Object.assign(c.in, I); }
    simAcc += dt; let n = 0;
    while (simAcc >= 1 / 60 && n < 6) { simAcc -= 1 / 60; n++; sim.step(1 / 60); handleEvents(sim.M.events); if (sim.M.state === 'end' && !UI.res) finishMatch(); }
  }
  // red
  if (ctx.online) {
    uiT -= dt; if (uiT <= 0) { uiT = 0.1; pushUi(); }
    stT -= dt; if (sim && stT <= 0 && UI.ctrls.some(c => c.kind === 'pc')) { stT = 0.05; Arcade.send('st', snapshot(), { volatile: true }); }
    padT -= dt; if (padT <= 0) { padT = 0.25; sendPads(); }
  }
}
function sendPads() {
  const M = sim && sim.M;
  for (const c of UI.ctrls) {
    if (c.id === 'kb') continue;
    const cc = M && M.ctl.get(c.id), p = cc && cc.pid >= 0 ? M.players[cc.pid] : null;
    const team = c.side ? (c.side < 0 ? 0 : 1) : -1;
    const att = M && team >= 0 && (M.ball.owner >= 0 ? M.players[M.ball.owner].team === team : M.ball.lastTeam === team);
    Arcade.send('pad', {
      scr: UI.scr, col: c.col, side: c.side, ready: c.ready, cur: UI.cur, items: itemsOf(UI.scr).map(i => i[1]),
      tm: [TEAMS[UI.teams[0]].abbr, TEAMS[UI.teams[1]].abbr], tc: [TEAMS[UI.teams[0]].c, TEAMS[UI.teams[1]].c],
      s: M ? M.score : [0, 0], clk: M ? clockText(M) : '', pl: p ? `${p.num} · ${p.name}` : '', att: att ? 1 : 0, has: p && M.ball.owner === p.id ? 1 : 0, st: M ? M.state : '',
    }, { to: c.id, volatile: true });
  }
}
function handleEvents(evs) {
  for (const e of evs) {
    playEvent(e);
    if (ctx.online && ['goal', 'whistle', 'post', 'half', 'end', 'out', 'save', 'shot'].includes(e.k)) Arcade.send('ev', e);
  }
}
function finishMatch() {
  const M = sim.M;
  UI.res = { score: M.score.slice(), shots: M.stats.shots, onT: M.stats.onTarget, poss: Math.round(M.stats.poss[0] / (M.stats.poss[0] + M.stats.poss[1] || 1) * 100) };
  setTimeout(() => { if (UI.scr === 'match') { UI.scr = 'end'; UI.cur = 0; pushUi(true); } }, 3500);
}

// ================= COMPU QUE SE UNE (ve el partido y juega con teclado) =================
let netState = [], lastUi = null;
function pcMain() {
  Arcade.send('hi', { kind: 'pc' });
  Arcade.on('ui', (d, from) => { if (from !== Arcade.ctx.hostId) return; const teamsChanged = !lastUi || JSON.stringify(lastUi.teams) !== JSON.stringify(d.teams) || (lastUi.scr !== 'match' && d.scr === 'match'); Object.assign(UI, d); lastUi = d; if (teamsChanged) setupPcTeams(); R.setNight(UI.opts.night); renderMenu(); });
  Arcade.on('st', (d, from) => { if (from !== Arcade.ctx.hostId) return; netState.push({ t: performance.now(), d }); if (netState.length > 6) netState.shift(); });
  Arcade.on('ev', (d, from) => { if (from === Arcade.ctx.hostId) playEvent(d); });
  Arcade.onHostChanged(() => { if (Arcade.isHost()) location.reload(); });
  setInterval(() => sendInput(), 50);
  renderMenu();
}
let pcPlayers = null;
function setupPcTeams() {
  pcPlayers = [0, 1].flatMap(t => squad(UI.teams[t]).map((s, i) => ({ id: t * 11 + i, team: t, role: s.role, num: s.num, name: s.name })));
  R.setupTeams([TEAMS[UI.teams[0]], TEAMS[UI.teams[1]]], pcPlayers);
}
let lastSent = '', sendKeep = 0;
function sendInput() {
  const I = keyInput(), b = I.a | I.b << 1 | I.c << 2 | I.r << 3 | I.p << 4 | I.back << 5, s = I.x + ',' + I.z + ',' + b;
  sendKeep -= 0.05;
  if (s !== lastSent) { Arcade.send('in', { x: I.x, z: I.z, b }); lastSent = s; sendKeep = 0.5; }
  else if (sendKeep <= 0) { Arcade.send('in', { x: I.x, z: I.z, b }, { volatile: true }); sendKeep = 0.5; }
}
// estado para dibujar: en el host sale de la simulación; en la otra compu, interpolado de lo que llega
const runAcc = new Float32Array(22);
function viewState(dt) {
  if (role === 'host') {
    if (!sim) return null; const M = sim.M;
    return { p: M.players.map(p => ({ x: p.x, z: p.z, face: p.face, a: p.anim, at: p.animT, sp: Math.hypot(p.vx, p.vz), run: p.run })), b: { x: M.ball.x, y: M.ball.y, z: M.ball.z, vx: M.ball.vx, vz: M.ball.vz }, M: { score: M.score, clock: M.clock, half: M.half, state: M.state, halfLen: M.halfLen }, cl: [...M.ctl.entries()].map(([id, c]) => [id, c.pid, c.charge >= 0 ? c.charge * 100 : -1]) };
  }
  if (netState.length < 1) return null;
  const t = performance.now() - 100; let a = netState[0], c = netState[netState.length - 1], k = 1;
  for (let i = netState.length - 1; i > 0; i--) if (netState[i - 1].t <= t) { a = netState[i - 1]; c = netState[i]; k = clamp((t - a.t) / Math.max(1, c.t - a.t), 0, 1); break; }
  const A = a.d, C = c.d, L = (x, y) => x + (y - x) * k;
  const p = C.p.map((q, i) => { const o = A.p[i] || q; runAcc[i] += q[5] * dt; let df = q[2] - o[2]; if (df > Math.PI) df -= Math.PI * 2; if (df < -Math.PI) df += Math.PI * 2; return { x: L(o[0], q[0]), z: L(o[1], q[1]), face: o[2] + df * k, a: q[3], at: q[4], sp: q[5], run: runAcc[i] }; });
  return { p, b: { x: L(A.b[0], C.b[0]), y: L(A.b[1], C.b[1]), z: L(A.b[2], C.b[2]), vx: C.b[3], vz: C.b[4] }, M: { score: C.s, clock: C.c, half: C.h, state: C.st, halfLen: C.hl }, cl: C.cl };
}

// ================= eventos (sonido y carteles) =================
function playEvent(e) {
  if (e.k === 'kick') sfx('kick', e);
  if (e.k === 'shot') sfx('shot', e);
  if (e.k === 'bounce') sfx('bounce', e);
  if (e.k === 'post') { sfx('post'); banner('¡PALO!', '', 1200, 'small'); }
  if (e.k === 'tackle') sfx('tackle');
  if (e.k === 'whistle') sfx('whistle', e);
  if (e.k === 'save') { sfx('ooh'); banner(e.catch ? '¡LA ATAJÓ!' : '¡QUÉ ATAJADA!', '', 1300, 'small'); }
  if (e.k === 'goal') {
    sfx('goal'); R.cheer(1, e.t);
    const T = TEAMS[UI.teams[e.t]], who = e.p >= 0 ? playerName(e.p) : 'en contra';
    banner('¡GOOOOL!', `${T.name} · ${who}`, 3000, 'goal', T.c);
  }
  if (e.k === 'half') banner('ENTRETIEMPO', 'Cambian de lado', 3500);
  if (e.k === 'end') banner('FINAL DEL PARTIDO', '', 3500);
  if (e.k === 'out') banner({ throw: 'Lateral', corner: 'Córner', goalkick: 'Saque de arco' }[e.kind] || '', '', 1100, 'small');
}
function playerName(id) { const t = id < 11 ? 0 : 1, s = squad(UI.teams[t])[id % 11]; return `${s.num}. ${s.name}`; }
let bannerT = 0;
function banner(t, sub, ms, kind = '', color) {
  if (!t) return;
  const b = $('banner'); b.className = 'on ' + kind; b.innerHTML = `<b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`; if (color) b.style.setProperty('--tc', color);
  bannerT = ms / 1000;
}

// ================= HUD =================
function clockText(M) { const m = Math.min(M.half === 1 ? 45 : 90, (M.clock / M.halfLen) * 45); const mm = Math.floor(m), ss = Math.floor((m - mm) * 60); return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); }
function drawHud(S) {
  const show = UI.scr === 'match' || UI.scr === 'pause' || (UI.scr === 'end' && S);
  $('hud').hidden = !show || !S;
  if (!S || !show) return;
  const T0 = TEAMS[UI.teams[0]], T1 = TEAMS[UI.teams[1]];
  $('bug').innerHTML = `<div class="tm" style="--c:${T0.c};--t:${T0.t}"><i></i><b>${T0.abbr}</b></div><div class="sc">${S.M.score[0]}<span>-</span>${S.M.score[1]}</div><div class="tm r" style="--c:${T1.c};--t:${T1.t}"><b>${T1.abbr}</b><i></i></div><div class="clk">${clockText(S.M)}</div>${S.M.half === 2 ? '<div class="h">2T</div>' : '<div class="h">1T</div>'}`;
  // radar
  const c = $('radar'), x = c.getContext('2d'), W = c.width, H = c.height;
  x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(20,60,20,.55)'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1; x.strokeRect(1, 1, W - 2, H - 2); x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke(); x.beginPath(); x.arc(W / 2, H / 2, H * 0.13, 0, 7); x.stroke();
  x.strokeRect(1, H * 0.2, W * 0.157, H * 0.6); x.strokeRect(W - 1 - W * 0.157, H * 0.2, W * 0.157, H * 0.6);
  const px = v => (v + HL) / (2 * HL) * W, pz = v => (v + HW) / (2 * HW) * H;
  S.p.forEach((p, i) => { x.fillStyle = i < 11 ? T0.c : T1.c; x.strokeStyle = '#000'; x.beginPath(); x.arc(px(p.x), pz(p.z), 3.2, 0, 7); x.fill(); x.stroke(); });
  for (const [id, pid] of S.cl || []) { if (pid < 0) continue; const cc = UI.ctrls.find(q => q.id === id); const p = S.p[pid]; x.strokeStyle = cc ? cc.col : '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(px(p.x), pz(p.z), 5.5, 0, 7); x.stroke(); }
  x.fillStyle = '#fff'; x.beginPath(); x.arc(px(S.b.x), pz(S.b.z), 2.5, 0, 7); x.fill();
  // marcador de cada control arriba de su jugador
  let h = '';
  for (const [id, pid, ch] of S.cl || []) {
    if (pid < 0) continue; const cc = UI.ctrls.find(q => q.id === id); if (!cc) continue;
    const p = S.p[pid], [sx, sy, ok] = R.project(p.x, 2.3, p.z); if (!ok) continue;
    const name = playerName(pid).replace(/^\d+\. /, '');
    h += `<div class="cur" style="left:${sx}px;top:${sy}px;--c:${cc.col}"><span>${esc(name)}</span><i></i>${ch >= 0 ? `<div class="pw"><em style="width:${ch}%"></em></div>` : ''}</div>`;
  }
  $('curs').innerHTML = h;
  // abajo: quién maneja a quién
  $('who').innerHTML = (S.cl || []).map(([id, pid]) => { const cc = UI.ctrls.find(q => q.id === id); if (!cc || pid < 0) return ''; return `<div style="--c:${cc.col}"><i></i><b>${esc(cc.name)}</b><span>${esc(playerName(pid))}</span></div>`; }).join('');
  const st = S.M.state, txt = { kickoff: 'Saque del medio', throw: 'Lateral', corner: 'Córner', goalkick: 'Saque de arco' }[st] || '';
  $('setp').textContent = txt; $('setp').hidden = !txt;
}

// ================= menús (los dibuja el host y la otra compu) =================
function renderMenu() {
  const m = $('menu'); const scr = UI.scr;
  m.hidden = scr === 'match';
  if (scr === 'match') return;
  const T0 = TEAMS[UI.teams[0]], T1 = TEAMS[UI.teams[1]], host = role === 'host';
  const list = items => `<ul class="mitems">${items.map(([k, t], i) => `<li data-act="item" data-i="${i}" class="${UI.cur === i ? 'on' : ''}">${esc(t)}${k in UI.opts || k === 'len' ? `<span>${esc(optText(k))}</span>` : ''}</li>`).join('')}</ul>`;
  const ctrlChips = () => `<div class="chips">${UI.ctrls.map(c => `<span style="--c:${c.col}">${c.kind === 'pad' ? '📱' : c.kind === 'pc' ? '💻' : '⌨️'} ${esc(c.name)}</span>`).join('')}</div>`;
  let h = '';
  if (scr === 'title') {
    h = `<div class="title"><div class="logo"><b>GAMBETA</b><i>PRO</i></div><small class="sub">FÚTBOL DE TRANSMISIÓN · TEMPORADA 26</small>${list(TITLE_ITEMS)}
      <div class="join"><b>¿Cómo se juega?</b><p>Esta pantalla es la tele. Los que entraron a la sala desde el <b>celular</b> lo usan como joystick; si entraron desde una <b>compu</b>, ven el partido y juegan con el teclado. Con el teclado de esta compu también podés jugar.</p>${ctx.online ? '' : '<p class="warn">Estás solo: jugás contra la CPU con el teclado. Para sumar celulares, creá una sala en ClaudeArcade, que entren con el código y después abrí Gambeta Pro.</p>'}</div>
      ${ctrlChips()}${UI.msg ? `<p class="warn">${esc(UI.msg)}</p>` : ''}</div>`;
  } else if (scr === 'opts') {
    h = `<div class="panel"><h2>OPCIONES</h2>${list(OPT_ITEMS)}<p class="hint">◀ ▶ cambia · A elige · B vuelve</p></div>`;
  } else if (scr === 'sides') {
    const card = (T, s) => `<div class="tcard ${s ? 'r' : ''}" style="--c:${T.c};--t:${T.t}"><div class="crest">${crest(T)}</div><button class="arr" data-act="team" data-s="${s}" data-d="-1">▲</button><h3>${esc(T.name)}</h3><button class="arr" data-act="team" data-s="${s}" data-d="1">▼</button>
      <div class="stats">${[['ATA', T.att], ['MED', T.mid], ['DEF', T.def], ['VEL', T.spd]].map(([n, v]) => `<div><span>${n}</span><i><em style="width:${(v - 60) / 35 * 100}%"></em></i><b>${v}</b></div>`).join('')}</div><div class="ovr">${teamOvr(T)}</div><small>${s ? 'VISITANTE' : 'LOCAL'}</small></div>`;
    const rows = UI.ctrls.map(c => `<div class="crow"><button class="sarr" data-act="side" data-id="${esc(c.id)}" data-d="-1" ${host ? '' : 'disabled'}>◀</button><div class="slots"><div class="slot">${c.side === -1 ? chip(c) : ''}</div><div class="slot mid">${c.side === 0 ? chip(c) : ''}</div><div class="slot">${c.side === 1 ? chip(c) : ''}</div></div><button class="sarr" data-act="side" data-id="${esc(c.id)}" data-d="1" ${host ? '' : 'disabled'}>▶</button></div>`).join('');
    h = `<div class="sides"><h2>ELEGÍ TU LADO</h2><div class="sgrid">${card(T0, 0)}<div class="ctrls"><div class="lbl"><span>LOCAL</span><span>CPU / no juega</span><span>VISITANTE</span></div>${rows}</div>${card(T1, 1)}</div>
      <p class="hint">Mové el joystick ◀ ▶ para elegir lado · ▲ ▼ cambia el equipo de tu lado · <b>A</b> listo · los lados sin nadie los maneja la CPU</p>
      <div class="sbtns">${host ? '<button class="btn" data-act="back">‹ Volver</button><button class="btn go" data-act="play">▶ JUGAR</button>' : '<i>El host arranca el partido</i>'}</div></div>`;
  } else if (scr === 'pause') {
    h = `<div class="panel"><h2>PAUSA</h2>${list(PAUSE_ITEMS)}</div>`;
  } else if (scr === 'end') {
    const r = UI.res || { score: [0, 0], shots: [0, 0], onT: [0, 0], poss: 50 };
    h = `<div class="panel wide"><h2>FINAL DEL PARTIDO</h2><div class="final"><div style="--c:${T0.c}">${crest(T0)}<b>${esc(T0.name)}</b></div><div class="fs">${r.score[0]} - ${r.score[1]}</div><div style="--c:${T1.c}">${crest(T1)}<b>${esc(T1.name)}</b></div></div>
      <table class="st"><tr><td>${r.shots[0]}</td><th>Remates</th><td>${r.shots[1]}</td></tr><tr><td>${r.onT[0]}</td><th>Al arco</th><td>${r.onT[1]}</td></tr><tr><td>${r.poss}%</td><th>Posesión</th><td>${100 - r.poss}%</td></tr></table>${list(END_ITEMS)}</div>`;
  }
  m.innerHTML = h;
  m.classList.toggle('dim', scr === 'pause' || scr === 'end');
}
function chip(c) { return `<span class="chip ${c.ready ? 'ready' : ''}" style="--c:${c.col}">${c.kind === 'pad' ? '📱' : c.kind === 'pc' ? '💻' : '⌨️'} ${esc(c.name)}${c.ready ? ' ✔' : ''}</span>`; }
function optText(k) { const O = UI.opts; if (k === 'len') return LEN[O.len]; if (k === 'dif') return DIFS[O.dif]; if (k === 'cam') return CAMS[O.cam]; if (k === 'night') return O.night ? 'Noche' : 'Día'; return ''; }
export function crest(T) {
  return `<svg viewBox="0 0 60 70"><path d="M30 2 L56 10 L54 40 Q50 60 30 68 Q10 60 6 40 L4 10 Z" fill="${T.c}" stroke="${T.t}" stroke-width="4"/><path d="M8 26 H52" stroke="${T.t}" stroke-width="5"/><text x="30" y="52" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="15" fill="${T.t}">${T.abbr}</text></svg>`;
}

// ================= bucle =================
let last = performance.now(), crowdT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (role === 'host') hostFrame(dt);
  const S = viewState(dt);
  if (S) R.updateCamera(S.b.x, S.b.z, dt, UI.opts.cam);
  else R.updateCamera(Math.sin(now / 6000) * 30, 0, dt, 'amplia');
  R.draw(S, dt, now / 1000);
  drawHud(S);
  if (UI.scr !== shownScr) { shownScr = UI.scr; renderMenu(); }
  if (role === 'host' && UI.scr !== 'match') renderMenuThrottled(dt);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').className = ''; }
  crowdT -= dt; if (crowdT <= 0 && S) { crowdT = 0.5; const near = Math.max(0, 1 - (HL - Math.abs(S.b.x)) / 30); crowdLevel(UI.scr === 'match' ? near * 0.8 + 0.1 : 0.05); }
}
let menuT = 0, shownScr = '';
function renderMenuThrottled(dt) { menuT -= dt; if (menuT <= 0) { menuT = 0.12; renderMenu(); } }
setVol(store.get('vol', 0.8));
