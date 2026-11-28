// Gambeta Pro — sonidos de cancha sintetizados (hinchada, silbato, patadas)
let AC = null, master = null, noise = null, crowd = null, crowdF = null, vol = 0.8;
export function unlock() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = AC.createGain(); master.gain.value = vol; master.connect(AC.destination);
  noise = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noise.getChannelData(0);
  let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.3; d[i] = b; }
  // murmullo de la hinchada (siempre de fondo)
  const s = AC.createBufferSource(); s.buffer = noise; s.loop = true;
  crowdF = AC.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 0.6;
  crowd = AC.createGain(); crowd.gain.value = 0; s.connect(crowdF).connect(crowd).connect(master); s.start();
}
export function setVol(v) { vol = v; if (master) master.gain.value = v; }
export function crowdLevel(k) { if (!crowd) return; crowd.gain.setTargetAtTime(0.25 + k * 0.6, AC.currentTime, 0.4); crowdF.frequency.setTargetAtTime(600 + k * 500, AC.currentTime, 0.4); }
function nz(t, dur, f, q, g, type = 'bandpass') {
  const s = AC.createBufferSource(); s.buffer = noise; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const gg = AC.createGain(); gg.gain.setValueAtTime(0.0001, t); gg.gain.linearRampToValueAtTime(g, t + Math.min(0.02, dur / 4)); gg.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(fl).connect(gg).connect(master); s.start(t, Math.random(), dur + 0.1);
}
function tone(t, dur, f, g, type = 'sine', f2) {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const gg = AC.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(gg).connect(master); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
export function sfx(k, p = {}) {
  if (!AC) return; const t = AC.currentTime;
  switch (k) {
    case 'kick': tone(t, 0.09, 140, 0.5 * Math.min(1, (p.s || 15) / 25), 'sine', 60); nz(t, 0.05, 1800, 1, 0.2); break;
    case 'shot': tone(t, 0.12, 120, 0.8, 'sine', 50); nz(t, 0.07, 1500, 1, 0.35); setTimeout(() => sfx('ooh'), 350); break;
    case 'bounce': tone(t, 0.06, 110, Math.min(0.3, (p.s || 2) / 12), 'sine', 70); break;
    case 'post': tone(t, 0.5, 820, 0.25, 'triangle'); tone(t, 0.4, 1240, 0.12, 'sine'); sfx('ooh'); break;
    case 'whistle': { const n = p.n || 1; for (let i = 0; i < n; i++) { const o = tone(t + i * 0.42, i === n - 1 ? 0.6 : 0.3, 2900, 0.18, 'sine'); const l = AC.createOscillator(); l.frequency.value = 38; const lg = AC.createGain(); lg.gain.value = 120; l.connect(lg).connect(o.frequency); l.start(t + i * 0.42); l.stop(t + i * 0.42 + 0.7); } break; }
    case 'goal': nz(t, 4.5, 900, 0.5, 1.1); nz(t + 0.2, 4, 1600, 0.6, 0.6); break;
    case 'ooh': nz(t, 1.3, 520, 1.2, 0.5); break;
    case 'tackle': nz(t, 0.12, 400, 1, 0.4); break;
    case 'menu': tone(t, 0.05, 880, 0.1, 'triangle'); break;
    case 'ok': tone(t, 0.07, 990, 0.12, 'triangle'); tone(t + 0.07, 0.1, 1320, 0.12, 'triangle'); break;
    case 'back': tone(t, 0.08, 520, 0.1, 'triangle'); break;
  }
}
