// utilidades: azar con semilla, ruido, matemática
export const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const lerpAng = (a, b, k) => a + angDiff(a, b) * k;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const store = {
  get(k, d) { try { const v = localStorage.getItem('uep:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('uep:' + k, JSON.stringify(v)); } catch { /* sin storage */ } },
};
export function pickWeighted(rng, table) {
  let s = 0; for (const [, w] of table) s += w;
  let r = rng() * s; for (const [k, w] of table) { r -= w; if (r <= 0) return k; }
  return table[table.length - 1][0];
}
// ruido de gradiente 2D con semilla
export function makeNoise(seed) {
  const rng = mulberry(seed), P = new Uint8Array(512), G = [];
  const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = rng() * Math.PI * 2; G.push([Math.cos(a), Math.sin(a)]); }
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  function n(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const g = (i, j, dx, dy) => { const v = G[P[P[X + i] + Y + j]]; return v[0] * dx + v[1] * dy; };
    const u = f(xf), v = f(yf);
    const a = g(0, 0, xf, yf), b = g(1, 0, xf - 1, yf), c = g(0, 1, xf, yf - 1), d = g(1, 1, xf - 1, yf - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.41;
  }
  n.fbm = (x, y, oct = 4) => { let s = 0, amp = 1, fr = 1, t = 0; for (let i = 0; i < oct; i++) { s += n(x * fr, y * fr) * amp; t += amp; amp *= 0.5; fr *= 2.03; } return s / t; };
  return n;
}
