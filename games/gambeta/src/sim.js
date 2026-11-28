// Gambeta Pro — simulación del partido (la corre solo la compu host)
import { clamp, lerp, angDiff, mulberry } from './util.js';
import { TEAMS, squad } from './teams.js';

export const HL = 52.5, HW = 34, GOAL_HW = 3.66, GOAL_H = 2.44, BALL_R = 0.11;
const G = 9.8, ROLL = 3.2, AIR = 0.012;
// 4-4-2 visto desde el equipo que ataca hacia +x (x: -1 arco propio … +1 arco rival)
const FORM = [[-0.97, 0], [-0.62, -0.62], [-0.68, -0.22], [-0.68, 0.22], [-0.62, 0.62], [-0.22, -0.66], [-0.28, -0.22], [-0.28, 0.22], [-0.22, 0.66], [0.06, -0.2], [0.06, 0.2]];
export const ANIM = { RUN: 0, KICK: 1, SLIDE: 2, DOWN: 3, DIVEL: 4, DIVER: 5, CELEB: 6, THROW: 7, HOLD: 8 };
const DIF = { facil: { tackle: 0.35, react: 0.55, shot: 0.6, speed: 0.92 }, normal: { tackle: 0.55, react: 0.35, shot: 0.8, speed: 0.97 }, dificil: { tackle: 0.75, react: 0.2, shot: 0.95, speed: 1.02 } };

