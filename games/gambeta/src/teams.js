// Gambeta Pro — equipos inventados (ningún club real)
import { mulberry } from './util.js';
// c: camiseta, s: short, m: medias, k: arquero, t: detalle
export const TEAMS = [
  { name: 'Atlético Riachuelo', abbr: 'ATR', c: '#1f4fb5', s: '#f2c21b', m: '#1f4fb5', t: '#f2c21b', k: '#2e9e4f', att: 82, mid: 80, def: 78, spd: 80 },
  { name: 'Deportivo Pampa', abbr: 'DPA', c: '#1d8a45', s: '#ffffff', m: '#1d8a45', t: '#ffffff', k: '#e0a21b', att: 78, mid: 82, def: 80, spd: 76 },
  { name: 'Sportivo Barrancas', abbr: 'SBA', c: '#c8202b', s: '#111111', m: '#c8202b', t: '#111111', k: '#2a7fd6', att: 84, mid: 78, def: 74, spd: 82 },
  { name: 'Unión del Sur', abbr: 'UDS', c: '#7cc4f0', s: '#ffffff', m: '#ffffff', t: '#0e2a4a', k: '#d4492a', att: 80, mid: 84, def: 79, spd: 78 },
  { name: 'Juventud Ribereña', abbr: 'JRI', c: '#ef7d1a', s: '#1b1b1b', m: '#ef7d1a', t: '#1b1b1b', k: '#2fa36b', att: 76, mid: 77, def: 81, spd: 84 },
  { name: 'Estrella del Plata', abbr: 'EDP', c: '#f4f4f4', s: '#14214a', m: '#f4f4f4', t: '#14214a', k: '#e8c11a', att: 83, mid: 81, def: 82, spd: 77 },
  { name: 'Defensores del Molino', abbr: 'DDM', c: '#6a2fa3', s: '#ffffff', m: '#6a2fa3', t: '#ffffff', k: '#9ad12a', att: 74, mid: 76, def: 85, spd: 75 },
  { name: 'Central Norteño', abbr: 'CNO', c: '#f2d21a', s: '#1a3fa6', m: '#1a3fa6', t: '#1a3fa6', k: '#db3a3a', att: 79, mid: 79, def: 77, spd: 81 },
  { name: 'Leones de Tolosa', abbr: 'LDT', c: '#1a1a1a', s: '#ffffff', m: '#1a1a1a', t: '#ffffff', k: '#ff8a1a', att: 81, mid: 80, def: 80, spd: 79 },
  { name: 'Puerto Esperanza', abbr: 'PTE', c: '#138a8a', s: '#ffffff', m: '#138a8a', t: '#ffffff', k: '#e64b8a', att: 77, mid: 78, def: 78, spd: 80 },
  { name: 'Halcones de Cuyo', abbr: 'HDC', c: '#7d1d2c', s: '#f0e3c4', m: '#7d1d2c', t: '#f0e3c4', k: '#3a9ad9', att: 80, mid: 77, def: 79, spd: 78 },
  { name: 'Ciudad Jardín', abbr: 'CJA', c: '#8ccf3a', s: '#1f4d1f', m: '#8ccf3a', t: '#1f4d1f', k: '#6a3ad1', att: 75, mid: 80, def: 76, spd: 83 },
];
const FIRST = ['Lucas', 'Matías', 'Nico', 'Santi', 'Fede', 'Tomás', 'Juan', 'Leo', 'Gonza', 'Facu', 'Rodri', 'Agus', 'Brian', 'Kevin', 'Emi', 'Lauti', 'Thiago', 'Bauti', 'Mauro', 'Diego', 'Pablo', 'Franco', 'Ramiro', 'Iván', 'Marcos', 'Enzo', 'Julián', 'Alexis', 'Gastón', 'Hernán'];
const LAST = ['Ferreyra', 'Sosa', 'Quiroga', 'Benítez', 'Ledesma', 'Acosta', 'Ojeda', 'Romero', 'Paredes', 'Villalba', 'Correa', 'Gaitán', 'Medina', 'Barrios', 'Peralta', 'Godoy', 'Molina', 'Castro', 'Arce', 'Toledo', 'Funes', 'Lucero', 'Bustos', 'Cabral', 'Maidana', 'Ponce', 'Soria', 'Vera', 'Rojas', 'Luna', 'Ibarra', 'Coria', 'Moyano', 'Ríos', 'Aguirre', 'Herrera'];
// planteles: 11 titulares con número y rating (se arman siempre igual para cada equipo)
export function squad(ti) {
  const T = TEAMS[ti], r = mulberry(ti * 977 + 31), used = new Set();
  const nums = [1, 4, 2, 6, 3, 7, 5, 8, 11, 9, 10];
  return nums.map((n, i) => {
    let last; do { last = LAST[Math.floor(r() * LAST.length)]; } while (used.has(last)); used.add(last);
    const role = i === 0 ? 'GK' : i < 5 ? 'DF' : i < 9 ? 'MF' : 'FW';
    const base = role === 'FW' ? T.att : role === 'MF' ? T.mid : T.def;
    return { num: n, name: last, first: FIRST[Math.floor(r() * FIRST.length)], role, rat: Math.round(base - 4 + r() * 8), spd: Math.round(T.spd - 6 + r() * 12) };
  });
}
export const teamOvr = T => Math.round((T.att + T.mid + T.def) / 3);
