// QUÁI VƯƠNG QUỐC: trại quái theo vùng (lairs.js + monster.js), độ khó tăng từ RÌA vùng vào SÂU hang ổ. Kế hoạch: docs/ke_hoach_quai_vuong_quoc.md
//   rừng sồi tây      : Warrok (trại nhỏ rải trong rừng, tránh trảng có thú) -> sâu nhất: Người cây cổ thụ (trùm, đập đất + hồi máu + gọi Warrok)
//   vùng chết nam     : Xác khô sương mù (skeleton) rải từ bìa sương -> sâu: thêm Dị thể (alien, phun độc) -> sâu nhất: Chúa dị thể (trùm)
//   làng cháy (rìa sương mù): Xác sống (zombie girl) trong + quanh làng cháy
//   bãi biển sương mù (đông nam): Đột biến (mutant) dọc bãi cát phía nam, càng xuống nam càng khó, cuối bãi có Đột biến đầu đàn
//   biên giới (cửa ải bắc - cổng sang Hẻm Nanh Heo, cổng tây đỉnh đèo): Maw canh ải (trùm / tinh anh)
//   rồng con: bầy nhỏ phe "wild" (không tự đánh) quanh hồ núi tây - cảnh vật, đánh thì cắn lại
//   TỘC HEO CHIẾM CẢNG (pigman.js + pigvillage.js): trại heo dọc đường đông từ làng ra cảng Tinh Hải (càng gần cảng càng mạnh),
//     đồn heo có rào trước cửa cảng, thủ lĩnh heo + quân chiếm quảng trường cảng (lửa trại, vật tổ trên sân đá) - dẹp trại thì tắt lửa
// const KM = await createKingdomMonsters({ stage, region, units: army, nav, combat, onCleared });  ->  mỗi khung: KM.update(dt)
//   KM.lairs (trại: camps[i].id cố định theo seed -> lưu "đã dẹp") · KM.cleared() -> [id...] · KM.markCleared(ids)
import { THREE } from "../../lib3d/core.js";
import { createLairs } from "./lairs.js";
import { loadMonsters, monsterUnit, MONSTERS } from "../../lib3d/monster.js";
import { loadPigman, pigUnit, KINDS as PIG_KINDS } from "./pigman.js";
import { pigCamp, totem, campfire } from "./pigvillage.js";

// chỉ số gốc (trước khi nhân theo độ sâu của trại: lairs.tier)
export const MON_STATS = {
  zombiegirl: { hp: 70, speed: 2.3, atk: { style: "melee", vi: "Cào", icon: "🩸", range: 1.3, dmg: 7, cd: 1.3 } },
  skeleton:   { hp: 90, speed: 2.5, atk: { style: "melee", vi: "Cào", icon: "💀", range: 1.4, dmg: 9, cd: 1.4 } },
  warrok:     { hp: 170, speed: 2.8, atk: { style: "melee", vi: "Vả", icon: "👹", range: 1.8, dmg: 15, cd: 1.7 } },
  mutant:     { hp: 220, speed: 2.6, atk: { style: "melee", vi: "Đấm", icon: "🧟", range: 1.9, dmg: 19, cd: 1.9 } },
  alien:      { hp: 190, speed: 3.4, atk: { style: "melee", vi: "Xé", icon: "👽", range: 1.6, dmg: 17, cd: 1.2 } },
  maw:        { hp: 380, speed: 2.7, atk: { style: "melee", vi: "Đập", icon: "👺", range: 2.4, dmg: 28, cd: 2.0 } },
  treeman:    { hp: 520, speed: 1.9, atk: { style: "stomp", vi: "Quật rễ", icon: "🌳", range: 3, dmg: 30, cd: 2.4 } },
  dragonbaby: { hp: 60, speed: 3.2, atk: { style: "bite", vi: "Cắn", icon: "🐉", range: 1.2, dmg: 5, cd: 1.1 } },
  // người heo (cùng chỉ số gốc với Hẻm Nanh Heo - pigland.js)
  pig_villager: { hp: 60, speed: 2.6, atk: { style: "melee", vi: "Đấm", icon: "👊", range: 1.2, dmg: 6, cd: 1.4 } },
  pig_warrior:  { hp: 110, speed: 2.8, atk: { style: "melee", vi: "Bổ rìu", icon: "🪓", range: 1.6, dmg: 13, cd: 1.6 } },
  pig_chief:    { hp: 260, speed: 2.7, atk: { style: "melee", vi: "Bổ rìu", icon: "🪓", range: 1.9, dmg: 22, cd: 1.8 } },
};
// chiêu (lairs.js): tinh anh / trùm
const SK = {
  slam: (dmg, r = 6) => ({ type: "slam", cd: 10, r, dmg, stun: 1.2 }),
  roar: { type: "roar", cd: 16, r: 24, buff: 1.5, dur: 8 },
  heal: { type: "heal", cd: 18, pct: 0.3 },
  spit: (dmg) => ({ type: "spit", cd: 6, range: 16, dmg }),
  summon: (kind, n = 2) => ({ type: "summon", cd: 24, kind, n }),
};

