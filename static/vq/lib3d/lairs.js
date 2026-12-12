// Hang ổ / trại quái: rải NHIỀU TRẠI NHỎ khắp map (không dồn 1 chỗ), chỉ trại gần máy quay (hoặc có quân mình tới gần) mới THỨC:
// lúc thức lần đầu mới dựng quái (map có hàng trăm con vẫn nhẹ), ngủ thì ẩn + khỏi tính động tác. Quái phe "enemy" -> combat.js tự đánh quân mình tới gần
// (và quân mình tự đánh lại). Đuổi xa trại quá leash m thì bỏ, chạy về trại, hồi máu. Độ khó theo depth (0 = rìa, 1 = sâu trong hang ổ):
// máu, sát thương, cỡ người tăng dần; trại sâu có tinh anh / trùm với CHIÊU (skills).
//   import { createLairs } from "./lib3d/lairs.js";
//   const L = createLairs({ units, combat, heightAt, nav, focus: () => stage.controls.target, spawn: (kind, x, z, o) => unit });
//   L.add({ x, z, r: 10, depth: 0.3, name: "Trại heo", members: [["warrior", 4], ["villager", 3]], boss: ["chief", { skills: [...] }] });
//   mỗi khung (sau combat.update): L.update(dt)
//   spawn(kind, x, z, { depth, boss, scale }) -> unit (units.add(..., owner: "enemy")) hoặc null; lairs tự nhân máu / sát thương theo depth
// Chiêu (u.skills = [{ type, cd, ... }], quái tinh anh / trùm; tự dùng khi đang đánh):
//   slam  { r, dmg, stun }      đập đất: quân địch quanh r m mất máu + choáng stun giây
//   roar  { r, buff, dur }      gầm: quái cùng trại quanh r m tăng sức (nhân sát thương) dur giây
//   summon{ kind, n }           gọi thêm n con kind ra đánh cùng (con gọi ra không hồi sinh)
//   heal  { pct }               tự hồi pct máu tối đa khi máu < 50%
//   spit  { range, dmg }        phun độc / lửa từ xa vào mục tiêu đang đánh (dùng đạn "orb" của combat)
// L.camps: [{ x, z, depth, name, awake, alive, units, cleared }] · L.onCleared = (camp) => {} (diệt hết trại) · L.stats()
//   Trại có cleared = true TRƯỚC khi dựng (nạp ván đã lưu) -> không bao giờ dựng quái nữa.
// ĐỘT KÍCH (raid: { every: 150, first: 90, n: 4, range: 170 }): cứ every giây, trại chưa dẹp gần quân mình nhất (cách 50..range m)
//   cử n con khoẻ nhất kéo đi đánh quân mình (không bị kéo về trại theo leash); hết người để đánh trong 40 m thì về trại.
//   L.onRaid = (camp, raiders, target) => {} - báo cho người chơi · L.startRaid(): đột kích ngay
// CẢNH GIỚI (power.js): trại có realm = bậc L (0..20) -> máu / sát thương / độ to / tốc độ / CHIÊU theo bảng chung thay cho depth
//   L.add({ ..., realm: 12 }) · thành viên ["warrok", 4, { role: "elite", dL: 1 }] · trùm ["treeman", { role: "final" | "boss", dL }]
//   chiêu thêm theo cảnh giới (skillsFor): charge lao húc · rain mưa sao băng (vòng đỏ báo trước) · nova sóng chấn động · shield hộ thể · frenzy cuồng bạo
//   mỗi quái: u.realmL, u.role, u.mkind (rpg.js đọc để cộng tu vi, hiện nhãn cảnh giới)
import { THREE } from "../../lib3d/core.js";
import { monsterStats, skillsFor, realmOf, SPEED, MAX_STAGE } from "./power.js";
import { createMonsterSkills, kitFor } from "./mskills.js";
// 2026-11-20: mọi quái có BỘ CHIÊU RIÊNG THEO LOÀI (mskills.js: vùng báo trước, đạn ném, vũng axit, nổ xác, sống lại, tàng hình, né...) - cần camera để vẽ hiệu ứng đẹp;
//   chiêu cũ slam / roar / charge cũng do mskills.js tung (có vùng báo + động tác); rain / nova / shield / frenzy / heal / summon / spit giữ như cũ

