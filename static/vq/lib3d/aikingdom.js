// ĐỘI QUÂN MÁY "THIẾT VƯƠNG QUỐC" cho map Vương quốc (kế hoạch: docs/ke_hoach_doi_quan_may.md, 2026-11-20)
//   Một phe máy tự dựng thành ở đồng bằng đông bắc: nông dân tự đi làm, tự xây nhà / ruộng / trại lính / tháp / lò rèn, tự sinh quân,
//   4 TƯỚNG LĨNH (Hiệp sĩ, Kiếm tu, Thần xạ, Thầy lang) có cảnh giới (Trúc Cơ .. Kết Đan) + chiêu (heroes.js), tự tu luyện, tự đột phá; lính đứng gần tướng được hô hào +15% sát thương;
//   đủ quân thì tướng DẪN QUÂN kéo tới đánh nhà chính làng mình, đợt sau đông hơn (ai_tribe.js); bị đánh tới thành thì cả quân ra giữ.
//   Ghép lại thư viện có sẵn: ai_tribe (bộ não) + build + production + rts_bank + heroes + cultivation + gather (dùng chung, bank theo phe).
//
//   const AK = await createAiKingdom({ stage, land, units, nav, combat, gather, fow, lod, receive, onModel, notify, rival, bounds, saved, box });
//     land: { heightAt, standAt, isWater } · rival() -> nhà chính làng mình (units.js) · receive(obj) -> bóng vẽ sẵn cho quân mới
//     box: [x0, x1, z0, z1] vùng tìm chỗ dựng thành (đất phẳng nhất, tránh nước) · saved: AK.save() của lần trước
//   AK.update(dt, t) mỗi khung · AK.save() · AK.dead · AK.site { x, z } · AK.owner ("ai1") · AK.bankOf -> kho riêng (gather cần)
import { THREE } from "../../lib3d/core.js";
import { makeTree } from "../../lib3d/nature.js";
import { createBank } from "../rts_bank.js";
import { createBuild } from "./build.js";
import { createProduction, makeUnit } from "./production.js";
import { createHeroes } from "./heroes.js";
import { createCultivation, REALMS, realmOf } from "./cultivation.js";
import { createAiTribe } from "./ai_tribe.js";
import { createFortGuard } from "./fortguard.js";
import { createSkillFx } from "./skillfx.js";
import { goldMine, stoneQuarry } from "./resources.js";
import { TRIBES } from "./tribes.js";
import { OWNER_MARK } from "./units.js";

// bộ tộc: kiến trúc + quân của Vương quốc, cờ / đĩa chân màu tím
export const IRON_KINGDOM = { ...TRIBES.kingdom, vi: "Thiết Vương quốc", icon: "🏰", color: 0x9d4edd, css: "#9d4edd",
  desc: "Vương quốc máy ở đồng bằng đông bắc: tự xây thành, tự sinh quân, 4 tướng lĩnh tu tiên dẫn quân đánh tới.",
  heroes: ["knight", "swordsage", "marksman", "healer"] };     // không dùng Kỵ sĩ rồng: nướng da rồng ~50 s lúc tải -> đứng máy
// 2026-11-21 người dùng: tướng địch mới ván đã Kết Đan -> người chơi vừa xây nhà vừa cày tướng không theo kịp. Nay cả 4 bắt đầu Luyện Khí tầng 1,
// và không được vượt tướng người chơi quá 1 cảnh giới (playerStage: cảnh giới tướng người chơi, rpg.js S.L - cùng thang 0..20)
const GENERAL_STAGE = { knight: 0, swordsage: 0, marksman: 0, healer: 0 };
const AURA_R = 18, AURA_K = 1.15;

