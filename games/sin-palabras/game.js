// Sin Palabras — cartas del 1 al 100 en orden, en equipo y sin hablar. El host lleva la partida.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem('sp:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('sp:' + k, JSON.stringify(v)); } catch { /* nada */ } } };
const COLS = ['#4c8df6', '#e5534b', '#f2c14e', '#3fbf7f', '#b072f0', '#ff8f3a', '#38c6d9', '#ef6fb5'];
const BOT_NAMES = ['Don Tito', 'La Chola', 'El Tano', 'Doña Rosa', 'Pocho', 'Cacho', 'La Negra', 'Chiquito', 'Coco', 'Beba'];
const PACE = { lento: 0.34, normal: 0.22, rapido: 0.14 };
const REWARD = { 2: 'star', 4: 'star' };
const MAX_LEVEL = 5; // pasando el nivel 5 ganan

let ctx, me, isHost = false, online = false;
let S = null; // estado público (lo que se ve)
let myHand = [];
let muted = store.get('mute', false);

// ================= sonido =================
let AC = null;
function au() { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* sin audio */ } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d, type = 'sine', g = 0.15, f2) { const A = au(); if (!A || muted) return; const t = A.currentTime, o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(v).connect(A.destination); o.start(t); o.stop(t + d + 0.02); }
function swish() { const A = au(); if (!A || muted) return; const t = A.currentTime, n = A.createBuffer(1, A.sampleRate * 0.15, A.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = A.createBufferSource(); s.buffer = n; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; const g = A.createGain(); g.gain.value = 0.25; s.connect(f).connect(g).connect(A.destination); s.start(t); }
const SFX = {
  card: () => { swish(); tone(180, 0.07, 'sine', 0.2, 90); },
  bad: () => { tone(160, 0.5, 'sawtooth', 0.12, 70); tone(120, 0.6, 'square', 0.06, 60); },
  ready: () => tone(660, 0.08, 'triangle', 0.1),
  go: () => { tone(523, 0.15, 'sine', 0.12); setTimeout(() => tone(784, 0.25, 'sine', 0.12), 140); },
  level: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * 110)),
  star: () => [1200, 1600, 2000].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'sine', 0.08), i * 70)),
  win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.13), i * 140)),
  stop: () => { tone(880, 0.12, 'square', 0.08); setTimeout(() => tone(660, 0.18, 'square', 0.08), 120); },
};

