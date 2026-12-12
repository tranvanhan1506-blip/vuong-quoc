// Bộ não cho 1 bộ tộc máy trên map chiến thuật: tự cho nông dân đi làm, tự xây nhà, sinh quân, nâng nhà chính,
// có địch tới gần làng thì cả quân ra đánh, đủ quân thì kéo đi đánh làng gần nhất (làng mình hoặc tộc máy khác).
//   const ai = createAiTribe({ owner, tribe, site, units, build, prod, bank, gather, heroes, cult, combat, rivals, onEvent });
//     site: { x, z, work } (tâm làng, hướng khu làm ăn) · rivals() -> [{ owner, hall, vi }] các làng khác còn sống
//     onEvent(chữ, "warn") -> báo cho người chơi (vd tộc máy kéo quân tới làng mình)
//   ai.update(dt) mỗi khung hình · ai.dead -> nhà chính đã bị phá · ai.save() / ai.load(d)
//   Tuỳ chọn thêm (2026-11-20, aikingdom.js): maxSoldiers (40), maxFarmers (22), firstAttack (giây, mặc định 540..720), onLaunch(team, đích) -> tướng dẫn quân
//   Anh hùng tộc máy tự tu luyện chậm (cultivation.js nhân 0,6), tự đột phá bình cảnh, tự dùng chiêu (heroes.js ai: true).
import { THREE } from "../../lib3d/core.js";
import { BUILDINGS } from "./build.js";
import { UNIT_TYPES } from "./production.js";
import { xpNeed } from "./cultivation.js";

const NEED = { food: 1.25, wood: 1.15, stone: 0.6, gold: 0.8 };       // nông dân chia việc theo tỉ lệ này