export async function createKingdomMonsters({ stage, region, units, nav, combat, focus = null, onCleared = null, seed = 21 } = {}) {
  const HB = region.harbor;                                                // có cảng Tinh Hải -> có tộc heo chiếm cảng
  const [, PIGS] = await Promise.all([loadMonsters(Object.keys(MONSTERS)), HB ? loadPigman().catch((e) => { console.warn("Người heo: lỗi", e); return null; }) : null]);
  const { land } = region;
  let a = seed * 9301 + 7;
  const R = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const SS = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;

  const lairs = createLairs({ units, combat, heightAt: land.standAt ?? land.heightAt, nav, focus: focus ?? (() => stage.camera.position), seed, camera: stage.camera,
    spawn: (kind, x, z, { scale = 1, tint = null, owner } = {}) => {
      if (kind.startsWith("pig_")) return pigSpawn(kind, x, z, scale, owner);
      const root = monsterUnit({ name: kind, camera: stage.camera, scale, tint });
      if (!root) return null;
      root.position.set(x, land.heightAt(x, z), z); root.rotation.y = R() * Math.PI * 2;
      stage.scene.add(root); region.receive?.(root);
      const S = MON_STATS[kind], u = units.add(root, { kind: "person", name: MONSTERS[kind].vi, icon: MONSTERS[kind].icon, hp: S.hp, owner: owner ?? "enemy", radius: 0.5 * scale * (kind === "treeman" ? 1.6 : 1), speed: S.speed });
      u.atkSpec = { ...S.atk }; u.h = MONSTERS[kind].h * scale; u.ukey = null;
      return u;
    } });

  function pigSpawn(kind, x, z, scale, owner) {
    if (!PIGS) return null;
    const pk = kind.slice(4), root = pigUnit({ kind: pk, camera: stage.camera, scale });
    root.position.set(x, (land.standAt ?? land.heightAt)(x, z), z); root.rotation.y = R() * Math.PI * 2;
    stage.scene.add(root); region.receive?.(root);
    const S = MON_STATS[kind], u = units.add(root, { kind: "person", name: PIG_KINDS[pk].vi, icon: "🐗", hp: S.hp, owner: owner ?? "enemy", radius: 0.55, speed: S.speed });
    u.atkSpec = { ...S.atk }; u.h = 2.1 * scale; u.ukey = null;
    return u;
  }

  // ---------- chọn chỗ đặt trại ----------
  const placed = [];
  const okAt = (x, z, gap, slope = 0.3) => !nav.isBlocked(x, z) && (land.slopeAt?.(x, z) ?? 0) < slope && placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > gap)
    && Math.hypot(x, z) > 260;                                             // xa làng mình
  const pick = (n, gen, gap, test = () => true, tries = 3000) => {
    const out = [];
    for (let k = 0; k < tries && out.length < n; k++) { const [x, z] = gen(); if (okAt(x, z, gap) && test(x, z)) { out.push([x, z]); placed.push([x, z]); } }
    return out;
  };
  const near = (x, z, list, r) => list.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < (gr ?? 0) + r);
  let id = 0;
  const camp = (o) => { const c = lairs.add(o); c.id = id++; c.zone = o.zone; return c; };

  // 1) RỪNG SỒI TÂY: x < -560 (bìa rừng) -> -1150 (sâu), tránh trảng có đàn thú
  const GL = region.glades ?? [];
  const wood = pick(9, () => [-600 - R() * 540, -560 + R() * 1680], 150, (x, z) => !near(x, z, GL, 45));
  wood.sort((p, q) => p[0] - q[0]).reverse();                              // gần bìa trước
  wood.forEach(([x, z], i) => {
    const d = clamp(SS(-x, 580, 1120) * 0.85 + (i === wood.length - 1 ? 0.15 : 0), 0, 1), deepest = i === wood.length - 1;
    camp({ zone: "oak", x, z, r: 8, depth: d, name: deepest ? "Hang Người cây" : "Ổ Warrok",
      members: [["warrok", 2 + Math.round(d * 3)]],
      boss: deepest ? ["treeman", { name: "Người cây cổ thụ", scale: 1.1, skills: [SK.slam(32, 7), SK.heal, SK.summon("warrok", 2)] }]
        : d > 0.55 ? ["treeman", { name: "Người cây", scale: 0.8, skills: [SK.slam(20, 5)] }]
        : d > 0.3 ? ["warrok", { name: "Warrok đầu đàn", skills: [SK.roar] }] : null });
  });

  // 2) VÙNG CHẾT NAM (rừng sương mù): z -500 (bìa sương) -> -1150 (sâu), tránh làng cháy + núi đá
  const RUIN = { x: -150, z: -405 }, MOUNT = region.mountain ? [region.mountain.position.x, region.mountain.position.z] : [190, -428];
  const dead = pick(8, () => [-270 + R() * 540, -520 - R() * 640], 120, (x, z) => Math.hypot(x - RUIN.x, z - RUIN.z) > 90 && Math.hypot(x - MOUNT[0], z - MOUNT[1]) > 70);
  dead.sort((p, q) => q[1] - p[1]);                                        // bìa (z lớn) trước
  dead.forEach(([x, z], i) => {
    const d = clamp(SS(-z, 500, 1120), 0, 1), deepest = i === dead.length - 1;
    const n = 3 + Math.round(d * 4);
    camp({ zone: "dead", x, z, r: 9, depth: deepest ? 1 : d, name: deepest ? "Tổ Dị thể" : d > 0.5 ? "Hố xác sương mù" : "Bãi xác khô",
      members: [["skeleton", n - (d > 0.5 ? 2 : 0)], ...(d > 0.5 ? [["alien", 2]] : []), ...(d < 0.3 ? [["zombiegirl", 1]] : [])],
      boss: deepest ? ["alien", { name: "Chúa Dị thể", scale: 1.25, tint: 0x9a7cff, skills: [SK.spit(26), SK.summon("skeleton", 3), SK.roar] }]
        : d > 0.6 ? ["alien", { name: "Dị thể tinh anh", skills: [SK.spit(16)] }] : null });
  });

  // 3) LÀNG CHÁY (rìa sương mù): xác sống trong làng + 2 nhóm ở rìa
  const ruinC = [[RUIN.x, RUIN.z, 0.25], ...pick(2, () => { const t = R() * Math.PI * 2, r = 70 + R() * 40; return [RUIN.x + Math.cos(t) * r, RUIN.z + Math.sin(t) * r]; }, 60, (x, z) => z < -420).map(([x, z]) => [x, z, 0.15])];
  ruinC.forEach(([x, z, d], i) => camp({ zone: "ruin", x, z, r: i ? 7 : 22, depth: d, name: i ? "Xác sống lang thang" : "Làng cháy",
    members: [["zombiegirl", i ? 4 : 8]], boss: i ? null : ["zombiegirl", { name: "Xác sống đầu đàn", scale: 1.15, tint: 0xb07a6a, skills: [SK.roar] }] }));

  // 4) BÃI BIỂN SƯƠNG MÙ (đông nam): dọc bãi cát x ~1190..1310, z -250 -> -1100
  const beach = pick(5, () => [1190 + R() * 120, -250 - R() * 850], 150, () => true);
  beach.sort((p, q) => q[1] - p[1]);
  beach.forEach(([x, z], i) => {
    const d = clamp(SS(-z, 250, 1100), 0, 1), deepest = i === beach.length - 1;
    camp({ zone: "beach", x, z, r: 8, depth: deepest ? 1 : d, name: deepest ? "Hang Đột biến" : "Ổ Đột biến",
      members: [["mutant", 2 + Math.round(d * 2)]],
      boss: deepest ? ["mutant", { name: "Đột biến đầu đàn", scale: 1.3, skills: [SK.slam(30, 7), SK.roar, SK.heal] }]
        : d > 0.5 ? ["mutant", { name: "Đột biến tinh anh", skills: [SK.slam(18, 5)] }] : null });
  });

  // 5) BIÊN GIỚI: Maw canh cửa ải bắc (cổng sang Hẻm Nanh Heo) - đứng lệch đường, ai đi qua là bị chặn đánh; cổng tây đỉnh đèo: 1 Maw nhỏ
  if (region.pass) {
    const p = region.pass.position;
    camp({ zone: "border", x: p.x + 22, z: p.z - 34, r: 6, depth: 0.85, name: "Ải Maw",
      members: [["skeleton", 3]], boss: ["maw", { name: "Maw canh ải", scale: 1.1, skills: [SK.slam(34, 7), SK.roar] }] });
  }
  const wg = region.gates?.[3];
  if (wg) camp({ zone: "border", x: wg.position.x - 26, z: wg.position.z + 14, r: 6, depth: 0.35, name: "Đèo Maw", members: [["warrok", 1]], boss: ["maw", { name: "Maw gác đèo", scale: 0.9, skills: [SK.slam(22, 6)] }] });

  // 6) RỒNG CON: bầy nhỏ phe "wild" quanh hồ / sườn núi tây (không tự đánh)
  const wildC = pick(3, () => [-420 - R() * 260, -300 + R() * 700], 160, (x, z) => (region.land.heightAt(x, z) > 25));
  const babies = [];
  for (const [x, z] of wildC) for (let k = 0; k < 3; k++) {
    const t = R() * Math.PI * 2, xx = x + Math.cos(t) * 6, zz = z + Math.sin(t) * 6;
    if (nav.isBlocked(xx, zz)) continue;
    const root = monsterUnit({ name: "dragonbaby", camera: stage.camera, scale: 0.9 + R() * 0.3 });
    if (!root) continue;
    root.position.set(xx, land.heightAt(xx, zz), zz); stage.scene.add(root); region.receive?.(root);
    const S = MON_STATS.dragonbaby, u = units.add(root, { kind: "person", name: MONSTERS.dragonbaby.vi, icon: "🐉", hp: S.hp, owner: "wild", radius: 0.5, speed: S.speed });
    u.atkSpec = { ...S.atk }; u.ukey = null; u.home = [xx, zz];
    babies.push(u);
  }
  let wanderT = 0;
  const wander = (dt) => {                                                 // rồng con: thỉnh thoảng đi lững thững quanh chỗ ở
    if ((wanderT -= dt) > 0) return; wanderT = 2;
    for (const u of babies) if (!u.dead && !u.target && R() < 0.25) {
      const t = R() * Math.PI * 2, r = 4 + R() * 10, x = u.home[0] + Math.cos(t) * r, z = u.home[1] + Math.sin(t) * r;
      if (!nav.isBlocked(x, z)) units.moveTo([u], new THREE.Vector3(x, 0, z));
    }
  };

  // 7) TỘC HEO CHIẾM CẢNG TINH HẢI (thêm SAU các trại cũ -> số hiệu trại cũ giữ nguyên, ván đã lưu "đã dẹp" vẫn đúng)
  //    đường đông: làng (x 85) -> quảng trường cảng (x 1210..1262, z ±30). Trại nhỏ lệch 2 bên đường, đồn có rào trước cửa cảng, thủ lĩnh trên sân cảng
  const pigGfx = [];
  if (HB && PIGS) {
    const stand = land.standAt ?? land.heightAt;
    const roadZ = (x) => {                                                 // z của đường đông tại x (đường gấp khúc region.paths[2])
      const P = region.paths?.[2]; if (!P) return 0;
      for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [ax, az] = P[i - 1], [bx, bz] = P[i]; return az + (bz - az) * (x - ax) / (bx - ax); }
      return P[P.length - 1][1];
    };
    const freeSpot = (x, z, gap) => !nav.isBlocked(x, z) && (land.slopeAt?.(x, z) ?? 0) < 0.3 && !region.nearPath?.(x, z, 12)
      && placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > gap) && land.heightAt(x, z) > (region.sea?.level ?? -99) + 0.5 && !HB.contains?.(x, z, 8);
    const spotNear = (x0, side, gap, d0 = 30) => {
      for (let k = 0; k < 200; k++) {
        const x = x0 + (R() - 0.5) * 50, s = k < 100 ? side : -side, z = roadZ(x) + s * (d0 + R() * 22);
        if (freeSpot(x, z, gap)) { placed.push([x, z]); return [x, z]; }
      }
      return null;
    };
    const ROAD = [[330, 1], [500, -1], [670, 1], [840, -1], [1000, 1]];
    ROAD.forEach(([x0, side], i) => {
      const p = spotNear(x0, side, 60); if (!p) return;
      const d = i / (ROAD.length - 1), [x, z] = p, n = 3 + Math.round(d * 3), war = Math.max(1, Math.round(n * (0.4 + d * 0.5)));
      const c = camp({ zone: "pig", x, z, r: 8, depth: 0.2 + d * 0.5, name: d > 0.6 ? "Trại heo tiền đồn" : "Trại heo ven đường",
        members: [["pig_warrior", war], ["pig_villager", n - war]], boss: d > 0.6 ? ["pig_chief", { name: "Đầu lĩnh heo", role: "elite", scale: 0.85, skills: [SK.slam(16, 5)] }] : null });
      c.realm = 3 + Math.round(d * 6);
      c.gfx = pigCamp({ x, z, r: 9, heightAt: stand, seed: 700 + i, size: "small", gateAng: Math.atan2(0, roadZ(x) - z) });
    });
    // đồn heo có rào ngay trước cửa cảng (cạnh đường, phía bắc / nam - chỗ nào trống)
    const fort = spotNear(1120, 1, 60, 42) ?? spotNear(1120, -1, 60, 42);
    if (fort) {
      const [x, z] = fort;
      const c = camp({ zone: "pig", x, z, r: 16, depth: 0.8, name: "Đồn heo cửa cảng",
        members: [["pig_warrior", 5], ["pig_villager", 2], ["pig_warrior", 1, { role: "elite" }]], boss: ["pig_chief", { name: "Đồn trưởng heo", role: "boss", skills: [SK.slam(22, 6), SK.roar] }] });
      c.realm = 10;
      c.gfx = pigCamp({ x, z, r: 20, heightAt: stand, seed: 760, size: "big", gateAng: Math.atan2(0, roadZ(x) - z) });
    }
    // quảng trường cảng bị chiếm: thủ lĩnh + quân đứng trên sân đá; lửa trại + vật tổ bày trên sân (không dựng lều đè lên nhà cảng)
    const hx = 1236, hz = 0;
    const hc = camp({ zone: "pig", x: hx, z: hz, r: 14, depth: 1, name: "Bến cảng bị chiếm",
      members: [["pig_warrior", 6], ["pig_warrior", 2, { role: "elite" }]],
      boss: ["pig_chief", { name: "Thủ lĩnh heo chiếm cảng", role: "boss", dL: 1, scale: 1.15, skills: [SK.slam(28, 7), SK.roar, SK.summon("pig_warrior", 2)] }] });
    hc.realm = 12;
    const deco = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    const put = (geo, x, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, stand(x, z) - 0.05, z); m.castShadow = true; deco.add(m); };
    const FIRES = [[-12, -14], [10, 15], [16, -10]].map(([dx, dz]) => [hx + dx, hz + dz]);
    FIRES.forEach(([x, z]) => put(campfire({ R }), x, z));
    [[-18, 0], [4, -22], [4, 22]].forEach(([dx, dz]) => put(totem({ h: 4.5, R }), hx + dx, hz + dz));
    const flames = FIRES.map(([x, z]) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 7, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.position.set(x, stand(x, z) + 0.7, z); deco.add(f); return f;
    });
    let tt = 0;
    hc.gfx = { group: deco, solids: [], douse() { flames.forEach((f) => (f.visible = false)); },
      update(dt) { tt += dt; flames.forEach((f, i) => f.scale.set(1, 0.85 + 0.25 * Math.sin(tt * 9 + i * 2), 1)); } };
    for (const q of lairs.camps) if (q.gfx) {
      stage.scene.add(q.gfx.group); pigGfx.push(q);
      for (const [sx, sz, sr] of q.gfx.solids) nav.blockCircle(sx, sz, sr);   // lều, rào cọc, vật tổ
    }
  }

  // ---------- CẢNH GIỚI theo vùng (power.js, docs/ke_hoach_can_bang_vuong_quoc.md mục 4) ----------
  //   làng cháy LK 2-4 · rìa rừng sồi LK 4-9 -> sâu Trúc Cơ · bãi biển sương mù LK 7 -> Trúc Cơ hậu · vùng chết nam Trúc Cơ -> Kết Đan
  //   ải Maw bắc Kết Đan · TRÙM CUỐI Hóa Thần hậu kỳ (Người cây cổ thụ, Chúa Dị thể) + hộ vệ Nguyên Anh
  const FINAL = { "Hang Người cây": "treeman", "Tổ Dị thể": "alien" };
  for (const c of lairs.camps) {
    const d = c.depth;
    if (c.zone === "pig") continue;                                        // tộc heo: cảnh giới đặt sẵn ở mục 7 (đường LK 3 -> 9, đồn 10, cảng 12)
    if (FINAL[c.name]) {
      c.realm = 17; c.r = Math.max(c.r, 12);
      c.members = [[c.members[0][0], 3], [c.members[0][0], 1, { role: "elite" }]];   // hộ vệ Nguyên Anh hậu: dọn trước rồi mới tay đôi trùm
      c.boss = [c.boss[0], { ...c.boss[1], role: "final", dL: 3, scale: 1.2, skills: c.boss[1].skills }];
      c.boss[1].name = c.boss[1].name + " (Hóa Thần)";
      continue;
    }
    c.realm = c.zone === "ruin" ? 1 + Math.round(d * 6) : c.zone === "oak" ? Math.round(3 + d * 8) : c.zone === "beach" ? Math.round(6 + d * 5)
      : c.zone === "dead" ? Math.round(9 + d * 5) : c.name === "Ải Maw" ? 13 : 10;
    if (c.boss) c.boss = [c.boss[0], { ...c.boss[1], role: d > 0.3 || c.zone === "border" || c.name === "Làng cháy" ? "boss" : "elite", dL: 1 }];
    if (d > 0.4 && !c.members.some((m) => m[2]?.role === "elite")) { const m = c.members[0]; if (m[1] > 2) { m[1]--; c.members.push([m[0], 1, { role: "elite" }]); } }
  }
  // 8) ĐỈNH NÚI TÂY (2026-11-21 người dùng: "trên đỉnh núi cao hiện không có quái"): trên sống núi quả núi tây, chỗ đi được cao >= 55 % đỉnh;
  //    càng cao càng khó (Kết Đan -> Nguyên Anh), trùm Maw; dẹp xong 15 phút mọc lại. Thêm SAU mọi trại cũ -> số hiệu trại cũ giữ nguyên
  const MS = region.massif;
  if (MS) {
    const hAt = land.heightAt, top = Math.max(...MS.ridge.map((p) => p[2]));
    const spots = [];
    for (const [rx, rz, rh] of MS.ridge.filter((p) => p[2] >= 100)) {
      let best = null;
      for (let k = 0; k < 600; k++) {
        const t = R() * Math.PI * 2, r = R() * 140, x = rx + Math.cos(t) * r, z = rz + Math.sin(t) * r, h = hAt(x, z);
        if (h < rh * 0.55 || nav.isBlocked(x, z) || nav.isBlocked(x + 4, z) || nav.isBlocked(x, z + 4) || (land.slopeAt?.(x, z) ?? 0) > 0.45) continue;
        if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 80) || spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 80)) continue;
        if (!best || h > best[2]) best = [x, z, h];
      }
      if (best) spots.push(best);
    }
    spots.forEach(([x, z, h], i) => {
      const d = clamp(h / top, 0, 1), L = Math.round(10 + d * 7), big = h === Math.max(...spots.map((s) => s[2]));
      const c = camp({ zone: "peak", x, z, r: 8, depth: d, respawn: 900, name: big ? "Đỉnh Maw" : "Sống núi Maw",
        members: [["warrok", 2 + (i % 2)], ["skeleton", 2], ["warrok", 1, { role: "elite" }]],
        boss: ["maw", { role: "boss", dL: big ? 2 : 1, name: big ? "Maw chúa đỉnh núi" : "Maw sống núi", scale: big ? 1.3 : 1.05, skills: [SK.slam(26 + d * 14, 7), SK.roar] }] });
      c.realm = big ? 17 : L; placed.push([x, z]);
    });
    console.log(`PROBE peak trại đỉnh núi tây ${spots.length}: ${spots.map((s) => Math.round(s[2]) + "m").join(",")}`);
  }
  region.campMarks = lairs.camps.map((c) => ({ x: c.x, z: c.z, realm: c.realm, name: c.name, camp: c }));

  lairs.onCleared = (c) => { c.gfx?.douse(); onCleared?.(c); };
  return {
    lairs, babies,
    update(dt) {
      lairs.update(dt); wander(dt);
      const T = focus ? focus() : stage.camera.position;
      for (const c of pigGfx) if (!c.cleared && Math.hypot(c.x - T.x, c.z - T.z) < 300) c.gfx.update(dt);   // lửa trại gần máy quay mới cháy
    },
    cleared: () => lairs.camps.filter((c) => c.cleared).map((c) => c.id),
    markCleared(ids = []) { const S = new Set(ids); for (const c of lairs.camps) if (S.has(c.id)) { c.cleared = true; c.built = true; c.gfx?.douse(); } },
    summary: () => lairs.camps.map((c) => `${c.zone}:${c.name}@${c.x.toFixed(0)},${c.z.toFixed(0)} d${c.depth.toFixed(2)} L${c.realm} n${c.members.reduce((s, m) => s + m[1], 0) + (c.boss ? 1 : 0)}`),
  };
}
