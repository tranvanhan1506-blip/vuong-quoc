// Sinh quân + lò rèn cho map chiến thuật: mỗi nhà có hàng chờ (tối đa 5), trả tiền lúc bấm, huỷ thì hoàn tiền.
//   const prod = createProduction({ scene, units, build, bank, combat, heightAt, fow, lod, gather, nav, owner, tribe });
//   prod.menu(u) -> danh sách nút lệnh cho nhà u (sinh quân / nghiên cứu) · prod.cancel(u, i) · prod.setRally(u, point | node)
//   prod.update(dt) · prod.pop() -> số chỗ đang dùng · prod.describe(u) -> HTML hàng chờ · prod.train(b, key) (tộc máy cũng gọi)
//   makeUnit(key, { scene, units, heightAt, x, z, seed, rot, owner, tribe }) -> tạo 1 quân (dùng cả cho quân ban đầu)
//   Bảng quân mở rộng được (tribes.js thêm quân riêng của từng bộ tộc):
//     UNIT_TYPES[key] = { vi, icon, from: nhà sinh ra, cost, time, req: cấp nhà chính, pop, tip }
//     PERSON[key] = { outfit, weapon, hp, role, armor, shield, bonus, range, dmg }   (người đi bộ, weapons.js; range / dmg: chỉnh riêng)
//     MOUNT[key]  = { animal, outfit, weapon, hp, speed, armor, atk }               (người cưỡi thú: ngựa, lạc đà, nai...)
//     BEAST[key]  = { animal, hp, atk }                                               (thú chiến: tên khác loài, vd "bear" -> gấu chiến)
//   UNIT_TYPES gốc (Vương quốc): nông dân, lính giáo, lính khiên kiếm, cung thủ, kiểm lâm, kỵ binh, sói, sư tử, tê giác, voi, xe jeep, xe tải, xe buýt
import { THREE } from "../../lib3d/core.js";
import { randomPerson, standAt } from "../../lib3d/characters.js";
import { equip, equipShield, WEAPONS } from "./weapons.js";
import { makeAnimal } from "../../lib3d/animals.js";
import "../../lib3d/wildlife.js";
import { placeVehicle } from "../../lib3d/vehicles.js";
import { paladins, makePaladin, shieldColorOf } from "./paladin_crowd.js";
import { peasants, makePeasant } from "./peasant_crowd.js";
import { archers, makeArcher } from "./archer_crowd.js";

