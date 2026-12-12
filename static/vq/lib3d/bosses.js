// Trùm của bản đồ chiến thuật (bước 3): rồng canh lãnh địa + kaiju + khủng long. Dùng lại hình vẽ sẵn (monsters.js, kaiju.js, dinosaurs.js).
//   const bosses = createBosses({ units, scene, heightAt, combat, fow, lod, nav, fx, onDefeat, onAlert, onEnrage, onSound });
//     onSound(tên, vị trí, độ to): tiếng chiêu (battle_sound.js) - whistle, explosion, fire, gust, stun, swish, rock
//     (tiếng gầm / phun lửa / đập cánh / dậm chân do con quái tự gọi qua obj.userData.sound)
//     fx: thư viện hiệu ứng chiêu (skillfx.js) dùng chung - không truyền thì tự tạo và tự cập nhật
//   bosses.addDragon({ key, x, z, color, vi, hp }) · bosses.addKaiju({ key, x, z, color, vi, hp }) -> trùm (b.u là quân trên bản đồ)
//   bosses.addDino({ key, species, lair, group, x, z, vi, hp }) -> khủng long canh lãnh địa lair (cả lãnh địa có nhiều con);
//     cùng group (vd bầy raptor) thì 1 con nổi giận là cả bầy xông vào
//   bosses.update(dt, t) mỗi khung hình (sau combat.update) · bosses.info(u) -> chữ mô tả · bosses.list
//   Cách đánh:
//     rồng: đánh theo 2 pha - BAY (lượn vòng trên đầu, bổ nhào phun lửa để lại vệt lửa cháy, mưa cầu lửa có vòng đỏ báo trước;
//           lúc bay chỉ quân bắn xa mới trúng) rồi ĐÁP XUỐNG (phun lửa, cắn, đập cánh hất văng, gầm làm quân hoảng chạy)
//           bị kéo đi xa ổ quá thì bay về ổ và hồi máu
//     kaiju: tia nguyên tử bắn thẳng rất xa (tụ lực 2,4 giây - kịp chạy), giậm chân rung đất, ném tảng đá (vòng báo trước), quật đuôi xoay vòng
//     mọi trùm (trừ raptor): còn nửa máu thì NỔI ĐIÊN (vòng đỏ dưới chân, đánh mạnh hơn, ra chiêu nhanh hơn, chạy nhanh hơn)
//     khủng long: T-rex cắn cực đau + gầm làm choáng quân quanh mình · Giga cắn · Spino cắn + vả vuốt trúng cả đám trước mặt + quật đuôi
//                 Triceratops lấy đà húc văng mọi thứ trên đường
//                 Ankylosaurus quật chuỳ đuôi trúng cả vòng quanh mình (giáp rất dày) · Velociraptor đi bầy, chạy rất nhanh, vồ từ xa
//   Quân trùm có owner = "boss": combat.js chỉ lo máu / chết / quân mình tự đánh trả; trùm tự đánh bằng file này.
import { THREE } from "../../lib3d/core.js";
import { makeMonster } from "../../lib3d/monsters.js";
import { isVillage } from "./units.js";
import { createSkillFx } from "./skillfx.js";

const DRAGON = {
  size: 1.4, r: 4, speed: 4.5, aggro: 45, leash: 110, breath: { range: 22, cone: 0.45, tick: 6, cd: 10, sec: 2.5 }, bite: { range: 3, dmg: 45, cd: 1.8 },
  fly: { speed: 11, height: 12, air: 16, ground: 10, orbit: 20 },                // bay lượn 16 giây rồi đáp xuống đánh 10 giây
  strafe: { range: 13, cone: 0.4, tick: 7, cd: 6, fire: 6 },                       // bổ nhào phun lửa, để lại vệt lửa (fire: sát thương mỗi nửa giây)
  meteor: { n: 5, r: 3.5, dmg: 45, cd: 12, warn: 1.8 },                            // mưa cầu lửa
  buffet: { r: 9, dmg: 22, push: 6, cd: 9 }, fear: { r: 18, sec: 3, cd: 20 },       // đập cánh hất văng · gầm làm hoảng
};
const KAIJU = {
  size: 2, r: 6, speed: 3.2, aggro: 55, leash: 130, beam: { range: 48, width: 3.5, tick: 14, cd: 14, sec: 3, charge: 2.4 }, stomp: { range: 11, dmg: 40, cd: 6 },
  rock: { min: 12, max: 45, r: 4.5, dmg: 60, cd: 9 }, sweep: { r: 13, dmg: 45, push: 5, cd: 11 },
};
const ENRAGE = { at: 0.5, dmg: 1.3, cd: 0.65, speed: 1.2 };                       // nổi điên khi còn nửa máu
export const DINO = {
  trex:   { icon: "🦖", r: 3.4, speed: 6, aggro: 42, leash: 100, bite: { range: 3.8, dmg: 75, cd: 2.2 }, stun: { r: 16, sec: 2.5, cd: 16 } },
  giga:   { icon: "🦖", r: 3.4, speed: 6.8, aggro: 45, leash: 100, bite: { range: 4.2, dmg: 60, cd: 1.7 } },
  spino:  { icon: "🦖", r: 3.4, speed: 5.2, aggro: 40, leash: 100, bite: { range: 5, dmg: 50, cd: 1.8 }, swipe: { range: 4.5, dmg: 35, cone: 0.9, cd: 4 }, tail: { range: 8, dmg: 40, cd: 8 } },
  trike:  { icon: "🦕", r: 2.8, speed: 5, aggro: 35, leash: 90, gore: { range: 3.2, dmg: 45, cd: 2 }, charge: { min: 9, max: 32, dmg: 85, speed: 13, push: 5, cd: 10 } },
  ankylo: { icon: "🦕", r: 2.8, speed: 3.6, aggro: 30, leash: 80, gore: { range: 2.2, dmg: 25, cd: 2 }, tail: { range: 7.5, dmg: 55, cd: 4.5 }, armor: 0.55 },
  raptor: { icon: "🦖", r: 0.9, speed: 9.5, aggro: 40, leash: 110, bite: { range: 1.8, dmg: 14, cd: 0.9 }, pounce: { min: 4, max: 11, dmg: 30, cd: 7 } },
};

