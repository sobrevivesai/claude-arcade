// Último en Pie — bots: saltan del avión, buscan botín, van a la zona y pelean (los simula el host)
import { WEAPONS, MELEE, GEAR, info } from './items.js';
import { mulberry, clamp, lerp, lerpAng, angDiff } from './util.js';

export const BOT_NAMES = ['Chiqui', 'Toto', 'Lalo', 'Pocho', 'Kevin', 'Brian', 'Yesi', 'Coco', 'Rulo', 'Tano', 'Pupi', 'Nacho', 'Fede', 'Mili', 'Juancho', 'Lucho', 'Beto', 'Cata', 'Moni', 'Dani', 'Rama', 'Chino', 'Pato', 'Tincho', 'Vicky', 'Santi', 'Facu', 'Ceci', 'Gonza', 'Lu', 'Maxi', 'Ro', 'Tati', 'Pipo', 'Nico', 'Agus', 'Flor', 'Seba', 'Cami', 'Juli', 'Ari', 'Leo', 'Mati', 'Sol', 'Benja', 'Pauli', 'Gaby', 'Toni', 'Lara', 'Uli'];
const ACC = { facil: 0.22, normal: 0.38, dificil: 0.56 };
const REACT = { facil: 0.9, normal: 0.55, dificil: 0.32 };
const MODES = ['plane', 'fall', 'chute', 'ground', 'dead'];