export const UNIT_TYPES = {
  farmer:    { vi: "Nông dân nam", icon: "👨‍🌾", from: "hall", cost: { food: 50 }, time: 12, req: 1, tip: "Giỏi chặt gỗ, đào vàng / đá / linh thạch, xây nhà, xẻ thịt (+25%) · làm ruộng, hái thuốc chậm (-40%)" },
  farmer_f:  { vi: "Nông dân nữ", icon: "👩‍🌾", from: "hall", cost: { food: 50 }, time: 12, req: 1, tip: "Giỏi làm ruộng, ruộng linh thảo, hái thuốc (+25%) · chặt gỗ, đào mỏ, xây nhà chậm (-40%)" },
  spearman:  { vi: "Lính giáo", icon: "🔱", from: "barracks", cost: { food: 50, wood: 25 }, time: 15, req: 1, tip: "Khắc thú húc và kỵ binh (sát thương x2,5)" },
  pikeman:   { vi: "Lính thương", icon: "⚜️", from: "barracks", cost: { food: 55, wood: 40 }, time: 17, req: 2, tip: "Thương dài cầm 2 tay, đánh xa 3,4 m - khắc kỵ binh và thú húc (x3), không khiên" },
  swordsman: { vi: "Lính khiên kiếm", icon: "🛡️", from: "barracks", cost: { food: 60, gold: 25 }, time: 18, req: 3, tip: "Máu trâu, giáp dày - giữ cổng" },
  archer:    { vi: "Cung thủ", icon: "🏹", from: "range", cost: { food: 30, wood: 45 }, time: 15, req: 2, tip: "Bắn xa 22 m, máu yếu" },
  ranger:    { vi: "Kiểm lâm", icon: "👮", from: "range", cost: { food: 60, gold: 50 }, time: 20, req: 4, tip: "Súng gây mê, bắn xa 30 m" },
  cavalry:   { vi: "Kỵ binh", icon: "🐎", from: "stable", cost: { food: 80, gold: 40 }, time: 22, req: 3, tip: "Rất nhanh, lấy đà xung phong" },
  wolf:      { vi: "Sói", icon: "🐺", from: "pen", cost: { food: 60 }, time: 12, req: 2, tip: "Nhanh, cắn liên tục" },
  lion:      { vi: "Sư tử", icon: "🦁", from: "pen", cost: { food: 120 }, time: 18, req: 2, tip: "Vồ mồi từ xa" },
  rhino:     { vi: "Tê giác", icon: "🦏", from: "pen", cost: { food: 160, gold: 40 }, time: 22, req: 3, tip: "Lấy đà húc văng" },
  elephant:  { vi: "Voi", icon: "🐘", from: "pen", cost: { food: 220, gold: 60 }, time: 28, req: 4, pop: 2, tip: "Giậm chân trúng cả đám (2 chỗ ở)" },
  jeep:      { vi: "Xe jeep kiểm lâm", icon: "🚓", from: "garage", cost: { wood: 120, gold: 100 }, time: 25, req: 5, pop: 0, tip: "4 chỗ, chạy nhanh" },
  truck:     { vi: "Xe tải chở quân", icon: "🚚", from: "garage", cost: { wood: 150, gold: 120 }, time: 30, req: 5, pop: 0, tip: "8 chỗ" },
  bus:       { vi: "Xe buýt", icon: "🚌", from: "garage", cost: { wood: 200, gold: 150 }, time: 35, req: 5, pop: 0, tip: "14 chỗ" },
};
export const RESEARCH = {
  weapon: { vi: "Rèn vũ khí", icon: "🗡️", tip: "+15% sát thương cho người và kỵ binh mỗi cấp",
            levels: [null, { cost: { food: 100, gold: 50 }, time: 25, req: 2 }, { cost: { food: 200, gold: 120 }, time: 35, req: 3 }, { cost: { food: 300, gold: 200 }, time: 45, req: 4 }] },
  armor:  { vi: "Rèn giáp", icon: "🧥", tip: "-12% sát thương nhận vào cho người và kỵ binh mỗi cấp",
            levels: [null, { cost: { food: 100, stone: 60 }, time: 25, req: 2 }, { cost: { food: 200, stone: 120 }, time: 35, req: 3 }, { cost: { food: 300, stone: 200, gold: 100 }, time: 45, req: 4 }] },
};
export const PERSON = {
  farmer:    { outfit: "farmer", weapon: "bow", hp: 50, role: "farmer", gender: "m" },
  farmer_f:  { outfit: "farmer", weapon: "bow", hp: 45, role: "farmer", gender: "f" },
  spearman:  { outfit: "spearman", weapon: "spear", hp: 90, bonus: { charge: 2.5, mounted: 2.5 } },
  pikeman:   { outfit: "spearman", weapon: "spear", hp: 80, range: 3.4, dmg: 16, bonus: { charge: 3, mounted: 3 } },
  swordsman: { outfit: "swordsman", weapon: "sword", hp: 140, armor: 0.7, shield: true },
  archer:    { outfit: "archer", weapon: "bow", hp: 55 },
  ranger:    { outfit: "ranger", weapon: "rifle", hp: 70 },
};
export const MOUNT = {
  cavalry: { animal: "horse", outfit: "cavalry", weapon: "spear", hp: 150, speed: 8, armor: 0.85,
             atk: { style: "charge", vi: "Xung phong", icon: "🐎", range: 1.8, dmg: 14, cd: 1.2, charge: { min: 6, max: 30, dmg: 34, push: 3 } } },
};
export const BEAST = {};
// quân dùng mô hình Paladin (paladin_crowd.js) khi đã tải (await loadPaladins() ở trang game); chưa tải thì dùng người dựng code như cũ
export const PALADIN = { swordsman: "sword", spearman: "spear", pikeman: "pike" };   // loại lính -> vũ khí của mô hình Paladin
const VEHICLE = { jeep: ["police", 4], truck: ["box", 8], bus: ["bus", 14] };
// nông dân dùng mô hình Mixamo Peasant (peasant_crowd.js) khi đã tải (await loadPeasants()); phe máy áo tím.
// NAM / NỮ (2026-11-21): việc sở trường +25%, trái nghề -40% (gather.js mulOf, build.js) - nam: gỗ, vàng, đá, linh thạch, xẻ thịt, xây · nữ: ruộng, linh thảo
export const PEASANT = { farmer: "m", farmer_f: "f" };