export function createBosses({ units, scene, heightAt, combat, fow = null, lod = null, nav = null, fx = null, onDefeat = null, onAlert = null, onEnrage = null, onSound = null }) {
  const snd = (name, p, power = 1) => onSound && onSound(name, p, power);
  const list = [];
  const ownFx = !fx;
  fx = fx ?? createSkillFx({ scene, heightAt });
  const burning = [];                                             // vệt lửa trên đất: { x, z, r, t, dur, tick, dmg, by }
  const V = new THREE.Vector3();
  const alive = (o) => o && !o.dead && !o.inside;
  const dist = (a, b) => Math.hypot(b.root.position.x - a.root.position.x, b.root.position.z - a.root.position.z);
  const edge = (a, b) => dist(a, b) - a.r - b.r;

  const free = (x, z) => !nav || !nav.isBlocked(x, z);
  function add(kind, { key, x, z, color, vi, hp, species = null, lair = null, group = null, seed = 7 }) {
    const C = kind === "dragon" ? DRAGON : kind === "kaiju" ? KAIJU : { size: 1, ...DINO[species] };
    const g = makeMonster(species ?? kind, { color, size: C.size, seed });
    g.position.set(x, heightAt(x, z), z);
    g.rotation.y = Math.random() * Math.PI * 2;
    scene.add(g);
    fow && fow.apply(g);
    lod && lod.add(g);
    const u = units.add(g, { kind: "animal", owner: "boss", radius: C.r, hp, speed: C.speed, name: vi, icon: C.icon ?? (kind === "dragon" ? "🐉" : "🦖"), sight: 40 });
    u.atkSpec = { style: null };                                  // combat.js không tự đánh thay - trùm đánh bằng file này
    u.armor = C.armor ?? 0.85;
    u.boss = true;
    const b = { key, kind, species, lair: lair ?? key, group, C, u, home: new THREE.Vector3(x, 0, z), state: "home", target: null, act: null, cd: {}, scanT: 0, idleT: 8 + Math.random() * 10, alerted: false, phase: "ground", phaseT: 0, orbA: Math.random() * 6, enraged: false, speed0: C.speed };
    u.onDeath = () => { b.act = null; g.userData.mode = "idle"; b.rage?.stop(); onDefeat && onDefeat(b); };
    list.push(b);
    return b;
  }
  const addDragon = (o) => add("dragon", o);
  const addKaiju = (o) => add("kaiju", o);
  const addDino = (o) => add("dino", o);

  // quân / nhà của bé gần nhất quanh 1 điểm
  function nearestFoe(p, r) {
    let best = null, bd = r;
    for (const o of units.list) {
      if (!isVillage(o.owner) || !alive(o)) continue;
      const d = Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) - o.r;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function face(u, p, dt, k = 2.2) {
    const R = u.root, want = Math.atan2(-(p.z - R.position.z), p.x - R.position.x);
    const d = Math.atan2(Math.sin(want - R.rotation.y), Math.cos(want - R.rotation.y));
    R.rotation.y += Math.sign(d) * Math.min(Math.abs(d), dt * k);
    return Math.abs(d);
  }
  // trúng những ai trong vùng: hình nón (lửa) / dải thẳng (tia) / vòng tròn (giậm)
  function burnCone(b, range, cone, dmg) {
    const P = b.u.root.position, a = b.u.root.rotation.y, fx = Math.cos(a), fz = -Math.sin(a);
    units.list.forEach((o) => {
      if (!isVillage(o.owner) || !alive(o)) return;
      const dx = o.root.position.x - P.x, dz = o.root.position.z - P.z, d = Math.hypot(dx, dz);
      if (d - o.r > range || d < 0.01) return;
      if (Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) < cone + o.r / Math.max(d, 1) || d < b.u.r + o.r + 1) combat.hit(o, dmg, b.u);
    });
  }
  function burnLine(b, range, width, dmg) {
    const P = b.u.root.position, a = b.u.root.rotation.y, fx = Math.cos(a), fz = -Math.sin(a);
    units.list.forEach((o) => {
      if (!isVillage(o.owner) || !alive(o)) return;
      const dx = o.root.position.x - P.x, dz = o.root.position.z - P.z, along = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx);
      if (along > 0 && along < range && side < width + o.r) combat.hit(o, dmg, b.u);
    });
  }
  function burnRound(b, r, dmg) {
    units.list.forEach((o) => { if (isVillage(o.owner) && alive(o) && edge(b.u, o) < r - b.u.r) combat.hit(o, dmg, b.u); });
  }
  // vòng sóng giậm chân
  const ringGeo = new THREE.RingGeometry(0.8, 1, 40), waves = [];
  function shock(p, r) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xd7c29a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, heightAt(p.x, p.z) + 0.3, p.z);
    scene.add(m);
    waves.push({ m, t: 0, r });
  }

  // hất văng quân quanh 1 điểm
  function push(o, p, d) {
    if (!alive(o) || o.kind === "building" || o.kind === "vehicle" || o.flying) return;
    const P = o.root.position, dx = P.x - p.x, dz = P.z - p.z, l = Math.hypot(dx, dz) || 1, nx = P.x + (dx / l) * d, nz = P.z + (dz / l) * d;
    if (free(nx, nz)) { P.x = nx; P.z = nz; o.path = []; }
  }
  const foesNear = (p, r) => units.list.filter((o) => isVillage(o.owner) && alive(o) && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) - o.r < r);
  function hitRound(p, r, dmg, by) { foesNear(p, r).forEach((o) => combat.hit(o, dmg, by)); }
  const cdm = (b) => (b.enraged ? ENRAGE.cd : 1);                 // nổi điên: hồi chiêu nhanh hơn
  function enrage(b) {
    b.enraged = true;
    b.u.dmgMul = ENRAGE.dmg;
    b.C = { ...b.C, speed: b.speed0 * ENRAGE.speed };
    b.u.speed = b.C.speed;
    b.rage = fx.aura(b.u.root, b.u.r + 1.2, 0xff2a1a, 1e9);
    if (!b.act) b.u.obj.userData.roar?.();
    onEnrage && onEnrage(b);
  }
  function burnGround(p, r, dur, dmg, by) { fx.fire(p, r, dur); snd("fire", p, 0.7); burning.push({ x: p.x, z: p.z, r, t: 0, dur, tick: 0.5, dmg, by }); }
  // gầm làm hoảng: quân quanh mình bỏ đánh, chạy ra xa
  function scare(b, r, sec) {
    const P = b.u.root.position;
    foesNear(P, r).forEach((o) => {
      if (o.kind === "building" || o.kind === "vehicle") return;
      const dx = o.root.position.x - P.x, dz = o.root.position.z - P.z, l = Math.hypot(dx, dz) || 1;
      o.target = null; o.pose = null;
      units.goTo(o, new THREE.Vector3(o.root.position.x + (dx / l) * 12, 0, o.root.position.z + (dz / l) * 12));
      o.boost = 1.3; o.fleeT = sec;
    });
  }

  // gầm: con quái vật đang gầm thì không nhận lệnh phun -> nhớ lúc nào gầm xong
  function roar(b) { b.u.obj.userData.roar(); if (b.kind === "dino") startAct(b, "roar", b.species === "raptor" ? 1.6 : 3); b.cd.breath = Math.max(b.cd.breath ?? 0, b.kind === "dragon" ? 3.4 : 4.6); b.cd.beam = Math.max(b.cd.beam ?? 0, 4.6); }
  function startAct(b, type, dur, extra = {}) { b.act = { type, t: 0, dur, tick: 0, done: false, ...extra }; b.u.path = []; }

  function fight(b, dt) {
    const { u, C } = b, T = b.target, ud = u.obj.userData, d = edge(u, T);
    if (b.kind === "dragon") {
      if ((b.phaseT -= dt) <= 0) {                                    // đổi pha: bay lên <-> đáp xuống
        b.phase = b.phase === "air" ? "ground" : "air";
        b.phaseT = b.phase === "air" ? C.fly.air : C.fly.ground;
        if (b.phase === "ground") b.cd.fear = Math.min(b.cd.fear, 1.5);
      }
      if (b.phase === "air") {
        u.flying = true; ud.mode = "fly"; ud.flyHeight = C.fly.height / C.size;
        // lượn vòng quanh mục tiêu
        b.orbA += dt * 0.45;
        const tp = T.root.position, R0 = C.fly.orbit;
        u.speed = C.fly.speed * (b.enraged ? ENRAGE.speed : 1) * Math.min(1, 0.25 + (u.air ?? 0) / 6);
        u.path = [new THREE.Vector3(tp.x + Math.cos(b.orbA) * R0, 0, tp.z + Math.sin(b.orbA) * R0)];
        if (u.air < 4) return;                                        // đang cất cánh
        if (b.cd.meteor <= 0) {                                       // mưa cầu lửa xuống chỗ quân đứng
          const pts = foesNear(tp, 22).filter((o) => o.kind !== "building").slice(0, C.meteor.n).map((o) => o.root.position.clone());
          while (pts.length < C.meteor.n) pts.push(new THREE.Vector3(tp.x + (Math.random() - 0.5) * 16, 0, tp.z + (Math.random() - 0.5) * 16));
          pts.forEach((q) => { q.x += (Math.random() - 0.5) * 3; q.z += (Math.random() - 0.5) * 3; fx.warn(q, C.meteor.r, C.meteor.warn); });
          startAct(b, "meteor", 2.4, { pts, air: true });
          ud.roar();
          b.cd.meteor = C.meteor.cd * cdm(b);
          return;
        }
        const dd = dist(u, T);
        if (b.cd.strafe <= 0 && dd > 12 && dd < 34) {                 // bổ nhào: lao thẳng qua đầu mục tiêu, sà thấp, phun lửa
          const dx = tp.x - u.root.position.x, dz = tp.z - u.root.position.z, l = Math.hypot(dx, dz) || 1;
          startAct(b, "strafe", 3.6, { air: true, to: new THREE.Vector3(tp.x + (dx / l) * 18, 0, tp.z + (dz / l) * 18), lay: 0 });
          b.cd.strafe = C.strafe.cd * cdm(b);
        }
        return;
      }
      // pha đất: hạ cánh rồi đánh
      if (u.air > 0.5) { u.speed = C.speed; if (!u.path.length) units.goTo(u, T.root.position); return; }
      u.flying = false; u.speed = C.speed;
      if (b.cd.fear <= 0 && foesNear(u.root.position, C.fear.r).length >= 3) {   // gầm vang: quân quanh mình hoảng chạy
        startAct(b, "fear", 2.2); ud.roar(); b.cd.fear = C.fear.cd * cdm(b);
        return;
      }
      if (b.cd.buffet <= 0 && foesNear(u.root.position, C.buffet.r + u.r).length >= 2) {   // đập cánh: hất văng quân quanh mình
        startAct(b, "buffet", 1.5); ud.roar(); b.cd.buffet = C.buffet.cd * cdm(b);
        return;
      }
      if (b.cd.breath <= 0 && d < C.breath.range && face(u, T.root.position, dt) < 0.35) {
        ud.mode = "idle";
        ud.breathe(C.breath.sec);
        startAct(b, "breath", C.breath.sec + 1.1);
        b.cd.breath = C.breath.cd * cdm(b);
        return;
      }
      if (d < C.bite.range) {
        if (face(u, T.root.position, dt) < 0.4 && b.cd.bite <= 0) { startAct(b, "bite", 0.8); b.cd.bite = C.bite.cd * cdm(b); }
        u.path = [];
        return;
      }
    } else if (b.kind === "dino") {
      const f = face(u, T.root.position, dt, b.species === "raptor" ? 5 : 2.2);
      if (C.stun && b.cd.stun <= 0 && foesNear(u.root.position, C.stun.r).length >= 2) {   // gầm làm choáng
        ud.roar(); startAct(b, "stunroar", 2.4); b.cd.stun = C.stun.cd * cdm(b);
        return;
      }
      if (C.charge && b.cd.charge <= 0 && d > C.charge.min && d < C.charge.max && f < 0.15) {   // lấy đà húc thẳng tới
        const a = u.root.rotation.y;
        startAct(b, "charge", Math.min(3.2, (d + 8) / C.charge.speed), { dx: Math.cos(a), dz: -Math.sin(a), hits: new Set() });
        ud.charging = true; b.cd.charge = C.charge.cd * cdm(b);
        return;
      }
      if (C.pounce && b.cd.pounce <= 0 && d > C.pounce.min && d < C.pounce.max && f < 0.3) {    // vồ từ xa
        ud.attack("pounce"); startAct(b, "pounce", 0.9, { dist: d - 0.3 }); b.cd.pounce = C.pounce.cd * cdm(b);
        return;
      }
      if (C.tail && d < C.tail.range - 1.5 && b.cd.tail <= 0) {     // quật chuỳ đuôi trúng cả vòng
        ud.attack("tail"); startAct(b, "tail", 1.3); b.cd.tail = C.tail.cd * cdm(b);
        return;
      }
      if (C.swipe && d < C.swipe.range && b.cd.swipe <= 0 && f < 0.5) { ud.attack("swipe"); startAct(b, "swipe", 0.8); b.cd.swipe = C.swipe.cd * cdm(b); return; }
      const m = C.bite ?? C.gore;
      if (d < m.range) {
        if (f < 0.45 && b.cd.bite <= 0) { ud.attack(C.bite ? "bite" : "gore"); startAct(b, "bite", 0.9, { m }); b.cd.bite = m.cd * cdm(b); }
        u.path = [];
        return;
      }
    } else {
      if (b.cd.sweep <= 0 && foesNear(u.root.position, C.sweep.r).length >= 3) {   // quật đuôi xoay 1 vòng
        startAct(b, "sweep", 1.4, { a0: u.root.rotation.y }); b.cd.sweep = C.sweep.cd * cdm(b);
        return;
      }
      if (b.cd.rock <= 0 && d > C.rock.min && d < C.rock.max && face(u, T.root.position, dt) < 0.6) {   // bứng tảng đá ném tới
        const q = T.root.position.clone();
        fx.warn(q, C.rock.r, 1.7);
        startAct(b, "rock", 1.9, { q });
        b.cd.rock = C.rock.cd * cdm(b);
        return;
      }
      if (b.cd.beam <= 0 && d < C.beam.range && d > 8 && face(u, T.root.position, dt) < 0.3) {
        ud.mode = "idle";
        ud.breathe(C.beam.sec);
        startAct(b, "beam", C.beam.charge + C.beam.sec + 0.8);
        b.cd.beam = C.beam.cd * cdm(b);
        return;
      }
      if (d < C.stomp.range - u.r) {
        if (b.cd.stomp <= 0) { startAct(b, "stomp", 1.1); b.cd.stomp = C.stomp.cd * cdm(b); }
        u.path = [];
        face(u, T.root.position, dt, 1);
        return;
      }
    }
    if ((b.repathT = (b.repathT ?? 0) - dt) <= 0 || !u.path.length) { b.repathT = 0.8; units.goTo(u, T.root.position); }
  }

  function runAct(b, dt) {
    const A = b.act, { u, C } = b, P = u.root.position;
    A.t += dt;
    if (b.target && alive(b.target) && A.type !== "charge" && A.type !== "pounce" && A.type !== "sweep" && !A.air) face(u, b.target.root.position, dt, A.type === "beam" ? 0.35 : 0.8);   // xoay theo mục tiêu (tia thì xoay chậm - chạy ngang được)
    if (A.type === "breath" && A.t > 0.6 && A.t < 0.6 + C.breath.sec && (A.tick -= dt) <= 0) { A.tick = 0.3; burnCone(b, C.breath.range, C.breath.cone, C.breath.tick); }
    if (A.type === "beam" && A.t > C.beam.charge && A.t < C.beam.charge + C.beam.sec && (A.tick -= dt) <= 0) { A.tick = 0.3; burnLine(b, C.beam.range, C.beam.width, C.beam.tick); }
    if (A.type === "bite") {                                        // chồm tới cắn
      const s = Math.sin((A.t / A.dur) * Math.PI) * dt * 3 * (A.t < A.dur / 2 ? 1 : -1), a = u.root.rotation.y;
      P.x += Math.cos(a) * s; P.z -= Math.sin(a) * s;
      const m = A.m ?? C.bite;
      if (!A.done && A.t > A.dur * 0.45) { A.done = true; if (alive(b.target) && edge(u, b.target) < m.range + 1) combat.hit(b.target, m.dmg, u); }
    }
    if (A.type === "charge") {                                      // lao thẳng, hất văng mọi quân trên đường; đâm vào nhà thì dừng
      const step = C.charge.speed * Math.min(1, A.t * 2) * dt, nx = P.x + A.dx * step, nz = P.z + A.dz * step;
      if (free(nx, nz)) { P.x = nx; P.z = nz; } else A.t = A.dur;
      units.list.forEach((o) => {
        if (!isVillage(o.owner) || !alive(o) || A.hits.has(o) || edge(u, o) > 0.6) return;
        A.hits.add(o);
        combat.hit(o, o.kind === "building" ? C.charge.dmg * 1.5 : C.charge.dmg, u);
        if (o.kind === "building") { A.t = A.dur; return; }
        if (alive(o) && o.kind !== "vehicle") {
          const sx = o.root.position.x - P.x, sz = o.root.position.z - P.z, l = Math.hypot(sx, sz) || 1;
          const px = o.root.position.x + (sx / l + A.dx) * C.charge.push * 0.5, pz = o.root.position.z + (sz / l + A.dz) * C.charge.push * 0.5;
          if (free(px, pz)) { o.root.position.x = px; o.root.position.z = pz; o.path = []; }
        }
      });
      if (A.t >= A.dur) u.obj.userData.charging = false;
    }
    if (A.type === "pounce") {                                      // nhảy vồ: lao tới quãng dist trong 0,2 -> 0,6 giây
      const k0 = Math.max(0, Math.min(1, (A.t - 0.2) / 0.4)), k1 = Math.max(0, Math.min(1, (A.t - dt - 0.2) / 0.4)), a = u.root.rotation.y, s = (k0 - k1) * A.dist;
      if (s > 0 && free(P.x + Math.cos(a) * s, P.z - Math.sin(a) * s)) { P.x += Math.cos(a) * s; P.z -= Math.sin(a) * s; }
      if (!A.done && A.t > 0.6) { A.done = true; if (alive(b.target) && edge(u, b.target) < 1.5) combat.hit(b.target, C.pounce.dmg, u); }
    }
    if (A.type === "tail" && !A.done && A.t > 0.6) { A.done = true; snd("swish", P, 1.3); shock(P, C.tail.range); burnRound(b, C.tail.range + u.r, C.tail.dmg); }
    if (A.type === "swipe" && !A.done && A.t > 0.4) { A.done = true; burnCone(b, C.swipe.range + u.r, C.swipe.cone, C.swipe.dmg); }
    if (A.type === "stomp") {                                       // nhổm lên rồi giậm
      u.root.rotation.z = A.t < 0.6 ? Math.sin((A.t / 0.6) * Math.PI / 2) * 0.12 : 0.12 * Math.max(0, 1 - (A.t - 0.6) / 0.15);
      if (!A.done && A.t > 0.75) { A.done = true; u.root.rotation.z = 0; shock(P, C.stomp.range); burnRound(b, C.stomp.range, C.stomp.dmg); }
    }
    if (A.type === "strafe") {                                      // bay thẳng qua, sà thấp, phun lửa + để lại vệt lửa
      const ud = u.obj.userData;
      u.path = [A.to];
      u.speed = C.fly.speed * 1.2;
      ud.flyHeight = (A.t < 2.6 ? 5 : C.fly.height) / C.size;
      if (!A.fired && A.t > 0.5) { A.fired = true; ud.breathe(2.2); }
      if (A.t > 1.0 && A.t < 3.2) {
        if ((A.tick -= dt) <= 0) { A.tick = 0.3; burnCone(b, C.strafe.range, C.strafe.cone, C.strafe.tick); }
        if ((A.lay -= dt) <= 0) {                                     // vệt lửa cháy dưới đất phía trước
          A.lay = 0.4;
          const a = u.root.rotation.y, q = new THREE.Vector3(P.x + Math.cos(a) * 7, 0, P.z - Math.sin(a) * 7);
          burnGround(q, 2.6, 4, C.strafe.fire, u);
        }
      }
    }
    if (A.type === "meteor" && !A.done && A.t > 0.6) {              // nhả cầu lửa lên trời rồi rơi xuống các vòng đỏ
      A.done = true;
      const from = new THREE.Vector3(P.x, P.y + 3, P.z), M = C.meteor;
      if (A.pts[0]) snd("whistle", A.pts[0], 1.2);
      A.pts.forEach((q, i) => {
        q.y = heightAt(q.x, q.z);
        fx.ball(from, q, M.warn - 0.6 + i * 0.04, { kind: "fire", size: 0.9, arc: 10, onHit: (p) => {
          fx.burst(new THREE.Vector3(p.x, p.y + 1, p.z), M.r, 0xff8a2a); fx.ring(p, M.r, 0xff9a40, 0.6); snd("explosion", p);
          hitRound(p, M.r, M.dmg, u); burnGround(p, 2, 3, 4, u);
        } });
      });
    }
    if (A.type === "fear" && !A.done && A.t > 0.6) { A.done = true; fx.ring(P, C.fear.r, 0xffe0a0, 1); scare(b, C.fear.r, C.fear.sec); }
    if (A.type === "buffet" && !A.done && A.t > 0.7) {              // đập cánh: gió hất văng
      A.done = true;
      snd("gust", P, 1.3);
      fx.ring(P, C.buffet.r + u.r, 0xffffff, 0.7); fx.ring(P, (C.buffet.r + u.r) * 0.7, 0xd7c29a, 0.9);
      foesNear(P, C.buffet.r + u.r).forEach((o) => { combat.hit(o, C.buffet.dmg, u); push(o, P, C.buffet.push); });
    }
    if (A.type === "stunroar" && !A.done && A.t > 0.8) {            // T-rex gầm: choáng quân quanh mình
      A.done = true;
      fx.ring(P, C.stun.r, 0xffe14d, 0.9); snd("stun", P, 1.2);
      foesNear(P, C.stun.r).forEach((o) => { if (o.kind === "building") return; o.stunT = C.stun.sec; o.path = []; fx.stars(o.root, (o.h ?? 1.7) + 0.6 - (o.lift ?? 0), C.stun.sec); });
    }
    if (A.type === "rock" && !A.done && A.t > 0.5) {                // kaiju: bứng đá rồi ném
      A.done = true;
      const from = new THREE.Vector3(P.x, P.y + 9, P.z), q = A.q;
      q.y = heightAt(q.x, q.z);
      snd("swish", P, 1.2);
      fx.ball(from, q, 1.2, { kind: "rock", size: 1.4, arc: 8, onHit: (p) => {
        fx.ring(p, C.rock.r + 1, 0xb8a888, 0.8); fx.burst(new THREE.Vector3(p.x, p.y + 0.8, p.z), C.rock.r * 0.7, 0xc8b89a);
        hitRound(p, C.rock.r, C.rock.dmg, u); combat.dust(p, 6); snd("rock", p, 1.2);
      } });
    }
    if (A.type === "sweep") {                                       // kaiju: xoay người 1 vòng, đuôi quét
      u.root.rotation.y = A.a0 + Math.min(1, A.t / 1.1) * Math.PI * 2;
      if (!A.done && A.t > 0.6) { A.done = true; snd("swish", P, 1.5); fx.ring(P, C.sweep.r, 0xd7c29a, 0.8); foesNear(P, C.sweep.r).forEach((o) => { combat.hit(o, C.sweep.dmg, u); push(o, P, C.sweep.push); }); }
    }
    if (A.t >= A.dur) { b.act = null; u.root.rotation.z = 0; }
  }

  function update(dt) {
    if (ownFx) fx.update(dt);
    for (let i = burning.length - 1; i >= 0; i--) {                 // vệt lửa: ai đứng trong thì bị bỏng
      const f = burning[i];
      f.t += dt;
      if ((f.tick -= dt) <= 0) { f.tick = 0.5; foesNear(f, f.r).forEach((o) => { if (!o.flying) combat.hit(o, f.dmg, f.by); }); }
      if (f.t >= f.dur) burning.splice(i, 1);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.t += dt;
      const k = w.t / 0.8;
      w.m.scale.setScalar(1 + k * w.r);
      w.m.material.opacity = 0.85 * (1 - k);
      if (k >= 1) { w.m.removeFromParent(); w.m.material.dispose(); waves.splice(i, 1); }
    }
    for (const b of list) {
      const { u, C } = b, ud = u.obj.userData, P = u.root.position;
      if (u.dead) continue;
      for (const k in b.cd) b.cd[k] -= dt;
      b.calm = u.hurtT > 0 || b.target || b.act ? 0 : (b.calm ?? 0) + dt;   // yên được bao lâu (hồi máu khi yên > 6 giây)
      for (const k of ["breath", "bite", "beam", "stomp", "charge", "tail", "pounce", "swipe", "strafe", "meteor", "buffet", "fear", "stun", "rock", "sweep"]) b.cd[k] ??= 0;
      if (b.kind === "dragon") u.air = ud.altitude ?? 0;              // độ cao bay thật của con rồng (units.js đặt y theo đó)
      if (!b.enraged && b.species !== "raptor" && u.hp < u.maxHp * ENRAGE.at) enrage(b);   // raptor: con nhỏ đi bầy, không nổi điên
      const fromHome = Math.hypot(P.x - b.home.x, P.z - b.home.z);
      if (b.act) {                                                   // đang phun / cắn / giậm: đứng tại chỗ (húc thì chạy; đang bay thì vẫn bay)
        const air = b.act.air;
        ud.mode = air ? "fly" : b.act.type === "charge" ? "walk" : "idle";
        if (b.act.type === "charge") ud.speed = C.charge.speed;
        if (!air) u.path = [];
        else if (b.act.type === "meteor" && alive(b.target)) { b.orbA += dt * 0.45; const tp = b.target.root.position; u.path = [new THREE.Vector3(tp.x + Math.cos(b.orbA) * C.fly.orbit, 0, tp.z + Math.sin(b.orbA) * C.fly.orbit)]; }
        runAct(b, dt); continue;
      }
      // bị kéo đi xa ổ: bỏ đánh, bay (rồng) / đi về ổ
      if (b.state !== "return" && fromHome > C.leash) {
        b.state = "return"; b.target = null; ud.charging = false;
        if (b.kind === "dragon") { u.flying = true; u.speed = C.fly.speed; ud.flyHeight = C.fly.height / C.size; }
        units.goTo(u, b.home); u.boost = b.kind === "dragon" ? 1 : 1.3;
      }
      if (b.state === "return") {
        if (fromHome < 8) { b.state = "home"; u.boost = 1; u.path = []; u.speed = C.speed; b.phase = "ground"; b.phaseT = 0; }
        else if (!u.path.length) { units.goTo(u, b.home); if (!u.path.length) b.state = "home"; }
      } else {
        if ((b.scanT -= dt) <= 0) {
          b.scanT = 0.5;
          if (!alive(b.target) || edge(u, b.target) > C.aggro + 15) b.target = null;
          if (!b.target) {
            const near = nearestFoe(P, u.hurtT > 0 ? C.aggro + 25 : C.aggro);   // bị bắn từ xa: tìm kẻ bắn xa hơn
            if (near) {
              if (b.kind === "dragon" && !b.alerted) { b.phase = "ground"; b.phaseT = 3.4; }   // gầm xong mới cất cánh
              b.target = near; b.state = "fight";
              if (!b.alerted) {                                     // nổi giận: gầm trước (đang gầm thì chưa phun được - chờ gầm xong)
                b.alerted = true; roar(b); onAlert && onAlert(b);
                if (b.group) list.forEach((o) => {                  // cả bầy cùng xông vào
                  if (o !== b && o.group === b.group && !o.u.dead && !o.target && dist(o.u, u) < 80) { o.target = near; o.state = "fight"; o.alerted = true; o.scanT = 0.5; }
                });
              }
            } else if (b.state === "fight") {
              b.state = "home"; b.alerted = false;
              if (b.kind === "dragon" && u.air > 0.5) { b.state = "return"; u.flying = true; u.speed = C.fly.speed; }   // đang bay: bay về ổ
              units.goTo(u, b.home);
            }
          }
        }
        if (b.target) fight(b, dt);
        else if (b.state === "home") {
          if (fromHome < 25 && b.calm > 6 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.012 * dt);   // về ổ, yên rồi: hồi máu dần
          if ((b.idleT -= dt) <= 0 && !u.path.length) {                // đi dạo quanh ổ, thỉnh thoảng gầm
            b.idleT = 12 + Math.random() * 16;
            if (Math.random() < 0.35) roar(b);
            else { const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 14; units.goTo(u, V.set(b.home.x + Math.cos(a) * r, 0, b.home.z + Math.sin(a) * r)); u.boost = 0.6; }
          }
        }
      }
      // dáng: đi / đứng / bay (rồng bay khi đánh pha bay / về ổ). Tốc độ chân khớp tốc độ thật
      const flying = b.kind === "dragon" && ((b.state === "return" && fromHome > 8) || (b.state === "fight" && b.phase === "air"));
      ud.mode = flying ? "fly" : u.v > 0.3 ? "walk" : "idle";
      if (b.kind === "dragon" && !flying && u.air < 0.5) u.flying = false;
      ud.speed = Math.max(0.6, u.v / C.size);
      if (b.state === "return") u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.02 * dt);   // bay về ổ: vừa bay vừa hồi
    }
  }

  const rageTxt = (b) => (b.enraged ? " · 😡 NỔI ĐIÊN: đánh mạnh, ra chiêu nhanh" : "");
  function info(u) {
    const b = list.find((x) => x.u === u);
    if (!b) return null;
    const st = { home: "đang canh ổ", fight: "đang đánh!", return: b.kind === "dragon" ? "đang bay về ổ hồi máu" : "đang về ổ hồi máu" }[b.state];
    if (b.kind === "dino") {
      const C = b.C, how = {
        trex: `🦷 Cắn cực mạnh ${C.bite?.dmg} · 📢 Gầm làm choáng quân quanh ${C.stun?.r} m (${C.stun?.sec} giây)`, giga: `🦷 Cắn ${C.bite?.dmg}, chạy nhanh hơn T-rex`,
        spino: `🦷 Cắn ${C.bite?.dmg} · 🐾 Vả vuốt trúng cả đám trước mặt ${C.swipe?.dmg} · Quật đuôi ${C.tail?.dmg}`,
        trike: `🔱 Lấy đà húc văng mọi thứ trên đường ${C.charge?.dmg} (đứng xa 9 m trở lên là nó húc) · Húc gần ${C.gore?.dmg}`,
        ankylo: `🔨 Quật chuỳ đuôi trúng cả vòng ${C.tail?.range} m: ${C.tail?.dmg} · Giáp rất dày`,
        raptor: `🦷 Cắn nhanh ${C.bite?.dmg} · Vồ từ xa ${C.pounce?.dmg} · Đi bầy: 1 con nổi giận là cả bầy xông vào`,
      }[b.species];
      return `${how} · ${st}${rageTxt(b)}<br>Kéo xa ổ hơn ${C.leash} m là nó quay về hồi máu`;
    }
    if (b.kind === "dragon") {
      const br = b.u.obj.userData.breath === "ice" ? "băng" : "lửa", ph = b.state === "fight" ? (b.phase === "air" ? " · ✈️ đang bay: chỉ cung thủ / kiểm lâm / tháp bắn trúng" : " · 🦶 đang ở dưới đất: lính cận chiến đánh được") : "";
      return `🔥 Phun ${br} · bổ nhào để lại vệt ${br} · ☄️ Mưa cầu ${br} (né vòng đỏ!) · 💨 Đập cánh hất văng · 📢 Gầm làm quân hoảng · 🦷 Cắn ${b.C.bite.dmg}<br>${st}${ph}${rageTxt(b)} · Kéo xa ổ hơn ${b.C.leash} m là nó bay về hồi máu`;
    }
    return `⚡ Tia nguyên tử bắn thẳng ${b.C.beam.range} m (tụ lực 2 giây - chạy ngang để né) · 🪨 Ném đá (né vòng đỏ!) ${b.C.rock.dmg} · 🌀 Quật đuôi xoay vòng ${b.C.sweep.dmg} · 🦶 Giậm chân ${b.C.stomp.dmg} · ${st}${rageTxt(b)}`;
  }

  return { list, addDragon, addKaiju, addDino, update, info, fx, get alive() { return list.filter((b) => !b.u.dead); } };
}
