// Último en Pie — base de datos de objetos (armas, munición, protección, curas, accesorios)
// cat: weapon | ammo | helmet | vest | bag | heal | boost | throw | att | melee
// w = peso por unidad (la mochila tiene capacidad por peso, como en los battle royale clásicos)
export const AMMO = {
  a9: { name: '9 mm', w: 0.375, stack: 60 },
  a45: { name: '.45 ACP', w: 0.4, stack: 40 },
  a556: { name: '5.56 mm', w: 0.5, stack: 40 },
  a762: { name: '7.62 mm', w: 0.7, stack: 30 },
  a12: { name: 'Calibre 12', w: 1.25, stack: 10 },
};
// clase: ar (fusil), smg, sg (escopeta), dmr, sr (cerrojo), pistol
export const WEAPONS = {
  pistola: { name: 'Pistola', cls: 'pistol', slot: 'pistol', ammo: 'a9', dmg: 28, rpm: 420, mag: 15, auto: false, vel: 380, spread: 1.6, recoil: 0.9, range: 60, reload: 1.6, rarity: 10, color: 0x2b2b2b },
  revolver: { name: 'Revólver', cls: 'pistol', slot: 'pistol', ammo: 'a45', dmg: 55, rpm: 120, mag: 6, auto: false, vel: 330, spread: 1.4, recoil: 2.4, range: 70, reload: 2.6, rarity: 5, color: 0x5a5d63 },
  uzi: { name: 'Micro UZI', cls: 'smg', slot: 'primary', ammo: 'a9', dmg: 25, rpm: 1100, mag: 25, auto: true, vel: 350, spread: 1.8, recoil: 0.55, range: 50, reload: 2.0, rarity: 9, color: 0x303030 },
  mp5: { name: 'MP5', cls: 'smg', slot: 'primary', ammo: 'a9', dmg: 33, rpm: 800, mag: 30, auto: true, vel: 400, spread: 1.3, recoil: 0.6, range: 70, reload: 2.4, rarity: 8, color: 0x26292c },
  vector: { name: 'Vector', cls: 'smg', slot: 'primary', ammo: 'a45', dmg: 31, rpm: 1100, mag: 19, auto: true, vel: 340, spread: 1.2, recoil: 0.5, range: 60, reload: 2.2, rarity: 5, color: 0x1e1f22 },
  escopeta: { name: 'Escopeta', cls: 'sg', slot: 'primary', ammo: 'a12', dmg: 24, pellets: 9, rpm: 70, mag: 5, auto: false, vel: 360, spread: 5.5, recoil: 3.5, range: 30, reload: 0.5, perShell: true, rarity: 8, color: 0x6b4a2b },
  ak: { name: 'AK-47', cls: 'ar', slot: 'primary', ammo: 'a762', dmg: 48, rpm: 600, mag: 30, auto: true, vel: 715, spread: 1.1, recoil: 1.5, range: 200, reload: 2.9, rarity: 7, color: 0x7a4b28 },
  m4: { name: 'M4', cls: 'ar', slot: 'primary', ammo: 'a556', dmg: 41, rpm: 750, mag: 30, auto: true, vel: 880, spread: 0.9, recoil: 1.0, range: 200, reload: 2.6, rarity: 8, color: 0x34363a },
  scar: { name: 'SCAR', cls: 'ar', slot: 'primary', ammo: 'a556', dmg: 42, rpm: 650, mag: 30, auto: true, vel: 870, spread: 1.0, recoil: 1.05, range: 200, reload: 2.7, rarity: 6, color: 0xb29a6a },
  sks: { name: 'SKS', cls: 'dmr', slot: 'primary', ammo: 'a762', dmg: 53, rpm: 330, mag: 10, auto: false, vel: 800, spread: 0.7, recoil: 1.9, range: 400, reload: 2.9, rarity: 5, color: 0x6e4a2a },
  mini14: { name: 'Mini 14', cls: 'dmr', slot: 'primary', ammo: 'a556', dmg: 46, rpm: 450, mag: 20, auto: false, vel: 990, spread: 0.6, recoil: 1.2, range: 400, reload: 2.6, rarity: 5, color: 0x4b3a2a },
  kar: { name: 'Rifle de cerrojo', cls: 'sr', slot: 'primary', ammo: 'a762', dmg: 79, rpm: 40, mag: 5, auto: false, vel: 760, spread: 0.5, recoil: 4, range: 600, reload: 0.6, perShell: true, rarity: 3, color: 0x5d3b1e },
};
export const MELEE = {
  punos: { name: 'Puños', dmg: 13, rate: 2.6, range: 1.6 },
  machete: { name: 'Machete', dmg: 55, rate: 1.7, range: 2.0, rarity: 4 },
  sarten: { name: 'Sartén', dmg: 75, rate: 1.1, range: 2.0, rarity: 3, blocks: true },
};
export const GEAR = {
  casco1: { cat: 'helmet', lvl: 1, name: 'Casco Nv. 1', red: 0.3, dur: 80, w: 0, rarity: 9 },
  casco2: { cat: 'helmet', lvl: 2, name: 'Casco Nv. 2', red: 0.4, dur: 150, w: 0, rarity: 5 },
  casco3: { cat: 'helmet', lvl: 3, name: 'Casco Nv. 3', red: 0.55, dur: 230, w: 0, rarity: 1.2 },
  chaleco1: { cat: 'vest', lvl: 1, name: 'Chaleco Nv. 1', red: 0.3, dur: 200, w: 0, cap: 50, rarity: 9 },
  chaleco2: { cat: 'vest', lvl: 2, name: 'Chaleco Nv. 2', red: 0.4, dur: 220, w: 0, cap: 50, rarity: 5 },
  chaleco3: { cat: 'vest', lvl: 3, name: 'Chaleco Nv. 3', red: 0.55, dur: 250, w: 0, cap: 50, rarity: 1.2 },
  mochila1: { cat: 'bag', lvl: 1, name: 'Mochila Nv. 1', cap: 150, w: 0, rarity: 9 },
  mochila2: { cat: 'bag', lvl: 2, name: 'Mochila Nv. 2', cap: 200, w: 0, rarity: 5 },
  mochila3: { cat: 'bag', lvl: 3, name: 'Mochila Nv. 3', cap: 250, w: 0, rarity: 1.5 },
};
export const BASE_CAP = 40;
// curas: hasta = vida máxima a la que llega · t = segundos
export const HEALS = {
  vendas: { cat: 'heal', name: 'Vendas', w: 2, stack: 10, t: 4, hp: 10, max: 75, key: '7', rarity: 12 },
  botiquin: { cat: 'heal', name: 'Botiquín', w: 10, stack: 3, t: 6, hp: 75, max: 75, set: true, key: '8', rarity: 7 },
  kitmedico: { cat: 'heal', name: 'Kit médico', w: 20, stack: 1, t: 8, hp: 100, max: 100, set: true, key: '9', rarity: 1.5 },
  bebida: { cat: 'boost', name: 'Bebida energética', w: 4, stack: 5, t: 4, boost: 40, key: '0', rarity: 7 },
  analgesico: { cat: 'boost', name: 'Analgésico', w: 10, stack: 3, t: 6, boost: 60, key: '0', rarity: 4 },
};
export const THROWS = {
  granada: { cat: 'throw', name: 'Granada', w: 18, stack: 3, fuse: 4.5, rarity: 6 },
  humo: { cat: 'throw', name: 'Granada de humo', w: 14, stack: 3, fuse: 2.5, rarity: 5 },
};
// accesorios: para qué clases sirven
export const ATTS = {
  punto: { cat: 'att', slot: 'scope', name: 'Mira de punto rojo', zoom: 1.3, w: 10, fits: ['ar', 'smg', 'dmr', 'sg', 'sr'], rarity: 7 },
  x2: { cat: 'att', slot: 'scope', name: 'Mira 2x', zoom: 2, w: 15, fits: ['ar', 'smg', 'dmr', 'sr'], rarity: 5 },
  x4: { cat: 'att', slot: 'scope', name: 'Mira 4x', zoom: 4, w: 20, fits: ['ar', 'dmr', 'sr'], rarity: 3 },
  x8: { cat: 'att', slot: 'scope', name: 'Mira 8x', zoom: 8, w: 25, fits: ['dmr', 'sr'], rarity: 1.2 },
  cargador: { cat: 'att', slot: 'mag', name: 'Cargador ampliado', w: 15, fits: ['ar', 'smg', 'dmr', 'pistol'], rarity: 6 },
  silenciador: { cat: 'att', slot: 'muzzle', name: 'Silenciador', w: 15, fits: ['ar', 'smg', 'dmr', 'sr', 'pistol'], rarity: 4 },
  compensador: { cat: 'att', slot: 'muzzle', name: 'Compensador', w: 10, fits: ['ar', 'smg', 'dmr'], rarity: 6 },
  empunadura: { cat: 'att', slot: 'grip', name: 'Empuñadura vertical', w: 10, fits: ['ar', 'smg'], rarity: 7 },
};
export const ATT_SLOTS = [['scope', 'Mira'], ['muzzle', 'Boca'], ['mag', 'Cargador'], ['grip', 'Empuñadura']];

