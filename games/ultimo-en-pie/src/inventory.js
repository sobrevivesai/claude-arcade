// Último en Pie — inventario: equipo puesto, armas con accesorios y mochila con capacidad por peso
import { info, WEAPONS, ATTS, GEAR, BASE_CAP, magSize, fitsAtt } from './items.js';

export function newInventory() {
  return { helmet: null, vest: null, bag: null, prim: [null, null], pistol: null, melee: 'punos', bagItems: {}, sel: 'melee', throwSel: null };
}
export const capacity = inv => BASE_CAP + (inv.vest ? GEAR[inv.vest.k].cap : 0) + (inv.bag ? GEAR[inv.bag.k].cap : 0);
export function used(inv) { let s = 0; for (const [k, n] of Object.entries(inv.bagItems)) s += (info(k).w || 0) * n; return s; }
export const count = (inv, k) => inv.bagItems[k] || 0;
export function addBag(inv, k, n) {
  const w = info(k).w || 0, free = capacity(inv) - used(inv);
  const fit = w > 0 ? Math.min(n, Math.floor((free + 1e-6) / w)) : n;
  if (fit > 0) inv.bagItems[k] = (inv.bagItems[k] || 0) + fit;
  return fit;
}
export function takeBag(inv, k, n) { const have = inv.bagItems[k] || 0, t = Math.min(have, n); if (t) { inv.bagItems[k] = have - t; if (!inv.bagItems[k]) delete inv.bagItems[k]; } return t; }
export function newWeapon(k, ammo = 0) { return { k, ammo, att: {}, mode: WEAPONS[k].auto ? 'auto' : 'single' }; }
// lo que se tira al piso cuando se suelta un arma (con sus accesorios puestos)
const gItem = (k, n = 1, extra = {}) => ({ k, n, ...extra });

// el arma que tengo en la mano
export function held(inv) {
  if (inv.sel === 'p0') return inv.prim[0]; if (inv.sel === 'p1') return inv.prim[1]; if (inv.sel === 'pistol') return inv.pistol; return null;
}
export function heldKey(inv) {
  const w = held(inv); if (w) return w.k;
  if (inv.sel === 'throw') return inv.throwSel; return inv.melee;
}
// agarrar algo del piso: devuelve cuánto se agarró y lo que hay que tirar al piso a cambio
export function pickUp(inv, g, prefer) {
  const it = info(g.k), drops = [];
  if (!it) return { taken: 0, drops };
  if (it.cat === 'weapon') {
    const w = { k: g.k, ammo: g.ammo || 0, att: { ...(g.att || {}) }, mode: WEAPONS[g.k].auto ? 'auto' : 'single' };
    if (WEAPONS[g.k].slot === 'pistol') { if (inv.pistol) drops.push(dropWeapon(inv, 'pistol')); inv.pistol = w; if (inv.sel === 'melee' && !inv.prim[0] && !inv.prim[1]) inv.sel = 'pistol'; return { taken: 1, drops }; }
    let slot = prefer != null ? prefer : !inv.prim[0] ? 0 : !inv.prim[1] ? 1 : inv.sel === 'p1' ? 1 : 0;
    if (inv.prim[slot]) drops.push(dropWeapon(inv, 'p' + slot));
    inv.prim[slot] = w;
    if (inv.sel === 'melee' || inv.sel === 'pistol' && !inv.prim[1 - slot]) inv.sel = 'p' + slot;
    return { taken: 1, drops };
  }
  if (it.cat === 'melee') { if (inv.melee !== 'punos') drops.push(gItem(inv.melee)); inv.melee = g.k; return { taken: 1, drops }; }
  if (it.cat === 'helmet' || it.cat === 'vest' || it.cat === 'bag') {
    const slot = it.cat, old = inv[slot];
    inv[slot] = { k: g.k, dur: g.dur ?? GEAR[g.k].dur ?? 0 };
    if (used(inv) > capacity(inv) + 1e-6) { inv[slot] = old; return { taken: 0, drops, full: true }; }
    if (old) drops.push(gItem(old.k, 1, { dur: old.dur }));
    return { taken: 1, drops };
  }
  if (it.cat === 'att') {
    // si le va a un arma puesta y ese lugar está libre, se le pone directo
    for (const s of ['p0', 'p1', 'pistol']) {
      const w = s === 'pistol' ? inv.pistol : inv.prim[+s[1]];
      if (w && fitsAtt(g.k, w.k) && !w.att[ATTS[g.k].slot]) { w.att[ATTS[g.k].slot] = g.k; return { taken: 1, drops }; }
    }
  }
  const t = addBag(inv, g.k, g.n);
  if (it.cat === 'throw' && !inv.throwSel && t) inv.throwSel = g.k;
  return { taken: t, drops, full: t < g.n };
}
export function dropWeapon(inv, slot) {
  const w = slot === 'pistol' ? inv.pistol : inv.prim[+slot[1]]; if (!w) return null;
  if (slot === 'pistol') inv.pistol = null; else inv.prim[+slot[1]] = null;
  if (inv.sel === slot) inv.sel = inv.prim[0] ? 'p0' : inv.prim[1] ? 'p1' : inv.pistol ? 'pistol' : 'melee';
  return gItem(w.k, 1, { ammo: w.ammo, att: { ...w.att } });
}
// sacar un accesorio de un arma: a la mochila (o al piso si no entra)
export function detach(inv, slot, attSlot) {
  const w = slot === 'pistol' ? inv.pistol : inv.prim[+slot[1]]; if (!w || !w.att[attSlot]) return null;
  const k = w.att[attSlot]; delete w.att[attSlot];
  if (attSlot === 'mag') w.ammo = Math.min(w.ammo, magSize(w.k, w.att));
  if (addBag(inv, k, 1)) return null; return gItem(k);
}
// poner un accesorio de la mochila en un arma (si había otro, vuelve a la mochila)
export function attach(inv, attKey, slot) {
  const w = slot === 'pistol' ? inv.pistol : inv.prim[+slot[1]];
  if (!w || !fitsAtt(attKey, w.k) || !count(inv, attKey)) return false;
  const as = ATTS[attKey].slot, old = w.att[as];
  takeBag(inv, attKey, 1); w.att[as] = attKey;
  if (old) addBag(inv, old, 1);
  if (as === 'mag' && !old) { /* cargador nuevo: entra más munición en la próxima recarga */ }
  return true;
}
// cuando se muere: todo lo que tenía, como lista de objetos para la caja
export function dumpAll(inv) {
  const out = [];
  for (const s of ['p0', 'p1', 'pistol']) { const d = dropWeapon(inv, s); if (d) out.push(d); }
  if (inv.melee !== 'punos') out.push(gItem(inv.melee));
  for (const s of ['helmet', 'vest', 'bag']) if (inv[s]) out.push(gItem(inv[s].k, 1, { dur: inv[s].dur }));
  for (const [k, n] of Object.entries(inv.bagItems)) out.push(gItem(k, n));
  return out;
}
// munición total en la mochila para el arma que tengo
export const reserve = (inv, w) => w ? count(inv, WEAPONS[w.k].ammo) : 0;
