// THÚ HOANG VƯƠNG QUỐC: đàn thú đi dạo quanh chỗ ở (wildherds.js). Loài có mô hình tải về (monster.js BEASTS: voi, gấu, nai sừng tấm)
// dùng bản GLB có động tác thật; loài khác (lợn rừng, thỏ, sói) dùng thú dựng code (makeAnimal) như cũ.
//   import { createKingdomWild } from "./lib3d/kingdomwild.js";
//   const W = await createKingdomWild({ stage, region, units, nav, onSpawn: (u) => lod.add(u.obj) });   stage.onFrame((dt) => W.update(dt))
// Chỗ ở: region.herds (trảng cỏ rừng sồi: "deer" -> nai sừng tấm, "bear" -> gấu) + đàn voi trên thảo nguyên nam (bên kia suối).
// Chiến đấu (combat.js): nai là con mồi (bị đánh thì cả đàn chạy), gấu tự vồ quân tới gần (AGGRO bear), voi hiền - bị đánh thì quật lại.
import { loadMonsters, beastUnit, BEASTS } from "../../lib3d/monster.js";
import { createMonsterSkills, kitFor } from "./mskills.js";   // 2026-11-20: gấu đứng dậy vả + gầm, voi húc + giẫm rung đất, nai húc sừng (có combat thì bật)
import { spawnHerds } from "./wildherds.js";

// loài trong region.herds -> thú GLB
const SWAP = { deer: "elk", bear: "bear", elephant: "elephant" };
// chỉ số (con trưởng thành; con non máu / sát thương theo cỡ)
export const BEAST_STATS = {
  elk:      { hp: 90,  speed: 4.4, atk: { style: null, prey: true } },
  bear:     { hp: 280, speed: 3.4, atk: { style: "melee", vi: "Tát móng vuốt", icon: "🐻", range: 1.6, dmg: 24, cd: 1.4 } },
  elephant: { hp: 460, speed: 2.6, atk: { style: "melee", vi: "Quật vòi", icon: "🐘", range: 2.6, dmg: 32, cd: 2.3 } },
};
const AGE = { adult: 1, young: 0.72, baby: 0.48 };
// đàn voi: thảo nguyên nam, phía tây núi đá (190, -428), xa làng cháy (-150, -405)
const ELEPHANTS = [{ type: "elephant", count: 5, x: 70, z: -432, r: 40 }, { type: "elephant", count: 1, x: -20, z: -455, r: 30 }];

// 2026-11-21 người dùng: "chạy ra ngoài thành khá ít thú để tướng luyện cấp" -> ĐÀN QUANH THÀNH: vành 150..300 m nai / thỏ / lợn rừng (dễ),
//   300..520 m lợn rừng / sói / gấu (khó hơn); tránh nước, dốc, đường, thành máy (avoid). Đàn bị giết hết: RESPAWN giây sau mọc đàn mới (máy quay ở xa)
const NEAR_MIX = [[150, 300, [["deer", 5], ["hare", 6], ["boar", 4], ["deer", 4], ["hare", 5], ["boar", 5]]], [300, 520, [["boar", 5], ["wolf", 4], ["deer", 6], ["bear", 3], ["wolf", 5], ["boar", 4], ["bear", 2], ["deer", 5], ["wolf", 4], ["boar", 5]]]];
const RESPAWN = 240;