export function createMatch({ teams, halfLen = 150, dif = 'normal', seed = Date.now() }) {
  const rnd = mulberry(seed | 0);
  const D = DIF[dif] || DIF.normal;
  const M = {
    teams, score: [0, 0], half: 1, clock: 0, halfLen, state: 'kickoff', stateT: 0, kickTeam: 0, dir: [1, -1],
    players: [], ball: { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, last: -1, lastTeam: 0, noCatch: -1, noCatchT: 0, inFlightTo: -1 },
    events: [], stats: { shots: [0, 0], poss: [0, 0], onTarget: [0, 0] }, taker: -1, restart: null, scorer: null, ctl: new Map(), aiT: 0,
  };
  for (let t = 0; t < 2; t++) {
    const sq = squad(teams[t]);
    sq.forEach((s, i) => M.players.push({
      id: t * 11 + i, team: t, idx: i, role: s.role, name: s.name, num: s.num, rat: s.rat, spdR: s.spd,
      ax: FORM[i][0], az: FORM[i][1], x: 0, z: 0, vx: 0, vz: 0, face: 0, anim: 0, animT: 0, cool: 0, stam: 1, ctl: null, tx: 0, tz: 0, slideDir: 0, run: 0,
      maxSpd: 6.6 + (s.spd - 60) / 30 * 2.2,
    }));
  }
  const P = M.players, B = M.ball;
  const ev = (k, d = {}) => M.events.push({ k, ...d });
  const goalX = t => M.dir[t] * HL; // arco que ataca el equipo t
  const ownGoalX = t => -M.dir[t] * HL;
  const teamOf = id => P[id].team;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // ---------- reubicar para un saque ----------
  function placeKickoff(team) {
    for (const p of P) {
      const d = M.dir[p.team];
      let nx = p.ax * 0.95, nz = p.az;
      nx = Math.min(nx, -0.05); // cada uno en su mitad
      if (p.role === 'FW') nx = p.team === team ? -0.01 : -0.16;
      p.x = nx * HL * d; p.z = nz * HW * (p.role === 'FW' && p.team === team ? (p.idx === 9 ? 0.03 : 0.25) : 1);
      if (p.role === 'FW' && p.team !== team) p.z = nz * HW * 0.5;
      p.vx = p.vz = 0; p.face = d > 0 ? 0 : Math.PI; p.anim = 0; p.cool = 0;
    }
    const k = P[team * 11 + 9]; k.x = -0.5 * M.dir[team]; k.z = 0;
    Object.assign(B, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, noCatch: -1 });
    M.state = 'kickoff'; M.stateT = 0; M.kickTeam = team; M.taker = k.id; giveTo(k.id);
  }
  function giveTo(id) { B.owner = id; B.last = id; B.lastTeam = P[id].team; B.inFlightTo = -1; }
  function release() { if (B.owner >= 0) { B.noCatch = B.owner; B.noCatchT = 0.28; } B.owner = -1; }

  // ---------- patear ----------
  function kickTo(p, tx, tz, speed, lift = 0) {
    const dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz) || 1;
    release();
    B.vx = dx / d * speed; B.vz = dz / d * speed; B.vy = lift;
    B.y = Math.max(B.y, BALL_R + 0.02);
    B.last = p.id; B.lastTeam = p.team;
    p.anim = ANIM.KICK; p.animT = 0.35; p.cool = 0.3;
    p.face = Math.atan2(dz, dx);
    ev('kick', { p: p.id, s: speed });
  }
  // pase: elige al compañero que mejor queda para el lado al que apunta
  function pass(p, ix, iz, through = false) {
    let dirA = (Math.abs(ix) + Math.abs(iz) > 0.2) ? Math.atan2(iz, ix) : p.face;
    let best = null, bs = -1e9;
    for (const q of P) {
      if (q.team !== p.team || q === p) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < 3 || d > 55) continue;
      const a = Math.abs(angDiff(dirA, Math.atan2(dz, dx)));
      if (a > 1.2) continue;
      let s = -a * 30 - Math.abs(d - 16) * 0.6;
      // ¿hay un rival en el camino?
      for (const o of P) if (o.team !== p.team) { const t = clamp(((o.x - p.x) * dx + (o.z - p.z) * dz) / (d * d), 0, 1); const ox = p.x + dx * t - o.x, oz = p.z + dz * t - o.z; if (Math.hypot(ox, oz) < 1.6 && t > 0.1) s -= 14; }
      if ((q.x - p.x) * M.dir[p.team] > 0) s += 4; // para adelante mejor
      if (q.role === 'GK') s -= 25;
      if (s > bs) { bs = s; best = q; }
    }
    if (!best) { // nadie: pelotazo para ese lado
      const L = through ? 26 : 16;
      kickTo(p, p.x + Math.cos(dirA) * L, p.z + Math.sin(dirA) * L, through ? 20 : 15, through ? 3 : 0);
      return null;
    }
    let tx = best.x + best.vx * 0.6, tz = best.z + best.vz * 0.6;
    if (through) { tx += M.dir[p.team] * 7; tz += (best.z > 0 ? -1 : 1) * 1.5; tx = clamp(tx, -HL + 2, HL - 2); }
    const d = Math.hypot(tx - B.x, tz - B.z);
    if (d > 30 || through && d > 22) { // pase alto
      const T = clamp(d / 22, 0.9, 2.2); const sp = d / T; kickTo(p, tx, tz, sp * 1.02, G * T / 2 * 0.95);
    } else { const sp = clamp(Math.sqrt(6 * 6 + 2 * ROLL * d), 9, 24); kickTo(p, tx, tz, sp, 0.4); }
    B.inFlightTo = best.id;
    return best;
  }
  function cross(p) {
    const gx = goalX(p.team), tx = gx - M.dir[p.team] * (8 + rnd() * 5), tz = (rnd() - 0.5) * 10;
    const d = Math.hypot(tx - B.x, tz - B.z), T = clamp(d / 21, 1, 2.1);
    kickTo(p, tx, tz, d / T, G * T / 2);
  }
  // tiro al arco: power 0..1, aim -1..1 (palo)
  function shoot(p, power, aim) {
    const gx = goalX(p.team), d = Math.hypot(gx - B.x, B.z);
    const skill = (p.rat - 50) / 50;
    let tz = clamp(aim, -1, 1) * (GOAL_HW - 0.35) + (rnd() - 0.5) * (1.2 - skill * 0.8) * (d / 14) * (0.6 + power);
    let ty = 0.25 + power * power * 2.9 + (rnd() - 0.3) * 0.6 * (d / 20);
    const sp = 15 + power * 17;
    const T = Math.hypot(gx - B.x, tz - B.z) / sp;
    release();
    B.vx = (gx - B.x) / T; B.vz = (tz - B.z) / T; B.vy = (ty - B.y) / T + 0.5 * G * T;
    B.last = p.id; B.lastTeam = p.team; B.inFlightTo = -1;
    p.anim = ANIM.KICK; p.animT = 0.4; p.cool = 0.4; p.face = Math.atan2(tz - B.z, gx - B.x);
    M.stats.shots[p.team]++;
    if (Math.abs(tz) < GOAL_HW && ty < GOAL_H) M.stats.onTarget[p.team]++;
    ev('shot', { p: p.id, s: sp });
  }
  function tackle(p) {
    if (p.cool > 0) return;
    p.cool = 0.7;
    if (B.owner < 0 || P[B.owner].team === p.team) return;
    const o = P[B.owner];
    if (dist(p, o) > 1.7) return;
    const chance = 0.45 + (p.rat - o.rat) / 80;
    if (rnd() < chance) { B.owner = -1; B.vx = (B.x - o.x) * 4 + (rnd() - 0.5) * 3; B.vz = (B.z - o.z) * 4 + (rnd() - 0.5) * 3; B.noCatch = o.id; B.noCatchT = 0.5; B.last = p.id; B.lastTeam = p.team; ev('tackle', { p: p.id }); }
  }
  function slide(p, ix, iz) {
    if (p.cool > 0 || p.anim === ANIM.SLIDE) return;
    const a = (Math.abs(ix) + Math.abs(iz) > 0.2) ? Math.atan2(iz, ix) : p.face;
    p.anim = ANIM.SLIDE; p.animT = 0.65; p.slideDir = a; p.face = a; p.vx = Math.cos(a) * 8; p.vz = Math.sin(a) * 8; p.cool = 1.4;
    ev('slide', { p: p.id });
  }

  // ---------- control humano ----------
  // ctl: id de control -> { team, pid, in: {x,z,a,b,c,r}, prev, charge }
  function setCtl(id, team) { if (team < 0) { const c = M.ctl.get(id); if (c && c.pid >= 0) P[c.pid].ctl = null; M.ctl.delete(id); return; } M.ctl.set(id, { team, pid: -1, in: { x: 0, z: 0, a: 0, b: 0, c: 0, r: 0 }, prev: { a: 0, b: 0, c: 0 }, charge: -1 }); }
  function bindCtl(c, pid) {
    if (c.pid === pid) return;
    if (c.pid >= 0 && P[c.pid].ctl === c) P[c.pid].ctl = null;
    if (pid >= 0 && P[pid].ctl && P[pid].ctl !== c) return; // ya lo maneja otro
    c.pid = pid; if (pid >= 0) P[pid].ctl = c;
  }
  function nearestFree(team, x, z, c, noGK = true) {
    let best = -1, bd = 1e9;
    for (const p of P) { if (p.team !== team || (noGK && p.role === 'GK') || (p.ctl && p.ctl !== c)) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p.id; } }
    return best;
  }
  function autoSwitch() {
    for (const c of M.ctl.values()) {
      const mine = B.owner >= 0 && P[B.owner].team === c.team;
      if (mine && P[B.owner].role !== 'GK') { if (!P[B.owner].ctl || P[B.owner].ctl === c) { if (c.pid !== B.owner) { const other = [...M.ctl.values()].find(o => o !== c && o.pid === B.owner); if (!other) bindCtl(c, B.owner); } } continue; }
      if (B.inFlightTo >= 0 && P[B.inFlightTo].team === c.team && !P[B.inFlightTo].ctl) { bindCtl(c, B.inFlightTo); continue; }
      if (c.pid < 0) bindCtl(c, nearestFree(c.team, B.x, B.z, c));
    }
  }
  function humanStep(c, dt) {
    const p = c.pid >= 0 ? P[c.pid] : null; if (!p) return;
    const I = c.in, pr = c.prev;
    const press = k => I[k] && !pr[k], rel = k => !I[k] && pr[k];
    const has = B.owner === p.id, teamHas = B.owner >= 0 && P[B.owner].team === p.team;
    const setPiece = M.state !== 'play';
    if (setPiece && M.taker !== p.id) { pr.a = I.a; pr.b = I.b; pr.c = I.c; return; }
    if (has || (setPiece && M.taker === p.id)) {
      if (press('a')) { if (M.state === 'corner') cross(p); else { pass(p, I.x, I.z, false); } resume(); }
      else if (press('c')) { pass(p, I.x, I.z, true); resume(); }
      if (press('b')) c.charge = 0;
      if (c.charge >= 0) { c.charge = Math.min(1, c.charge + dt / 0.85); if (rel('b') || !I.b) { if (B.owner === p.id || (setPiece && M.taker === p.id)) { if (M.state === 'corner' || M.state === 'throw') cross(p); else shoot(p, c.charge, I.z); resume(); } c.charge = -1; } }
    } else {
      c.charge = -1;
      if (!teamHas) {
        if (press('a')) { const n = nearestFree(p.team, B.x, B.z, c); if (n >= 0 && n !== p.id) { bindCtl(c, -1); bindCtl(c, n); ev('switch', { c: 1 }); } else if (n === p.id) { const n2 = nearestOther(p, c); if (n2 >= 0) { bindCtl(c, -1); bindCtl(c, n2); } } }
        if (press('b')) slide(p, I.x, I.z);
      } else if (press('a') && B.owner >= 0) { /* pedir la pelota: el que la tiene (CPU) te la pasa */ const o = P[B.owner]; if (!o.ctl) { M.wantPass = { from: o.id, to: p.id, t: 0.4 }; } }
    }
    pr.a = I.a; pr.b = I.b; pr.c = I.c;
  }
  function nearestOther(p, c) { let best = -1, bd = 1e9; for (const q of P) { if (q.team !== p.team || q === p || q.role === 'GK' || (q.ctl && q.ctl !== c)) continue; const d = Math.hypot(q.x - B.x, q.z - B.z); if (d < bd) { bd = d; best = q.id; } } return best; }
  function resume() { if (M.state !== 'play') { M.state = 'play'; M.taker = -1; } }

  // ---------- IA ----------
  function attacking(t) { return B.owner >= 0 ? P[B.owner].team === t : B.lastTeam === t; }
  function aiTargets() {
    const ballN = t => B.x / HL * M.dir[t];
    // los dos que van a la pelota de cada equipo
    const chasers = [[], []];
    for (let t = 0; t < 2; t++) {
      const list = P.filter(p => p.team === t && p.role !== 'GK').map(p => ({ p, d: Math.hypot(p.x - B.x, p.z - B.z) })).sort((a, b) => a.d - b.d);
      chasers[t] = list.slice(0, 2).map(o => o.p.id);
    }
    for (const p of P) {
      if (p.role === 'GK') continue;
      const t = p.team, d = M.dir[t], att = attacking(t), bn = ballN(t);
      let nx = p.ax * 0.62 + bn * 0.42 + (att ? 0.16 : -0.08), nz = p.az * (att ? 0.98 : 0.72) + B.z / HW * 0.28;
      if (att && p.role === 'FW') nx += 0.12 + Math.sin(M.clock * 0.7 + p.id) * 0.06;
      if (att && p.role === 'MF' && Math.abs(p.az) > 0.5) nx += 0.06;
      if (!att && p.role === 'DF') nx = Math.min(nx, bn - 0.08);
      nx = clamp(nx, -0.93, 0.88);
      p.tx = nx * HL * d; p.tz = clamp(nz, -0.95, 0.95) * HW;
      // los que persiguen la pelota
      if (B.owner !== p.id && chasers[t].includes(p.id)) {
        const first = chasers[t][0] === p.id;
        const tm = B.owner >= 0 ? P[B.owner].team : -1;
        if (tm !== t) {
          if (first || B.owner < 0) { const lead = B.owner < 0 ? 0.35 : 0.15; p.tx = B.x + B.vx * lead; p.tz = B.z + B.vz * lead; p.chase = true; }
          else { const gx = ownGoalX(t); p.tx = lerp(B.x, gx, 0.35); p.tz = B.z * 0.65; }
        }
      }
    }
  }
  function aiCarrier(p, dt) {
    const t = p.team, gx = goalX(t), dGoal = Math.hypot(gx - p.x, p.z);
    p.think = (p.think || 0) - dt; if (p.think > 0) return;
    p.think = 0.22 + rnd() * 0.15;
    let press = 99; for (const o of P) if (o.team !== t) { const d = dist(o, p); if (d < press) press = d; }
    if (M.wantPass && M.wantPass.from === p.id) { const q = P[M.wantPass.to]; M.wantPass = null; pass(p, q.x - p.x, q.z - p.z); return; }
    if (dGoal < 27 && Math.abs(p.z) < 20 && rnd() < (dGoal < 16 ? 0.75 : 0.3) * D.shot) { shoot(p, clamp(0.35 + dGoal / 45 + rnd() * 0.2, 0.3, 0.85), (rnd() < 0.5 ? -1 : 1) * (0.4 + rnd() * 0.5)); return; }
    if (Math.abs(p.z) > 22 && (gx - p.x) * M.dir[t] < 18 && rnd() < 0.5) { cross(p); return; }
    if (press < 2.4 && rnd() < 0.5) { pass(p, M.dir[t], (rnd() - 0.5) * 1.6, rnd() < 0.3); return; }
    if (rnd() < 0.07) { pass(p, M.dir[t], (rnd() - 0.5) * 2, rnd() < 0.35); return; }
  }
  function aiCarrierMove(p) {
    // gambeta hacia el arco esquivando al más cercano
    const t = p.team, gx = goalX(t);
    let dx = gx - p.x, dz = -p.z * 0.6; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    for (const o of P) if (o.team !== t) { const ox = p.x - o.x, oz = p.z - o.z, d = Math.hypot(ox, oz); if (d < 5 && d > 0.01) { const w = (5 - d) / 5 * 1.4; dx += ox / d * w * 0.6; dz += oz / d * w; } }
    return [dx, dz];
  }
  function gkStep(p, dt) {
    const t = p.team, gx = ownGoalX(t), d = M.dir[t];
    if (B.owner === p.id) { // tiene la pelota: la saca
      p.holdT = (p.holdT || 0) + dt; p.anim = ANIM.HOLD;
      p.tx = gx + d * 4; p.tz = 0;
      if (p.holdT > (p.ctl ? 99 : 1.4)) { p.holdT = 0; p.anim = 0; const q = P.filter(q => q.team === t && q.role !== 'GK').sort(() => rnd() - 0.5)[0]; if (rnd() < 0.5) pass(p, q.x - p.x, q.z - p.z); else kickTo(p, d * 8, (rnd() - 0.5) * 30, 25, 9); }
      return;
    }
    p.holdT = 0;
    // ¿viene un tiro?
    const toward = B.vx * -d > 4 && B.owner < 0;
    if (toward) {
      const T = (gx - B.x) / (B.vx || 1e-6);
      if (T > 0 && T < 1.6) {
        const iz = B.z + B.vz * T, iy = B.y + B.vy * T - 0.5 * G * T * T;
        p.tx = gx + d * 0.6; p.tz = clamp(iz, -GOAL_HW, GOAL_HW);
        if (T < 0.45 && Math.abs(iz) < GOAL_HW + 0.6 && iy < GOAL_H + 0.3 && !p.tried) {
          p.tried = true;
          const reach = Math.abs(iz - p.z), spd = Math.hypot(B.vx, B.vz);
          const save = clamp(0.95 - reach * 0.22 - (spd - 18) * 0.025 + (p.rat - 75) / 60, 0.08, 0.95);
          if (reach > 0.8) { p.anim = iz - p.z > 0 === (d > 0) ? ANIM.DIVER : ANIM.DIVEL; p.animT = 1.1; p.diveZ = iz; }
          if (rnd() < save) {
            if (spd < 24 && iy < 1.9 && reach < 1.6) { giveTo(p.id); B.vx = B.vz = B.vy = 0; ev('save', { p: p.id, catch: 1 }); }
            else { B.vx = d * (5 + rnd() * 6); B.vz = (iz > 0 ? 1 : -1) * (4 + rnd() * 6); B.vy = 3 + rnd() * 3; B.last = p.id; B.lastTeam = t; ev('save', { p: p.id }); }
          }
        }
        return;
      }
    }
    p.tried = false;
    // pelota suelta cerca: salir a buscarla
    const db = Math.hypot(B.x - gx, B.z);
    if (B.owner < 0 && db < 14 && Math.abs(B.z) < 18) {
      let close = true; for (const o of P) if (o.team !== t && dist(o, B) < dist(p, B) - 1) close = false;
      if (close) { p.tx = B.x; p.tz = B.z; return; }
    }
    // pararse entre la pelota y el arco
    const k = clamp(db / 40, 0, 1), off = lerp(1, 4.5, 1 - k) * (db < 25 ? 1 : 0.5);
    const ax = B.x - gx, az = B.z, L = Math.hypot(ax, az) || 1;
    p.tx = gx + ax / L * off; p.tz = clamp(az / L * off, -GOAL_HW + 0.3, GOAL_HW - 0.3);
  }

  // ---------- un paso ----------
  function step(dt) {
    M.events.length = 0;
    M.stateT += dt;
    if (M.state === 'goal') { if (M.stateT > 3.2) placeKickoff(M.kickTeam); }
    if (M.state === 'half') { if (M.stateT > 4) { M.half = 2; M.dir = [-1, 1]; placeKickoff(1 - M.firstKick); ev('whistle'); } }
    if (M.state === 'end') { for (const p of P) { p.vx *= 0.9; p.vz *= 0.9; } return; }
    if (M.state === 'play' || M.state === 'kickoff' || M.state === 'throw' || M.state === 'corner' || M.state === 'goalkick') {
      if (M.state === 'play') M.clock += dt;
      if (M.clock >= M.halfLen * M.half && M.state === 'play' && (B.owner >= 0 || Math.abs(B.x) < HL - 20)) {
        if (M.half === 1) { M.state = 'half'; M.stateT = 0; ev('whistle', { n: 2 }); ev('half'); }
        else { M.state = 'end'; M.stateT = 0; ev('whistle', { n: 3 }); ev('end'); return; }
      }
    }
    if (M.state === 'half') { for (const p of P) { p.vx *= 0.9; p.vz *= 0.9; } return; }
    // saques: si nadie hace nada, la CPU saca sola
    if (M.state !== 'play' && M.state !== 'goal' && M.taker >= 0) {
      const tk = P[M.taker], human = !!tk.ctl;
      const tmax = human ? 7 : M.state === 'kickoff' ? 1.2 : 1.6;
      if (B.owner !== tk.id) giveTo(tk.id);
      if (M.stateT > tmax) { if (M.state === 'corner') cross(tk); else pass(tk, M.dir[tk.team] * (M.state === 'kickoff' ? -1 : 1), (rnd() - 0.5) * 2, false); resume(); }
    }
    autoSwitch();
    for (const c of M.ctl.values()) humanStep(c, dt);
    M.aiT -= dt; if (M.aiT <= 0) { M.aiT = 0.1; aiTargets(); }
    if (M.wantPass) { M.wantPass.t -= dt; if (M.wantPass.t <= 0) M.wantPass = null; }
    // jugadores
    for (const p of P) {
      p.cool = Math.max(0, p.cool - dt);
      if (p.animT > 0) { p.animT -= dt; if (p.animT <= 0) { if (p.anim === ANIM.SLIDE) { p.anim = ANIM.DOWN; p.animT = 0.55; } else if (p.anim !== ANIM.HOLD) p.anim = 0; } }
      let wx = 0, wz = 0, sprint = false;
      const busy = p.anim === ANIM.SLIDE || p.anim === ANIM.DOWN || p.anim === ANIM.DIVEL || p.anim === ANIM.DIVER;
      const frozen = M.state !== 'play' && M.state !== 'goal' && M.taker === p.id;
      if (p.anim === ANIM.SLIDE) { p.vx *= Math.pow(0.4, dt); p.vz *= Math.pow(0.4, dt); }
      else if (busy) { p.vx *= Math.pow(0.02, dt); p.vz *= Math.pow(0.02, dt); }
      else if (frozen) { const c = p.ctl; if (c) { const I = c.in; if (Math.abs(I.x) + Math.abs(I.z) > 0.2) p.face = Math.atan2(I.z, I.x); } p.vx = p.vz = 0; }
      else if (p.ctl && p.ctl.pid === p.id && M.state !== 'goal') {
        const I = p.ctl.in; wx = I.x; wz = I.z; const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; }
        sprint = !!I.r;
        // presionar (botón X sin pelota): va solo al que tiene la pelota
        if (I.c && B.owner >= 0 && P[B.owner].team !== p.team) { const o = P[B.owner]; const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1; wx = dx / d; wz = dz / d; sprint = true; if (d < 1.5) tackle(p); }
      } else {
        if (p.role === 'GK') gkStep(p, dt);
        else if (B.owner === p.id) { aiCarrier(p, dt); if (B.owner === p.id) { [wx, wz] = aiCarrierMove(p); sprint = rnd() < 0.5; } }
        if (!(B.owner === p.id && p.role !== 'GK')) {
          if (M.state === 'goal') { if (p.team === B.lastTeam && M.scorer === p.id) { p.tx = p.x + Math.cos(p.face) * 4; p.tz = p.z + Math.sin(p.face) * 4; } }
          const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
          if (d > 0.4) { const s = Math.min(1, d / 3); wx = dx / d * s; wz = dz / d * s; sprint = d > 8 || p.chase; }
          // la CPU que presiona trata de sacarla
          if (p.chase && B.owner >= 0 && P[B.owner].team !== p.team && dist(p, P[B.owner]) < 1.5 && p.cool <= 0 && rnd() < D.tackle * dt * 6) { if (rnd() < 0.15) slide(p, P[B.owner].x - p.x, P[B.owner].z - p.z); else tackle(p); }
        }
        p.chase = false;
      }
      if (!busy && !frozen) {
        const has = B.owner === p.id;
        let top = p.maxSpd * (sprint && p.stam > 0.1 ? 1 : 0.74) * (has ? 0.9 : 1) * (p.ctl ? 1 : D.speed) * (0.8 + 0.2 * p.stam);
        if (M.state !== 'play' && M.state !== 'goal' && M.state !== 'kickoff') top *= 0.8;
        const acc = has ? 16 : 22;
        const tvx = wx * top, tvz = wz * top;
        const ax = clamp(tvx - p.vx, -acc * dt, acc * dt), az = clamp(tvz - p.vz, -acc * dt, acc * dt);
        p.vx += ax; p.vz += az;
        const sp = Math.hypot(p.vx, p.vz);
        if (sp > 0.4) p.face = p.face + angDiff(p.face, Math.atan2(p.vz, p.vx)) * Math.min(1, dt * (has ? 8 : 12));
        p.stam = clamp(p.stam + (sprint && sp > 5 ? -0.035 : 0.02) * dt, 0, 1);
      }
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, -HL - 4, HL + 4); p.z = clamp(p.z, -HW - 4, HW + 4);
      p.run += Math.hypot(p.vx, p.vz) * dt;
    }
    // que no se encimen
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 < 0.49 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (0.7 - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    ballStep(dt);
    M.stats.poss[B.lastTeam] += dt;
  }
  function ballStep(dt) {
    if (B.noCatchT > 0) { B.noCatchT -= dt; if (B.noCatchT <= 0) B.noCatch = -1; }
    if (B.owner >= 0) {
      const p = P[B.owner];
      const sp = Math.hypot(p.vx, p.vz), lead = 0.55 + sp * 0.06;
      const tx = p.x + Math.cos(p.face) * lead, tz = p.z + Math.sin(p.face) * lead;
      if (p.anim === ANIM.HOLD || p.role === 'GK' && M.state === 'play' && Math.abs(p.x) > HL - 17) { B.x = p.x + Math.cos(p.face) * 0.35; B.z = p.z + Math.sin(p.face) * 0.35; B.y = 1.1; }
      else { B.x += (tx - B.x) * Math.min(1, dt * 14); B.z += (tz - B.z) * Math.min(1, dt * 14); B.y = BALL_R; }
      B.vx = p.vx; B.vz = p.vz; B.vy = 0;
      B.spin = sp;
      checkOut();
      return;
    }
    // vuelo / rodando
    B.vy -= G * dt;
    B.vx *= 1 - AIR * dt * 10; B.vz *= 1 - AIR * dt * 10;
    const ox = B.x;
    B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    if (B.y <= BALL_R) {
      B.y = BALL_R;
      if (B.vy < -1.5) { B.vy = -B.vy * 0.5; B.vx *= 0.88; B.vz *= 0.88; ev('bounce', { s: Math.abs(B.vy) }); } else B.vy = 0;
      if (B.vy === 0) { const sp = Math.hypot(B.vx, B.vz); if (sp > 0) { const ns = Math.max(0, sp - ROLL * dt); B.vx *= ns / sp; B.vz *= ns / sp; } }
    }
    if (M.state === 'goal') { const gx = Math.sign(B.x) * (HL + 1.6); if (Math.abs(B.x) > HL + 1.6) { B.x = gx; B.vx *= -0.2; } }
    // palos y travesaño
    for (const gx of [-HL, HL]) {
      if ((ox - gx) * (B.x - gx) <= 0 || Math.abs(B.x - gx) < 0.2) {
        for (const pz of [-GOAL_HW, GOAL_HW]) if (Math.abs(B.z - pz) < 0.2 && B.y < GOAL_H) { B.vx *= -0.6; B.vz += (B.z - pz) * 8; ev('post'); }
        if (Math.abs(B.z) < GOAL_HW && Math.abs(B.y - GOAL_H) < 0.18) { B.vy = Math.abs(B.vy) * 0.5 * Math.sign(B.y - GOAL_H || 1); B.vx *= -0.5; ev('post'); }
      }
    }
    // goles
    if (M.state === 'play' || M.state === 'kickoff') for (let t = 0; t < 2; t++) {
      const gx = goalX(t);
      if (Math.sign(B.x - gx) === Math.sign(gx) && Math.abs(B.x) > HL && Math.abs(B.z) < GOAL_HW && B.y < GOAL_H) {
        M.score[t]++; M.state = 'goal'; M.stateT = 0; M.kickTeam = 1 - t;
        const sc = B.last >= 0 && P[B.last].team === t ? B.last : -1; M.scorer = sc;
        ev('goal', { t, p: sc, own: sc < 0 ? 1 : 0 });
        B.vx *= 0.15; B.vz *= 0.15; B.x = gx + Math.sign(gx) * 0.8;
        if (sc >= 0) { P[sc].anim = ANIM.CELEB; P[sc].animT = 3; }
        return;
      }
    }
    // agarrar la pelota
    if (M.state === 'play' || M.state === 'kickoff') {
      let best = null, bd = 0.95;
      for (const p of P) {
        if (p.id === B.noCatch || p.anim === ANIM.DOWN || (p.anim === ANIM.KICK && p.cool > 0.15)) continue;
        const d = Math.hypot(p.x - B.x, p.z - B.z);
        const reachY = p.role === 'GK' && Math.abs(p.x - ownGoalX(p.team)) < 17 && Math.abs(p.z) < 20.2 ? 2.4 : 0.8;
        if (p.anim === ANIM.SLIDE && d < 1.3 && B.y < 0.6) { // barrida: la desvía
          if (B.owner < 0) { B.vx = Math.cos(p.slideDir) * 9 + (Math.random() - 0.5) * 4; B.vz = Math.sin(p.slideDir) * 9 + (Math.random() - 0.5) * 4; B.last = p.id; B.lastTeam = p.team; B.noCatch = p.id; B.noCatchT = 0.4; ev('tackle', { p: p.id }); }
          continue;
        }
        if (d < bd && B.y < reachY && Math.hypot(B.vx - p.vx, B.vz - p.vz) < (p.role === 'GK' ? 30 : 17)) { bd = d; best = p; }
      }
      if (best) { giveTo(best.id); if (M.state === 'kickoff') resume(); }
    }
    checkOut();
  }
  function checkOut() {
    if (M.state !== 'play') return;
    const lt = B.owner >= 0 ? P[B.owner].team : B.lastTeam;
    if (Math.abs(B.z) > HW + BALL_R) { // lateral
      const t = 1 - lt; setRestart('throw', t, clamp(B.x, -HL + 1, HL - 1), Math.sign(B.z) * HW);
      ev('out', { kind: 'throw' });
    } else if (Math.abs(B.x) > HL + BALL_R) {
      const side = Math.sign(B.x), defTeam = M.dir[0] * side > 0 ? 1 : 0; // equipo que defiende ese arco
      if (lt === defTeam) { setRestart('corner', 1 - defTeam, side * (HL - 0.3), Math.sign(B.z || 1) * (HW - 0.3)); ev('out', { kind: 'corner' }); }
      else { setRestart('goalkick', defTeam, side * (HL - 5.5), (B.z > 0 ? 1 : -1) * 4); ev('out', { kind: 'goalkick' }); }
    }
  }
  function setRestart(kind, team, x, z) {
    release(); B.vx = B.vy = B.vz = 0; B.x = x; B.z = z; B.y = BALL_R;
    M.state = kind; M.stateT = 0;
    let tk;
    if (kind === 'goalkick') tk = P[team * 11];
    else { let bd = 1e9; for (const p of P) if (p.team === team && p.role !== 'GK') { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; tk = p; } } }
    tk.x = x - Math.sign(x) * (kind === 'corner' ? 0.4 : 0) ; tk.z = z + (kind === 'throw' ? Math.sign(z) * 0.4 : 0); tk.vx = tk.vz = 0;
    tk.face = kind === 'throw' ? Math.atan2(-Math.sign(z), 0) : Math.atan2(-z, -x * 0.2);
    M.taker = tk.id; giveTo(tk.id);
    // si hay un control en ese equipo, maneja al que saca
    for (const c of M.ctl.values()) if (c.team === team) { bindCtl(c, -1); bindCtl(c, tk.id); break; }
    // los demás se acomodan un poco
    if (kind === 'corner') for (const p of P) if (p.role !== 'GK' && p !== tk && rnd() < 0.7) { const gx = Math.sign(x) * HL; p.x = gx - Math.sign(x) * (6 + rnd() * 10); p.z = (rnd() - 0.5) * 22; }
  }
  // empezar
  M.firstKick = rnd() < 0.5 ? 0 : 1;
  placeKickoff(M.firstKick);
  return { M, step, setCtl, bindCtl };
}