export function createBots(D) {
  const { G, THREE, scene, makeCharacter, animateCharacter, setGear, setHeld, send, sfxShot, spawnBullet, dealDamage, onDeath, makeCrate, strip, hostTake, nearby, matchTime, planePos } = D;
  const list = [];
  const V = G.botViews;
  let snapT = 0, dif = 'normal', rng = Math.random;

  function viewOf(id, name, slot) {
    let v = V.get(id);
    if (!v) { v = { id, name: name || 'Bot', slot: slot ?? 3, pos: new THREE.Vector3(), yaw: 0, pitch: 0, alive: true, crouch: false, mode: 'plane', held: null, gear: [0, 0, 0], ch: null, buf: [], sp: 0 }; V.set(id, v); }
    return v;
  }
  function clear() { for (const v of V.values()) if (v.ch) scene.remove(v.ch); V.clear(); list.length = 0; }
  function spawnAll(n, d, seed) {
    clear(); dif = d || 'normal'; rng = mulberry(seed * 3 + 11);
    const W = G.world, P = G.plane;
    for (let i = 0; i < n; i++) {
      const id = 'b' + i, name = BOT_NAMES[(seed + i * 7) % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ' ' + Math.floor(i / BOT_NAMES.length + 1) : '');
      // dónde quiere caer: un lugar con botín cerca del recorrido del avión
      // salta sobre la isla (no sobre el agua)
      let t0 = 0, t1 = 1; for (let k = 0; k <= 50; k++) { const t = k / 50; if (Math.hypot(lerp(P.ax, P.bx, t), lerp(P.az, P.bz, t)) < W.HALF * 0.8) { t0 = t; break; } }
      for (let k = 50; k >= 0; k--) { const t = k / 50; if (Math.hypot(lerp(P.ax, P.bx, t), lerp(P.az, P.bz, t)) < W.HALF * 0.8) { t1 = t; break; } }
      const jt = t0 + rng() * (t1 - t0), jx = lerp(P.ax, P.bx, jt), jz = lerp(P.az, P.bz, jt);
      let goal = null;
      for (let k = 0; k < 12; k++) { const lp = W.lootPoints[Math.floor(rng() * W.lootPoints.length)]; if (!goal || Math.hypot(lp.x - jx, lp.z - jz) < Math.hypot(goal.x - jx, goal.z - jz)) goal = lp; }
      if (Math.hypot(goal.x - jx, goal.z - jz) > 300) goal = { x: jx * 0.7, z: jz * 0.7 };
      const b = {
        id, name, slot: 2 + i, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: P.yaw, pitch: 0, hp: 100, alive: true, mode: 'plane', jumpAt: jt * P.len / 42,
        land: { x: goal.x + (rng() - 0.5) * 8, z: goal.z + (rng() - 0.5) * 8 }, w: null, melee: 'punos', helm: 0, vest: 0, bag: 0, helmDur: 0, vestDur: 0, heals: 0, ammoRes: 0,
        goal: null, target: null, think: rng() * 0.3, fireT: 0, reloadT: 0, react: 0, stuckT: 0, lastP: new THREE.Vector3(), visited: new Set(), crouch: false, strafe: 1, strafeT: 0,
        lootUntil: 60 + rng() * 80, healT: 0, onGround: false, sw: 0, landedAt: 0, skill: ACC[dif] * (0.75 + rng() * 0.5), zoneT: 0,
      };
      list.push(b); viewOf(id, name, b.slot);
    }
  }
  // ---------- simulación (solo host) ----------
  const _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function enemies(b) {
    const out = [];
    if (G.me.mode === 'ground' && G.phase === 'match') out.push({ id: G.myId, pos: G.me.pos, crouch: G.me.crouch });
    for (const [id, p] of G.players) if (p.alive && p.inMatch && p.buf.length && p.buf[p.buf.length - 1].s.m === 'ground') out.push({ id, pos: p.pos, crouch: p.crouch });
    for (const o of list) if (o !== b && o.alive && o.mode === 'ground') out.push({ id: o.id, pos: o.pos, crouch: o.crouch, bot: o });
    return out;
  }
  function inSmoke(a, c) {
    for (const s of G.smokes || []) { if (s.t < 1) continue; const dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz) || 1, t = clamp(((s.p.x - a.x) * dx + (s.p.z - a.z) * dz) / (L * L), 0, 1); if (Math.hypot(a.x + dx * t - s.p.x, a.z + dz * t - s.p.z) < 5) return true; }
    return false;
  }
  function step(dt) {
    if (G.phase !== 'match' && G.phase !== 'end') return;
    const mt = matchTime(), W = G.world;
    const zone = G.zone.at(mt);
    for (const b of list) {
      if (!b.alive) continue;
      if (b.mode === 'plane') { planePos(mt, b.pos); if (mt >= b.jumpAt) { b.mode = 'fall'; b.pos.y -= 6; } continue; }
      if (b.mode === 'fall' || b.mode === 'chute') {
        const gy = W.groundAt(b.pos.x, b.pos.z, b.pos.y), chute = b.mode === 'chute';
        const dx = b.land.x - b.pos.x, dz = b.land.z - b.pos.z, d = Math.hypot(dx, dz) || 1, hs = chute ? 8 : 24;
        b.vel.x = lerp(b.vel.x, dx / d * Math.min(hs, d), dt); b.vel.z = lerp(b.vel.z, dz / d * Math.min(hs, d), dt);
        b.vel.y = lerp(b.vel.y, chute ? -5.5 : -48, dt * 1.5);
        b.pos.addScaledVector(b.vel, dt); b.yaw = Math.atan2(-dx, -dz);
        if (!chute && b.pos.y - gy < 110) b.mode = 'chute';
        if (b.pos.y <= gy) { b.pos.y = gy; b.mode = 'ground'; b.vel.set(0, 0, 0); b.landedAt = mt; }
        continue;
      }
      // ---- en el piso ----
      b.fireT -= dt; b.react -= dt; b.sw = Math.max(0, b.sw - dt * 4);
      if (b.reloadT > 0) { b.reloadT -= dt; if (b.reloadT <= 0 && b.w) b.w.ammo = b.w.mag; }
      if (b.healT > 0) { b.healT -= dt; if (b.healT <= 0) { b.hp = Math.min(100, b.hp + 40); b.heals--; } }
      // zona
      if (Math.hypot(b.pos.x - zone.x, b.pos.z - zone.z) > zone.r) bDamage(b, zone.dps * dt, 'zone', 'zone', null, null);
      if (!b.alive) continue;
      b.think -= dt;
      if (b.think <= 0) { b.think = 0.25 + rng() * 0.1; think(b, mt, zone); }
      // moverse
      let want = _d.set(0, 0, 0), speed = 4.4;
      const T = b.target && targetPos(b.target);
      if (T && b.w) {
        // pelea: mira al blanco, se mueve de costado y dispara
        const dx = T.x - b.pos.x, dz = T.z - b.pos.z;
        b.yaw = lerpAng(b.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 7));
        b.pitch = Math.atan2(T.y + 1.1 - (b.pos.y + 1.5), Math.hypot(dx, dz));
        b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 0.6 + rng() * 1.4; b.strafe = rng() < 0.5 ? -1 : 1; b.crouch = rng() < 0.25; }
        want.set(Math.cos(b.yaw) * b.strafe, 0, -Math.sin(b.yaw) * b.strafe); speed = b.crouch ? 1.6 : 3.2;
        const dist = Math.hypot(dx, dz);
        if (dist > WEAPONS[b.w.k].range * 1.2) { want.add(_a.set(dx / dist, 0, dz / dist)); speed = 4.4; b.crouch = false; }
        if (b.react <= 0 && b.fireT <= 0) shoot(b, T, dist);
      } else if (T && !b.w) {
        const dx = T.x - b.pos.x, dz = T.z - b.pos.z, dist = Math.hypot(dx, dz);
        b.yaw = lerpAng(b.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8)); b.crouch = false;
        if (dist > 12) b.target = null; else if (dist > 1.5) { want.set(dx / dist, 0, dz / dist); speed = 6; }
        if (dist < 1.9 && b.fireT <= 0) { const M = MELEE[b.melee] || MELEE.punos; b.fireT = 1.6 / M.rate; b.sw = 1; dealDamage(b.target, M.dmg, 'body', b.melee, b.id, b.pos); }
      } else if (b.goal) {
        b.crouch = false;
        const dx = b.goal.x - b.pos.x, dz = b.goal.z - b.pos.z, dist = Math.hypot(dx, dz);
        const lg = b.goal.loot ? b.goal : b.goal.then && b.goal.then.loot ? b.goal.then : null;
        if (dist < 1.2 || (lg && mt - lg.t > 9 && Math.hypot(lg.x - b.pos.x, lg.z - b.pos.z) < 7)) { if (lg && dist >= 1.2) { b.goal = lg; } if (!arrive(b)) b.goal = null; }
        else { want.set(dx / dist, 0, dz / dist); b.yaw = lerpAng(b.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 6)); if (b.goal.run) speed = 6.1; }
      }
      if (b.healT > 0) speed = Math.min(speed, 1.5);
      b.vel.x = lerp(b.vel.x, want.x * speed, Math.min(1, dt * 8)); b.vel.z = lerp(b.vel.z, want.z * speed, Math.min(1, dt * 8));
      b.vel.y -= 15 * dt;
      const r = W.collide(b.pos, b.vel, 0.33, b.crouch ? 1.2 : 1.8, dt);
      if (r.onGround) b.vel.y = 0; b.onGround = r.onGround;
      if (W.height(b.pos.x, b.pos.z) < -1.2) b.pos.y = Math.max(b.pos.y, -1.2);
      // ¿se trabó?
      b.stuckT += dt;
      if (b.stuckT > 1.4) {
        if (want.lengthSq() > 0.1 && b.pos.distanceTo(b.lastP) < 0.6) {
          if (b.onGround) b.vel.y = 5.4;
          const a = b.yaw + (rng() < 0.5 ? 1 : -1) * (1 + rng());
          b.goal = { x: b.pos.x - Math.sin(a) * 8, z: b.pos.z - Math.cos(a) * 8, detour: true, then: b.goal && !b.goal.detour ? b.goal : null };
        }
        b.stuckT = 0; b.lastP.copy(b.pos);
      }
    }
    // estado a los demás
    snapT -= dt; if (snapT <= 0) { snapT = 0.1; snapshot(); }
    for (const b of list) syncView(b);
  }
  function targetPos(id) {
    if (id === G.myId) return G.me.mode === 'ground' ? G.me.pos : null;
    const p = G.players.get(id); if (p) return p.alive ? p.pos : null;
    const o = list.find(q => q.id === id); return o && o.alive && o.mode === 'ground' ? o.pos : null;
  }
  function think(b, mt, zone) {
    const W = G.world;
    // ¿a quién veo?
    const eye = _a.set(b.pos.x, b.pos.y + 1.5, b.pos.z);
    const range = b.w ? Math.min(260, WEAPONS[b.w.k].range * 1.5) : (mt - b.landedAt > 50 && rng() < 0.3 ? 5 : 0); // sin arma casi no busca pelea
    let best = null, bd = 1e9;
    for (const e of enemies(b)) {
      const d = b.pos.distanceTo(e.pos); if (d > range || d >= bd) continue;
      // de espaldas ven menos
      const ang = Math.abs(angDiff(b.yaw, Math.atan2(-(e.pos.x - b.pos.x), -(e.pos.z - b.pos.z))));
      if (ang > 1.9 && d > 18 && b.target !== e.id) continue;
      const tp = _b.set(e.pos.x, e.pos.y + (e.crouch ? 0.9 : 1.3), e.pos.z);
      if (!W.visible(eye, tp) || inSmoke(eye, tp)) continue;
      best = e; bd = d;
    }
    if (best) { if (b.target !== best.id) b.react = REACT[dif] * (0.7 + rng() * 0.6) + bd / 300; b.target = best.id; }
    else if (b.target && (!targetPos(b.target) || rng() < 0.15)) b.target = null;
    if (b.target) return;
    // curarse
    if (b.hp < 65 && b.heals > 0 && b.healT <= 0) { b.healT = 5; return; }
    // la zona manda
    const nz = zone.next || zone, dz = Math.hypot(b.pos.x - nz.x, b.pos.z - nz.z), outNow = Math.hypot(b.pos.x - zone.x, b.pos.z - zone.z) > zone.r * 0.95;
    const hurry = outNow || (zone.state !== 'pre' && dz > nz.r * 0.8 && (mt - b.landedAt > b.lootUntil || zone.left < dz / 5 + 25));
    if (hurry && (!b.goal || !b.goal.zone)) {
      const a = Math.atan2(b.pos.z - nz.z, b.pos.x - nz.x) + (rng() - 0.5) * 0.8, r = nz.r * (0.3 + rng() * 0.4);
      let gx = nz.x + Math.cos(a) * r, gz = nz.z + Math.sin(a) * r;
      if (W.height(gx, gz) < 0.5) { gx = nz.x; gz = nz.z; }
      b.goal = { x: gx, z: gz, zone: true, run: true }; return;
    }
    if (b.goal) return;
    // buscar botín cerca
    let lp = null, ld = 70;
    for (const p of W.lootPoints) { if (b.visited.has(p)) continue; const d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z); if (d < ld && Math.abs(p.y - b.pos.y) < 5) { if (!nearby(p, 2.5).some(g => !g.c)) { b.visited.add(p); continue; } ld = d; lp = p; } }
    if (lp && mt - b.landedAt < b.lootUntil + 30) { b.visited.add(lp); b.goal = { x: lp.x, y: lp.y, z: lp.z, loot: true, t: mt }; return; }
    // pasear dentro de la zona
    const a = rng() * Math.PI * 2, r = (zone.next || zone).r * 0.6 * rng();
    b.goal = { x: (zone.next || zone).x + Math.cos(a) * r, z: (zone.next || zone).z + Math.sin(a) * r };
  }
  function arrive(b) {
    G.stats = G.stats || { arr: 0, took: {} }; G.stats.arr++;
    if (b.goal && b.goal.then) { b.goal = b.goal.then; return true; }
    // agarrar lo que sirve
    const at = b.goal && b.goal.loot ? { x: b.goal.x, y: b.goal.y, z: b.goal.z } : b.pos;
    for (const g of nearby(at, 3)) {
      const it = info(g.k); if (!it) continue;
      let take = false;
      if (it.cat === 'weapon' && WEAPONS[g.k].slot === 'primary' && (!b.w || WEAPONS[g.k].dmg * WEAPONS[g.k].rpm > WEAPONS[b.w.k].dmg * WEAPONS[b.w.k].rpm * 1.15 || WEAPONS[b.w.k].slot === 'pistol')) take = 'w';
      else if (it.cat === 'weapon' && !b.w) take = 'w';
      else if (it.cat === 'helmet' && GEAR[g.k].lvl > b.helm) take = 'h';
      else if (it.cat === 'vest' && GEAR[g.k].lvl > b.vest) take = 'v';
      else if (it.cat === 'bag' && GEAR[g.k].lvl > b.bag) take = 'b';
      else if (it.cat === 'heal' || it.cat === 'boost') take = 'heal';
      else if (it.cat === 'melee' && b.melee === 'punos') take = 'm';
      if (!take) continue;
      const got = hostTake(g.id, g.n, b.id); if (!got) continue;
      G.stats.took[take] = (G.stats.took[take] || 0) + 1;
      if (take === 'w') { if (b.w) dropFor(b, { k: b.w.k, n: 1, ammo: b.w.ammo }); const W = WEAPONS[g.k]; b.w = { k: g.k, ammo: W.mag, mag: W.mag }; }
      if (take === 'h') { b.helm = GEAR[g.k].lvl; b.helmDur = GEAR[g.k].dur; }
      if (take === 'v') { b.vest = GEAR[g.k].lvl; b.vestDur = GEAR[g.k].dur; }
      if (take === 'b') b.bag = GEAR[g.k].lvl;
      if (take === 'heal') b.heals += Math.min(3, got);
      if (take === 'm') b.melee = g.k;
    }
  }
  function dropFor(b, it) {
    D.addGround({ id: b.id + ':' + Math.floor(Math.random() * 1e9), ...it, p: { x: b.pos.x + 0.5, y: b.pos.y + 0.3, z: b.pos.z } }, true);
  }
  function shoot(b, T, dist) {
    const W = WEAPONS[b.w.k];
    if (b.w.ammo <= 0) { if (b.reloadT <= 0) b.reloadT = W.reload * (W.perShell ? 3 : 1); return; }
    b.w.ammo--; b.fireT = 60 / W.rpm * (W.auto ? 1.25 : 1.6) + (W.auto ? 0 : rng() * 0.3);
    const o = new THREE.Vector3(b.pos.x - Math.sin(b.yaw) * 0.6, b.pos.y + (b.crouch ? 1.05 : 1.5), b.pos.z - Math.cos(b.yaw) * 0.6);
    // ¿le pega? depende de la distancia, si el otro se mueve y de la dificultad
    const tm = targetMoving(b.target);
    let p = b.skill * clamp(1.15 - dist / (W.range * 2.2), 0.08, 1) * (tm ? 0.7 : 1) * (b.crouch ? 1.1 : 1) * (W.pellets ? 1.2 : 1);
    const hit = rng() < p;
    const aim = new THREE.Vector3(T.x, T.y + 1.1, T.z);
    if (!hit) { const e = Math.max(0.6, dist * 0.04); aim.x += (rng() - 0.5) * e * 2; aim.y += (rng() - 0.3) * e; aim.z += (rng() - 0.5) * e * 2; }
    const dir = aim.sub(o).normalize();
    spawnBullet(o, dir, b.w.k, b.id, false);
    send('shot', { o: [o.x, o.y, o.z].map(v => Math.round(v * 100) / 100), d: [dir.x, dir.y, dir.z].map(v => Math.round(v * 1000) / 1000), w: b.w.k, s: 0 }, { volatile: true });
    sfxShot(W.cls, false, o);
    if (hit) {
      const head = rng() < 0.08 + b.skill * 0.15, falloff = dist > W.range ? Math.max(0.55, 1 - (dist - W.range) / (W.range * 3)) : 1;
      const dmg = W.dmg * (W.pellets ? Math.min(W.pellets, 2 + Math.floor(rng() * (dist < 8 ? 7 : 3))) : 1) * (head ? 2.1 : 1) * falloff;
      setTimeout(() => { if (b.alive) dealDamage(b.target || '', dmg, head ? 'head' : 'body', b.w ? b.w.k : 'ak', b.id, o); }, dist / W.vel * 1000);
    }
  }
  function targetMoving(id) {
    if (id === G.myId) return Math.hypot(G.me.vel.x, G.me.vel.z) > 2;
    const p = G.players.get(id); if (p && p.buf.length) return (p.buf[p.buf.length - 1].s.sp || 0) > 2;
    const o = list.find(q => q.id === id); return o ? Math.hypot(o.vel.x, o.vel.z) > 2 : false;
  }
  function bDamage(b, dmg, part, wk, by, from) {
    if (!b.alive) return;
    let d = dmg;
    if (part === 'head' && b.helm) { d *= 1 - [0, 0.3, 0.4, 0.55][b.helm]; b.helmDur -= dmg * 0.6; if (b.helmDur <= 0) b.helm = 0; }
    if (part === 'body' && b.vest) { d *= 1 - [0, 0.3, 0.4, 0.55][b.vest]; b.vestDur -= dmg * 0.6; if (b.vestDur <= 0) b.vest = 0; }
    b.hp -= d; b.healT = 0;
    if (by && by !== b.id && wk !== 'zone' && (!b.target || rng() < 0.5)) { if (b.w || rng() < 0.5) { b.target = by; b.react = Math.min(b.react, 0.25); } else { const a = rng() * 6.28; b.goal = { x: b.pos.x + Math.cos(a) * 25, z: b.pos.z + Math.sin(a) * 25, run: true }; } }
    if (b.hp <= 0) killBot(b, by, wk, part === 'head');
  }
  function damage(id, dmg, part, wk, by, from) { const b = list.find(q => q.id === id); if (b) bDamage(b, dmg, part, wk, by, from); }
  function killBot(b, by, wk, hs) {
    b.alive = false; b.hp = 0; b.mode = 'dead';
    // su caja
    const items = [];
    if (b.w) items.push({ k: b.w.k, n: 1, ammo: b.w.ammo }), items.push({ k: WEAPONS[b.w.k].ammo, n: Math.round(WEAPONS[b.w.k].mag * (1 + rng() * 2)) });
    if (b.helm) items.push({ k: 'casco' + b.helm, n: 1, dur: Math.max(10, b.helmDur | 0) });
    if (b.vest) items.push({ k: 'chaleco' + b.vest, n: 1, dur: Math.max(10, b.vestDur | 0) });
    if (b.bag) items.push({ k: 'mochila' + b.bag, n: 1 });
    if (b.heals > 0) items.push({ k: 'vendas', n: b.heals * 2 });
    if (b.melee !== 'punos') items.push({ k: b.melee, n: 1 });
    const cid = 'C' + b.id;
    const c = makeCrate(cid, { x: b.pos.x, y: b.pos.y, z: b.pos.z }, items.map((it, i) => ({ id: cid + ':' + i, ...it })), b.name);
    send('crate', { id: cid, p: [b.pos.x, b.pos.y, b.pos.z], n: b.name, items: [...c.items].map(id => strip(G.ground.get(id))) });
    send('bdead', { id: b.id, by, w: wk, hs: hs ? 1 : 0 });
    syncView(b);
    onDeath(b.id, by, wk, hs);
  }
  // ---------- vista (todos) ----------
  function syncView(b) {
    const v = viewOf(b.id, b.name, b.slot);
    v.pos.copy(b.pos); v.yaw = b.yaw; v.pitch = b.pitch; v.alive = b.alive; v.crouch = b.crouch; v.mode = b.mode; v.held = b.w ? b.w.k : b.melee !== 'punos' ? b.melee : null;
    v.gear = [b.helm, b.vest, b.bag]; v.sp = Math.hypot(b.vel.x, b.vel.z); v.sw = b.sw; v.hp = b.hp;
  }
  function snapshot() {
    const r = v => Math.round(v * 10) / 10;
    const arr = list.map(b => [b.id.slice(1) | 0, r(b.pos.x), r(b.pos.y), r(b.pos.z), Math.round(b.yaw * 100) / 100, Math.round(b.pitch * 100) / 100, (b.crouch ? 1 : 0) | (b.alive ? 0 : 16) | (b.sw > 0.3 ? 64 : 0), MODES.indexOf(b.mode), b.w ? b.w.k : b.melee !== 'punos' ? b.melee : 0, b.helm * 100 + b.vest * 10 + b.bag, r(Math.hypot(b.vel.x, b.vel.z))]);
    send('bots', { b: arr, n: list.length === 0 ? 0 : undefined }, { volatile: true });
  }
  function applySnapshot(d) {
    if (!d || !Array.isArray(d.b)) return;
    const now = performance.now();
    for (const a of d.b) {
      const id = 'b' + a[0], idx = a[0];
      const v = viewOf(id, BOT_NAMES[(G.seed + idx * 7) % BOT_NAMES.length] + (idx >= BOT_NAMES.length ? ' ' + Math.floor(idx / BOT_NAMES.length + 1) : ''), 2 + idx);
      v.buf.push({ t: now, x: a[1], y: a[2], z: a[3], yaw: a[4] }); if (v.buf.length > 6) v.buf.shift();
      v.pitch = a[5]; v.crouch = !!(a[6] & 1); if (a[6] & 16) v.alive = false; else if (MODES[a[7]] !== 'dead') v.alive = true;
      v.sw = a[6] & 64 ? 1 : 0; v.mode = MODES[a[7]]; v.held = a[8] || null; v.gear = [Math.floor(a[9] / 100), Math.floor(a[9] / 10) % 10, a[9] % 10]; v.sp = a[10];
    }
  }
  function applyDeath(d) { const v = V.get(d.id); if (v) v.alive = false; onDeath(d.id, d.by, d.w, d.hs); }
  function render(dt) {
    const now = performance.now(), cam = G.camPos;
    for (const v of V.values()) {
      if (!G.isHost && v.buf.length) { // interpolar
        const t = now - 120, B = v.buf; let a = B[0], c = B[B.length - 1], k = 1;
        for (let i = B.length - 1; i > 0; i--) if (B[i - 1].t <= t) { a = B[i - 1]; c = B[i]; k = clamp((t - a.t) / Math.max(1, c.t - a.t), 0, 1); break; }
        v.pos.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k), lerp(a.z, c.z, k)); v.yaw = lerpAng(a.yaw, c.yaw, k);
      }
      const far = cam ? v.pos.distanceTo(cam) : 0;
      const show = v.alive && v.mode !== 'plane' && far < 420;
      if (!show) { if (v.ch) v.ch.visible = false; continue; }
      if (!v.ch) { v.ch = makeCharacter(v.slot); scene.add(v.ch); }
      v.ch.visible = true; v.ch.position.copy(v.pos); v.ch.rotation.y = v.yaw;
      if (far < 160) { setHeld(v.ch, v.held, null); setGear(v.ch, v.gear[0], v.gear[1], v.gear[2]); }
      animateCharacter(v.ch, { move: Math.min(1, (v.sp || 0) / 4), speed: v.sp || 0, crouch: v.crouch, pitch: v.pitch, air: v.mode === 'fall', chute: v.mode === 'chute', dive: v.mode === 'fall', swing: v.sw || 0 }, dt);
    }
  }
  // el host nuevo se queda con los bots que veía
  function adopt() {
    list.length = 0; rng = Math.random;
    for (const v of V.values()) {
      const lvl = v.gear || [0, 0, 0], wk = v.held && WEAPONS[v.held] ? v.held : null;
      list.push({
        id: v.id, name: v.name, slot: v.slot, pos: v.pos.clone(), vel: new THREE.Vector3(), yaw: v.yaw, pitch: 0, hp: v.alive ? 80 : 0, alive: v.alive, mode: v.mode || 'ground', jumpAt: matchTime(),
        land: { x: v.pos.x, z: v.pos.z }, w: wk ? { k: wk, ammo: WEAPONS[wk].mag, mag: WEAPONS[wk].mag } : null, melee: v.held && MELEE[v.held] ? v.held : 'punos', helm: lvl[0], vest: lvl[1], bag: lvl[2], helmDur: 100, vestDur: 150, heals: 1, ammoRes: 0,
        goal: null, target: null, think: Math.random(), fireT: 0, reloadT: 0, react: 0, stuckT: 0, lastP: v.pos.clone(), visited: new Set(), crouch: false, strafe: 1, strafeT: 0, lootUntil: 0, healT: 0, onGround: true, sw: 0, landedAt: 0, skill: ACC[dif], zoneT: 0,
      });
      v.buf.length = 0;
    }
  }
  return { list, spawnAll, step, render, damage, applySnapshot, applyDeath, adopt, clear };
}