export function createAiTribe({ owner, tribe, site, units, build, prod, bank, gather, heroes, cult, combat, rivals = () => [], onEvent = null, maxSoldiers = 40, maxFarmers = 22, firstAttack = null, onLaunch = null }) {
  const S = { t: 0, think: 2, attackT: firstAttack ?? 540 + Math.random() * 180, wave: 0, dead: false, raid: null };
  const C = new THREE.Vector3(site.x, 0, site.z);
  const dist = (o, p) => Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z);
  const mine = () => units.list.filter((u) => u.owner === owner && !u.dead && !u.inside && u.kind !== "building");
  const count = (key, done = false) => build.list.filter((b) => b.bkey === key && !b.dead && (!done || !b.site)).length;
  const idle = (u) => !u.task && !u.path.length && !u.target;

  // ---------- nông dân ----------
  function economy(farmers) {
    const sites = build.list.filter((b) => b.site && !b.dead);
    sites.forEach((s) => {                                           // công trường không ai xây -> gọi 2 người
      if (farmers.some((u) => u.task?.build === s)) return;
      const free = farmers.filter((u) => !u.task?.build).sort((a, b) => (a.gender === "f") - (b.gender === "f") || dist(a, s.root.position) - dist(b, s.root.position)).slice(0, 2);   // nam xây trước
      if (free.length) build.assign(free, s);
    });
    const busy = { food: 0, wood: 0, stone: 0, gold: 0, herb: 0 };
    farmers.forEach((u) => { const r = u.task?.gather?.res; if (r in busy) busy[r]++; });
    const anyF = farmers.some((u) => u.gender === "f");
    farmers.filter(idle).forEach((u) => {
      let res = "food", best = 1e9;
      const F = u.gender === "f";
      for (const r in NEED) {
        if (anyF && u.gender && F !== (r === "food" || r === "herb")) continue;   // có nữ: nữ lo ruộng / thuốc, nam lo gỗ / đá / vàng
        const k = (busy[r] + 1) / NEED[r] + bank.has(r) / 800; if (k < best) { best = k; res = r; }
      }
      if (busy.herb < count("herbfield", true) && (!anyF || F)) res = "herb";
      const node = pick(res, u) ?? (F ? pick("food", u) ?? pick("wood", u) : pick("wood", u) ?? pick("food", u));
      if (node && gather.assign([u], node)) busy[node.res] = (busy[node.res] ?? 0) + 1;
    });
  }
  function pick(res, u) {
    let best = null, bd = 260;
    for (const n of gather.nodes) {
      if (n.res !== res || n.amount <= 0 && n.kind !== "field") continue;
      if (n.kind === "field" && n.owner !== owner) continue;
      if (n.kind === "carcass") continue;
      if (n.workers.size >= (n.max && n.kind === "field" ? 2 : 3)) continue;
      const d = Math.hypot(n.x - site.x, n.z - site.z);
      if (d > 260) continue;
      const du = Math.hypot(n.x - u.root.position.x, n.z - u.root.position.z);
      if (du < bd) { bd = du; best = n; }
    }
    return best;
  }

  // ---------- xây nhà ----------
  function want(farmers, pop, popMax) {
    const lv = build.hallLevel, have = (k) => count(k);
    const list = [];
    if (popMax - pop < 6 && popMax < 100) list.push("house");
    if (have("barracks") < 1) list.push("barracks");
    if (have("field") < 4) list.push("field");
    if (have("house") < 3) list.push("house");
    if (have("range") < 1) list.push("range");
    if (lv >= 2 && have("smithy") < 1) list.push("smithy");
    if (lv >= 2 && have("pen") < 1) list.push("pen");
    if (lv >= 3 && have("stable") < 1) list.push("stable");
    if (have("tower") < 2 + lv) list.push("tower");
    if (lv >= 2 && have("herbfield") < 1) list.push("herbfield");
    if (lv >= 2 && have("alchemy") < 1) list.push("alchemy");
    if (lv >= 3 && have("barracks") < 2) list.push("barracks");
    if (have("house") < 6 + lv * 2) list.push("house");
    return list.filter((k) => build.menuKeys.includes(k) && (BUILDINGS[k].req ?? 1) <= lv);
  }
  function spot(key) {
    const T = BUILDINGS[key], far = T.walk;                          // ruộng: ra khu làm ăn; nhà khác: trong tường
    for (let i = 0; i < 40; i++) {
      let a, d;
      if (far) { a = site.work + (Math.random() - 0.5) * 1.3; d = 100 + Math.random() * 50; }
      else if (key === "tower") { a = Math.random() * Math.PI * 2; d = 70 + Math.random() * 8; }
      else { a = Math.random() * Math.PI * 2; d = 22 + Math.random() * 54; }
      const x = Math.round(site.x + Math.cos(a) * d), z = Math.round(site.z + Math.sin(a) * d), rot = Math.round(Math.random() * 8) * (Math.PI / 4);
      if (build.fits(key, x, z, rot)) return { x, z, rot };
    }
    return null;
  }
  function construct(farmers, pop, popMax) {
    if (build.list.filter((b) => b.site && !b.dead).length >= 2 || !farmers.length) return;
    for (const key of want(farmers, pop, popMax)) {
      if (!bank.can(BUILDINGS[key].cost)) continue;
      const p = spot(key);
      if (!p) continue;
      const who = farmers.filter((u) => !u.task?.build).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 2);
      build.placeAt(key, p.x, p.z, p.rot, who);
      return;
    }
  }

  // ---------- sinh quân, rèn, lên cấp ----------
  function train(farmers, soldiers) {
    const hall = build.hall, lv = build.hallLevel;
    const target = Math.min(maxFarmers, 8 + lv * 3);
    const fem = farmers.filter((u) => u.gender === "f").length;
    if (farmers.length < target && (hall.queue?.length ?? 0) < 2) prod.train(hall, tribe.farmerF && fem < (farmers.length + 1) * 0.4 ? tribe.farmerF : tribe.farmer);   // ~6 nam / 4 nữ
    build.list.forEach((b) => {
      if (b.site || b.dead || b === hall || (b.queue?.length ?? 0) >= 2) return;
      if (b.bkey === "smithy") { ["weapon", "armor"].forEach((k) => { if (Math.random() < 0.3) prod.research(b, k); }); return; }
      const keys = prod.trainable(b).filter((k) => tribe.soldiers.includes(k) && (UNIT_TYPES[k].req ?? 1) <= lv);
      if (!keys.length) return;
      if (soldiers.length >= maxSoldiers) return;
      prod.train(b, keys[Math.floor(Math.random() * keys.length)]);
    });
    // nhà chính lên cấp theo thời gian (không quá nhanh để người chơi kịp trở tay)
    const U = build.upgradeInfo(hall);
    if (U && !U.max && !U.lock && !hall.upgrading && S.t > lv * 300 && bank.can(U.cost)) build.upgrade(hall);
    // tường tháp lên cấp
    if (lv >= 3 && Math.random() < 0.1) {
      const tw = build.list.find((b) => b.bkey === "tower" && !b.site && !b.upgrading && b.level < lv - 1);
      if (tw) { const I = build.upgradeInfo(tw); if (I && !I.max && !I.lock && bank.can(I.cost)) build.upgrade(tw); }
    }
  }

  // ---------- đánh nhau ----------
  const isThreat = (o) => !o.dead && !o.inside && o.owner !== owner && o.owner !== "wild" && o.kind !== "building" && !o.boss || (o.owner === "wild" && o.target?.owner === owner);
  function defend(fighters) {
    let threat = null, bd = 120;
    for (const o of units.list) {
      if (!isThreat(o)) continue;
      const d = Math.hypot(o.root.position.x - site.x, o.root.position.z - site.z);
      if (d < bd) { bd = d; threat = o; }
    }
    if (!threat) return false;
    const free = fighters.filter((u) => !u.target || u.target.dead);
    if (free.length) combat.attack(free, threat);
    return true;
  }
  function launch(fighters) {
    const foes = rivals().filter((r) => r.hall && !r.hall.dead).sort((a, b) => dist(a.hall, C) - dist(b.hall, C));
    if (!foes.length) return;
    const tgt = foes[Math.random() < 0.75 ? 0 : Math.min(1, foes.length - 1)];
    const team = fighters.filter((u) => !u.hero || Math.random() < 0.75);
    if (!team.length) return;
    S.raid = { owner: tgt.owner, hall: tgt.hall, team, n0: team.length };
    // hành quân cùng nhịp: cả đội đi bằng tốc độ người chậm nhất (tướng không chạy trước bỏ lính lại) - gần làng địch mới chạy hết sức
    const v = Math.min(...team.map((u) => u.speed));
    team.forEach((u) => { u.march = true; u.speed0 ??= u.speed; u.speed = v; });
    units.moveTo(team, tgt.hall.root.position);
    S.wave++;
    onLaunch?.(team, tgt, S.wave);
    if (tgt.owner === "player") onEvent && onEvent(`⚔️ Trinh sát báo: ${tribe.icon} ${tribe.vi} kéo ${team.length} quân tới đánh làng mình!`, "warn");
  }
  function raid() {
    const R = S.raid;
    R.team = R.team.filter((u) => !u.dead);
    const P = R.hall.root.position;
    R.cx ??= P.x; R.cz ??= P.z;
    // 2026-11-21: phá xong nhà chính KHÔNG rút ngay - càn tiếp nhà + quân của phe đó trong 90 m quanh nền nhà chính, hết mới về
    const prey = !R.hall.dead ? null : units.list.filter((o) => !o.dead && !o.inside && o.owner === R.owner && o.root.visible !== false && !o.flying
      && Math.hypot(o.root.position.x - R.cx, o.root.position.z - R.cz) < 90);
    if (R.team.length < Math.max(2, R.n0 * 0.3) || (prey && !prey.length)) {     // bị đánh tan / làng không còn gì -> rút về
      R.team.forEach((u) => { u.march = false; if (u.speed0 != null) { u.speed = u.speed0; u.speed0 = null; } });
      units.moveTo(R.team, C);
      S.raid = null;
      S.attackT = S.t + Math.max(240, 420 - S.wave * 25);
      return;
    }
    R.team.forEach((u) => {
      if (u.speed0 != null && (dist(u, P) < 70 || (u.target && !u.target.dead))) { u.speed = u.speed0; u.speed0 = null; }
      if (u.target && !u.target.dead) return;
      if (!prey) {                                                     // cổng thành địch đang đóng (fortguard.js) -> đập cổng trước
        const g = R.hall.siegeTarget?.(u.root.position);
        if (g) combat.attack([u], g); else if (!u.path.length || dist(u, P) < 40) combat.attack([u], R.hall);
        return;
      }
      let best = null, bd = Infinity;                                   // gần nhất, ưu tiên quân hơn nhà một chút
      for (const o of prey) { const d = dist(u, o.root.position) + (o.kind === "building" ? 8 : 0); if (d < bd) { bd = d; best = o; } }
      if (best) combat.attack([u], best);
    });
  }

  function think() {
    if (!build.hall || build.hall.dead) { S.dead = true; return; }
    const all = mine(), farmers = all.filter((u) => u.role === "farmer");
    const fighters = all.filter((u) => (u.role === "soldier" || u.role === "beast" || u.hero) && !u.summon && !u.garrison);   // lính gác thành (fortguard.js) không đi đánh
    const soldiers = fighters.filter((u) => !u.hero);
    const pop = prod.pop(), popMax = build.popMax();
    economy(farmers);
    construct(farmers, pop, popMax);
    train(farmers, soldiers);
    const home = fighters.filter((u) => !S.raid || !S.raid.team.includes(u));
    const busy = defend(home);
    if (S.raid) raid();
    else if (!busy && S.t > S.attackT && soldiers.length >= Math.min(30, 6 + S.wave * 4)) launch(fighters);
    else if (!busy) home.forEach((u) => { if (idle(u) && dist(u, C) > 70) units.moveTo([u], C); });
    // anh hùng ở nhà tự tu luyện chậm (2026-11-21: chậm 3 lần, ~15 phút / bậc)
    heroes.list.forEach((h) => { if (h.u && !h.u.dead && !h.trib) cult.gain(h, xpNeed(h.stage) * 0.002 * S.think); });
  }

  return {
    owner, tribe, site,
    get dead() { return S.dead; },
    update(dt) {
      if (S.dead) return;
      S.t += dt;
      if ((S.think -= dt) <= 0) { S.think = 1.5; think(); S.think = 1.5; }
    },
    get wave() { return S.wave; },
    get raid() { return S.raid; },
    save: () => ({ t: Math.round(S.t), attackT: Math.round(S.attackT), wave: S.wave, dead: S.dead }),
    load(d) { if (!d) return; S.t = d.t ?? 0; S.attackT = d.attackT ?? S.attackT; S.wave = d.wave ?? 0; S.dead = !!d.dead; },
  };
}