// ---------- Tạo 1 quân ----------
export function makeUnit(key, { scene, units, heightAt, x, z, seed = 1, rot = 0, owner = "player", tribe = null }) {
  const T = UNIT_TYPES[key], y = heightAt(x, z);
  const done = (u) => { u.ukey = key; u.tribe = tribe?.key ?? null; tribe?.apply?.(u, key); return u; };
  if (PERSON[key] && PALADIN[key] && paladins()) {           // lính kiếm / giáo + khiên: mô hình Paladin vẽ hàng loạt (Vương quốc áo xanh / phe khác: hắc kỵ sĩ)
    const S = PERSON[key], p = makePaladin({ kit: owner === "player" ? "kingdom" : "dark", weapon: PALADIN[key], shield: shieldColorOf(owner) });
    p.userData.vi = T.vi;
    p.position.set(x, y, z); p.rotation.y = rot;
    scene.add(p);
    const u = units.add(p, { kind: "person", name: T.vi, icon: T.icon, hp: S.hp, owner, radius: 0.5 });
    const W = WEAPONS[S.weapon];
    u.atkSpec = { style: "melee", vi: W.vi, icon: W.icon, range: S.range ?? W.range, dmg: S.dmg ?? W.dmg, cd: S.cd ?? W.cd, bonus: S.bonus };
    u.role = S.role ?? "soldier"; u.h = 1.85;
    if (S.armor) u.armor = S.armor;
    return done(u);
  }
  if (key === "archer" && archers()) {                         // lính cung thủ: Erika Archer vẽ hàng loạt (archer_crowd.js), phe máy áo tím
    const S = PERSON[key], p = makeArcher({ kit: owner === "player" ? "kingdom" : "ai" });
    p.userData.vi = T.vi;
    p.position.set(x, y, z); p.rotation.y = rot;
    scene.add(p);
    const u = units.add(p, { kind: "person", name: T.vi, icon: T.icon, hp: S.hp, owner, radius: 0.45 });
    const W = WEAPONS[S.weapon];
    u.atkSpec = { style: "shoot", vi: W.vi, icon: W.icon, range: S.range ?? W.range, dmg: S.dmg ?? W.dmg, cd: S.cd ?? W.cd, shot: W.shot, speed: W.speed, bonus: S.bonus };
    u.role = S.role ?? "soldier"; u.h = 1.75;
    return done(u);
  }
  if (PERSON[key] && PEASANT[key] && peasants()) {           // nông dân nam / nữ: mô hình Mixamo vẽ hàng loạt
    const S = PERSON[key], p = makePeasant({ gender: PEASANT[key], kit: owner === "player" ? "kingdom" : "ai" });
    p.userData.vi = T.vi;
    p.position.set(x, y, z); p.rotation.y = rot;
    scene.add(p);
    const u = units.add(p, { kind: "person", name: T.vi, icon: T.icon, hp: S.hp, owner, radius: 0.45 });
    const W = WEAPONS[S.weapon];
    u.atkSpec = { style: "shoot", vi: W.vi, icon: W.icon, range: W.range, dmg: W.dmg, cd: W.cd, shot: W.shot, speed: W.speed };
    u.role = S.role; u.gender = S.gender; u.h = 1.75;
    return done(u);
  }
  if (PERSON[key]) {
    const S = PERSON[key], p = randomPerson(seed, { outfit: S.outfit, age: "adult", gender: S.gender ?? null });
    p.userData.vi = T.vi;
    equip(p, S.weapon);
    if (S.shield) equipShield(p);
    standAt(p, x, y, z);
    p.rotation.y = rot;
    scene.add(p);
    const u = units.add(p, { kind: "person", name: T.vi, icon: T.icon, hp: S.hp, owner });
    const W = WEAPONS[S.weapon];
    u.atkSpec = { style: W.shot ? "shoot" : "melee", vi: S.wvi ?? W.vi, icon: W.icon, range: S.range ?? W.range, dmg: S.dmg ?? W.dmg, cd: S.cd ?? W.cd, shot: W.shot, speed: W.speed, bonus: S.bonus };
    u.role = S.role ?? "soldier";
    if (S.gender) u.gender = S.gender;
    if (S.armor) u.armor = S.armor;
    return done(u);
  }
  if (MOUNT[key]) {                                            // thú cưỡi + người cưỡi cầm vũ khí
    const S = MOUNT[key], h = makeAnimal(S.animal, { seed });
    const hb = new THREE.Box3().setFromObject(h);
    const rider = randomPerson(seed + 7, { outfit: S.outfit, age: "adult" });
    equip(rider, S.weapon);
    rider.userData.setPose("ride");
    rider.position.set(S.riderX ?? -0.05, hb.max.y * (S.seat ?? 0.62) + rider.userData.legLen * 0.25, 0);
    rider.userData.weapon.ready(true);
    h.add(rider);
    h.position.set(x, y, z);
    h.rotation.y = rot;
    scene.add(h);
    const u = units.add(h, { kind: "animal", name: T.vi, icon: T.icon, hp: S.hp, speed: S.speed, owner });
    u.atkSpec = { ...S.atk };
    Object.assign(u, { mounted: true, armor: S.armor ?? 0.85, role: "soldier", rider });
    return done(u);
  }
  if (VEHICLE[key]) {
    const [vk, seats] = VEHICLE[key], v = placeVehicle({ key: vk }, scene, rot);
    v.parent.position.set(x, y, z);
    v.userData.vi = T.vi;
    const u = units.add(v, { kind: "vehicle", seats, name: T.vi, owner });
    return done(u);
  }
  const B = BEAST[key];                                        // thú chiến
  const a = makeAnimal(B?.animal ?? key, { seed });
  if (B?.scale) a.scale.multiplyScalar(B.scale);
  a.position.set(x, y, z);
  a.rotation.y = rot;
  scene.add(a);
  const u = units.add(a, { kind: "animal", name: T.vi, owner, hp: B?.hp ?? null });
  if (B?.atk) u.atkSpec = { ...B.atk };
  u.role = "beast";
  return done(u);
}

