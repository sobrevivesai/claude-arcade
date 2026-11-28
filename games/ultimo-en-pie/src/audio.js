// Último en Pie — sonidos sintetizados (no hay archivos de audio: todo se arma con WebAudio)
let AC = null, master = null, vol = 0.7, noiseBuf = null;
const listener = { x: 0, y: 0, z: 0, yaw: 0 };
export function unlockAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = AC.createGain(); master.gain.value = vol; master.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setVolume(v) { vol = v; if (master) master.gain.value = v; }
export function setListener(x, y, z, yaw) { listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw; }
// lugar en el espacio: volumen por distancia y paneo izquierda/derecha
function spatial(pos, range) {
  if (!pos) return { g: 1, pan: 0 };
  const dx = pos.x - listener.x, dz = pos.z - listener.z, d = Math.hypot(dx, pos.y - listener.y, dz);
  const g = Math.max(0, 1 - d / range) ** 2;
  const a = Math.atan2(dx, -dz) - (-listener.yaw);
  return { g, pan: Math.max(-1, Math.min(1, Math.sin(-a) * -1)) * Math.min(1, d / 6), d };
}
function out(gain, pan) {
  const g = AC.createGain(); g.gain.value = gain;
  if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(master); } else g.connect(master);
  return g;
}
function noise(t0, dur, freq, q, gain, dest, type = 'bandpass', decay = 0.25) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  s.connect(f).connect(g).connect(dest); s.start(t0, Math.random() * 0.5, dur + 0.05);
}
function tone(t0, dur, f0, f1, gain, dest, type = 'sine') {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
}
// disparo: cls de arma, silenciador, posición (null = el mío)
export function sfxShot(cls, silenced, pos) {
  if (!AC) return;
  const sp = spatial(pos, silenced ? 90 : 700); if (sp.g <= 0.001) return;
  const t = AC.currentTime, far = pos ? Math.min(1, sp.d / 250) : 0, o = out(sp.g, sp.pan);
  const big = cls === 'sr' ? 1.4 : cls === 'dmr' ? 1.2 : cls === 'sg' ? 1.3 : cls === 'ar' ? 1 : cls === 'smg' ? 0.75 : 0.7;
  if (silenced) { noise(t, 0.09, 1800, 0.8, 0.5, o); tone(t, 0.05, 900, 300, 0.15, o, 'triangle'); return; }
  noise(t, 0.12 + big * 0.12, 2200 * (1 - far * 0.8), 0.6, 0.9 * big, o, 'lowpass');
  tone(t, 0.12 + big * 0.1, 160 * big, 45, 0.9 * (1 - far * 0.5), o, 'sine');
  if (far > 0.3) noise(t + 0.03, 0.5 * big, 400, 0.4, 0.35 * far, o, 'lowpass'); // eco lejano
}
export function sfx(kind, pos) {
  if (!AC) return;
  const t = AC.currentTime;
  const sp = spatial(pos, kind === 'boom' ? 600 : kind === 'step' ? 30 : 60); if (sp.g <= 0.001) return;
  const o = out(sp.g, sp.pan);
  switch (kind) {
    case 'step': noise(t, 0.06, 500 + Math.random() * 300, 1.2, 0.18, o); break;
    case 'land': noise(t, 0.12, 300, 0.8, 0.5, o, 'lowpass'); break;
    case 'jump': noise(t, 0.05, 900, 1, 0.12, o); break;
    case 'pick': tone(t, 0.06, 700, 900, 0.18, o, 'triangle'); noise(t, 0.05, 3000, 2, 0.12, o); break;
    case 'drop': noise(t, 0.08, 600, 1, 0.25, o); break;
    case 'equip': noise(t, 0.05, 2500, 3, 0.25, o); tone(t + 0.04, 0.05, 400, 300, 0.12, o, 'square'); break;
    case 'reload': noise(t, 0.05, 2000, 4, 0.35, o); noise(t + 0.35, 0.06, 1500, 4, 0.4, o); noise(t + 0.6, 0.05, 2600, 4, 0.35, o); break;
    case 'shell': noise(t, 0.05, 1800, 4, 0.35, o); break;
    case 'empty': tone(t, 0.03, 1800, 1500, 0.15, o, 'square'); break;
    case 'hit': tone(t, 0.05, 1400, 1300, 0.12, master, 'square'); break;
    case 'head': tone(t, 0.08, 2200, 2000, 0.16, master, 'square'); tone(t + 0.02, 0.06, 3000, 2800, 0.08, master, 'square'); break;
    case 'hurt': noise(t, 0.15, 300, 1, 0.5, o, 'lowpass'); tone(t, 0.12, 180, 90, 0.3, o, 'sine'); break;
    case 'melee': noise(t, 0.12, 900, 0.7, 0.3, o); break;
    case 'pan': tone(t, 0.4, 520, 500, 0.4, o, 'triangle'); tone(t, 0.3, 1320, 1300, 0.15, o, 'sine'); break;
    case 'boom': noise(t, 1.4, 600, 0.5, 1.2, o, 'lowpass'); tone(t, 0.7, 90, 30, 1, o); break;
    case 'pin': tone(t, 0.04, 2400, 2000, 0.12, o, 'square'); break;
    case 'smoke': noise(t, 1.8, 2500, 0.3, 0.3, o, 'highpass'); break;
    case 'heal': noise(t, 0.4, 1500, 1, 0.12, o); break;
    case 'healdone': tone(t, 0.12, 660, 660, 0.15, o, 'triangle'); tone(t + 0.12, 0.15, 990, 990, 0.15, o, 'triangle'); break;
    case 'zone': tone(t, 0.25, 220, 200, 0.12, master, 'sawtooth'); break;
    case 'alert': tone(t, 0.2, 880, 880, 0.12, master, 'triangle'); tone(t + 0.25, 0.25, 660, 660, 0.12, master, 'triangle'); break;
    case 'chute': noise(t, 0.6, 600, 0.6, 0.6, o, 'lowpass'); break;
    case 'kill': tone(t, 0.12, 500, 480, 0.18, master, 'triangle'); tone(t + 0.1, 0.2, 750, 740, 0.18, master, 'triangle'); break;
    case 'click': tone(t, 0.03, 1200, 1100, 0.08, master, 'square'); break;
    case 'countdown': tone(t, 0.15, 880, 880, 0.15, master, 'sine'); break;
    case 'go': tone(t, 0.4, 1320, 1320, 0.2, master, 'sine'); break;
  }
}
// zumbidos continuos: avión y viento
let loops = null;
export function setLoops(plane, wind) {
  if (!AC) return;
  if (!loops) {
    const mk = (type, f, filt) => {
      const o = AC.createBufferSource(); o.buffer = noiseBuf; o.loop = true;
      const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = 0.7;
      const g = AC.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(master); o.start();
      let osc = null; if (filt) { osc = AC.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = filt; const og = AC.createGain(); og.gain.value = 0.05; osc.connect(og).connect(g); osc.start(); }
      return g;
    };
    loops = { plane: mk('lowpass', 260, 62), wind: mk('bandpass', 900) };
  }
  loops.plane.gain.setTargetAtTime(plane * 0.55, AC.currentTime, 0.3);
  loops.wind.gain.setTargetAtTime(wind * 0.5, AC.currentTime, 0.2);
}
