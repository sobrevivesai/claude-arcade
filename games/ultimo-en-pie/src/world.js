// Último en Pie — la isla: terreno, pueblos con casas que se pueden recorrer, árboles, rocas, colisiones y rayos
import * as THREE from 'three';
import { mulberry, makeNoise, clamp, smooth } from './util.js';

export const TOWN_NAMES = ['Villa Cruda', 'Puerto Viejo', 'La Cantera', 'El Molino', 'Los Pinos', 'San Ramón', 'La Usina', 'Barrio Escuela', 'Estación Norte', 'Las Toscas', 'El Mirador', 'Bajo Flores'];
export const WATER_Y = 0;

export function createWorld({ seed, size = 1000, quality = 1 }) {
  const rng = mulberry(seed), noise = makeNoise(seed), noise2 = makeNoise(seed + 7);
  const S = size, HALF = S / 2, MARGIN = 260, EXT = HALF + MARGIN;
  const WAIT = { x: HALF + 150, z: -HALF + 120, r: 48, y: 8 }; // sala de espera: islita aparte
  // ---------- altura ----------
  function rawHeight(x, z) {
    const r = Math.hypot(x, z) / HALF + noise(x / 160, z / 160) * 0.08;
    const mask = 1 - smooth(0.78, 1.02, r);
    let land = 5 + noise.fbm(x / 380, z / 380, 4) * 26 + noise2.fbm(x / 110, z / 110, 3) * 6;
    const ridge = 1 - Math.abs(noise2(x / 260 + 9, z / 260 - 4)); land += Math.pow(ridge, 3) * 22 * smooth(0.2, 0.7, noise(x / 500 - 3, z / 500 + 2) * 0.5 + 0.5);
    let h = -14 + (land + 14) * mask;
    if (h > 0.5 && h < 3) h = 0.5 + (h - 0.5) * 0.6; // playas
    // islita de la sala de espera
    const dw = Math.hypot(x - WAIT.x, z - WAIT.z);
    if (dw < WAIT.r + 30) { const k = 1 - smooth(WAIT.r - 6, WAIT.r + 30, dw); h = Math.max(h, -14 + (WAIT.y + 14) * k); }
    return h;
  }
  // grilla de alturas (2 m) para que sea rápido; las casas aplanan el terreno abajo
  const GS = 2, GN = Math.ceil(EXT * 2 / GS) + 1, HM = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) HM[j * GN + i] = rawHeight(-EXT + i * GS, -EXT + j * GS);
  function height(x, z) {
    const fx = clamp((x + EXT) / GS, 0, GN - 1.001), fz = clamp((z + EXT) / GS, 0, GN - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * GN + i;
    return (HM[o] * (1 - u) + HM[o + 1] * u) * (1 - v) + (HM[o + GN] * (1 - u) + HM[o + GN + 1] * u) * v;
  }
  function flatten(x0, z0, x1, z1, y, feather = 6) {
    const i0 = Math.floor((x0 - feather + EXT) / GS), i1 = Math.ceil((x1 + feather + EXT) / GS), j0 = Math.floor((z0 - feather + EXT) / GS), j1 = Math.ceil((z1 + feather + EXT) / GS);
    for (let j = Math.max(0, j0); j <= Math.min(GN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(GN - 1, i1); i++) {
      const wx = -EXT + i * GS, wz = -EXT + j * GS;
      const dx = Math.max(x0 - wx, 0, wx - x1), dz = Math.max(z0 - wz, 0, wz - z1), d = Math.hypot(dx, dz);
      const k = 1 - smooth(0, feather, d); const o = j * GN + i; HM[o] = HM[o] + (y - HM[o]) * k;
    }
  }
  const slopeAt = (x, z) => Math.hypot(height(x + 2, z) - height(x - 2, z), height(x, z + 2) - height(x, z - 2)) / 4;

  // ---------- cajas sólidas (paredes, pisos, techos, cajones, troncos) ----------
  const boxes = []; // {x0,y0,z0,x1,y1,z1,c (color), vis}
  const CELL = 8, GRID = new Map();
  const ck = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  function addBox(x0, y0, z0, x1, y1, z1, c, vis = true) {
    const b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), c, vis, id: boxes.length };
    boxes.push(b);
    for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx++) for (let cz = Math.floor(b.z0 / CELL); cz <= Math.floor(b.z1 / CELL); cz++) {
      const k = ck(cx, cz); let a = GRID.get(k); if (!a) GRID.set(k, a = []); a.push(b);
    }
    return b;
  }
  const _seen = new Set();
  function boxesNear(x0, z0, x1, z1, out) {
    out.length = 0; _seen.clear();
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const a = GRID.get(ck(cx, cz)); if (!a) continue;
      for (const b of a) if (!_seen.has(b.id)) { _seen.add(b.id); out.push(b); }
    }
    return out;
  }

  // ---------- edificios ----------
  // se arman en coordenadas locales y se rotan de a 90° (así las cajas siguen alineadas)
  const lootPoints = []; // {x,y,z,tier}
  const buildings = [];
  const WALLC = [0xd9cdb4, 0xc9b89a, 0xb8c2c9, 0xe0d6c2, 0xa9b49b, 0xd1a98a, 0xbfb3a6], ROOFC = [0x7b3b2e, 0x5a5f66, 0x6d4c3a, 0x3f4a55], FLOORC = 0x8a6a4a, T = 0.25;
  function makeBuilding(type, cx, cz, rot, tier = 1) {
    const L = []; // cajas locales [x0,y0,z0,x1,y1,z1,c]
    const pts = []; // lugares de botín locales [x,y,z]
    const wc = WALLC[Math.floor(rng() * WALLC.length)], rc = ROOFC[Math.floor(rng() * ROOFC.length)];
    // pared con huecos a lo largo de u (horizontal) y v (altura)
    function wall(ax, az, bx, bz, y0, H, holes, c = wc) {
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      const seg = (u0, u1, v0, v1) => {
        if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return;
        const p0x = ax + ux * u0, p0z = az + uz * u0, p1x = ax + ux * u1, p1z = az + uz * u1;
        const hx = Math.abs(uz) * T / 2, hz = Math.abs(ux) * T / 2;
        L.push([Math.min(p0x, p1x) - hx, y0 + v0, Math.min(p0z, p1z) - hz, Math.max(p0x, p1x) + hx, y0 + v1, Math.max(p0z, p1z) + hz, c]);
      };
      holes = holes.slice().sort((a, b) => a[0] - b[0]); let u = 0;
      for (const [u0, u1, v0, v1] of holes) { seg(u, u0, 0, H); seg(u0, u1, 0, v0); seg(u0, u1, v1, H); u = u1; }
      seg(u, len, 0, H);
    }
    const door = (at, w = 1.3) => [at - w / 2, at + w / 2, 0, 2.25];
    const win = (at, w = 1.2) => [at - w / 2, at + w / 2, 1.0, 2.1];
    let W, D;
    if (type === 'shack') {
      W = 4.5; D = 5; const H = 2.8;
      L.push([-W / 2, -0.3, -D / 2, W / 2, 0.1, D / 2, FLOORC]);
      wall(-W / 2, D / 2, W / 2, D / 2, 0.1, H, [door(W / 2 - 1.2)]); wall(-W / 2, -D / 2, W / 2, -D / 2, 0.1, H, [win(W / 2)]);
      wall(-W / 2, -D / 2, -W / 2, D / 2, 0.1, H, []); wall(W / 2, -D / 2, W / 2, D / 2, 0.1, H, [win(D / 2)]);
      L.push([-W / 2 - 0.3, H + 0.1, -D / 2 - 0.3, W / 2 + 0.3, H + 0.35, D / 2 + 0.3, rc]);
      pts.push([0, 0.1, 0]);
    } else if (type === 'house') {
      W = 9; D = 8; const H = 3;
      L.push([-W / 2, -0.4, -D / 2, W / 2, 0.15, D / 2, FLOORC]);
      wall(-W / 2, D / 2, W / 2, D / 2, 0.15, H, [door(2.6), win(6.6)]);
      wall(-W / 2, -D / 2, W / 2, -D / 2, 0.15, H, [win(2.2), win(6.8)]);
      wall(-W / 2, -D / 2, -W / 2, D / 2, 0.15, H, [win(4)]);
      wall(W / 2, -D / 2, W / 2, D / 2, 0.15, H, [door(2), win(5.5)]);
      wall(0.5, -D / 2, 0.5, D / 2, 0.15, H, [door(5.6, 1.1)], 0xe8e2d4); // pared de adentro
      L.push([-W / 2 - 0.4, H + 0.15, -D / 2 - 0.4, W / 2 + 0.4, H + 0.45, D / 2 + 0.4, rc]);
      L.push([-W / 2 + 0.3, 0.15, -D / 2 + 0.3, -W / 2 + 2.2, 0.95, -D / 2 + 1.0, 0x6b4f35]); // mueble
      pts.push([-2.5, 0.15, 1], [2.6, 0.15, -1.8], [3, 0.15, 2], [-W / 2 + 1.2, 0.95, -D / 2 + 0.65]);
    } else if (type === 'twostory') {
      W = 10; D = 8; const H = 3.1, F2 = 3.25;
      L.push([-W / 2, -0.4, -D / 2, W / 2, 0.15, D / 2, FLOORC]);
      wall(-W / 2, D / 2, W / 2, D / 2, 0.15, H, [door(2), win(5.5), win(8.2)]);
      wall(-W / 2, -D / 2, W / 2, -D / 2, 0.15, H, [win(2.5), win(7.5)]);
      wall(-W / 2, -D / 2, -W / 2, D / 2, 0.15, H, [win(4)]);
      wall(W / 2, -D / 2, W / 2, D / 2, 0.15, H, [door(5.5)]);
      // escalera pegada a la pared de atrás (escalones de 25 cm, se suben caminando)
      const sx0 = W / 2 - 1.3, steps = 13;
      for (let i = 0; i < steps; i++) { const z0 = -D / 2 + 0.15 + i * 0.42; L.push([sx0, 0.15, z0, W / 2 - 0.15, 0.15 + (i + 1) * 0.25, z0 + 0.42, 0x7d6045]); }
      const holeZ = -D / 2 + 0.15 + steps * 0.42;
      // piso de arriba con hueco para la escalera
      L.push([-W / 2, F2 - 0.15, -D / 2, sx0 - 0.05, F2 + 0.15, D / 2, FLOORC]);
      L.push([sx0 - 0.05, F2 - 0.15, holeZ, W / 2, F2 + 0.15, D / 2, FLOORC]);
      L.push([sx0 - 0.3, F2 + 0.15, -D / 2 + 0.2, sx0 - 0.15, F2 + 1.1, holeZ - 0.2, 0x6b4f35]); // baranda
      wall(-W / 2, D / 2, W / 2, D / 2, F2 + 0.15, H, [win(2.5), win(7)]);
      wall(-W / 2, -D / 2, W / 2, -D / 2, F2 + 0.15, H, [win(5)]);
      wall(-W / 2, -D / 2, -W / 2, D / 2, F2 + 0.15, H, [win(3), win(6)]);
      wall(W / 2, -D / 2, W / 2, D / 2, F2 + 0.15, H, [win(5.5)]);
      L.push([-W / 2 - 0.4, F2 + H + 0.15, -D / 2 - 0.4, W / 2 + 0.4, F2 + H + 0.45, D / 2 + 0.4, rc]);
      pts.push([-3, 0.15, 1.5], [1, 0.15, -2], [-3, F2 + 0.15, -2], [0, F2 + 0.15, 2], [-W / 2 + 1, F2 + 0.15, 2.5]);
    } else if (type === 'warehouse') {
      W = 18; D = 12; const H = 6.5;
      L.push([-W / 2, -0.5, -D / 2, W / 2, 0.15, D / 2, 0x8d8d86]);
      wall(-W / 2, D / 2, W / 2, D / 2, 0.15, H, [[W / 2 - 2.5, W / 2 + 2.5, 0, 4.2]], 0x8f9aa3);
      wall(-W / 2, -D / 2, W / 2, -D / 2, 0.15, H, [door(3), [W / 2 - 2.5, W / 2 + 2.5, 0, 4.2]], 0x8f9aa3);
      wall(-W / 2, -D / 2, -W / 2, D / 2, 0.15, H, [win(3, 2), win(9, 2)].map(w => [w[0], w[1], 3.5, 5]), 0x8f9aa3);
      wall(W / 2, -D / 2, W / 2, D / 2, 0.15, H, [door(6)], 0x8f9aa3);
      L.push([-W / 2 - 0.3, H + 0.15, -D / 2 - 0.3, W / 2 + 0.3, H + 0.45, D / 2 + 0.3, 0x55606a]);
      // cajones para cubrirse (y botín arriba)
      const cr = [[-6, -3], [-6, 2.5], [5.5, -3.5], [6, 3], [-1, 0]];
      for (const [x, z] of cr) { const s = 1.2 + rng() * 0.4, h = rng() < 0.5 ? 1.2 : 2.4; L.push([x - s, 0.15, z - s, x + s, 0.15 + h, z + s, 0x8a6a3a]); pts.push([x, 0.15 + h, z]); }
      pts.push([-3, 0.15, 4], [2.5, 0.15, -4], [3, 0.15, 3.5]);
    }
    // a coordenadas del mundo (rotación de a 90°)
    const rx = (x, z) => rot === 0 ? [x, z] : rot === 1 ? [-z, x] : rot === 2 ? [-x, -z] : [z, -x];
    const fw = rot % 2 ? D : W, fd = rot % 2 ? W : D;
    // piso a la altura más alta del terreno que ocupa; se aplana alrededor
    let hmax = -1e9; for (let i = -1; i <= 1; i += 0.5) for (let j = -1; j <= 1; j += 0.5) hmax = Math.max(hmax, height(cx + i * fw / 2, cz + j * fd / 2));
    const y = hmax;
    flatten(cx - fw / 2, cz - fd / 2, cx + fw / 2, cz + fd / 2, y - 0.25, 7);
    const B = { type, x: cx, z: cz, w: fw, d: fd, y, tier };
    for (const [x0, y0, z0, x1, y1, z1, c] of L) { const [ax, az] = rx(x0, z0), [bx, bz] = rx(x1, z1); addBox(cx + ax, y + y0 - (y0 < 0 ? 1.5 : 0), cz + az, cx + bx, y + y1, cz + bz, c); }
    for (const [px, py, pz] of pts) { const [ax, az] = rx(px, pz); lootPoints.push({ x: cx + ax, y: y + py, z: cz + az, tier }); }
    buildings.push(B);
    return B;
  }

  // ---------- pueblos ----------
  const towns = [];
  const tooClose = (x, z, r) => buildings.some(b => Math.abs(b.x - x) < (b.w / 2 + r) && Math.abs(b.z - z) < (b.d / 2 + r));
  const nTowns = Math.round(S / 120) + 1;
  for (let tries = 0; towns.length < nTowns && tries < 4000; tries++) {
    const x = (rng() * 2 - 1) * HALF * 0.78, z = (rng() * 2 - 1) * HALF * 0.78, h = height(x, z);
    if (h < 3 || h > 34 || slopeAt(x, z) > 0.18) continue;
    if (towns.some(t => Math.hypot(t.x - x, t.z - z) < 170)) continue;
    towns.push({ x, z, name: TOWN_NAMES[towns.length % TOWN_NAMES.length], military: towns.length === 2 });
  }
  for (const t of towns) {
    const n = t.military ? 9 : 8 + Math.floor(rng() * 9), R = t.military ? 45 : 32 + n * 2.5;
    for (let i = 0, tries = 0; i < n && tries < 220; tries++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      const r = rng(), type = t.military ? (r < 0.6 ? 'warehouse' : 'twostory') : r < 0.12 ? 'warehouse' : r < 0.45 ? 'twostory' : r < 0.85 ? 'house' : 'shack';
      const sz = type === 'warehouse' ? 11 : type === 'twostory' ? 7 : type === 'house' ? 6.5 : 4;
      if (height(x, z) < 1.5 || slopeAt(x, z) > 0.3 || tooClose(x, z, sz + 3)) continue;
      makeBuilding(type, x, z, Math.floor(rng() * 4), t.military ? 2 : 1); i++;
    }
  }
  // casas sueltas por el campo
  for (let i = 0, tries = 0; i < S / 22 && tries < 3000; tries++) {
    const x = (rng() * 2 - 1) * HALF * 0.85, z = (rng() * 2 - 1) * HALF * 0.85;
    if (height(x, z) < 2 || slopeAt(x, z) > 0.25 || tooClose(x, z, 14)) continue;
    makeBuilding(rng() < 0.55 ? 'shack' : 'house', x, z, Math.floor(rng() * 4), 0.8); i++;
  }
  // sala de espera: piso parejo, algunos cajones y mesas con armas
  flatten(WAIT.x - WAIT.r + 4, WAIT.z - WAIT.r + 4, WAIT.x + WAIT.r - 4, WAIT.z + WAIT.r - 4, WAIT.y, 4);
  const waitLoot = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, x = WAIT.x + Math.cos(a) * 22, z = WAIT.z + Math.sin(a) * 22;
    addBox(x - 1, WAIT.y - 1, z - 1, x + 1, WAIT.y + 1 + (i % 3) * 0.6, z + 1, 0x8a6a3a);
    waitLoot.push({ x: x + Math.cos(a) * 3, y: WAIT.y, z: z + Math.sin(a) * 3 });
  }
  addBox(WAIT.x - 4, WAIT.y - 1, WAIT.z - 0.5, WAIT.x + 4, WAIT.y + 2.2, WAIT.z + 0.5, 0x9aa3ab);
  addBox(WAIT.x - 0.5, WAIT.y - 1, WAIT.z - 4, WAIT.x + 0.5, WAIT.y + 2.2, WAIT.z + 4, 0x9aa3ab);

  // ---------- árboles, rocas, arbustos ----------
  const trees = [], rocks = [], bushes = [];
  const nTrees = Math.round(S * S / 300 * (0.6 + 0.4 * quality));
  for (let i = 0, tries = 0; i < nTrees && tries < nTrees * 5; tries++) {
    const x = (rng() * 2 - 1) * HALF, z = (rng() * 2 - 1) * HALF, h = height(x, z);
    if (h < 2.5 || slopeAt(x, z) > 0.6) continue;
    const forest = noise(x / 140 + 30, z / 140 - 11) * 0.5 + 0.5;
    if (rng() > forest * forest * 1.6) continue;
    if (tooClose(x, z, 4)) continue;
    const s = 0.8 + rng() * 0.7, kind = h > 26 || rng() < 0.45 ? 1 : 0;
    trees.push({ x, z, y: h, s, kind, r: rng() * 6.28 }); i++;
    addBox(x - 0.28 * s, h - 1, z - 0.28 * s, x + 0.28 * s, h + 6 * s, z + 0.28 * s, 0, false);
  }
  for (let i = 0; i < S / 6; i++) {
    const x = (rng() * 2 - 1) * HALF, z = (rng() * 2 - 1) * HALF, h = height(x, z);
    if (h < 0.5 || tooClose(x, z, 3)) continue;
    const s = 0.6 + rng() * rng() * 3.2; rocks.push({ x, z, y: h, s, r: rng() * 6.28 });
    addBox(x - s * 0.8, h - 1, z - s * 0.8, x + s * 0.8, h + s * 0.9, z + s * 0.8, 0, false);
  }
  for (let i = 0; i < S * S / 900; i++) {
    const x = (rng() * 2 - 1) * HALF, z = (rng() * 2 - 1) * HALF, h = height(x, z);
    if (h < 1.5 || tooClose(x, z, 1.5)) continue;
    bushes.push({ x, z, y: h, s: 0.6 + rng() * 0.8 });
  }
  // botín en el campo (poquito)
  for (let i = 0; i < S / 12; i++) { const x = (rng() * 2 - 1) * HALF * 0.9, z = (rng() * 2 - 1) * HALF * 0.9, h = height(x, z); if (h > 1.5) lootPoints.push({ x, y: h, z, tier: 0.5 }); }

  // ---------- rayos ----------
  const _list = [];
  // rayo contra cajas: devuelve t (distancia) o Infinity
  function rayBoxes(ox, oy, oz, dx, dy, dz, maxT, skipInvisible = false) {
    let best = maxT, hit = null;
    const steps = Math.ceil(maxT / CELL) + 1;
    _seen.clear();
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(maxT, s * CELL), px = ox + dx * t, pz = oz + dz * t;
      if (t > best + CELL) break;
      for (let cx = Math.floor(px / CELL) - 1; cx <= Math.floor(px / CELL) + 1; cx++) for (let cz = Math.floor(pz / CELL) - 1; cz <= Math.floor(pz / CELL) + 1; cz++) {
        const a = GRID.get(ck(cx, cz)); if (!a) continue;
        for (const b of a) {
          if (_seen.has(b.id)) continue; _seen.add(b.id);
          if (skipInvisible && !b.vis) continue;
          let t0 = 0, t1 = best;
          if (Math.abs(dx) < 1e-9) { if (ox < b.x0 || ox > b.x1) continue; } else { let a1 = (b.x0 - ox) / dx, a2 = (b.x1 - ox) / dx; if (a1 > a2) [a1, a2] = [a2, a1]; t0 = Math.max(t0, a1); t1 = Math.min(t1, a2); if (t0 > t1) continue; }
          if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) continue; } else { let a1 = (b.y0 - oy) / dy, a2 = (b.y1 - oy) / dy; if (a1 > a2) [a1, a2] = [a2, a1]; t0 = Math.max(t0, a1); t1 = Math.min(t1, a2); if (t0 > t1) continue; }
          if (Math.abs(dz) < 1e-9) { if (oz < b.z0 || oz > b.z1) continue; } else { let a1 = (b.z0 - oz) / dz, a2 = (b.z1 - oz) / dz; if (a1 > a2) [a1, a2] = [a2, a1]; t0 = Math.max(t0, a1); t1 = Math.min(t1, a2); if (t0 > t1) continue; }
          if (t0 < best) { best = t0; hit = b; }
        }
      }
    }
    return hit ? best : Infinity;
  }
  function rayTerrain(ox, oy, oz, dx, dy, dz, maxT) {
    const step = 1.5; let prev = 0;
    for (let t = 0; t <= maxT; t += step) {
      const y = oy + dy * t, h = height(ox + dx * t, oz + dz * t);
      if (y < h) { let a = prev, b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (oy + dy * m < height(ox + dx * m, oz + dz * m)) b = m; else a = m; } return a; }
      prev = t;
      if (y > 120 && dy > 0) break;
    }
    return Infinity;
  }
  // rayo al mundo (terreno + cajas + agua opcional)
  function raycast(o, d, maxT, water = false) {
    let t = Math.min(rayTerrain(o.x, o.y, o.z, d.x, d.y, d.z, maxT), rayBoxes(o.x, o.y, o.z, d.x, d.y, d.z, maxT));
    if (water && d.y < 0 && o.y > WATER_Y) t = Math.min(t, (WATER_Y - o.y) / d.y);
    return t;
  }
  // ¿se ven? (para bots)
  function visible(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    return raycast(a, { x: dx / L, y: dy / L, z: dz / L }, L - 0.3) >= L - 0.3;
  }

  // ---------- moverse chocando (cilindro: radio r, alto h, escalón 0.55) ----------
  function collide(p, v, r, hgt, dt) {
    const STEP = 0.55;
    let nx = p.x + v.x * dt, nz = p.z + v.z * dt, ny = p.y + v.y * dt;
    boxesNear(Math.min(p.x, nx) - r - 1, Math.min(p.z, nz) - r - 1, Math.max(p.x, nx) + r + 1, Math.max(p.z, nz) + r + 1, _list);
    let ground = height(nx, nz), onBox = false;
    for (let it = 0; it < 2; it++) for (const b of _list) {
      if (b.y1 <= ny + STEP || b.y0 >= ny + hgt) continue; // abajo (se sube) o arriba
      const qx = clamp(nx, b.x0, b.x1), qz = clamp(nz, b.z0, b.z1), dx = nx - qx, dz = nz - qz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; nx += dx * k; nz += dz * k; }
      else { // adentro: se saca por el lado más cercano
        const pl = [nx - b.x0 + r, b.x1 - nx + r, nz - b.z0 + r, b.z1 - nz + r], m = Math.min(...pl);
        if (m === pl[0]) nx = b.x0 - r; else if (m === pl[1]) nx = b.x1 + r; else if (m === pl[2]) nz = b.z0 - r; else nz = b.z1 + r;
      }
    }
    let ceil = Infinity;
    for (const b of _list) {
      if (nx + r * 0.7 < b.x0 || nx - r * 0.7 > b.x1 || nz + r * 0.7 < b.z0 || nz - r * 0.7 > b.z1) continue;
      if (b.y1 <= ny + STEP + 0.01 && b.y1 > ground) { ground = b.y1; onBox = true; }
      else if (b.y0 >= p.y + hgt - 0.05 && b.y0 < ceil) ceil = b.y0;
    }
    let onGround = false;
    if (ny + hgt > ceil && v.y > 0) { ny = ceil - hgt; v.y = 0; }
    if (ny <= ground + 0.02 && v.y <= 0.01) { if (ny < ground) ny = ground; onGround = true; }
    // límite del mapa
    const lim = EXT - 20; nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim);
    p.x = nx; p.y = ny; p.z = nz;
    return { onGround, ground, onBox };
  }
  function groundAt(x, z, fromY = 1e9) {
    let g = height(x, z);
    boxesNear(x - 0.4, z - 0.4, x + 0.4, z + 0.4, _list);
    for (const b of _list) if (x >= b.x0 - 0.2 && x <= b.x1 + 0.2 && z >= b.z0 - 0.2 && z <= b.z1 + 0.2 && b.y1 <= fromY + 0.5 && b.y1 > g) g = b.y1;
    return g;
  }
  // ¿hay techo arriba? (para el sonido y la lluvia, y para saber si está adentro)
  function indoors(x, y, z) { boxesNear(x, z, x, z, _list); return _list.some(b => b.vis && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y0 > y + 1.5 && b.y0 < y + 8); }

  // ---------- dibujo ----------
  const group = new THREE.Group();
  function buildMeshes(scene, opts = {}) {
    const q = opts.quality ?? quality;
    // terreno
    const step = q >= 1 ? 4 : 6, N = Math.ceil(EXT * 2 / step) + 1;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), idx = new Uint32Array((N - 1) * (N - 1) * 6);
    // tierra alrededor de las casas (se marca en una grilla para no recorrer todas las casas en cada punto)
    const dirt = new Uint8Array(N * N);
    for (const B of buildings) { const i0 = Math.floor((B.x - B.w / 2 - 4 + EXT) / step), i1 = Math.ceil((B.x + B.w / 2 + 4 + EXT) / step), j0 = Math.floor((B.z - B.d / 2 - 4 + EXT) / step), j1 = Math.ceil((B.z + B.d / 2 + 4 + EXT) / step); for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) dirt[j * N + i] = 1; }
    const cSand = new THREE.Color(0xd8c690), cGrass = new THREE.Color(0x6f9a45), cGrass2 = new THREE.Color(0x587f38), cRock = new THREE.Color(0x8a8578), cDirt = new THREE.Color(0x8c7a55), cSea = new THREE.Color(0xb7a873), tmp = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -EXT + i * step, z = -EXT + j * step, h = height(x, z), o = (j * N + i) * 3;
      pos[o] = x; pos[o + 1] = h; pos[o + 2] = z;
      const sl = slopeAt(x, z), n = noise(x / 40, z / 40) * 0.5 + 0.5;
      if (h < 1.6) tmp.copy(h < -1 ? cSea : cSand);
      else { tmp.copy(cGrass).lerp(cGrass2, n); if (sl > 0.45) tmp.lerp(cRock, smooth(0.45, 0.8, sl)); if (h > 30) tmp.lerp(cRock, smooth(30, 42, h) * 0.7); }
      // tierra alrededor de las casas
      if (h > 1.6 && dirt[j * N + i]) tmp.lerp(cDirt, 0.65);
      const sh = 0.92 + noise2(x / 9, z / 9) * 0.08; col[o] = tmp.r * sh; col[o + 1] = tmp.g * sh; col[o + 2] = tmp.b * sh;
    }
    let k = 0; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx[k++] = a; idx[k++] = a + N; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + N; idx[k++] = a + N + 1; }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.setIndex(new THREE.BufferAttribute(idx, 1)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
    terrain.receiveShadow = true; group.add(terrain);
    // agua
    const water = new THREE.Mesh(new THREE.PlaneGeometry(EXT * 6, EXT * 6), new THREE.MeshPhongMaterial({ color: 0x2f7fa8, transparent: true, opacity: 0.82, shininess: 90, specular: 0x99c6dd }));
    water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; group.add(water);
    // edificios: todas las cajas en pocos pedazos (por zona del mapa)
    const tiles = new Map(), TILE = 120;
    for (const b of boxes) { if (!b.vis) continue; const kk = Math.floor((b.x0 + b.x1) / 2 / TILE) + ',' + Math.floor((b.z0 + b.z1) / 2 / TILE); let a = tiles.get(kk); if (!a) tiles.set(kk, a = []); a.push(b); }
    const bmat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const c = new THREE.Color();
    for (const list of tiles.values()) {
      const P = new Float32Array(list.length * 24 * 3), Nn = new Float32Array(list.length * 24 * 3), C = new Float32Array(list.length * 24 * 3), I = new Uint32Array(list.length * 36);
      let v = 0, ii = 0;
      for (const b of list) {
        c.setHex(b.c);
        const faces = [[0, 1, 0, [[b.x0, b.y1, b.z0], [b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1], [b.x1, b.y1, b.z0]], 1], [0, -1, 0, [[b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x1, b.y0, b.z1], [b.x0, b.y0, b.z1]], 0.6],
          [1, 0, 0, [[b.x1, b.y0, b.z0], [b.x1, b.y1, b.z0], [b.x1, b.y1, b.z1], [b.x1, b.y0, b.z1]], 0.86], [-1, 0, 0, [[b.x0, b.y0, b.z0], [b.x0, b.y0, b.z1], [b.x0, b.y1, b.z1], [b.x0, b.y1, b.z0]], 0.8],
          [0, 0, 1, [[b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x1, b.y1, b.z1], [b.x0, b.y1, b.z1]], 0.93], [0, 0, -1, [[b.x0, b.y0, b.z0], [b.x0, b.y1, b.z0], [b.x1, b.y1, b.z0], [b.x1, b.y0, b.z0]], 0.74]];
        for (const [nx, ny, nz, q4, sh] of faces) {
          for (const [x, y, z] of q4) { P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; Nn[v * 3] = nx; Nn[v * 3 + 1] = ny; Nn[v * 3 + 2] = nz; C[v * 3] = c.r * (0.75 + sh * 0.25); C[v * 3 + 1] = c.g * (0.75 + sh * 0.25); C[v * 3 + 2] = c.b * (0.75 + sh * 0.25); v++; }
          const a = v - 4; I[ii++] = a; I[ii++] = a + 1; I[ii++] = a + 2; I[ii++] = a; I[ii++] = a + 2; I[ii++] = a + 3;
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, bmat); m.castShadow = true; m.receiveShadow = true; group.add(m);
    }
    // árboles (instanciados)
    const dummy = new THREE.Object3D();
    const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6); trunkG.translate(0, 0.5, 0);
    const pineG = new THREE.ConeGeometry(1.9, 5.5, 7); pineG.translate(0, 4.6, 0);
    const leafG = new THREE.IcosahedronGeometry(2.4, 0); leafG.translate(0, 4.8, 0);
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x6a4a30 }), trees.length);
    const pines = trees.filter(t => t.kind === 1), oaks = trees.filter(t => t.kind === 0);
    const pine = new THREE.InstancedMesh(pineG, new THREE.MeshLambertMaterial({ color: 0x3d6b35 }), pines.length);
    const oak = new THREE.InstancedMesh(leafG, new THREE.MeshLambertMaterial({ color: 0x5b8a3a, flatShading: true }), oaks.length);
    trees.forEach((t, i) => { dummy.position.set(t.x, t.y - 0.2, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.set(t.s, t.s * (t.kind ? 3.2 : 3.6), t.s); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix); });
    const col2 = new THREE.Color();
    pines.forEach((t, i) => { dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.setScalar(t.s); dummy.updateMatrix(); pine.setMatrixAt(i, dummy.matrix); pine.setColorAt(i, col2.setHSL(0.31 + (t.r % 0.05), 0.4, 0.26 + (t.s % 0.08))); });
    oaks.forEach((t, i) => { dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.r, t.r * 2, 0); dummy.scale.set(t.s, t.s * 0.9, t.s); dummy.updateMatrix(); oak.setMatrixAt(i, dummy.matrix); oak.setColorAt(i, col2.setHSL(0.23 + (t.r % 0.06), 0.45, 0.33 + (t.s % 0.08))); });
    for (const m of [trunk, pine, oak]) { m.castShadow = true; m.receiveShadow = q >= 1; group.add(m); }
    const rockM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8b8881, flatShading: true }), rocks.length);
    rocks.forEach((r, i) => { dummy.position.set(r.x, r.y + r.s * 0.2, r.z); dummy.rotation.set(r.r, r.r * 3, r.r * 2); dummy.scale.set(r.s * 1.1, r.s * 0.9, r.s); dummy.updateMatrix(); rockM.setMatrixAt(i, dummy.matrix); });
    rockM.castShadow = true; rockM.receiveShadow = true; group.add(rockM);
    const bushM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 0), new THREE.MeshLambertMaterial({ color: 0x4f7a33, flatShading: true }), bushes.length);
    bushes.forEach((b, i) => { dummy.position.set(b.x, b.y + 0.35 * b.s, b.z); dummy.rotation.set(0, b.s * 9, 0); dummy.scale.set(b.s * 1.3, b.s * 0.8, b.s * 1.3); dummy.updateMatrix(); bushM.setMatrixAt(i, dummy.matrix); });
    group.add(bushM);
    scene.add(group);
  }
  return { S, HALF, EXT, WAIT, height, groundAt, raycast, visible, collide, indoors, boxes, boxesNear, lootPoints, waitLoot, towns, buildings, trees, buildMeshes, group, rayBoxes };
}