// ================= HOST: la partida =================
const H = { seats: [], phase: 'lobby', level: 0, maxLevel: MAX_LEVEL, tries: 1, best: 0, stars: 1, pile: [], vote: null, msg: '', bots: store.get('bots', 2), pace: store.get('pace', 'normal'), timers: [], botPlan: new Map(), countT: 0, levelT: 0, endT: 0 };
const nHumans = () => H.seats.filter(s => !s.bot).length;
function seatOf(id) { return H.seats.find(s => s.id === id); }
function syncSeats() {
  // humanos de la sala + bots
  const humans = (online ? Arcade.players : [ctx.me]).map(p => ({ id: p.id, name: p.name }));
  const old = new Map(H.seats.map(s => [s.id, s]));
  const seats = humans.map((p, i) => old.get(p.id) || { id: p.id, name: p.name, bot: false, hand: [], ready: false });
  const nb = Math.max(0, Math.min(8 - seats.length, H.bots));
  for (let i = 0; i < nb; i++) { const id = 'bot' + i; seats.push(old.get(id) || { id, name: BOT_NAMES[i], bot: true, hand: [], ready: false }); }
  seats.forEach((s, i) => { s.col = COLS[i % COLS.length]; });
  H.seats = seats;
}
function levelsFor() { return MAX_LEVEL; }
function startGame() {
  syncSeats();
  if (H.seats.length < 2) { toast('Hacen falta al menos 2 en la mesa: sumá un bot'); return; }
  const n = H.seats.length;
  H.maxLevel = MAX_LEVEL; H.stars = 1; H.level = 0; H.tries = 1; H.best = 0; void n;
  nextLevel();
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function nextLevel() {
  H.level++; H.pile = []; H.vote = null;
  const deck = shuffle([...Array(100)].map((_, i) => i + 1));
  for (const s of H.seats) { s.hand = deck.splice(0, H.level).sort((a, b) => a - b); s.ready = false; }
  H.phase = 'ready'; H.msg = ''; clearBots();
  push(); sendHands();
  botReadyLater();
}
function sendHands() {
  for (const s of H.seats) {
    if (s.bot) continue;
    if (s.id === me) { myHand = s.hand.slice(); renderHand(); }
    else Arcade.send('hand', { h: s.hand }, { to: s.id });
  }
}
function botReadyLater() {
  for (const s of H.seats) if (s.bot && !s.ready) later(600 + Math.random() * 1200, () => { if (H.phase === 'ready' && !s.ready) { s.ready = true; checkReady(); push(); } });
}
function later(ms, fn) { const t = setTimeout(fn, ms); H.timers.push(t); return t; }
function clearBots() { for (const t of H.botPlan.values()) clearTimeout(t); H.botPlan.clear(); }
function checkReady() {
  if (H.phase !== 'ready') return;
  if (!H.seats.every(s => s.ready || !s.hand.length)) return;
  H.phase = 'count'; H.msg = ''; push();
  later(1800, () => { if (H.phase === 'count') { H.phase = 'play'; push(); planBots(); } });
}
// los bots "sienten" el tiempo: cuanto más lejos está su carta de la última jugada, más esperan
function planBots() {
  clearBots();
  if (H.phase !== 'play') return;
  const top = H.pile.length ? H.pile[H.pile.length - 1].v : 0, pace = PACE[H.pace] || PACE.normal;
  for (const s of H.seats) {
    if (!s.bot || !s.hand.length) continue;
    const gap = Math.max(1, s.hand[0] - top);
    const ms = (0.5 + gap * pace * (0.8 + Math.random() * 0.45)) * 1000;
    H.botPlan.set(s.id, setTimeout(() => act(s.id, { k: 'play' }), ms));
  }
}
function act(from, a) {
  const s = seatOf(from); if (!s || !a) return;
  if (a.k === 'ready' && H.phase === 'ready') { s.ready = !s.ready; checkReady(); push(); return; }
  if (a.k === 'stop' && (H.phase === 'play' || H.phase === 'count')) {
    H.phase = 'ready'; clearBots(); for (const q of H.seats) q.ready = false; H.msg = `✋ ${s.name} pidió parar`; push(); event({ k: 'stop', by: s.name }); botReadyLater(); return;
  }
  if (a.k === 'star' && H.stars > 0 && !H.vote && (H.phase === 'play' || H.phase === 'ready')) {
    H.vote = { by: from, yes: [from] }; push(); event({ k: 'vote', by: s.name });
    for (const q of H.seats) if (q.bot && q.id !== from) later(700 + Math.random() * 1200, () => act(q.id, { k: 'vote', yes: true }));
    checkVote(); return;
  }
  if (a.k === 'vote' && H.vote) {
    if (!a.yes) { H.vote = null; H.msg = `${s.name} no quiso usar la estrella`; push(); return; }
    if (!H.vote.yes.includes(from)) H.vote.yes.push(from);
    checkVote(); push(); return;
  }
  if (a.k === 'play' && H.phase === 'play' && s.hand.length) {
    const v = s.hand.shift();
    H.pile.push({ v, by: s.id });
    // ¿alguien tenía una más baja?
    const lower = [];
    for (const q of H.seats) while (q.hand.length && q.hand[0] < v) lower.push({ v: q.hand.shift(), by: q.id });
    if (lower.length) {
      lower.sort((a, b) => a.v - b.v);
      for (const l of lower) H.pile.push({ ...l, bad: 1 });
      // ¡error! se ve qué había y se vuelve a empezar desde el nivel 1
      clearBots();
      H.phase = 'fail'; H.msg = `❌ Se tiró el ${v} y había ${lower.map(l => l.v).join(', ')}`;
      for (const q of H.seats) { q.ready = false; for (const c of q.hand) H.pile.push({ v: c, by: q.id, rest: 1 }); q.hand = []; }
      event({ k: 'bad', v, by: s.name, low: lower.map(l => l.v), lvl: H.level });
      push(); sendHands();
      later(4200, () => { if (H.phase === 'fail') { H.tries++; H.level = 0; H.stars = 1; nextLevel(); } });
      return;
    }
    event({ k: 'card', v, by: from });
    if (levelDone()) { push(); sendHands(); return; }
    push(); sendHands(); planBots();
  }
}
function checkVote() {
  if (!H.vote) return;
  if (!H.seats.filter(q => q.hand.length).every(q => H.vote.yes.includes(q.id))) return;
  H.vote = null; H.stars--;
  const out = [];
  for (const q of H.seats) if (q.hand.length) out.push({ v: q.hand.shift(), by: q.id, star: 1 });
  out.sort((a, b) => a.v - b.v);
  H.pile.push(...out);
  event({ k: 'star', low: out.map(o => o.v) });
  H.msg = '⭐ Usaron una estrella';
  if (levelDone()) { push(); sendHands(); return; }
  push(); sendHands(); if (H.phase === 'play') planBots();
}
function levelDone() {
  if (H.seats.some(q => q.hand.length)) return false;
  clearBots();
  if (H.level >= H.maxLevel) { H.phase = 'win'; push(); finish(true); return true; }
  const r = REWARD[H.level];
  if (r === 'star' && H.stars < 3) H.stars++;
  H.best = Math.max(H.best, H.level);
  H.phase = 'levelup'; H.msg = r ? '+1 estrella ⭐' : '';
  event({ k: 'level', n: H.level, r });
  push();
  later(3200, () => { if (H.phase === 'levelup') nextLevel(); });
  return true;
}
function finish(win) {
  event({ k: win ? 'win' : 'over', n: H.level });
  later(9000, () => {
    if (online) Arcade.end({ winners: win ? H.seats.filter(s => !s.bot).map(s => s.id) : [], text: `🤫 ¡Pasaron el nivel ${MAX_LEVEL} sin hablar! (intento ${H.tries})` });
    else { H.phase = 'lobby'; H.level = 0; for (const s of H.seats) s.hand = []; push(); sendHands(); }
  });
}
function pub() {
  return {
    phase: H.phase, level: H.level, maxLevel: H.maxLevel, tries: H.tries, best: H.best, stars: H.stars, pile: H.pile.slice(-40), msg: H.msg, bots: H.bots, pace: H.pace,
    vote: H.vote ? { by: H.vote.by, yes: H.vote.yes } : null,
    seats: H.seats.map(s => ({ id: s.id, name: s.name, bot: s.bot, n: s.hand.length, ready: s.ready, col: s.col, show: null })),
  };
}
function push() { const st = pub(); if (online) Arcade.send('st', st); apply(st); }
function event(e) { if (online) Arcade.send('ev', e); onEvent(e); }

// ================= todos: dibujar =================
let lastPileLen = 0;
function apply(st) {
  const prev = S; S = st;
  if (!prev || prev.phase !== st.phase) onPhase(st.phase, prev && prev.phase);
  render(prev);
}
function onPhase(p, old) {
  if (p === 'ready' && old !== 'ready') { banner(S.level && old !== 'play' && old !== 'count' ? `NIVEL ${S.level}` : '', S.level && (old === 'levelup' || old === 'lobby' || !old) ? `${S.level} carta${S.level > 1 ? 's' : ''} cada uno` : ''); }
  if (p === 'play') { SFX.go(); }
}
function onEvent(e) {
  if (e.k === 'card') SFX.card();
  if (e.k === 'bad') { SFX.bad(); banner('¡SE EQUIVOCARON!', `Había ${e.low.join(', ')} · vuelven al nivel 1`, 'bad'); shake(); }
  if (e.k === 'stop') { SFX.stop(); toast(`✋ ${esc(e.by)} pidió parar: vuelvan a concentrarse`); }
  if (e.k === 'vote') { toast(`⭐ ${esc(e.by)} propone usar una estrella`); }
  if (e.k === 'star') { SFX.star(); banner('⭐ ESTRELLA', `Descartaron ${e.low.join(', ')}`, 'star'); }
  if (e.k === 'level') { SFX.level(); banner(`¡NIVEL ${e.n} SUPERADO!`, e.r === 'life' ? '+1 vida 🔥' : e.r === 'star' ? '+1 estrella ⭐' : 'Sigan así', 'good'); }
  if (e.k === 'win') { SFX.win(); banner('¡GANARON!', `Pasaron el nivel ${e.n} sin decir una palabra`, 'good big'); }
  if (e.k === 'over') { SFX.bad(); banner('SE ACABARON LAS VIDAS', `Llegaron al nivel ${e.n}`, 'bad big'); }
}
function render(prev) {
  if (!S) return;
  const lobby = S.phase === 'lobby';
  $('lobby').hidden = !lobby; document.body.classList.toggle('inlobby', lobby);
  if (lobby) renderLobby();
  $('lvl').textContent = lobby ? 'Sin Palabras' : `Nivel ${S.level}`;
  $('lvlOf').textContent = lobby ? '' : `de ${S.maxLevel}`;
  $('lives').innerHTML = lobby ? '' : Array.from({ length: S.maxLevel }, (_, i) => `<i class="lv ${i < S.level - (S.phase === 'levelup' || S.phase === 'win' ? 0 : 1) ? 'done' : i === S.level - 1 ? 'now' : ''}">${i + 1}</i>`).join('') + `<small class="try">intento ${S.tries}</small>`;
  $('stars').innerHTML = lobby ? '' : Array.from({ length: S.stars }, () => '<i class="st">★</i>').join('');
  renderSeats();
  renderPile(prev);
  // centro
  const mine = S.seats.find(s => s.id === me);
  let c = '';
  if (S.phase === 'ready') c = `<b>Pongan la mano en la mesa ✋</b><small>${S.seats.filter(s => s.ready).length} / ${S.seats.filter(s => s.n).length} listos</small>${S.msg ? `<em>${esc(S.msg)}</em>` : ''}`;
  else if (S.phase === 'count') c = '<b class="breath">Concentración…</b><small>respiren hondo</small>';
  else if (S.phase === 'fail') c = `<b class="red">¡Se equivocaron!</b><small>${esc(S.msg)}</small><em>Vuelven al nivel 1…</em>`;
  else if (S.phase === 'levelup') c = `<b>¡Nivel ${S.level} superado!</b>${S.msg ? `<small>${esc(S.msg)}</small>` : ''}`;
  else if (S.phase === 'play' && !S.pile.length) c = '<small class="soft">Silencio… el que tenga la más baja, que la tire<br>(tocá tu carta o apretá Espacio)</small>';
  else if (S.phase === 'play' && S.msg && S.msg.startsWith('⭐')) c = '';
  $('center').innerHTML = c;
  // botones
  const ready = $('btnReady');
  ready.hidden = S.phase !== 'ready' || !mine || !mine.n;
  ready.classList.toggle('on', !!(mine && mine.ready)); ready.textContent = mine && mine.ready ? '✔ LISTO' : '✋ LISTO';
  $('btnStop').hidden = S.phase !== 'play' && S.phase !== 'count';
  $('btnStar').hidden = !(S.stars > 0 && (S.phase === 'play' || S.phase === 'ready') && !S.vote);
  // votación
  const v = $('vote');
  if (S.vote && mine && mine.n && !S.vote.yes.includes(me)) { v.hidden = false; const by = S.seats.find(s => s.id === S.vote.by); v.innerHTML = `<div class="box"><b>⭐ ${esc(by ? by.name : '¿?')} quiere usar una estrella</b><p>Cada uno descarta su carta más baja.</p><div><button class="go" data-v="1">Dale</button><button data-v="0">No</button></div></div>`; }
  else if (S.vote) { v.hidden = false; v.innerHTML = `<div class="box small"><b>⭐ Esperando que acepten la estrella…</b><p>${S.vote.yes.length} / ${S.seats.filter(s => s.n).length}</p></div>`; }
  else v.hidden = true;
  if (S.phase === 'over' || S.phase === 'win') { myHand = myHand; }
  renderHand();
}
function seatPos(i, n) {
  // yo abajo; los demás repartidos por arriba en un arco
  if (i === 0) return { x: 50, y: 88 };
  const k = n - 1, a = Math.PI * (k === 1 ? 0.5 : 0.08 + 0.84 * (i - 1) / (k - 1));
  return { x: 50 - Math.cos(a) * 44, y: 50 - Math.sin(a) * 40 + (Math.sin(a) < 0.5 ? 14 : 0) };
}
function orderedSeats() {
  const idx = S.seats.findIndex(s => s.id === me), n = S.seats.length;
  return idx < 0 ? S.seats.slice() : S.seats.map((_, i) => S.seats[(idx + i) % n]);
}
function renderSeats() {
  const list = orderedSeats(), n = list.length;
  $('seats').innerHTML = list.map((s, i) => {
    const p = seatPos(i, n), backs = Math.min(s.n, 8);
    const fan = Array.from({ length: backs }, (_, k) => `<i style="transform:rotate(${(k - (backs - 1) / 2) * 9}deg) translateY(${Math.abs(k - (backs - 1) / 2) * 1.5}px)"></i>`).join('');
    const shown = s.show && s.show.length ? `<div class="reveal">${s.show.map(v => cardHTML(v, 'mini')).join('')}</div>` : '';
    return `<div class="seat ${s.id === me ? 'me' : ''} ${s.ready && S.phase === 'ready' ? 'ready' : ''}" data-id="${esc(s.id)}" style="left:${p.x}%;top:${p.y}%;--c:${s.col}">
      ${s.id === me ? '' : `<div class="backs">${fan}</div>`}
      <div class="av">${s.bot ? '🤖' : esc(s.name[0] || '?').toUpperCase()}</div><div class="nm">${esc(s.name)}${s.id === me ? ' (vos)' : ''}</div>
      <div class="cnt">${s.n ? s.n + ' 🂠' : '—'}</div>${S.phase === 'ready' && s.ready ? '<div class="hand-ico">✋</div>' : ''}${S.vote && S.vote.yes.includes(s.id) ? '<div class="vote-ico">⭐</div>' : ''}${shown}</div>`;
  }).join('');
}
// la pila del centro: las últimas cartas, cada una un poquito girada
function renderPile(prev) {
  const pile = S.pile, el = $('pile');
  const fresh = pile.length > lastPileLen && prev && prev.level === S.level;
  const start = Math.max(0, pile.length - 7);
  el.innerHTML = pile.slice(start).map((c, j) => { const i = start + j, r = ((c.v * 37) % 23) - 11; return `<div class="pc ${c.bad ? 'bad' : ''} ${c.star ? 'starc' : ''} ${fresh && i >= lastPileLen ? 'fly' : ''}" style="transform:rotate(${r}deg) translate(${((c.v * 13) % 9) - 4}px,${((c.v * 7) % 9) - 4}px);z-index:${i}" data-from="${esc(c.by)}">${cardHTML(c.v)}</div>`; }).join('');
  // animación desde el asiento de quien la tiró
  if (fresh) el.querySelectorAll('.pc.fly').forEach(pc => {
    const seat = document.querySelector(`.seat[data-id="${CSS.escape(pc.dataset.from)}"]`); if (!seat) return;
    const a = seat.getBoundingClientRect(), b = pc.getBoundingClientRect();
    pc.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) rotate(-30deg) scale(.5)`, opacity: 0.4 }, { transform: pc.style.transform, opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
  });
  lastPileLen = pile.length;
  if (prev && prev.level !== S.level) lastPileLen = pile.length;
  $('felt').classList.toggle('hasPile', pile.length > 0);
}
// carta estilo naipe: el palo depende del número (oros, copas, espadas, bastos)
const SUITS = [
  ['oro', '<circle cx="20" cy="20" r="14" fill="#f2c14e" stroke="#a8731a" stroke-width="3"/><circle cx="20" cy="20" r="7" fill="none" stroke="#a8731a" stroke-width="2"/>'],
  ['copa', '<path d="M8 6 H32 Q32 22 20 24 Q8 22 8 6Z" fill="#e5534b" stroke="#8a2420" stroke-width="2"/><rect x="17" y="24" width="6" height="7" fill="#c9a227"/><rect x="11" y="31" width="18" height="4" rx="2" fill="#c9a227"/>'],
  ['espada', '<path d="M20 2 L24 26 H16 Z" fill="#7fb0e6" stroke="#2c5c8f" stroke-width="2"/><rect x="10" y="26" width="20" height="4" rx="2" fill="#c9a227"/><rect x="17.5" y="30" width="5" height="8" fill="#5a3a1e"/>'],
  ['basto', '<path d="M15 36 Q12 18 18 4 Q26 2 25 10 Q28 22 24 36 Z" fill="#7a9a3a" stroke="#3f5a1a" stroke-width="2"/><circle cx="20" cy="14" r="2" fill="#3f5a1a"/><circle cx="21" cy="24" r="2" fill="#3f5a1a"/>'],
];
function cardHTML(v, cls = '') {
  const s = SUITS[Math.min(3, Math.floor((v - 1) / 25))];
  return `<div class="card ${cls} ${s[0]}"><span class="c tl">${v}</span><svg viewBox="0 0 40 40">${s[1]}</svg><b>${v}</b><span class="c br">${v}</span></div>`;
}
function renderHand() {
  const h = $('hand');
  if (!S || S.phase === 'lobby') { h.innerHTML = ''; return; }
  const can = S.phase === 'play';
  const n = myHand.length;
  h.innerHTML = myHand.map((v, i) => `<div class="hc ${i === 0 ? 'low' : ''} ${i === 0 && can ? 'can' : ''}" style="--r:${(i - (n - 1) / 2) * Math.min(8, 40 / Math.max(1, n))}deg;--y:${Math.abs(i - (n - 1) / 2) * 4}px">${cardHTML(v)}</div>`).join('');
}
function renderLobby() {
  const host = isHost;
  const humans = S.seats.filter(s => !s.bot).length;
  $('lobby').innerHTML = `<div class="box"><h1>Sin Palabras</h1><p class="sub">Ordenen las cartas del 1 al 100 sin decir nada</p>
    <div class="list">${S.seats.map(s => `<div style="--c:${s.col}"><i>${s.bot ? '🤖' : esc(s.name[0] || '?').toUpperCase()}</i><b>${esc(s.name)}</b><small>${s.bot ? 'bot' : s.id === me ? 'vos' : 'jugador'}</small></div>`).join('')}</div>
    ${host ? `<div class="opts"><label>Bots <span><button data-b="-1">−</button><b>${S.bots}</b><button data-b="1">+</button></span></label>
      <label>Ritmo de los bots <select id="pace">${Object.keys(PACE).map(k => `<option value="${k}" ${S.pace === k ? 'selected' : ''}>${{ lento: 'Tranquilo', normal: 'Normal', rapido: 'Apurado' }[k]}</option>`).join('')}</select></label></div>
      <p class="hint">${S.seats.length} en la mesa · pasen el nivel ${MAX_LEVEL} para ganar · si alguien se equivoca, vuelven al nivel 1</p>
      <button id="btnStart" class="go big" ${S.seats.length < 2 ? 'disabled' : ''}>🃏 REPARTIR</button>` : `<p class="hint">${humans} jugador${humans > 1 ? 'es' : ''} y ${S.bots} bot${S.bots === 1 ? '' : 's'} · el host reparte</p>`}</div>`;
}

// ================= banners y avisos =================
let bannerTO = null;
function banner(t, sub, cls = '') { if (!t) return; const b = $('banner'); b.className = 'on ' + cls; b.innerHTML = `<b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`; clearTimeout(bannerTO); bannerTO = setTimeout(() => { b.className = ''; }, cls.includes('big') ? 6000 : 2200); }
function toast(t) { const e = $('toast'); e.innerHTML = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
function shake() { $('table').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 }); }

// ================= acciones mías =================
function doAct(a) { au(); if (isHost) act(me, a); else Arcade.send('act', a); }
function playLowest() { if (S && S.phase === 'play' && myHand.length) { doAct({ k: 'play' }); if (!isHost) { /* se ve al instante, el host confirma */ } } }
$('hand').addEventListener('click', e => { const c = e.target.closest('.hc'); if (c && c.classList.contains('low')) playLowest(); });
$('btnReady').addEventListener('click', () => { SFX.ready(); doAct({ k: 'ready' }); });
$('btnStop').addEventListener('click', () => doAct({ k: 'stop' }));
$('btnStar').addEventListener('click', () => doAct({ k: 'star' }));
$('vote').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) doAct({ k: 'vote', yes: b.dataset.v === '1' }); });
$('btnHelp').addEventListener('click', () => { $('help').hidden = false; });
$('help').addEventListener('click', e => { if (e.target.closest('button') || e.target === $('help')) $('help').hidden = true; });
$('btnMute').addEventListener('click', () => { muted = !muted; store.set('mute', muted); $('btnMute').textContent = muted ? '🔇' : '🔊'; });
$('btnMute').textContent = muted ? '🔇' : '🔊';
addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); playLowest(); }
  if (e.code === 'Enter' && S && S.phase === 'ready') $('btnReady').click();
  if (e.code === 'KeyS' && S && S.phase === 'play') $('btnStop').click();
});
document.addEventListener('contextmenu', e => e.preventDefault());
$('lobby').addEventListener('click', e => {
  if (!isHost) return;
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.b) { H.bots = Math.max(0, Math.min(8 - nHumans(), H.bots + +b.dataset.b)); store.set('bots', H.bots); syncSeats(); push(); }
  if (b.id === 'btnStart') { au(); startGame(); }
});
$('lobby').addEventListener('change', e => { if (isHost && e.target.id === 'pace') { H.pace = e.target.value; store.set('pace', H.pace); push(); } });

// ================= arranque =================
(async () => {
  ctx = await Arcade.ready();
  me = ctx.me.id; online = ctx.online; isHost = !online || ctx.isHost;
  if (online) {
    Arcade.on('st', (d, from) => { if (from === Arcade.ctx.hostId && !isHost) apply(d); });
    Arcade.on('hand', (d, from) => { if (from === Arcade.ctx.hostId && d) { myHand = d.h || []; renderHand(); } });
    Arcade.on('ev', (d, from) => { if (from === Arcade.ctx.hostId && !isHost && d) onEvent(d); });
    Arcade.on('act', (d, from) => { if (isHost) act(from, d); });
    Arcade.on('hi', (d, from) => { if (isHost) { push(); const s = seatOf(from); if (s) Arcade.send('hand', { h: s.hand }, { to: from }); } });
    Arcade.onPlayerLeft(id => {
      if (!isHost) return;
      const s = seatOf(id); if (!s) return;
      H.seats = H.seats.filter(q => q !== s); toast(`${esc(s.name)} se fue de la mesa`);
      if (H.phase !== 'lobby' && !levelDone()) { checkReady(); checkVote(); }
      push();
    });
    Arcade.onHostChanged(() => { const was = isHost; isHost = Arcade.isHost(); if (isHost && !was) { toast('El host se fue: arrancamos de nuevo en la mesa'); H.phase = 'lobby'; syncSeats(); push(); } });
  }
  if (isHost) { syncSeats(); push(); } else Arcade.send('hi', {});
  if (!store.get('help', false)) { $('help').hidden = false; store.set('help', true); }
  window.__sp = { H, get S() { return S; }, act, push, sendHands, me: () => me };
})();