export function createProduction({ scene, units, build, bank, combat, heightAt, fow = null, lod = null, gather = null, nav = null, onSpawn = null, onChange = null, owner = "player", tribe = null }) {
  let seed = owner === "player" ? 500 : 5000 + owner.charCodeAt(2) * 1000;
  const done = { weapon: 0, armor: 0 };
  combat.mods[owner] = { dmg: 1, armor: 1 };
  const changed = () => onChange && onChange();
  const allowed = (key) => !tribe || tribe.units.includes(key);
  const costOf = (key) => tribe?.cost?.(key, UNIT_TYPES[key].cost) ?? UNIT_TYPES[key].cost;
  const smith = tribe?.smith ?? 1;                              // Vương quốc: lò rèn mạnh hơn

  const popOf = (u) => (u.kind === "building" || u.kind === "vehicle" || u.garrison ? 0 : UNIT_TYPES[u.ukey]?.pop ?? 1);   // lính gác thành (fortguard.js): không tính dân số
  const pop = () => units.list.reduce((s, u) => s + (u.owner === owner && !u.dead && !u.hero ? popOf(u) : 0), 0);
  function mods() {
    const M = combat.mods[owner];
    M.dmg = 1 + 0.15 * smith * done.weapon;
    M.armor = Math.max(0.45, 1 - 0.12 * smith * done.armor);
  }

  function lockOf(b, req) {
    if (b.site) return "Nhà đang xây";
    if (req > build.hallLevel) return `Cần nhà chính cấp ${req}`;
    return null;
  }
  // danh sách quân nhà b sinh được (theo bộ tộc)
  const trainable = (b) => Object.keys(UNIT_TYPES).filter((k) => UNIT_TYPES[k].from === b.bkey && allowed(k));
  function menu(b) {
    const out = [], q = b.queue || [];
    trainable(b).forEach((key) => {
      const T = UNIT_TYPES[key], n = q.filter((x) => x.key === key).length, cost = costOf(key);
      out.push({
        id: "train-" + key, icon: T.icon, label: T.vi, cost, tip: T.tip, lock: lockOf(b, T.req), poor: !bank.can(cost),
        badge: n || "", progress: q[0]?.key === key ? q[0].t / q[0].dur : 0, show: () => true, run: () => train(b, key),
      });
    });
    if (b.bkey === "smithy") Object.entries(RESEARCH).forEach(([key, R]) => {
      const lv = done[key] + 1, L = R.levels[lv], busy = q.find((x) => x.research === key);
      if (!L) { out.push({ id: "res-" + key, icon: R.icon, label: `${R.vi} (tối đa)`, lock: "Đã rèn tối đa", show: () => true, run: () => {} }); return; }
      out.push({
        id: "res-" + key, icon: R.icon, label: `${R.vi} cấp ${lv}`, cost: L.cost, tip: R.tip, poor: !bank.can(L.cost),
        lock: busy ? "Đang rèn" : lockOf(b, L.req), progress: busy && q[0] === busy ? busy.t / busy.dur : 0, show: () => true, run: () => research(b, key),
      });
    });
    return out;
  }
  function train(b, key) {
    const T = UNIT_TYPES[key], cost = costOf(key);
    b.queue ??= [];
    if (b.queue.length >= 5) { bank.notify("Hàng chờ đã đầy (5)", "warn"); return false; }
    if (lockOf(b, T.req)) return false;
    if (!bank.pay(cost)) return false;
    b.queue.push({ key, t: 0, dur: T.time, cost });
    changed();
    return true;
  }
  function research(b, key) {
    const lv = done[key] + 1, L = RESEARCH[key].levels[lv];
    b.queue ??= [];
    if (!L || b.queue.find((x) => x.research === key) || b.queue.length >= 5) return false;
    if (lockOf(b, L.req)) return false;
    if (!bank.pay(L.cost)) return false;
    b.queue.push({ research: key, t: 0, dur: L.time, cost: L.cost });
    changed();
    return true;
  }
  function cancel(b, i) {
    const it = b.queue?.[i];
    if (!it) return;
    b.queue.splice(i, 1);
    bank.refund(it.cost);
    changed();
  }
  function setRally(b, point, node = null) { b.rally = { x: point.x, z: point.z, node }; }

  // chỗ ra quân: trước cửa nhà (+z của nhà), tìm ô trống
  function exitPoint(b) {
    const rot = b.root.rotation.y, P = b.root.position, d = (b.d ?? 6) / 2 + 2;
    for (let k = 0; k < 16; k++) {
      const a = Math.PI / 2 - rot + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, dd = d + Math.floor(k / 6) * 2;
      const x = P.x + Math.cos(a) * dd, z = P.z + Math.sin(a) * dd;
      if (!nav || !nav.isBlocked(x, z)) return [x, z, -a];
    }
    return [P.x, P.z + d, 0];
  }
  let warnT = 0;
  function update(dt) {
    warnT -= dt;
    for (const b of build.list) {
      const q = b.queue;
      if (!q || !q.length || b.site || b.dead || b.custom) continue;   // b.custom: nhà có hàng chờ riêng (Luyện Đan Phòng... - cultivation.js)
      const it = q[0];
      if (it.research) {
        it.t += dt;
        if (it.t >= it.dur) {
          q.shift();
          done[it.research]++;
          mods();
          bank.notify(`⚒️ ${RESEARCH[it.research].vi} xong cấp ${done[it.research]}!`);
          changed();
        }
        continue;
      }
      if (!it.key) continue;
      const T = UNIT_TYPES[it.key];
      if (it.t < it.dur) it.t += dt;
      if (it.t < it.dur) continue;
      if (!bank.roomFor(T.pop ?? 1)) { if (warnT <= 0) { bank.notify("👥 Hết chỗ ở - xây thêm chòi!", "warn"); warnT = 8; } continue; }
      q.shift();
      const [x, z, rot] = exitPoint(b);
      const u = makeUnit(it.key, { scene, units, heightAt, x, z, seed: seed++, rot, owner, tribe });
      fow && fow.apply(u.root);
      lod && lod.add(u.obj);
      bank.refresh();
      onSpawn && onSpawn(u, b);
      if (b.rally) {
        if (b.rally.node && u.role === "farmer" && gather && gather.nodes.includes(b.rally.node)) gather.assign([u], b.rally.node);
        else units.moveTo([u], new THREE.Vector3(b.rally.x, 0, b.rally.z));
      }
      changed();
    }
  }

  function describe(b) {
    const q = (b.queue || []).filter((it) => it.key || it.research);
    const parts = [];
    if (q.length) parts.push(`Hàng chờ: ${q.map((it, i) => `<button type="button" class="hud-q" data-cancel="${i}" title="Bấm để huỷ, hoàn tiền">${it.research ? RESEARCH[it.research].icon : UNIT_TYPES[it.key].icon}${i === 0 ? `<i style="width:${Math.round((it.t / it.dur) * 100)}%"></i>` : ""}</button>`).join("")}`);
    if (b.rally) parts.push("🚩 Có điểm tập trung (chuột phải lên đất để đổi)");
    else if (trainable(b).length) parts.push("Chuột phải lên đất / mỏ / ruộng: đặt điểm tập trung");
    if (b.bkey === "smithy") parts.push(`🗡️ Vũ khí cấp ${done.weapon} · 🧥 Giáp cấp ${done.armor}`);
    return parts.join("<br>");
  }

  // nạp ván đã lưu: các cấp đã rèn
  function restore(d) {
    Object.assign(done, d);
    mods();
  }
  return { menu, train, research, cancel, setRally, update, describe, pop, restore, trainable, costOf, owner, get done() { return done; } };
}