// todo junto: info(key) => {cat, name, w, stack, ...}
const ALL = {};
for (const [k, v] of Object.entries(AMMO)) ALL[k] = { ...v, cat: 'ammo' };
for (const [k, v] of Object.entries(WEAPONS)) ALL[k] = { ...v, cat: 'weapon', w: 0, stack: 1 };
for (const [k, v] of Object.entries(MELEE)) ALL[k] = { ...v, cat: 'melee', w: 0, stack: 1 };
for (const [k, v] of Object.entries(GEAR)) ALL[k] = { ...v, stack: 1 };
for (const [k, v] of Object.entries(HEALS)) ALL[k] = v;
for (const [k, v] of Object.entries(THROWS)) ALL[k] = v;
for (const [k, v] of Object.entries(ATTS)) ALL[k] = { ...v, stack: 1 };
export const ITEMS = ALL;
export const info = k => ALL[k];
export const fitsAtt = (attKey, wKey) => { const a = ATTS[attKey], w = WEAPONS[wKey]; return !!(a && w && a.fits.includes(w.cls)); };
export function magSize(wKey, att) {
  const w = WEAPONS[wKey]; if (!w) return 0;
  if (att && att.mag) return w.cls === 'pistol' ? Math.round(w.mag * 1.4) : w.cls === 'dmr' ? w.mag + 10 : w.mag + 10;
  return w.mag;
}

// tabla de botín: qué puede aparecer y con qué peso
export function lootTable(mult = 1) {
  const t = [];
  for (const [k, v] of Object.entries(WEAPONS)) t.push([k, v.rarity * 1.1]);
  for (const k of ['machete', 'sarten']) t.push([k, MELEE[k].rarity]);
  for (const [k, v] of Object.entries(GEAR)) t.push([k, v.rarity]);
  for (const [k, v] of Object.entries(HEALS)) t.push([k, v.rarity]);
  for (const [k, v] of Object.entries(THROWS)) t.push([k, v.rarity]);
  for (const [k, v] of Object.entries(ATTS)) t.push([k, v.rarity * 0.9]);
  for (const k of Object.keys(AMMO)) t.push([k, 9]);
  return t;
}
export function stackFor(k) {
  const it = ALL[k];
  if (it.cat === 'ammo') return it.stack;
  if (k === 'vendas') return 5;
  if (k === 'bebida') return 1;
  return 1;
}