export function createLairs({ units, combat, heightAt, nav = null, focus, spawn, owner = "enemy", wakeR = 170, sleepR = 230, leash = 45, seed = 3, raid = null, camera = null } = {}) {
  let a = seed * 7919 + 17;
  const R = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const camps = [];
  const free = (x, z) => !nav || !nav.isBlocked(x, z);
  const alive = (u) => u && !u.dead && u.hp > 0;
  let LL = null;
  const MS = createMonsterSkills({ units, combat, heightAt, owner, camera, make: (u, kind, x, z, o) => (u.camp ? make(u.camp, kind, x, z, o) : null) });
  const addKit = (sk, kind, role) => { for (const s of kitFor(kind, role)) if (!sk.some((q) => q.type === s.type)) sk.push(s); return sk; };

  function add({ x, z, r = 10, depth = 0, name = "Hang ổ", members = [], boss = null, respawn = 0, realm = null } = {}) {
    const c = { x, z, r, depth: THREE.MathUtils.clamp(depth, 0, 1), name, members, boss, awake: false, built: false, units: [], cleared: false, respawn, clearT: 0, realm };
    camps.push(c);
    return c;
  }
  const tier = (d) => ({ hp: 1 + d * 1.6, dmg: 1 + d * 0.9, scale: 1 + d * 0.18 });   // rìa x1 -> sâu nhất máu x2,6, sát thương x1,9, to hơn 18%

  function place(c, k, n) {                                       // chỗ đứng: vòng quanh tâm trại, tránh ô bị chặn
    for (let t = 0; t < 12; t++) {
      const ang = (k / Math.max(1, n)) * Math.PI * 2 + R() * 0.8, rr = c.r * (1.05 + R() * 0.45 + t * 0.05);   // canh vòng ngoài trại (giữa trại là lều, lửa)
      const x = c.x + Math.cos(ang) * rr, z = c.z + Math.sin(ang) * rr;
      if (free(x, z)) return [x, z];
    }
    return [c.x, c.z];
  }
  const ROLE_SCALE = { normal: 1, elite: 1.15, boss: 1.35, final: 1.6 };
  function make(c, kind, x, z, opt = {}) {
    if (c.realm != null) return makeRealm(c, kind, x, z, opt);
    const T = tier(c.depth), u = spawn(kind, x, z, { depth: c.depth, scale: T.scale * (opt.boss ? 1.25 : 1), ...opt });
    if (!u) return null;
    u.maxHp = u.hp = Math.round(u.hp * T.hp * (opt.boss ? 3 : 1));
    u.dmgMul = (u.dmgMul ?? 1) * T.dmg * (opt.boss ? 1.4 : 1);
    u.home = [x, z]; u.camp = c; u.skills = addKit([...(opt.skills ?? [])], kind, opt.boss ? "boss" : opt.summoned ? "normal" : c.depth > 0.5 ? "elite" : "normal").map((s) => ({ ...s, t: s.cd * (0.3 + R() * 0.5) }));
    if (opt.boss) u.boss = true;
    if (opt.name) u.name = opt.name;
    u.mkind = kind;
    c.units.push(u);
    return u;
  }
  // theo cảnh giới (power.js): máu, sát thương, chiêu, độ to, tốc độ
  function makeRealm(c, kind, x, z, opt) {
    const role = opt.role ?? (opt.boss ? "boss" : "normal");
    const base = Math.max(c.realm, LL.levelFloor?.() ?? -1);   // 12/12: tướng qua Hóa Thần -> trại mạnh lên theo tướng (rpg.js đặt levelFloor), không thì hết tu vi
    const L = Math.max(0, Math.min(MAX_STAGE, base + (opt.dL ?? 0) - (opt.summoned ? 1 : 0))), r = realmOf(L);
    const scale = (opt.scale ?? 1) * ROLE_SCALE[role] * (1 + r * 0.04);
    const u = spawn(kind, x, z, { depth: c.depth, ...opt, scale });
    if (!u) return null;
    const S = { hp: u.maxHp ?? u.hp, atk: u.atkSpec };
    const sk = [...(opt.skills ?? [])];
    addKit(sk, kind, role);                                         // chiêu riêng của loài trước, chiêu chung theo cảnh giới sau
    for (const s of skillsFor(role, L, u.atkSpec?.dmg ?? 15, { summon: opt.summonKind ?? c.members[0]?.[0] ?? kind, spit: true })) if (!sk.some((q) => q.type === s.type)) sk.push(s);
    const st = monsterStats(role, L, S, sk);
    u.maxHp = u.hp = st.hp;
    u.dmgMul = st.dmgMul;
    u.speed = (u.speed ?? 2.5) * Math.sqrt(SPEED[r]);
    u.home = [x, z]; u.camp = c; u.skills = sk.map((s) => ({ ...s, t: s.cd * (0.3 + R() * 0.5) }));
    u.realmL = L; u.role = role; u.mkind = kind;
    if (opt.boss || role === "boss" || role === "final") u.boss = true;
    if (opt.name) u.name = opt.name;
    else if (role === "elite") u.name = (u.name ?? kind) + " tinh anh";
    c.units.push(u);
    return u;
  }
  function build(c) {
    c.built = true;
    const list = c.members.flatMap(([kind, n, o]) => Array.from({ length: n }, () => [kind, o]));
    list.forEach(([kind, o], k) => { const [x, z] = place(c, k, list.length); make(c, kind, x, z, o); });
    if (c.boss) make(c, c.boss[0], c.x, c.z, { ...(c.boss[1] ?? {}), boss: true });
    const sc = c.units.find((u) => u.root.parent)?.root.parent; if (sc) MS.init(sc);   // hiệu ứng chiêu + bị động (nổ xác, sống lại, né)
  }
  function sleep(c, on) {
    c.awake = !on;
    for (const u of c.units) if (alive(u) && !u.raid) { u.root.visible = !on; u.asleep = on; if (on) { u.target = null; u.hp = u.maxHp; } }
  }

  // ---------- hiệu ứng chiêu (vòng báo trước, bóng hộ thể, lao húc) ----------
  const fx = [], dashes = [];
  const RING = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const BALL = new THREE.SphereGeometry(1, 16, 12);
  function warn(u, x, z, r, delay, color, then) {
    const scene = u.root.parent; if (!scene) return;
    const g = new THREE.Group(), y = heightAt(x, z) + 0.15;
    const mr = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }), md = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false });
    g.add(new THREE.Mesh(RING, mr), new THREE.Mesh(DISC, md));
    g.position.set(x, y, z); g.scale.setScalar(r);
    scene.add(g);
    fx.push({ g, t: 0, dur: delay, then, x, z, u, mats: [mr, md], fill: g.children[1] });
  }
  function bubble(u, dur) {
    const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.22, depthWrite: false }));
    const h = u.h ?? 2; m.scale.set(h * 0.6, h * 0.7, h * 0.6); m.position.y = h * 0.5;
    u.root.add(m); fx.push({ g: m, t: 0, dur, bubble: true, u });
  }
  // sát thương vùng: kẻ địch trong r quanh (x, z) · push: đẩy lùi (m) · stun: choáng (giây). combat.hit tự nhân dmgMul / buff của quái
  function hurtAt(u, x, z, r, dmg, push = 0, stun = 0) {
    if (!alive(u)) return;
    for (const o of units.list) {
      if (!alive(o) || o.owner === owner || o.owner === "wild" || o.kind === "building" || o.inside) continue;
      const p = o.root.position, d = Math.hypot(p.x - x, p.z - z);
      if (d > r + (o.r ?? 0.4)) continue;
      combat.hit(o, dmg, u);
      if (stun) o.stunT = Math.max(o.stunT ?? 0, stun);
      if (push && d > 0.1 && !o.held) { const k = push / d; p.x += (p.x - x) * k; p.z += (p.z - z) * k; if (o.ground != null) o.ground = heightAt(p.x, p.z); }
    }
  }
  function stepFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt;
      if (f.bubble) { f.g.material.opacity = 0.22 * (0.7 + 0.3 * Math.sin(f.t * 8)); if (f.t >= f.dur || !alive(f.u)) { f.g.removeFromParent(); f.g.material.dispose(); fx.splice(i, 1); } continue; }
      const k = Math.min(1, f.t / f.dur);
      f.fill.scale.setScalar(Math.max(0.01, k)); f.mats[0].opacity = 0.5 + 0.5 * Math.abs(Math.sin(f.t * 10));
      if (k >= 1) { f.g.removeFromParent(); f.mats.forEach((m) => m.dispose()); fx.splice(i, 1); if (alive(f.u)) f.then(f.x, f.z); }
    }
    for (let i = dashes.length - 1; i >= 0; i--) {
      const D = dashes[i]; D.t += dt;
      if (!alive(D.u)) { dashes.splice(i, 1); continue; }
      const k = Math.min(1, D.t / D.dur), P = D.u.root.position;
      P.x = D.from.x + (D.to.x - D.from.x) * k * 0.92; P.z = D.from.z + (D.to.z - D.from.z) * k * 0.92;
      D.u.stunT = Math.max(D.u.stunT ?? 0, 0.05);                       // đang lao: không tự đi / đánh
      if (k >= 1) { dashes.splice(i, 1); D.u.stunT = 0; hurtAt(D.u, P.x, P.z, 2.6, D.s.dmg ?? 30, D.s.push ?? 3, 0.4); combat.dust(P, 3); }
    }
  }

  // ---------- chiêu ----------
  const enemiesNear = (u, r) => units.list.filter((o) => alive(o) && o.owner !== owner && o.owner !== "wild" && o.kind !== "building" && o.root.position.distanceTo(u.root.position) < r);
  function cast(u, s) {
    const P = u.root.position, ud = u.obj.userData;
    if (MS.handles(s.type)) return MS.cast(u, s);
    switch (s.type) {
      case "slam": {
        const tg = enemiesNear(u, s.r ?? 6);
        if (!tg.length) return false;
        ud.onSkill?.("slam");
        combat.dust(P, s.r ?? 6); combat.popText?.(P, "Đập đất!", "#ffb050");
        setTimeout(() => { if (!alive(u)) return; for (const o of tg) { if (!alive(o)) continue; combat.hit(o, s.dmg ?? 25, u); o.stunT = Math.max(o.stunT ?? 0, s.stun ?? 1.2); } }, 450);
        return true;
      }
      case "roar": {
        ud.onSkill?.("roar");
        combat.popText?.(P, "Gầm!", "#ff6a40");
        for (const o of u.camp.units) if (alive(o) && o.root.position.distanceTo(P) < (s.r ?? 20)) { o.buff = s.buff ?? 1.5; o.buffT = s.dur ?? 8; }
        return true;
      }
      case "summon": {
        ud.onSkill?.("summon");
        combat.popText?.(P, "Gọi đồng bọn!", "#c080ff");
        for (let i = 0; i < (s.n ?? 2); i++) {
          const ang = R() * Math.PI * 2, x = P.x + Math.cos(ang) * 4, z = P.z + Math.sin(ang) * 4;
          if (!free(x, z)) continue;
          const m = make(u.camp, s.kind, x, z, { summoned: true });
          if (m && u.target) combat.attack([m], u.target);
        }
        return true;
      }
      case "heal": {
        if (u.hp > u.maxHp * 0.5) return false;
        ud.onSkill?.("heal");
        combat.heal(u, u.maxHp * (s.pct ?? 0.3));
        return true;
      }
      case "charge": {                                            // lao tới húc: chạy thẳng tới mục tiêu, trúng thì mất máu + bị đẩy lùi
        const tg = u.target; if (!alive(tg)) return false;
        const d = tg.root.position.distanceTo(P);
        if (d < (s.min ?? 5) || d > (s.max ?? 16)) return false;
        ud.onSkill?.("charge"); combat.popText?.(P, "Lao húc!", "#ff9a40");
        dashes.push({ u, s, from: P.clone(), to: tg.root.position.clone(), t: 0, dur: Math.max(0.25, d / 18) });
        return true;
      }
      case "rain": {                                              // mưa sao băng: n vòng đỏ quanh mục tiêu, 1,2 s sau nổ
        const tg = u.target; if (!alive(tg)) return false;
        ud.onSkill?.("rain"); combat.popText?.(P, "Mưa sao băng!", "#ff4a2a");
        const C = tg.root.position;
        for (let i = 0; i < (s.n ?? 4); i++) {
          const a = R() * Math.PI * 2, rr = i === 0 ? 0 : R() * (s.spread ?? 7);
          warn(u, C.x + Math.cos(a) * rr, C.z + Math.sin(a) * rr, s.r ?? 3.5, 1.2 + i * 0.15, 0xff3a1a, (x, z) => {
            hurtAt(u, x, z, s.r ?? 3.5, s.dmg ?? 30); combat.dust({ x, y: heightAt(x, z), z }, s.r ?? 3.5);
          });
        }
        return true;
      }
      case "nova": {                                              // sóng chấn động: vòng lan ra từ chân quái, ai còn trong vòng lúc nổ thì trúng + bị đẩy
        if (!enemiesNear(u, (s.r ?? 12) + 2).length) return false;
        ud.onSkill?.("nova"); combat.popText?.(P, "Sóng chấn động!", "#c070ff");
        warn(u, P.x, P.z, s.r ?? 12, 1.0, 0xa040ff, (x, z) => { hurtAt(u, x, z, s.r ?? 12, s.dmg ?? 40, 4, 0.8); combat.dust({ x, y: heightAt(x, z), z }, s.r ?? 12); });
        return true;
      }
      case "shield": {                                            // hộ thể: giảm sát thương nhận vào
        if (u.hp > u.maxHp * 0.85) return false;
        ud.onSkill?.("shield"); combat.popText?.(P, "Hộ thể!", "#9be7ff");
        u.shieldT = s.dur ?? 5; u.shieldK = s.k ?? 0.5;
        bubble(u, s.dur ?? 5);
        return true;
      }
      case "frenzy": {                                            // cuồng bạo khi máu thấp: sát thương tăng
        if (u.hp > u.maxHp * (s.below ?? 0.5)) return false;
        ud.onSkill?.("frenzy"); combat.popText?.(P, "Cuồng bạo!", "#ff2020");
        u.buff = Math.max(u.buff ?? 1, s.buff ?? 1.5); u.buffT = s.dur ?? 8;
        return true;
      }
      case "spit": {
        const tg = u.target;
        if (!alive(tg) || tg.root.position.distanceTo(P) > (s.range ?? 16)) return false;
        ud.onSkill?.("spit");
        const keep = u.atkSpec;                                   // bắn 1 phát bằng đạn của combat rồi trả cách đánh cũ
        u.atkSpec = { style: "shoot", shot: "orb", vi: "Phun", icon: "☄️", range: s.range ?? 16, dmg: (s.dmg ?? 18), cd: 0.1, speed: 26 };
        u.atk = null; combat.attack([u], tg);
        setTimeout(() => { u.atkSpec = keep; u.atk = null; }, 700);
        return true;
      }
    }
    return false;
  }

  // ---------- đột kích ----------
  let raidT = raid ? raid.first ?? 90 : Infinity;
  const raiders = [];
  const foes = () => units.list.filter((o) => alive(o) && o.owner === "player" && !o.inside && o.kind !== "building" && !o.held);
  function startRaid() {
    const F = foes(); if (!F.length) return false;
    let best = null, bd = Infinity, tgt = null;
    for (const c of camps) {
      if (c.cleared) continue;
      for (const o of F) { const d = Math.hypot(o.root.position.x - c.x, o.root.position.z - c.z); if (d > 50 && d < (raid?.range ?? 170) && d < bd) { bd = d; best = c; tgt = o; } }
    }
    if (!best) return false;
    if (!best.built) build(best);
    if (!best.awake) sleep(best, false);
    const pick = best.units.filter((u) => alive(u) && !u.raid && !u.boss).sort((p, q) => q.maxHp - p.maxHp).slice(0, raid?.n ?? 4);
    if (!pick.length) return false;
    for (const u of pick) { u.raid = true; u.raidGoal = tgt; u.raidT = 0; u.returning = false; u.root.visible = true; u.asleep = false; raiders.push(u); }
    combat.attack(pick, tgt);
    L.onRaid?.(best, pick, tgt);
    return true;
  }
  // mỗi 0,5 s: đang đánh thì thôi · không thì đánh quân ta gần nhất trong 30 m · không có ai thì đi về phía mục tiêu đột kích
  // (combat.js tự bỏ mục tiêu ở quá xa -> phải tự dẫn đường) · mục tiêu chết + không còn ai gần / quá 90 s: về trại
  function stepRaids() {
    for (let i = raiders.length - 1; i >= 0; i--) {
      const u = raiders[i];
      if (!alive(u)) { raiders.splice(i, 1); continue; }
      u.raidT += 0.5; u.root.visible = true; u.asleep = false;
      if (alive(u.target)) continue;
      const P = u.root.position; let n = null, nd = 30;
      for (const o of foes()) { const d = o.root.position.distanceTo(P); if (d < nd) { nd = d; n = o; } }
      if (n) { combat.attack([u], n); continue; }
      if (alive(u.raidGoal) && !u.raidGoal.held && u.raidT < 90) {
        const G = u.raidGoal.root.position;
        if (!u.path.length || !u.raidAt || u.raidAt.distanceTo(G) > 10) { u.raidAt = G.clone(); units.moveTo([u], G.clone()); }
        continue;
      }
      u.raid = false; u.raidGoal = null; raiders.splice(i, 1);          // hết việc: leash đưa về trại
    }
  }

  let scanT = 0;
  function update(dt) {
    stepFx(dt); MS.update(dt);
    if (raid && (raidT -= dt) <= 0) { raidT = raid.every ?? 150; startRaid(); }
    for (const c of camps) if (c.awake) for (const u of c.units) {
      if (!alive(u) || !u.skills.length) continue;
      if (u.shieldT > 0) u.shieldT -= dt;
      for (const s of u.skills) s.t -= dt;
      if (!u.target || u.stunT > 0) continue;
      const s = u.skills.find((q) => q.t <= 0);
      if (s && cast(u, s)) { s.t = s.cd; if (globalThis.MSLOG) console.log("PROBE chiêu", u.name, s.type); } else if (s) s.t = 1;
    }
    if ((scanT -= dt) > 0) return;
    scanT = 0.5;
    stepRaids();
    const F = focus();
    for (const c of camps) {
      if (c.cleared && !c.built) continue;                              // trại đã dẹp từ ván trước
      const dc = Math.hypot(F.x - c.x, F.z - c.z);
      const near = units.list.some((o) => o.owner === "player" && alive(o) && Math.hypot(o.root.position.x - c.x, o.root.position.z - c.z) < leash + c.r + 30);
      if (!c.awake && (dc < wakeR || near)) { if (!c.built) build(c); sleep(c, false); }
      else if (c.awake && dc > sleepR && !near && !c.units.some((u) => alive(u) && u.target)) sleep(c, true);
      if (!c.awake) {                                                   // trại ngủ nhưng heo đã bị giết hết (vd đi đột kích rồi chết) -> vẫn tính là dẹp
        if (c.built && c.units.length && !c.cleared && !c.units.some(alive)) { c.cleared = true; c.clearT = c.respawn; L.onCleared?.(c); }
        continue;
      }
      let living = 0;
      const fight = c.units.find((u) => alive(u) && u.target && !u.returning)?.target;   // 1 con đang đánh: cả trại cùng xông vào
      for (const u of c.units) {
        if (!alive(u)) continue;
        living++;
        if (fight && !u.target && !u.returning && alive(fight)) combat.attack([u], fight);
        if (u.raid) continue;                                           // đang đột kích: không kéo về trại
        const [hx, hz] = u.home, P = u.root.position, away = Math.hypot(P.x - hx, P.z - hz);
        if (away > leash + c.r && !u.returning) { u.target = null; u.returning = true; units.moveTo([u], new THREE.Vector3(hx, 0, hz)); }   // đuổi xa quá: về trại
        else if (u.returning) { if (away < 3) { u.returning = false; u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.5); } else u.target = null; }
      }
      if (!living && c.units.length && !c.cleared) { c.cleared = true; c.clearT = c.respawn; L.onCleared?.(c); }
      if (c.cleared && c.respawn > 0 && (c.clearT -= 0.5) <= 0 && dc > sleepR) { c.cleared = false; c.built = false; c.units = []; c.awake = false; }   // hồi sinh trại khi máy quay đi xa
    }
  }
  const stats = () => ({ camps: camps.length, awake: camps.filter((c) => c.awake).length, built: camps.filter((c) => c.built).length, alive: camps.reduce((n, c) => n + c.units.filter(alive).length, 0) });
  const L = { add, update, camps, stats, onCleared: null, onRaid: null, tier, raiders, startRaid, cast, levelFloor: null };
  LL = L;   // cast(u, s): tung chiêu ngay (trang thử)
  return L;
}
