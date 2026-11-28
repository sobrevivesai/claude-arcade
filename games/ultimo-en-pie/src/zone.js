// Último en Pie — la zona que se achica (se calcula igual en todas las compus con la misma semilla)
import { mulberry } from './util.js';

const WAITS = [90, 70, 55, 45, 38, 32, 26, 20, 16];
const SHRINKS = [75, 55, 45, 38, 32, 26, 20, 16, 14];
const FACT = [0.55, 0.58, 0.55, 0.52, 0.5, 0.5, 0.45, 0.4, 0];
const DPS = [0.5, 0.9, 1.6, 3, 5, 8, 11, 14, 18];
export const SPEEDS = { rapida: 0.55, normal: 1, lenta: 1.5 };

export function makeZone(seed, world, speed = 1) {
  const rng = mulberry(seed * 31 + 5);
  const circles = [{ x: 0, z: 0, r: world.HALF * 1.15 }];
  for (let i = 0; i < FACT.length; i++) {
    const p = circles[i], r = Math.max(0, p.r * FACT[i]);
    let best = null;
    for (let t = 0; t < 40; t++) { // el centro nuevo adentro del viejo, mejor sobre tierra firme
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * Math.max(0, p.r - r) * (i === 0 ? 0.7 : 1);
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (world.height(x, z) > 1 || t === 39) { best = { x, z, r }; break; }
    }
    circles.push(best);
  }
  const START = 60; // primero vuela el avión
  const phases = []; let t = START;
  for (let i = 0; i < FACT.length; i++) { const w = WAITS[i] * speed, s = SHRINKS[i] * speed; phases.push({ i, t0: t, t1: t + w, t2: t + w + s, from: circles[i], to: circles[i + 1], dps: DPS[i] }); t += w + s; }
  function at(mt) {
    if (mt < START) return { x: circles[0].x, z: circles[0].z, r: circles[0].r, next: null, state: 'pre', left: START - mt, dps: 0, phase: -1 };
    for (const p of phases) {
      if (mt < p.t1) return { x: p.from.x, z: p.from.z, r: p.from.r, next: p.to, state: 'wait', left: p.t1 - mt, dps: p.dps, phase: p.i };
      if (mt < p.t2) { const k = (mt - p.t1) / (p.t2 - p.t1); return { x: p.from.x + (p.to.x - p.from.x) * k, z: p.from.z + (p.to.z - p.from.z) * k, r: p.from.r + (p.to.r - p.from.r) * k, next: p.to, state: 'shrink', left: p.t2 - mt, dps: p.dps, phase: p.i }; }
    }
    const L = circles[circles.length - 1]; return { x: L.x, z: L.z, r: 0, next: null, state: 'end', left: 0, dps: DPS[DPS.length - 1], phase: FACT.length };
  }
  return { at, circles, phases };
}
