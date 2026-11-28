// Gambeta Pro — el celular como joystick
import { esc, clamp } from './util.js';

const $ = id => document.getElementById(id);
export function startPad({ ctx }) {
  document.body.insertAdjacentHTML('beforeend', `
  <div id="pad">
    <div id="pTop"><i id="pCol"></i><b id="pName">${esc(ctx.me.name)}</b><span id="pScore"></span><button id="pPause">⏸</button></div>
    <div id="pInfo"></div>
    <div id="pStick"><div id="pBase"><i id="pKnob"></i></div><small>MOVERSE</small></div>
    <div id="pBtns">
      <button id="bR" data-k="r"><b>CORRER</b></button>
      <button id="bX" data-k="c"><b id="lX">FILTRADO</b></button>
      <button id="bB" data-k="b"><b id="lB">TIRO</b></button>
      <button id="bA" data-k="a"><b id="lA">PASE</b></button>
    </div>
    <div id="pRot">Girá el celular 📱↔️</div>
  </div>`);
  const st = { x: 0, z: 0, a: 0, b: 0, c: 0, r: 0, p: 0, back: 0 }, cnt = { a: 0, b: 0, c: 0, p: 0 };
  let lastSent = '', keep = 0;
  const bits = () => st.a | st.b << 1 | st.c << 2 | st.r << 3 | st.p << 4 | st.back << 5;
  function send(force) {
    const s = st.x.toFixed(2) + st.z.toFixed(2) + bits();
    if (s === lastSent && !force) return;
    const btnChange = lastSent.slice(-2) !== s.slice(-2) || lastSent.length !== s.length;
    lastSent = s; keep = 0.4;
    Arcade.send('in', { x: +st.x.toFixed(2), z: +st.z.toFixed(2), b: bits(), n: [cnt.a, cnt.b, cnt.c, cnt.p] }, btnChange ? {} : { volatile: true });
  }
  setInterval(() => { keep -= 0.05; if (keep <= 0) send(true); else send(false); }, 50);
  Arcade.send('hi', { kind: 'pad' });
  const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* sin vibración */ } };
  // pantalla completa + horizontal al primer toque
  addEventListener('touchstart', () => { const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); }, { once: true });
  // joystick: aparece donde apoyás el dedo (mitad izquierda)
  const base = $('pBase'), knob = $('pKnob'), area = $('pStick'); let sid = null, o = null;
  area.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; sid = t.identifier; const r = area.getBoundingClientRect(); o = { x: t.clientX, y: t.clientY }; base.style.left = (t.clientX - r.left) + 'px'; base.style.top = (t.clientY - r.top) + 'px'; base.classList.add('on'); }, { passive: false });
  area.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === sid) { let dx = (t.clientX - o.x) / 55, dy = (t.clientY - o.y) / 55; const L = Math.hypot(dx, dy); if (L > 1) { dx /= L; dy /= L; } st.x = Math.abs(dx) < 0.12 ? 0 : dx; st.z = Math.abs(dy) < 0.12 ? 0 : dy; knob.style.transform = `translate(${dx * 42}px,${dy * 42}px)`; send(); } }, { passive: false });
  const endStick = e => { for (const t of e.changedTouches) if (t.identifier === sid) { sid = null; st.x = st.z = 0; knob.style.transform = ''; base.classList.remove('on'); send(); } };
  area.addEventListener('touchend', endStick); area.addEventListener('touchcancel', endStick);
  for (const b of document.querySelectorAll('#pBtns button')) {
    const k = b.dataset.k;
    b.addEventListener('touchstart', e => { e.preventDefault(); st[k] = 1; if (k in cnt) cnt[k]++; b.classList.add('on'); vib(12); send(); }, { passive: false });
    const up = e => { e.preventDefault(); st[k] = 0; b.classList.remove('on'); send(); };
    b.addEventListener('touchend', up, { passive: false }); b.addEventListener('touchcancel', up, { passive: false });
  }
  const pp = $('pPause');
  pp.addEventListener('touchstart', e => { e.preventDefault(); st.p = 1; cnt.p++; send(); setTimeout(() => { st.p = 0; send(); }, 150); vib(10); }, { passive: false });
  // también anda con mouse (para probar en compu con pantalla táctil)
  for (const b of document.querySelectorAll('#pBtns button')) { b.addEventListener('mousedown', () => { st[b.dataset.k] = 1; if (b.dataset.k in cnt) cnt[b.dataset.k]++; send(); }); b.addEventListener('mouseup', () => { st[b.dataset.k] = 0; send(); }); }
  // lo que manda el host
  let lastS = null, lastScr = '';
  Arcade.on('pad', (d, from) => {
    if (from !== Arcade.ctx.hostId || !d) return;
    $('pCol').style.background = d.col; document.documentElement.style.setProperty('--me', d.col);
    const side = d.side < 0 ? d.tm[0] : d.side > 0 ? d.tm[1] : 'sin lado';
    $('pScore').innerHTML = d.scr === 'match' || d.scr === 'pause' || d.scr === 'end' ? `<em style="--c:${d.tc[0]}">${esc(d.tm[0])}</em> ${d.s[0]} - ${d.s[1]} <em style="--c:${d.tc[1]}">${esc(d.tm[1])}</em> · ${esc(d.clk)}` : esc(side);
    let info = '';
    if (d.scr === 'title' || d.scr === 'opts' || d.scr === 'pause' || d.scr === 'end') info = `<b>${{ title: 'MENÚ', opts: 'OPCIONES', pause: 'PAUSA', end: 'FINAL' }[d.scr]}</b><ul>${d.items.map((t, i) => `<li class="${i === d.cur ? 'on' : ''}">${esc(t)}</li>`).join('')}</ul><small>Joystick ▲ ▼ para moverte · <b>A</b> elige · <b>B</b> vuelve</small>`;
    else if (d.scr === 'sides') info = `<b>ELEGÍ TU LADO</b><div class="sd"><span class="${d.side < 0 ? 'on' : ''}" style="--c:${d.tc[0]}">${esc(d.tm[0])}</span><span class="${d.side === 0 ? 'on' : ''}">—</span><span class="${d.side > 0 ? 'on' : ''}" style="--c:${d.tc[1]}">${esc(d.tm[1])}</span></div><small>${d.ready ? '✔ Listo. Esperando a los demás…' : 'Joystick ◀ ▶ elegís lado · ▲ ▼ cambiás el equipo · <b>A</b> listo'}</small>`;
    else if (d.scr === 'match') info = d.pl ? `<span class="pl">${esc(d.pl)}</span>` : d.side ? '' : '<small>No estás en ningún equipo: mirá el partido en la tele 📺</small>';
    $('pInfo').innerHTML = info;
    // los botones cambian según si tu equipo tiene la pelota
    const menu = d.scr !== 'match';
    $('lA').textContent = menu ? 'A · ELEGIR' : d.att ? 'PASE' : 'CAMBIAR';
    $('lB').textContent = menu ? 'B · VOLVER' : d.att ? 'TIRO' : 'BARRIDA';
    $('lX').textContent = menu ? '—' : d.att ? 'FILTRADO' : 'PRESIONAR';
    document.body.classList.toggle('def', !menu && !d.att);
    // vibra con los goles
    if (lastS && (d.s[0] !== lastS[0] || d.s[1] !== lastS[1])) { const mine = (d.side < 0 && d.s[0] > lastS[0]) || (d.side > 0 && d.s[1] > lastS[1]); vib(mine ? [200, 80, 200, 80, 400] : 300); }
    lastS = d.s.slice(); if (d.scr !== lastScr && d.scr === 'match') vib(60); lastScr = d.scr;
  });
  void clamp;
}