export async function createAiKingdom({ stage, land, units, nav, combat, gather, fow = null, lod = null, receive = () => {}, onModel = null, onComplete = null, notify = () => {},
  rival = () => null, bounds = 1100, saved = null, box = [520, 900, 380, 820], owner = "ai1", firstAttack = 720, maxSoldiers = 24, maxFarmers = 14, log = null, playerStage = () => 0 }) {
  const scene = stage.scene, T = IRON_KINGDOM, H = land.heightAt, R = mulberry(77);
  OWNER_MARK[owner] = T.color;
  if (saved?.dead) return { owner, dead: true, site: saved.site ?? null, update() {}, save: () => saved, bankOf: null };

  // ---------- chọn chỗ dựng thành: đất phẳng nhất trong vùng ----------
  const site = findSite(box);
  site.work = Math.atan2(-site.z, -site.x);                                 // khu làm ăn quay về phía làng mình (tâm map)
  log?.(`chỗ dựng thành ${site.x.toFixed(0)}, ${site.z.toFixed(0)} (dốc ${site.score.toFixed(2)})`);

  // ---------- kho + xây + sinh quân riêng ----------
  let build = null, prod = null;
  const bank = createBank({ root: null, start: { food: 400, wood: 400, stone: 200, gold: 200 }, pop: () => prod?.pop() ?? 0, popMax: () => build?.popMax() ?? 0 });
  build = createBuild({ scene, units, nav, heightAt: H, isWater: land.isWater, bank, gather, fow, lod, bounds, owner, tribe: T, onModel, onComplete });
  prod = createProduction({ scene, units, build, bank, combat, heightAt: H, fow, lod, gather, nav, owner, tribe: T, onSpawn: (u) => receive(u.obj) });
  const put = (key, x, z, rot = 0, seed = 0) => { const o = build.makeObj(key, 1, seed); o.position.set(x, H(x, z) - 0.05, z); o.rotation.y = rot; return build.add(key, o, { done: true }); };
  const at = (dx, dz) => { const c = Math.cos(site.work), s = Math.sin(site.work); return [site.x + dx * c - dz * s, site.z + dx * s + dz * c]; };   // dx: về phía khu làm ăn
  const hallRot = -site.work + Math.PI / 2;
  put("hall", site.x, site.z, hallRot, 901);
  { const [x, z] = at(34, -20); put("store", x, z, hallRot, 902); }
  [[118, -14], [122, 18]].forEach(([dx, dz], i) => { const [x, z] = at(dx, dz); if (build.fits("field", x, z, hallRot)) put("field", x, z, hallRot, 903 + i); });

  // mỏ vàng, mỏ đá, rừng nhỏ ngoài thành
  const addRes = (kind, obj, x, z, amount) => {
    obj.position.set(x, H(x, z), z); obj.rotation.y = R() * Math.PI * 2;
    scene.add(obj); lod?.add(obj); fow?.apply?.(obj); receive(obj);
    nav.blockCircle(x, z, (obj.userData.radius ?? 1) * 0.8);
    return gather.addNode(kind, obj, { amount });
  };
  { const [x, z] = at(86, -78); addRes("gold", goldMine({ seed: 13 }), x, z, 1500); }
  { const [x, z] = at(60, -100); addRes("stone", stoneQuarry({ seed: 14 }), x, z, 1500); }
  for (const [gx, gz, gi] of [[150, -70, 0], [140, 60, 1]]) { const [tx, tz] = at(gx, gz);   // 2 rừng nhỏ, mỗi rừng 20 cây
    for (let i = 0, n = 0; i < 100 && n < 20; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 24, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
      if (land.isWater(x, z) || nav.isBlocked(x, z) || gather.nodes.some((q) => q.kind === "tree" && Math.hypot(q.x - x, q.z - z) < 4.5)) continue;
      const t = makeTree(R() < 0.6 ? "pine" : "round", { seed: 1900 + gi * 100 + i, size: 1 + R() * 0.4 }); t.userData.radius ??= 1;
      addRes("tree", t, x, z, 100); n++;
    } }

  // quân ban đầu: 8 nông dân + 6 lính quanh nhà chính
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, d = 15 + R() * 6, x = site.x + Math.cos(a) * d, z = site.z + Math.sin(a) * d;
    const u = makeUnit(i < 8 ? (T.farmerF && (i === 1 || i === 4 || i === 6) ? T.farmerF : T.farmer) : T.soldiers[i % 4], { scene, units, heightAt: H, x, z, seed: 3100 + i, rot: R() * 6.28, owner, tribe: T });   // nông dân: 5 nam + 3 nữ
    lod?.add(u.obj); receive(u.obj);
  }

  // ---------- THÀNH TRÌ (2026-11-21): vòng tường đá 16 cạnh bán kính 86 m quanh nhà chính, 2 cổng (hướng về làng người chơi + hướng mỏ),
  // 8 tháp đá ở góc, mỗi cổng 4 lính cận chiến + 2 cung thủ gác; cổng tự đóng khi quân người chơi tới (fortguard.js) -> phải kéo đông quân mới phá được.
  // Dựng lại mỗi lần vào map (thành máy không lưu nhà). #noaiwall (cờ trang): không có ----------
  const FG = createFortGuard({ units, combat, nav, build, owner, center: { x: site.x, z: site.z } });
  if (!/noaiwall/.test(location.hash)) {
    const RW = 86, N = 16, D = (Math.PI * 2) / N, gates = [N - 1, N - 4];   // cạnh k nằm giữa đỉnh k và k+1, tâm cạnh ở góc work + (k+1)·D
    const V = (k) => { const a = site.work + (k + 0.5) * D; return [site.x + Math.cos(a) * RW, site.z + Math.sin(a) * RW]; };
    const piece = (key, ax, az, bx, bz, seed) => {
      const x = (ax + bx) / 2, z = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), rot = -Math.atan2(bz - az, bx - ax);
      if (key === "wall" && land.isWater(x, z)) return null;           // dốc vẫn đặt (chia nhỏ ra cả trăm đoạn thì nặng máy), chỉ bỏ đoạn dưới nước
      const o = build.makeObj(key, 2, seed, len); o.position.set(x, H(x, z) - (key === "wall" ? 0.1 : 0.05), z); o.rotation.y = rot;
      return build.add(key, o, { done: true, level: 2, len: key === "wall" ? len : 0 });
    };
    let sd = 950;
    for (let k = 0; k < N; k++) {
      const [ax, az] = V(k), [bx, bz] = V(k + 1), L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      const P = (t) => [ax + ux * t, az + uz * t];
      if (gates.includes(k)) {
        const m = L / 2;
        piece("wall", ...P(0), ...P(m - 6.5), sd++); piece("gate", ...P(m - 6), ...P(m + 6), sd++); piece("wall", ...P(m + 6.5), ...P(L), sd++);
        // lính gác: 4 cận chiến sau cổng 6 m, 2 cung thủ 12 m
        const [gx, gz] = P(m), l = Math.hypot(site.x - gx, site.z - gz), nx = (site.x - gx) / l, nz = (site.z - gz) / l;
        const post = (key, a, b, i) => {
          const x = gx + nx * a + ux * b, z = gz + nz * a + uz * b;
          const u = makeUnit(key, { scene, units, heightAt: H, x, z, seed: 3300 + k * 10 + i, rot: Math.atan2(nz, -nx), owner, tribe: T });
          lod?.add(u.obj); receive(u.obj); FG.addPost(u, x, z);
        };
        ["swordsman", "spearman", "spearman", "swordsman"].forEach((key, i) => post(key, 6, -4.5 + i * 3, i));
        [-3, 3].forEach((b, i) => post("archer", 12, b, 5 + i));
      } else { piece("wall", ...P(0), ...P(L / 2), sd++); piece("wall", ...P(L / 2), ...P(L), sd++); }
      if (k % 2 === 0) {                                              // tháp ở góc, lùi vào trong 4 m
        const l = Math.hypot(site.x - ax, site.z - az), x = ax + ((site.x - ax) / l) * 7, z = az + ((site.z - az) / l) * 7;
        if (!land.isWater(x, z)) { const o = build.makeObj("tower", 2, sd++); o.position.set(x, H(x, z) - 0.05, z); build.add("tower", o, { done: true, level: 2 }); }
      }
    }
  }

  // ---------- tướng lĩnh (heroes.js): có cảnh giới, chiêu, tự tu luyện ----------
  const fx = createSkillFx({ scene, heightAt: H });
  const stageCap = () => { let L = 0; try { L = playerStage() ?? 0; } catch { L = 0; } return REALMS[Math.min(REALMS.length - 1, realmOf(L) + 1)].from; };
  const cult = createCultivation({ owner, units, combat, fx, heightAt: H, bank, build, ai: true, hallPos: () => build.hall?.root.position, maxStage: stageCap });
  const heroes = createHeroes({ units, scene, heightAt: land.standAt ?? H, combat, fx, cult, lod, fow, owner, tribe: T, ai: true, home: () => ({ x: site.x, z: site.z + 12 }) });
  T.heroes.forEach((k, i) => {
    const a = i * 1.57 + 0.4, st = saved?.gen?.[k] ?? GENERAL_STAGE[k] ?? 9;
    heroes.spawn(k, site.x + Math.cos(a) * 10, site.z + Math.sin(a) * 10, { stage: st });
  });
  heroes.list.forEach((h) => h.u && receive(h.u.obj ?? h.u.root));

  // ---------- bộ não (ai_tribe.js) ----------
  const ai = createAiTribe({
    owner, tribe: T, site, units, build, prod, bank, gather, heroes, cult, combat, maxSoldiers, maxFarmers, firstAttack,
    rivals: () => { const h = rival(); return h && !h.dead ? [{ owner: "player", hall: h }] : []; },
    onEvent: (msg, type) => notify(msg, type),
    onLaunch: (team, tgt, wave) => {
      const gens = team.filter((u) => u.hero);
      // tướng đi đầu: lính đuổi theo chậm hơn một nhịp
      gens.forEach((g) => units.moveTo([g], tgt.hall.root.position));
      const lead = heroes.list.find((h) => gens.includes(h.u));
      notify(`🏰 ${T.vi}: ${lead ? lead.u.name : "đội quân"} dẫn ${team.length} quân (đợt ${wave}) từ đồng bằng đông bắc!`, "warn");
      log?.(`kéo quân đợt ${wave}: ${team.length} quân, ${gens.length} tướng`);
    },
  });
  if (saved?.ai) ai.load({ ...saved.ai, dead: false });
  notify(`🏰 Trinh sát báo: ${T.vi} (phe máy) đã dựng thành ở đồng bằng đông bắc - đang xây nhà, luyện quân`, "info");

  // ---------- hô hào: lính gần tướng +15% sát thương ----------
  let auraT = 0, deadSaid = false, taxT = 0, capT = 0;
  // thuế (máy không biết tối ưu như người): mỗi 10 s thêm chút tài nguyên theo cấp nhà chính -> quân đông dần, nhà chính lên cấp
  const tax = () => { const k = build.hallLevel; ["food", "wood"].forEach((r) => bank.add(r, 14 * k)); ["stone", "gold"].forEach((r) => bank.add(r, 6 * k)); };
  function aura() {
    const gens = heroes.list.filter((h) => h.u && !h.u.dead).map((h) => h.u);
    if (!gens.length) return;
    for (const u of units.list) {
      if (u.owner !== owner || u.dead || u.hero || u.kind === "building") continue;
      for (const g of gens) {
        if (Math.abs(g.root.position.x - u.root.position.x) < AURA_R && Math.abs(g.root.position.z - u.root.position.z) < AURA_R) {
          if (!(u.buffT > 0) || (u.buff ?? 1) <= AURA_K) { u.buffT = 1.6; u.buff = AURA_K; } break;
        }
      }
    }
  }

  return {
    owner, tribe: T, site, bank, build, prod, heroes, ai, fort: FG,
    get dead() { return ai.dead; },
    bankOf: bank,
    update(dt, t) {
      build.update(dt, t); prod.update(dt); heroes.update(dt, t); fx.update(dt); ai.update(dt); FG.update(dt);
      if ((capT -= dt) <= 0) {                                              // ván cũ / tướng người chơi chết đi cấp: hạ tướng địch quá trần (heroes.js tự tính lại chỉ số)
        capT = 3; const L = stageCap();
        heroes.list.forEach((h) => { if (h.stage > L && !h.trib) { h.stage = L; h.xp = 0; } });
      }
      if ((auraT -= dt) <= 0) { auraT = 1; aura(); }
      if ((taxT -= dt) <= 0) { taxT = 10; if (!ai.dead) tax(); }
      if (ai.dead && !deadSaid) { deadSaid = true; notify(`🏆 Đã phá nhà chính của ${T.icon} ${T.vi}!`, "info"); }
    },
    stats: () => ({ t: Math.round(ai.save().t), hall: build.hallLevel, houses: build.list.filter((b) => !b.dead && b.owner === owner).length,
      farmers: units.list.filter((u) => u.owner === owner && !u.dead && u.role === "farmer").length,
      soldiers: units.list.filter((u) => u.owner === owner && !u.dead && u.role === "soldier").length,
      gens: heroes.list.map((h) => `${h.key}:${h.stage}${h.u?.dead ? "✝" : ""}`).join(" "), wave: ai.wave, raid: !!ai.raid, bank: { ...bank.state } }),
    save: () => ({ dead: ai.dead, site: { x: site.x, z: site.z }, ai: ai.save(), gen: Object.fromEntries(heroes.list.map((h) => [h.key, h.stage])) }),
  };

  function findSite([x0, x1, z0, z1]) {
    let best = null;
    for (let x = x0; x <= x1; x += 40) for (let z = z0; z <= z1; z += 40) {
      let lo = Infinity, hi = -Infinity, wet = false;
      for (let a = 0; a < 12 && !wet; a++) for (const r of [0, 30, 60]) {
        const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r;
        if (land.isWater(px, pz)) { wet = true; break; }
        const h = H(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      if (wet || nav.isBlocked(x, z)) continue;
      const score = (hi - lo) / 60;
      if (!best || score < best.score) best = { x, z, score };
    }
    return best ?? { x: (x0 + x1) / 2, z: (z0 + z1) / 2, score: 9 };
  }
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