export async function createKingdomWild({ stage, region, units, nav, seed = 23, onSpawn = null, elephants = true, combat = null, near = true, avoid = [] }) {
  await loadMonsters(Object.keys(BEASTS));
  const land = region.land, cam = stage.camera;
  const herds = (region.herds ?? []).map((h) => ({ ...h }));
  if (elephants) herds.push(...ELEPHANTS);
  if (near) {
    let a = seed * 977 + 1; const R = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    const homes = [];
    const ok = (x, z) => !nav?.isBlocked(x, z) && !land.waterAt?.(x, z) && (land.slopeAt?.(x, z) ?? 0) < 0.3 && !region.nearPath?.(x, z, 14)
      && !avoid.some(([x0, x1, z0, z1]) => x > x0 - 60 && x < x1 + 60 && z > z0 - 60 && z < z1 + 60) && homes.every(([hx, hz]) => Math.hypot(hx - x, hz - z) > 70);
    for (const [r0, r1, list] of NEAR_MIX) list.forEach(([type, count], i) => {
      for (let k = 0; k < 400; k++) {
        const t = (i / list.length + R() * 0.12) * Math.PI * 2 + k * 0.37, r = r0 + R() * (r1 - r0), x = Math.cos(t) * r, z = Math.sin(t) * r;
        if (ok(x, z)) { homes.push([x, z]); herds.push({ type, count, x, z, r: 30, near: true }); break; }
      }
    });
  }
  const make = (type, { size, age }) => {
    const name = SWAP[type];
    if (!name || !BEASTS[name]) return null;
    const S = BEAST_STATS[name], k = size * (AGE[age] ?? 1);
    const obj = beastUnit({ name, camera: cam, scale: k });
    if (!obj) return null;
    Object.assign(obj.userData, { type: name === "elk" ? "deer" : name, vi: BEASTS[name].vi });   // type: combat.js tra AGGRO (gấu tự vồ)
    return {
      obj,
      opts: { kind: "person", owner: "wild", name: BEASTS[name].vi + (age === "baby" ? " con" : ""), icon: BEASTS[name].icon, hp: Math.round(S.hp * k * k),
        radius: 0.45 * BEASTS[name].h * k, speed: S.speed * (age === "baby" ? 0.85 : 1) },
      after(u) { u.atkSpec = S.atk.style ? { ...S.atk, dmg: Math.round(S.atk.dmg * k) } : { ...S.atk }; u.h = BEASTS[name].h * k; u.beast = name;
        if (age !== "baby") u.skills = kitFor(name, "elite").map((s) => ({ ...s, t: s.cd * (0.3 + Math.random() * 0.5) })); },
    };
  };
  const MS = combat ? createMonsterSkills({ units, combat, heightAt: land.standAt ?? land.heightAt, owner: "wild", camera: cam }) : null; let scan = 0;
  const wild = spawnHerds({ units, scene: stage.scene, heightAt: land.standAt ?? land.heightAt, nav, herds, seed, make, onSpawn });
  wild.herds.forEach((h, i) => { h.spec = herds[i]; });
  let respT = 10, gen = 0;
  const respawn = () => {                                                  // đàn chết hết + máy quay xa > 180 m: sau RESPAWN giây mọc đàn mới cùng chỗ
    const cp = cam.position;
    for (let i = wild.herds.length - 1; i >= 0; i--) {
      const h = wild.herds[i];
      if (!h.spec || h.members.some((u) => !u.dead)) { h.deadT = 0; continue; }
      h.deadT = (h.deadT ?? 0) + 10;
      if (h.deadT < RESPAWN || Math.hypot(cp.x - h.spec.x, cp.z - h.spec.z) < 180) continue;
      const nw = spawnHerds({ units, scene: stage.scene, heightAt: land.standAt ?? land.heightAt, nav, herds: [h.spec], seed: seed + 101 + gen++, make, onSpawn });
      nw.herds[0].spec = h.spec;
      wild.herds.splice(i, 1, nw.herds[0]);
    }
  };
  return {
    herds: wild.herds,
    update(dt) {
      wild.update(dt);
      if ((respT -= dt) <= 0) { respT = 10; respawn(); }
      if (!MS) return;
      MS.update(dt);
      if ((scan -= dt) > 0) return; const st = 0.25 - scan; scan = 0.25;          // chiêu thú: 4 lần / s là đủ
      for (const h of wild.herds) for (const u of h.members) {
        if (!u.skills || u.dead || !u.target || u.target.dead || u.stunT > 0) continue;
        for (const s of u.skills) s.t -= st;
        const s = u.skills.find((q) => q.t <= 0); if (s) s.t = MS.cast(u, s) ? s.cd : 1;
      }
    },
    count: () => wild.herds.reduce((n, h) => n + h.members.filter((u) => !u.dead).length, 0),
  };
}
