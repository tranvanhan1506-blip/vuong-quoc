// Vùng Vương quốc (cảnh làm đẹp ở mảnh mẫu vuong_quoc_mau.html) gói thành 1 hàm: trang mẫu và trang game (game.js) cùng gọi.
// Thung lũng 2 vách núi trục bắc - nam, làng nhà cổ trang giữa thung, vòng trụ đá + trụ đá rải rác ("xứ đá"), suối khe đá + cầu gỗ phía nam,
// bên kia suối: thảo nguyên cỏ cao, đá tảng, núi đá, làng hoang bị đốt; cây bụi dương xỉ, sương sớm, không khí vùng, bóng vẽ sẵn.
//   import { createKingdomRegion } from "./lib3d/kingdomregion.js";
//   const queue = createBuildQueue({ focus: () => controls?.target ?? { x: 0, z: 0 } });
//   const region = createKingdomRegion(stage, { queue, vignette: vig, flags: location.hash });
//   controls = mapControls(stage, { bounds: region.bounds, heightAt: region.land.heightAt, ... });
//   stage.onFrame((dt, t) => { region.update(dt, t, controls); queue.update(); });
//   region.receive(obj): vật nhận bóng vẽ sẵn (lính, nhà mới) · region.gs.add([nhà]): nhà mới đổ bóng xuống đất
// Map rộng: phía nam qua thảo nguyên là vùng chết (deadland.js: cây khô, xương thú, ao bùn, sương dày, cỏ chết) - nodead: không có
// Phía tây sau dải núi: rừng sồi (oakforest.js: sồi chặt được, bụi, gỗ đổ, nấm), trảng cỏ có sồi cổ thụ, linh thảo (emit "herb"), chỗ thú hoang (region.herds) - nowest: không có
// Phía đông: bãi cát + biển (shoreline.js), rặng cọ dừa 5 kiểu (dừa / chà là / cau chặt được, emit "tree") + sao biển, ốc, sò, đá cuội, gỗ trôi (palms.js) - nosea / nopalm: không có
// Phía bắc qua cổng núi: thung lũng đá (highvalley) - núi đá nhỏ dọc 2 sườn, đá tảng dày dần về chân vách (đục được), mỏ vàng / mỏ đá / linh mạch (emit "gold" / "stone" / "spirit"), cửa ải cuối đường - nonorth: không có
// flags (chuỗi, thường là location.hash) - công tắc so sánh / đo: oldgrass nostream nosouth nodead nomist nogreen nocliff liveshadow
// Trả về: land, village, cliffs, ring (vòng trụ đá quanh làng, userData.solids), banks, bridges, gates, rocks, mountain, ruins, greens, steppeGrass, gs, bounds, streamD(x, z), nearPath(x, z, d), crossings
import { THREE, mergeStatic } from "../../lib3d/core.js";
import { naturalGround } from "../../lib3d/world.js";
import { createTerrain, makeNoise } from "../../lib3d/terrain.js";
import { BIOMES, createBiomeField } from "./biomes.js";
import { createMistBanks } from "./mood.js";
import { createRegionMood } from "./regionmood.js";
import { createBackdrop } from "../../lib3d/backdrop.js";
import { gate as mountainGate, bridge as oldBridge, cliff } from "../../lib3d/scenery.js";
import { makeKingdomVillage, kingdomCliffs, stonePillars } from "./kingdomvillage.js";
import { plantGreens } from "./greenery.js";
import { setTreeWind } from "../../lib3d/bigtree.js";
import { bakeLight, bakeGroundShadow } from "./bakelight.js";
import { createMist } from "../../lib3d/mist.js";
import { streamBanks } from "./stream.js";
import { scatterRocks, rockMountain, rock } from "../../lib3d/rocks.js";
import { ruinedVillage } from "../../lib3d/ruins.js";
import { tallGrass, GRASS_DEAD } from "../../lib3d/tallgrass.js";
import { deadLand } from "../../lib3d/deadland.js";
import { rng } from "../../lib3d/nature.js";
import { abyssOutline } from "./abyss.js";
import { edgeWall, rockRidge } from "./edgewall.js";
import { createShoreline, clearWater } from "./shoreline.js";
import { oakForest } from "./oakforest.js";
import { makeMassif } from "./massif.js";
import { fauna } from "./fauna.js";
import { createWaterfall, createFreeFall } from "./waterfall.js";
import { beachPalms } from "../../lib3d/palms.js";
import { createIslands } from "./islands.js";
import { createHarbor } from "./harbor.js";
import { createMountainFog } from "./mountainfog.js";
import { createFleet, junk, sampan, towerShip } from "../../lib3d/boats.js";

import { makeBigTree } from "../../lib3d/bigtree.js";
import { goldMine, stoneQuarry } from "./resources.js";
import { spiritVein, herbPatch } from "./xianxia.js";

export function createKingdomRegion(stage, { queue, vignette = null, flags = "", mark = () => {} } = {}) {
  const has = (k) => flags.includes(k);
  // vật dựng dần (nhà làng, nhà đổ, cây to) báo khi xong -> trang game chặn lưới đường đi; đăng ký muộn vẫn nhận đủ vật đã dựng
  const built = [], listeners = [];
  const emit = (kind, obj) => { built.push([kind, obj]); listeners.forEach((fn) => fn(obj, kind)); };
  // Map rộng (×8): vùng chơi ±WIDE m quanh làng, 4 hướng ra 4 vùng (nam: vùng chết, tây: rừng, đông: biển, bắc: thung lũng sang bộ lạc khác).
  // lim / limS: lõi đã làm đẹp (làng, vòng trụ đá, suối, thảo nguyên) - cây cỏ, ảnh bóng vẽ sẵn mới phủ trong lõi; vùng ngoài làm sau
  const SIZE = 2800, WIDE = 1200, VILLAGE_R = 85, lim = 380, limS = 470;
  const LIVE = has("liveshadow");                                     // cách cũ: bóng đổ tính trực tiếp (so sánh)
  let gs = null;

  // ---------- Địa hình: thung lũng 2 dải núi (trục bắc - nam), làng giữa thung, đường đất ra 4 cổng (đông / tây xẻ qua dải núi) ----------
  // Bãi cỏ tươi (lawnTexture): làng + bãi trống là cỏ xanh tươi, rêu chỉ ở vòng trụ đá + mảng loang phía ngoài (oldgrass: rêu như cũ)
  const LAWN = !has("oldgrass");
  BIOMES.kingdom = { ...BIOMES.kingdom, forest: 0, trees: 0, lone: null, bush: 0, ...(LAWN && { palette: { grass: 0x62903e, grass2: 0x4a7434, dirt: 0x6a5642 } }) };
  const DEAD = !has("nodead") && !has("nosouth"), LAND_SEED = 21;                   // vùng chết phía nam (qua thảo nguyên)
  // rìa map (edgewall.js): vách đá dựng đứng cao ~110 m quanh vùng chơi, trên đỉnh là dải núi đá - noedge: không có
  const EDGE = has("noedge") ? null : abyssOutline({ half: WIDE + 32, round: 160, jag: 18 });
  // Biển phía đông: bỏ vách cạnh đông (biển là giới hạn map), bãi cát ~120 m chạy dọc suốt bờ tới mép nước SHORE(z), 2 mũi đá giữa bãi chạy ra biển ôm vịnh - nosea: không có
  const SEA = EDGE && !has("nosea") ? { level: -1.5, coast: 1135, east: 1860 } : null;
  const SHORE = (z) => 1352 + 14 * Math.sin(z / 85 + 1) + 6 * Math.sin(z / 31);
  const ARMS = [1, -1].map((s) => [[1262, 166], [1350, 178], [1460, 196], [1600, 188], [1720, 160], [1810, 126]].map(([x, z]) => [x, s * z]));
  const inBay = (x, z) => 1 - THREE.MathUtils.smoothstep(Math.abs(z), 1120, 1200);   // bãi cát dọc suốt bờ đông (tới 2 góc vách)
  const seaShape = (x, z, h) => {                                     // đất phía đông: trong vịnh = bãi cát thoải ra biển, ngoài vịnh = đáy biển sâu
    if (x < 1140) return h;
    const lv = SEA.level, xs = SHORE(z);
    const target = x < xs ? lv + 0.35 + (xs - x) * 0.036 : lv - Math.min(16, 0.3 + (x - xs) * 0.065);   // cát thoải, đáy nông dần sâu
    const b = inBay(x, z), a = THREE.MathUtils.smoothstep(x, 1140, 1240) * b, o = THREE.MathUtils.smoothstep(x, 1240, 1340) * (1 - b);
    return h * (1 - a - o) + target * a + (lv - 14) * o;
  };
  const WEST = !has("nowest");
  // Thung lũng chuyển giao phía bắc (qua cổng núi bắc tới vách rìa): đất sỏi đá, đá tảng nhiều (đục được), mỏ vàng / mỏ đá / linh mạch,
  // cuối đường là cửa ải dẫn sang đất các tộc khác - nonorth: không có
  const NORTH = !has("nonorth");
  const northK = (x, z) => (NORTH ? THREE.MathUtils.smoothstep(z, 440, 560) : 0);
  const CRAGS = [[-235, 700, 30, 42], [250, 860, 34, 52], [-250, 1010, 28, 40], [235, 620, 22, 30], [-225, 530, 20, 26], [240, 1100, 26, 36]];   // núi đá nhỏ dọc 2 sườn [x, z, r, h]
  const MINES = [["gold", -180, 640], ["stone", 190, 560], ["spirit", 150, 760], ["spirit", -140, 870], ["gold", 200, 980], ["stone", -200, 1060], ["spirit", 70, 1090]];
  const biomes = createBiomeField([{ kind: "kingdom", x: 0, z: 0 }, ...(DEAD ? [{ kind: "deadland", x: 0, z: -1100 }] : []), ...(WEST ? [{ kind: "oakwood", x: -1050, z: 350 }] : []), ...(NORTH ? [{ kind: "highvalley", x: 0, z: 1000 }] : [])], { blend: 200 });
  const GATES = [Math.PI / 2, -Math.PI / 2, 0, Math.PI];          // bắc, nam, đông, tây (GATES[i] <-> PATHS[i])
  const PATHS = [
    [[0, VILLAGE_R], [18, 200], [-10, 320], [30, 480], [-15, 760], [10, WIDE - 20]],
    [[0, -VILLAGE_R], [-20, -210], [12, -340], [-25, -480], [20, -760], [0, -WIDE + 20]],
    [[VILLAGE_R, 0], [210, 14], [330, -12], [470, 18], [760, -20], [WIDE - 20, 10]],   // đông: dừng ở mép cỏ (bỏ đoạn ra bãi cát - vách đông đã bỏ)
    [[-VILLAGE_R, 0], [-210, -12], [-330, 14], [-470, -16], [-760, 22], [-WIDE + 20, 0]],
  ];
  stage.scene.add(naturalGround(SIZE + 4000, { y: SEA ? -40 : -5 }));   // có biển: hạ dưới đáy biển (không che đáy nước nông)
  const flatR = VILLAGE_R + 25, mossN = makeNoise(5);
  const VALLEY = { x: 0, z: 0, angle: Math.PI / 2, inner: 300, len: 1500, h: 105, clear: [], back: 140 };   // 2 dải núi cách trục 300 m, dày ~140 m rồi thấp xuống (ngoài: đất thấp)
  // Quả núi tây (massif.js): thay đoạn giữa dải núi tây bằng 1 khối núi lớn ~185 m, sống núi bắc - nam lấn qua rừng sồi;
  // đường tây leo qua đèo (yên ngựa giữa 2 đỉnh), cổng tây đặt trên đèo - nomassif: dải núi tây như cũ
  const MASSIF = has("nomassif") ? null : (() => {
    const P = PATHS[3], d2 = (x, z, [ax, az], [bx, bz]) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
    return makeMassif({ seed: 19, radius: 430,
      // [x, z, cao]: đỉnh bắc đèo ~150 m, sống núi vòng hình móng ngựa ôm lòng chảo hồ phía nam đèo, đỉnh chính ~200 m ở góc tây nam sát vách rìa
      ridge: [[-930, 820, 110], [-800, 380, 150], [-700, 60, 100], [-860, -120, 135], [-1010, -420, 175], [-1100, -760, 205], [-860, -620, 150], [-640, -520, 105], [-500, -430, 60]],
      bowls: [{ x: -720, z: -250, r: 45, level: 60, lip: 6, outlet: { angle: 0, w: 9 } }],   // khe xả phía đông -> thác đổ xuống vũng đầu suối
      falls: [{ x: -640, z: -250, r: 24, bottom: 27, wall: 6 }],                                   // lòng chảo chân thác: vách dựng ~33 m, nước rơi tự do                                           // hồ trên núi (mặt nước 60 m), phía đông là vách dốc -> thác (bước sau)
      pass: { floor: 68, dist: (x, z) => { let d = Infinity; for (let i = 1; i < P.length; i++) d = Math.min(d, d2(x, z, P[i - 1], P[i])); return d; } } });
  })();
  if (MASSIF) VALLEY.clear.push([-450, 0, 540]);                      // bỏ đoạn giữa dải núi tây (dải đông giữ nguyên)
  // Suối khe đá chảy ngang thung lũng (tây -> đông) phía nam làng, ngoài vòng trụ đá; đường ra cổng nam qua suối bằng cầu gỗ (nostream: không suối)
  // suối bắt đầu từ vũng chân thác dưới hồ trên núi tây (có núi), không thì từ x = -420
  const STREAM = has("nostream") ? null : [...(has("nomassif") ? [] : [[-640, -250], [-598, -253], [-520, -262]]), [-420, -250], [-260, -300], [-120, -270], [0, -292], [130, -310], [260, -270], [420, -320]];
  const SW = 4.5, SLEVEL = [-4, -5];                                  // nửa bề rộng mặt nước, mực nước đầu / cuối
  // Suối cỏ (mặc định): mặt nước gần ngang mặt đất (thấp hơn 2 bờ ~0,35 m), 2 bờ thảm cỏ, lác đác vài hòn đá thấp, nước trong màu ven biển - oldbrook: khe đá sâu như cũ
  const GRASSY = !has("oldbrook");
  const poolN = makeNoise(8);                                        // chỗ vũng sâu dọc suối
  // Bên kia suối (qua cầu): thảo nguyên cỏ cao, đá tảng nhiều dáng, 1 núi đá phía đông, làng hoang bị đốt phá phía tây (nosouth: không có)
  const SOUTH = !has("nosouth");
  const RUIN = { x: -150, z: -405, r: 40 }, MOUNT = { x: 190, z: -428, r: 38, h: 55 };
  const steppe = (x, z) => (SOUTH ? THREE.MathUtils.smoothstep(-z, 312, 345) : 0);   // 0 bờ bắc .. 1 thảo nguyên
  // Vùng chết: 0 ở mép thảo nguyên (-480) .. 1 từ -950 vào sâu (mép lượn theo nhiễu); ao bùn nhỏ nước đục rải chỗ sâu, tránh đường
  const deadN = makeNoise(41);
  const deadK = (x, z) => (DEAD ? THREE.MathUtils.smoothstep(-z + deadN.fbm(x / 160, z / 160, 2) * 90, 480, 950) : 0);
  // Rừng sồi phía tây (sau dải núi tây thung lũng): sồi dày xen trảng cỏ (thú hoang, linh thảo); giáp vùng chết thì thưa dần - nowest: không có
  const westN = makeNoise(53);
  const GLADES = [[-820, 260, 42], [-1010, 700, 48], [-560, 560, 38], [-1060, 60, 40], [-720, 960, 36], [-960, 1080, 30], [-1080, -300, 34]];
  const westK = (x, z) => (WEST ? THREE.MathUtils.smoothstep(-x + westN.fbm(z / 220, x / 220, 2) * 80, 540, 700) * (1 - deadK(x, z)) : 0);
  const gladeK = (x, z) => GLADES.reduce((k, [gx, gz, r]) => k * THREE.MathUtils.smoothstep(Math.hypot(x - gx, z - gz), r, r + 30), 1);
  const PONDS = [];
  if (DEAD) {
    const R = rng(77), P = PATHS[1], TN = makeNoise(LAND_SEED);
    const relief = (x, z) => BIOMES.deadland.height(x, z, TN);           // độ cao vùng chết (cùng nhiễu với terrain) -> ao vào chỗ trũng
    const pathD = (x, z) => { let d = Infinity; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
    for (let i = 0; i < 3000 && PONDS.length < 16; i++) {
      const x = -250 + R() * 500, z = -1140 + R() * 560, r = 9 + R() * 11, h = relief(x, z);
      if (pathD(x, z) < r + 14 || PONDS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 30)) continue;
      let low = true;                                                     // đáy hõm: thấp hơn mọi điểm quanh 1,6 r
      for (let a = 0; a < 8 && low; a++) low = relief(x + Math.cos(a * 0.785) * r * 1.6, z + Math.sin(a * 0.785) * r * 1.6) > h + 0.4;
      if (!low) continue;
      PONDS.push({ x, z, r, sink: 0.7, depth: 1.8, bank: 14, disc: 1.08, sand: false, color: 0x8a8a5e });
    }
  }
  const pondD = (x, z) => { let d = Infinity; for (const p of PONDS) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r); return d; };
  const land = createTerrain({
    size: SIZE, seg: STREAM ? 420 : 240, tiles: 7, extent: SEA ? [-SIZE / 2, SEA.east, -SIZE / 2, SIZE / 2] : null, shape: SEA ? seaShape : null, massifs: MASSIF ? [MASSIF] : null,                    // lưới dày (6,7 m) cho khe suối; đất 2,8 km chia 7 x 7 ô (ô ngoài khung hình không vẽ)
    seed: LAND_SEED, biomes, farR: 1100, nearR: 260, look: "real",
    flat: [[-flatR, flatR, -flatR, flatR]], lakes: [...PONDS, ...(MASSIF ? MASSIF.lakes.map((L) => ({ ...L, depth: 4.5, bank: 18, sand: false, disc: 1.15, material: clearWater({ depthK: 3, waves: 0.4 }) })) : []),
      ...(MASSIF && STREAM ? [{ x: STREAM[0][0], z: STREAM[0][1], r: 16, wobble: 0.3, level: ({ riverLevel }) => riverLevel(0) + 0.05, depth: 3, bank: 8, disc: 1.12, sand: false, material: clearWater({ depthK: 6, waves: 0.6 }) }] : [])], forests: [], path: PATHS,   // lakes: ao vùng chết + hồ trên núi tây
    mountains: { north: null, east: null }, river: STREAM ?? [[-3000, -3000], [-3100, -3100]],
    riverShape: { w: SW, bank: 7, depth: 1.2, level: SLEVEL, sand: false, color: 0x2c4a48, bridge: false, trees: false, ...(GRASSY && { follow: 0.35, bank: 9, wade: 0.75, deepAt: (t) => 1 + THREE.MathUtils.smoothstep(poolN.fbm(t * 9, 0.5, 2), -0.05, 0.12),   // vài đoạn vũng sâu gấp đôi; lính lội qua (ngập ~0,75 m)
      material: clearWater({ depthK: 8, waves: 0.3, colors: { shallow: 0x7fd6c8, mid: 0x147a88, deep: 0x07425a, sky: 0xd6ecf2 } }) }) },
    valleys: [VALLEY], wallPines: false,
    meadow: { tuft: 0.8, log: 1, clear: [[0, 0, VILLAGE_R + 6], ...(SOUTH ? [[MOUNT.x, MOUNT.z, MOUNT.r]] : []), ...(SEA ? Array.from({ length: 12 }, (_, i) => [1380, -1100 + i * 200, 230]) : [])],   // bãi cát: không cỏ
      tuftAt: (x, z) => 1 + 2 * steppe(x, z) * (Math.hypot(x - RUIN.x, z - RUIN.z) < RUIN.r + 6 ? 0.25 : 1) },   // thảo nguyên: thêm ít cỏ khô (cỏ cao chính: tallgrass.js)
    soil: LAWN ? { lawn: true, wear: 0.35,
      sandAt: SEA || (STREAM && GRASSY) ? (x, z, y) => {
        if (SEA && x >= 1150) return inBay(x, z) * THREE.MathUtils.smoothstep(x, 1150, 1230) + (1 - inBay(x, z)) * THREE.MathUtils.smoothstep(x, 1300, 1400);
        if (!STREAM || !GRASSY || z > -200 || z < -380) return 0;                                  // suối cỏ: đáy + viền mép nước là cát
        let d = Infinity;
        for (let i = 1; i < STREAM.length; i++) { const [ax, az] = STREAM[i - 1], [bx, bz] = STREAM[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); }
        return 1 - THREE.MathUtils.smoothstep(d, SW + 0.6 + 0.8 * mossN.fbm(x / 9, z / 9, 2), SW + 2.6);
      } : null,
      bareAt: (x, z) => { const nk = northK(x, z); if (nk) return nk * THREE.MathUtils.smoothstep(westN.fbm(x / 45 - 5, z / 45 + 2, 3), 0.05, 0.6) * 0.45;   // thung bắc: đất sỏi loang
        const k = deadK(x, z); return k ? Math.min(1, k * (0.3 + 0.7 * THREE.MathUtils.smoothstep(deadN.fbm(x / 40 + 3, z / 40, 3), -0.3, 0.3)) + 0.9 * (1 - THREE.MathUtils.smoothstep(pondD(x, z), 3, 14))) : 0; },   // vùng chết: đất trơ loang, bờ ao bùn
      mossAt: (x, z) => {
      const r = Math.hypot(x, z), ring = THREE.MathUtils.smoothstep(r, 115, 140) * (1 - THREE.MathUtils.smoothstep(r, 200, 230));   // vòng trụ đá
      const patch = THREE.MathUtils.smoothstep(mossN.fbm(x / 90, z / 90, 2), 0.15, 0.35) * THREE.MathUtils.smoothstep(r, 190, 240) * 0.7;   // ngoài vòng: ít mảng rêu loang
      let brook = 0;                                                                                // khe suối: rêu phủ (suối cỏ: không)
      if (STREAM && !GRASSY) for (let i = 1; i < STREAM.length; i++) { const [ax, az] = STREAM[i - 1], [bx, bz] = STREAM[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); brook = Math.max(brook, 1 - THREE.MathUtils.smoothstep(Math.hypot(x - ax - vx * t, z - az - vz * t), 10, 22)); }
      const wood = westK(x, z) ? westK(x, z) * (0.35 + 0.4 * THREE.MathUtils.smoothstep(westN.fbm(x / 35, z / 35, 2), -0.3, 0.4)) : 0;   // đất rừng sồi: rêu + lá mục loang
      return Math.max(ring, patch, brook, wood);
    } } : {},
  });
  stage.scene.add(land.group);
  mark("địa hình");

  // ---------- Bờ đá + đá giữa dòng (stream.js), cầu gỗ cũ chỗ đường cắt qua (scenery.js bridge, như cảnh mẫu) ----------
  const BRIDGE_W = 10.8;                                             // cầu gỗ qua suối rộng 10,8 m (gấp 3 cầu cũ 3,6 m): cả đoàn quân qua cùng lúc
  const crossings = land.bridges.map(([a, b]) => [(a.x + b.x) / 2, (a.z + b.z) / 2]);
  const banks = STREAM ? streamBanks({ points: STREAM, heightAt: land.heightAt, w: SW, bank: 7, level: land.riverLevel, ...(GRASSY && { rocks: 0.1, low: true, mid: 45 }), skip: (x, z) => crossings.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < BRIDGE_W + 3), queue,
    onBuilt: (m) => { if (LIVE) return; bakeLight([m], { sun: stage.sun, cell: 1 }); m.castShadow = false; gs?.add([m]); } }) : null;
  if (banks) stage.scene.add(banks.group);
  const streamD = (x, z) => banks ? banks.near(x, z) : Infinity;
  const bridges = land.bridges.map(([a, b]) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 2, y = Math.max(land.heightAt(a.x, a.z), land.heightAt(b.x, b.z));
    const br = oldBridge({ len, width: BRIDGE_W, sag: 0.3, legs: 6 });
    br.position.set((a.x + b.x) / 2, y + 0.15, (a.z + b.z) / 2);
    br.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    stage.scene.add(br);
    land.addDeck(a, b, BRIDGE_W / 2 - 0.2, y + 0.15, y + 0.15, 1.5);                  // mặt cầu đi bộ: người / thú qua cầu không lội xuống khe (land.standAt); rộng bằng lối mở trên lưới đường đi (BRIDGE_W - 0,8) - bị đẩy ra mép không rơi xuống
    return br;
  });
  mark("suối + cầu");

  // ---------- Làng Vương quốc (chỉ nhà cổ trang) ----------
  const village = makeKingdomVillage({ radius: VILLAGE_R, gates: GATES, seed: 3, level: 2, queue,
    onBuilt: (b) => { emit("building", b); if (LIVE) return; bakeLight([b], { sun: stage.sun, cell: 0.5, aoRange: 4 }); b.traverse((m) => { if (m.isMesh) m.castShadow = false; }); gs?.add([b]); } });
  stage.scene.add(village.group);
  mark("làng (đặt chỗ)");

  // ---------- "Xứ đá": vòng trụ đá vôi quanh làng (130-195 m, chừa khe 2 cổng) + cụm trụ đá rải rác khắp thung lũng (tránh làng, đường) ----------
  const ring = kingdomCliffs({ heightAt: land.heightAt, gates: GATES.slice(0, 2), open: GATES.slice(2), r0: 135, r1: 195 });   // khe đông / tây: mở thêm, giữ chỗ các trụ cũ
  const segD = (x, z, [ax, az], [bx, bz]) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
  const nearPath = (x, z, d) => PATHS.some((P) => P.some((p, i) => i && segD(x, z, P[i - 1], p) < d));
  const pillars = stonePillars({
    heightAt: land.heightAt, area: [-lim, lim, -lim, lim], count: 26,
    avoid: (x, z) => Math.hypot(x, z) < 120 || (SOUTH && z < -322) || nearPath(x, z, 22) || streamD(x, z) < 26 || ring.userData.spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 30) || land.slopeAt(x, z) > 0.35,
  });
  mark("trụ đá");

  // ---------- Bên kia suối: núi đá + làng hoang + đá tảng rải khắp thảo nguyên (dựng dần, vẽ sẵn bóng lúc dựng xong) ----------
  let rocks = null, mountain = null, ruins = null, steppeGrass = null;
  if (SOUTH) {
    const bake = (o, cell, cast = true) => { if (LIVE) return; bakeLight([o], { sun: stage.sun, cell, aoRange: 4 }); o.traverse((m) => { if (m.isMesh) m.castShadow = false; }); if (cast) gs?.add([o]); };
    mountain = rockMountain({ r: MOUNT.r, h: MOUNT.h, seed: 4, heightAt: land.heightAt, x: MOUNT.x, z: MOUNT.z });
    mountain.position.set(MOUNT.x, land.heightAt(MOUNT.x, MOUNT.z), MOUNT.z);
    stage.scene.add(mountain);
    queue.add(() => bake(mountain, 1.5, false), MOUNT.x, MOUNT.z, -60);          // bóng xuống đất: có trong ảnh bóng từ đầu
    ruins = ruinedVillage({ heightAt: land.heightAt, x: RUIN.x, z: RUIN.z, radius: RUIN.r, count: 8, fires: 4, seed: 6, queue, onBuilt: (b) => { emit("ruin", b); bake(b, 0.5); } });
    stage.scene.add(ruins.group);
    queue.add(() => bake(ruins.debris, 0.5, false), RUIN.x, RUIN.z);
    rocks = scatterRocks({ heightAt: land.heightAt, area: [-275, 280, -limS + 8, -316], count: 60, sizes: [1, 300], seed: 12, queue,
      avoid: (x, z) => streamD(x, z) < SW + 9 || nearPath(x, z, 7) || ruins.near(x, z) < 5 || Math.hypot(x - MOUNT.x, z - MOUNT.z) < MOUNT.r * 1.3 || land.slopeAt(x, z) > 0.4,
      single: (o) => o.V >= 20,                                       // đá to để riêng: làm mỏ đá được (trang game)
      onBuilt: (m) => { if (m.userData.rock) emit("rock", m); bake(m, 1); } });
    stage.scene.add(rocks.group);
    // thảo nguyên: cỏ cao tới gối / hông, vạt dày vạt thưa; thưa + thấp quanh làng cháy, trơ sát đá / đường / bờ suối
    const gN = makeNoise(29);
    steppeGrass = tallGrass({ heightAt: land.heightAt, area: [-295, 295, -limS - 10, -300], perM2: 1.3, height: [0.75, 1.45], queue,
      density: (x, z) => {
        const k = steppe(x, z) * THREE.MathUtils.smoothstep(gN.fbm(x / 45, z / 45, 3), -0.35, 0.15);
        if (!k || nearPath(x, z, 3.5) || streamD(x, z) < SW + 7 || land.slopeAt(x, z) > 0.5) return 0;
        if (Math.hypot(x - MOUNT.x, z - MOUNT.z) < MOUNT.r * 1.05 || rocks.near(x, z) < 0.4) return 0;
        return ruins.near(x, z) < 6 ? k * 0.15 : k;
      } });
    stage.scene.add(steppeGrass.group);
  }
  // ---------- Vùng chết (deadland.js): cây khô trơ cành, gốc gãy, gỗ đổ, xương thú, vũng bùn quanh ao; cỏ chết khô xám thưa dần ----------
  let dead = null, deadGrass = null;
  if (DEAD) {
    const area = [-290, 290, -WIDE + 15, -470];
    dead = deadLand({ heightAt: land.heightAt, slopeAt: land.slopeAt, area, depth: (x, z) => deadK(x, z) ** 0.8, ponds: PONDS, queue,
      avoid: (x, z) => nearPath(x, z, 5) || Math.hypot(x - MOUNT.x, z - MOUNT.z) < MOUNT.r * 1.4 || Math.hypot(x - RUIN.x, z - RUIN.z) < RUIN.r + 10,
      });   // ngoài vùng ảnh bóng vẽ sẵn (lõi) -> chưa có bóng xuống đất
    stage.scene.add(dead.group);
    const gN = makeNoise(43);
    deadGrass = tallGrass({ heightAt: land.heightAt, area, perM2: 0.7, height: [0.45, 1.05], colors: GRASS_DEAD, blades: 7, seed: 47, queue,
      density: (x, z) => {
        const k = deadK(x, z);
        if (k < 0.05 || nearPath(x, z, 3) || pondD(x, z) < 1 || land.slopeAt(x, z) > 0.5) return 0;
        return Math.min(1, k * 1.6) * (1 - 0.6 * k) * THREE.MathUtils.smoothstep(gN.fbm(x / 38, z / 38, 3), -0.3, 0.2);   // mép: dày, sâu: thưa đám
      } });
    stage.scene.add(deadGrass.group);
  }
  // ---------- Rừng sồi phía tây (oakforest.js): sồi chặt được, bụi, gỗ đổ, nấm; trảng cỏ có sồi cổ thụ, linh thảo, thú hoang ----------
  let forest = null;
  const herbs = [], herds = [];
  if (WEST) {
    forest = oakForest({ heightAt: land.heightAt, slopeAt: land.slopeAt, area: [-WIDE + 8, -500, -620, WIDE - 8], queue,
      density: (x, z) => westK(x, z) * gladeK(x, z) * (MASSIF ? 1 - THREE.MathUtils.smoothstep(MASSIF.height(x, z), 25, 80) : 1),   // trên núi: thưa dần (rừng cây thật phủ sau)
      avoid: (x, z) => nearPath(x, z, 6) || (EDGE && EDGE.sd(x, z) > -14) || land.nearLake(x, z, 6),   // hồ trên núi: chừa bờ 6 m
      onTree: (p) => emit("tree", p) });
    stage.scene.add(forest.group);
    const R = rng(91);
    GLADES.forEach(([gx, gz, r], i) => {
      if (i % 2 === 0) queue.add(() => {                               // sồi cổ thụ giữa trảng
        const t = makeBigTree("ancient", { seed: 300 + i, size: 0.9 + R() * 0.2, detail: "low" });
        const x = gx + (R() - 0.5) * r * 0.4, z = gz + (R() - 0.5) * r * 0.4;
        t.position.set(x, land.heightAt(x, z) - 0.2, z); t.rotation.y = R() * 6.28;
        stage.scene.add(t); emit("tree", t);
      }, gx, gz);
      for (let k = 0; k < 2; k++) {                                    // linh thảo mép trảng (hái được: gather "herb")
        const a = R() * 6.28, d = r * (0.6 + R() * 0.3), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
        if (land.slopeAt(x, z) > 0.4 || nearPath(x, z, 5)) continue;
        const h = herbPatch({ seed: 40 + i * 3 + k });
        h.position.set(x, land.heightAt(x, z), z); h.rotation.y = R() * 6.28;
        stage.scene.add(h); herbs.push(h); emit("herb", h);
      }
    });
    // thú hoang (con mồi lấy thịt + thú dữ): chỉ là danh sách chỗ ở - trang game sinh đàn (wildherds.js), trang mẫu đặt đứng yên
    herds.push(["deer", 6, ...GLADES[0]], ["deer", 5, ...GLADES[1]], ["boar", 4, ...GLADES[2]], ["boar", 5, ...GLADES[3]], ["deer", 4, ...GLADES[4]],
      ["hare", 6, ...GLADES[5]], ["wolf", 5, -1120, 420, 60], ["bear", 3, ...GLADES[6]]);   // gấu: mẹ + 2 con (wildherds.js herdMember)
    for (let i = 0; i < herds.length; i++) { const [type, count, x, z, r] = herds[i]; herds[i] = { type, count, x, z, r: Math.min(r, 45) }; }
  }
  mark("rừng sồi");
  // ---------- Thung lũng bắc: mỏ (gold / stone / spirit: trang game thêm chỗ khai thác), đá tảng rải dày dần về chân vách, cửa ải cuối đường ----------
  let northRocks = null, pass = null;
  const northSpots = [];
  const mines = [];
  if (NORTH) {
    const R = rng(57);
    const bakeN = (o, cell) => { if (!LIVE) bakeLight([o], { sun: stage.sun, cell, aoRange: 4 }); o.traverse((m) => { if (m.isMesh) m.castShadow = false; }); };
    const crags = CRAGS.map(([x, z, r, h], i) => {
      const m = rockMountain({ r, h, seed: 60 + i, heightAt: land.heightAt, x, z });
      m.position.set(x, land.heightAt(x, z), z);
      stage.scene.add(m);
      queue.add(() => bakeN(m, 1.5), x, z);
      return m;
    });
    northSpots.push(...crags.flatMap((m) => m.userData.spots));
    for (const [kind, x, z] of MINES) {
      const o = (kind === "gold" ? goldMine : kind === "stone" ? stoneQuarry : spiritVein)({ seed: Math.floor(R() * 100) });
      o.position.set(x, land.heightAt(x, z), z); o.rotation.y = R() * 6.28;
      stage.scene.add(o); mines.push(o); emit(kind, o);
    }
    northRocks = scatterRocks({ heightAt: land.heightAt, area: [-320, 320, 470, WIDE - 30], count: 420, sizes: [1.5, 900], seed: 33, queue,
      avoid: (x, z) => nearPath(x, z, 8) || mines.some((m) => Math.hypot(x - m.position.x, z - m.position.z) < 14) || CRAGS.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r * 1.2) || land.slopeAt(x, z) > 0.8 || R() > 0.3 + 0.7 * THREE.MathUtils.smoothstep(Math.abs(x), 60, 260),   // giữa thung thưa, sát vách dày
      single: (o) => o.V >= 20,
      onBuilt: (m) => { if (m.userData.rock) emit("rock", m); bakeN(m, 1); } });
    stage.scene.add(northRocks.group);
    const P = PATHS[0], [ex, ez] = P[P.length - 1];                    // cửa ải: cổng đá lớn sát chân vách rìa bắc, cuối đường
    pass = mountainGate({ span: 18, height: 12 });
    mergeStatic(pass);
    pass.position.set(ex, land.heightAt(ex, ez), ez - 6);
    stage.scene.add(pass);
  }
  mark("thung lũng bắc");
  const cliffs = new THREE.Group();
  cliffs.add(ring, pillars);
  cliffs.userData.spots = [...ring.userData.spots, ...pillars.userData.spots];
  if (!has("nocliff")) stage.scene.add(cliffs);
  mark("bên kia suối");

  // ---------- Cây cối kiểu cảnh mẫu (greenery.js): dương xỉ + bụi dày ở chân vách và ven đường, đám thưa đám dày ngoài đồng,
  // xen ít giữa các nhà; tránh đường, sân, nhà và 2 khoảng trống để xây trong làng. Cây to quanh rìa làng, ven đường, chân vách ----------
  setTreeWind({ trees: 0.2 });                                       // cây to rung nhẹ như bụi cỏ (gió mặc định làm tán cây lắc mạnh)
  let greens;
  {
    const N = makeNoise(17), spots = cliffs.userData.spots, R = Math.random;
    const pathD = (x, z) => { let d = Infinity; for (const P of PATHS) for (let i = 1; i < P.length; i++) d = Math.min(d, segD(x, z, P[i - 1], P[i])); return d; };
    const cliffD = (x, z) => { let d = Infinity; for (const [cx, cz] of spots) d = Math.min(d, Math.hypot(x - cx, z - cz)); return d; };
    const houseD = (x, z) => { let d = Infinity; for (const b of village.buildings) d = Math.min(d, Math.hypot(x - b.position.x, z - b.position.z) - (b === village.hall ? 9 : 4)); return d; };
    const inVillage = (x, z) => Math.hypot(x, z) < VILLAGE_R;
    const avoid = (x, z) => {
      if (pathD(x, z) < 3.5 || cliffD(x, z) < 9 || streamD(x, z) < SW + 1) return true;
      if (SOUTH && z < -300 && (rocks.near(x, z) < 0.3 || ruins.near(x, z) < 0 || Math.hypot(x - MOUNT.x, z - MOUNT.z) < MOUNT.r * 1.05)) return true;   // đá, nhà đổ, núi đá
      if (Math.abs(x) < 4 && z > 8 && z < VILLAGE_R + 2) return true;                       // phố lát đá
      if (Math.hypot(x, z - village.plaza.z) < 13 || houseD(x, z) < 2.5) return true;      // sân, nhà
      if (Math.abs(x) > 4 && Math.abs(x) < 7.5 && z > 14 && z < VILLAGE_R) return false;    // dải cỏ ven phố
      return inVillage(x, z) && houseD(x, z) > 9;                                           // trong làng: chỉ xen sát nhà, còn lại để xây
    };
    const dense = (x, z) => {
      const patch = Math.max(0, N.fbm(x / 55, z / 55, 3) + 0.15) * 0.9 * (1 - 0.75 * steppe(x, z));   // đám dày đám thưa ngoài đồng (thảo nguyên: thoáng, cỏ cao thay bụi)
      const foot = SOUTH && z < -300 ? 1 - Math.min(1, Math.max(0, (Math.min(rocks.near(x, z), Math.hypot(x - MOUNT.x, z - MOUNT.z) - MOUNT.r * 1.1) - 1) / 7)) : 0;   // chân đá rậm
      const c = 1 - Math.min(1, Math.max(0, (cliffD(x, z) - 12) / 30));                     // chân vách rậm
      const p = 1 - Math.min(1, Math.max(0, (pathD(x, z) - 4) / 10));                        // ven đường
      const edge = Math.max(0, 1 - Math.abs(Math.hypot(x, z) - VILLAGE_R - 14) / 16);       // rìa làng
      const verge = Math.abs(x) > 4 && Math.abs(x) < 7.5 && z > 14 && z < VILLAGE_R ? 1 : 0;   // dải cỏ giữa phố và nhà
      const yard = inVillage(x, z) ? 0.75 * (1 - Math.min(1, Math.max(0, houseD(x, z) - 2.5) / 6.5)) : 0;   // sát nhà rậm, xa nhà thưa dần
      const brook = 1 - Math.min(1, Math.max(0, (streamD(x, z) - 8) / 14));                  // ven suối rậm
      return Math.min(1, Math.max(c, p * 0.7, edge * 0.6, patch, verge, yard, brook * (GRASSY ? 0.3 : 0.9), foot * 0.8, 0.06));
    };
    const KINDS = ["sao", "non", "real", "da", "bang"], trees = [[-17, 4, "phuong", 0.5], [17, 16, "non", 0.5], [-15, -32, "real", 0.6], [16, -30, "sao", 0.55]];   // "real": cây thật (realtree.js)   // 2 bên sân, sau nhà chính
    for (let a = 0.15; a < Math.PI * 2; a += 0.42) {                                         // rìa làng, tránh 2 cổng
      if (GATES.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.35)) continue;
      const d = VILLAGE_R + 8 + R() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!avoid(x, z)) trees.push([x, z, KINDS[trees.length % KINDS.length], 0.55 + R() * 0.2]);
    }
    for (const P of PATHS) for (let i = 1; i < P.length; i++) for (const side of [-1, 1]) {   // ven đường ngoài làng
      const [ax, az] = P[i - 1], [bx, bz] = P[i], t = 0.3 + R() * 0.4, l = Math.hypot(bx - ax, bz - az);
      let x = ax + (bx - ax) * t + (-(bz - az) / l) * side * (8 + R() * 6), z = az + (bz - az) * t + ((bx - ax) / l) * side * (8 + R() * 6);
      const r = Math.hypot(x, z);
      if (r > 105 && r < 195) { const k = (205 + (r - 105) * 0.3) / r; x *= k; z *= k; }   // khe vòng trụ đá (tường thành, cổng): dời cây ra ngoài cho khỏi che cổng
      if (!avoid(x, z) && !inVillage(x, z) && !(SEA && x > 1100)) trees.push([x, z, trees.length % 2 ? "real" : KINDS[trees.length % KINDS.length], 0.6 + R() * 0.2]);   // ven đường: 1 nửa là cây thật   // bãi cát: cọ dừa (palms.js)
    }
    // RỪNG GỖ cạnh làng (2026-11-21 người dùng: nông dân không có gỗ gần nhà chính): ~50 cây phía tây bắc trong vòng thành, chỗ cố định (lưu ván nhận theo vị trí)
    // #norung: không có
    const FOREST = has("norung") ? null : { x: -62, z: 40, r: 27 };
    if (FOREST) {
      const hs = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
      let n = 0;
      for (let i = 0; i < 320 && n < 52; i++) {
        const a = hs(i, 1) * Math.PI * 2, d = Math.sqrt(hs(i, 2)) * FOREST.r, x = FOREST.x + Math.cos(a) * d, z = FOREST.z + Math.sin(a) * d * 0.8;
        if (pathD(x, z) < 5 || houseD(x, z) < 5 || cliffD(x, z) < 6 || streamD(x, z) < SW + 2 || Math.hypot(x, z - village.plaza.z) < 16) continue;
        if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 3.8)) continue;
        trees.push([x, z, n % 3 === 0 ? "real" : ["sao", "non", "da"][n % 3], 0.5 + hs(i, 3) * 0.15]); n++;
      }
    }
    const hot = [...spots.map(([x, z]) => [x, z, 38]), ...village.buildings.map((o) => [o.position.x, o.position.z, 11])];
    if (STREAM) for (let i = 0; i < 60; i++) { const [ax, az] = STREAM[Math.floor((i / 60) * (STREAM.length - 1))], [bx, bz] = STREAM[Math.floor((i / 60) * (STREAM.length - 1)) + 1], t = ((i / 60) * (STREAM.length - 1)) % 1; hot.push([ax + (bx - ax) * t, az + (bz - az) * t, 16]); }
    if (SOUTH) for (const [x, z, r] of rocks.spots) if (r > 2) hot.push([x, z, r + 8]);
    for (const P of PATHS) for (let i = 1; i < P.length; i++) for (let t = 0; t < 1; t += 0.1) hot.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t, 14]);
    greens = plantGreens({ heightAt: land.heightAt, slopeAt: land.slopeAt, area: [-lim, lim, -limS, lim], avoid, dense, trees, hot, queue,
      onBuilt: (o) => { const tree = greens.trees.includes(o); if (tree) emit("tree", o); if (LIVE || !gs) return; o.traverse((m) => { if (m.isMesh) gs.apply(m.material); }); if (tree) gs.add([o]); } });
    if (!has("nogreen")) stage.scene.add(greens.group);
  }
  mark("cây cỏ (tính chỗ)");

  // ---------- Cổng núi chỗ đường ra khỏi thung ----------
  const gates = PATHS.map((pts, gi) => {
    let [ax, az] = pts[2], [bx, bz] = pts[3], x = (ax + bx) / 2, z = (az + bz) / 2;
    if (gi === 3 && MASSIF) {                                         // cổng tây: chỗ cao nhất của đường (đỉnh đèo)
      let best = -Infinity;
      for (let i = 1; i < pts.length; i++) for (let t = 0; t < 1; t += 0.02) {
        const px = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pz = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, y = land.heightAt(px, pz);
        if (y > best) { best = y; x = px; z = pz; [ax, az] = pts[i - 1]; [bx, bz] = pts[i]; }
      }
    }
    const g = mountainGate({ span: 11, height: 8 });
    mergeStatic(g);
    g.position.set(x, land.heightAt(x, z), z);
    g.rotation.y = Math.atan2(bx - ax, bz - az);
    stage.scene.add(g);
    return g;
  });

  // ---------- Sương sớm: lớp sương mỏng bám đất (mist.js), loãng trong làng (thấy rõ quân / nhà), tan dần khi sát trụ đá / lên cao ----------
  const mist = has("nomist") ? null : createMist({
    heightAt: land.heightAt, size: 1200, layers: [1.2, 3.8], step: 12, color: 0xeeeee6, opacity: 0.32,   // sương sớm: lõi quanh làng
    density: (x, z) => {
      const vil = THREE.MathUtils.smoothstep(Math.hypot(x, z), 45, 150);
      let cd = Infinity;
      for (const [cx, cz] of cliffs.userData.spots) cd = Math.min(cd, Math.hypot(x - cx, z - cz));
      const wall = THREE.MathUtils.smoothstep(cd, 14, 34);                       // sát vách: tan hẳn (mặt sương cắt vào vách thành viền cứng)
      const high = THREE.MathUtils.smoothstep(land.heightAt(x, z), 18, 55);
      const brook = GRASSY ? 1 : THREE.MathUtils.smoothstep(streamD(x, z), 14, 30);           // khe suối: lớp phẳng vắt ngang miệng khe -> tắt, dùng dải sương riêng
      return (0.22 + 0.5 * vil) * wall * (1 - high) * brook * (1 - 0.85 * steppe(x, z));   // thảo nguyên: gần như không (lớp sương phủ chân đá thành viền xám)
    },
  });
  if (mist) stage.scene.add(mist.group);
  const cliffsEdge = EDGE ? edgeWall({ outline: EDGE, heightAt: land.heightAt, gaps: SEA ? [{ x: WIDE + 32, z: 0, w: 2 * 1080 }] : [], taper: 30 }) : null;   // có biển: bỏ cạnh đông
  if (EDGE) stage.scene.add(cliffsEdge);
  // bãi cát + nước nông (shoreline.js), 2 mũi đá (rockRidge) ôm vịnh
  const sunDir = new THREE.Vector3();
  // Biển Tinh Hải (kiểu Loạn Tinh Hải): đảo ngoài khơi (islands.js) - noisland: không có
  const ISL = SEA && !has("noisland") ? createIslands({ level: SEA.level, queue, list: [
    { x: 1960, z: 520, r: 70, h: 8, kind: "sand", palms: 70 },                              // đảo cọ
    { x: 2150, z: -480, r: 44, h: 62, kind: "spire", decor: "pagoda", palms: 12 },          // núi đá dựng, lầu tháp trên đỉnh
    { x: 2330, z: 110, r: 30, h: 3.5, kind: "flat", decor: "array", palms: 10 },           // trận truyền tống
    { x: 2720, z: -160, r: 130, h: 5, kind: "flat", decor: "market", palms: 90, stretch: [1, 0.8] },   // đảo chợ: phố + 萬寶閣 + cầu tàu
    { x: 2250, z: 900, r: 36, h: 9, kind: "sand", palms: 25 }, { x: 2335, z: 975, r: 24, h: 5, kind: "sand", palms: 12 },   // 2 đảo sinh đôi
    { x: 2560, z: -960, r: 110, h: 34, kind: "hill", palms: 200 },                          // đảo đồi rừng cọ
    { x: 3450, z: -700, r: 170, h: 130, kind: "spire", far: true }, { x: 3700, z: 420, r: 220, h: 90, kind: "hill", far: true },   // bóng đảo xa
    { x: 3300, z: 1300, r: 120, h: 70, kind: "spire", far: true }, { x: 3550, z: -1750, r: 150, h: 60, kind: "hill", far: true },
  ] }) : null;
  if (ISL) stage.scene.add(ISL.group);
  const seaH = ISL ? (x, z) => Math.max(land.heightAt(x, z), ISL.heightAt(x, z)) : land.heightAt;
  const coast = SEA ? createShoreline({ shoreX: SHORE, level: SEA.level, heightAt: seaH, bay: SEA.coast, sand: [1150, 1560], step: 3, sandStep: 4 }) : null;
  if (coast) stage.scene.add(coast.group, ...ARMS.map((pts, i) => rockRidge({ points: pts, heightAt: land.heightAt, height: [95, 22], width: 70, seed: 17 + i })));
  // rặng cọ dừa + sao biển, ốc, sò, đá cuội, gỗ trôi trên bãi cát (palms.js) - nopalm: không có
  // cảng Tinh Hải trong vịnh, cuối đường đông (harbor.js) + thuyền neo / chạy giữa cảng và các đảo (boats.js) - noharbor: không có
  const harbor = coast && !has("noharbor") ? createHarbor({ heightAt: land.heightAt, level: SEA.level, shoreX: SHORE, at: [1236, 0], queue,
    onBuilt: (m) => { if (LIVE) return; bakeLight([m], { sun: stage.sun, cell: 0.5, aoRange: 4 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); gs?.add([m]); } }) : null;
  if (harbor) {
    stage.scene.add(harbor.group);
    for (const p of harbor.piers) land.addDeck(p.a, p.b, p.hw, p.y, p.y);                   // quân đi được trên cầu tàu
    land.addDeck({ x: 1236 - 26, z: 0 }, { x: 1236 + 26, z: 0 }, 30, harbor.plazaY, harbor.plazaY);   // mặt quảng trường
  }
  const fleet = coast ? createFleet({ level: SEA.level }) : null;
  if (fleet) {
    stage.scene.add(fleet.group);
    const R = (() => { let s = 77; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    (harbor?.docks ?? []).forEach(([x, z, y], i) => { if (R() < 0.8) fleet.moor(i % 3 === 1 ? sampan({ seed: i }) : junk({ len: 11 + R() * 6, masts: R() < 0.3 ? 3 : 2, sail: ["#8a3324", "#c9a26b", "#5a3a2a"][i % 3], seed: i }), x, z, y); });
    (ISL?.docks ?? []).forEach(([x, z, y], i) => fleet.moor(i % 2 ? sampan({ seed: 20 + i }) : junk({ len: 12 + R() * 5, seed: 20 + i }), x, z, y));
    fleet.moor(towerShip({ seed: 4 }), 1560, -60, 0.15);                                    // lâu thuyền neo giữa vịnh
    fleet.sail(junk({ len: 15, masts: 3, seed: 31 }), [[1480, 0], [1900, -60], [2400, -220], [2560, -150], [2300, 40], [1850, 60]], { speed: 9 });   // cảng <-> đảo chợ
    fleet.sail(junk({ len: 12, sail: "#c9a26b", seed: 32 }), [[1700, 300], [2100, 600], [2400, 950], [2600, 600], [2250, 250]], { speed: 7, start: 0.4 });
    fleet.sail(sampan({ seed: 33 }), [[1440, -70], [1520, -110], [1600, -40], [1500, 20]], { speed: 2.5 });   // thuyền nan quanh vịnh
    fleet.sail(towerShip({ seed: 34, len: 30 }), [[2000, -700], [2450, -640], [2700, -760], [2350, -1200], [1950, -1000]], { speed: 5, start: 0.6 });
  }
  const armD = (x, z) => { let d = Infinity; for (const pts of ARMS) for (let i = 1; i < pts.length; i++) d = Math.min(d, segD(x, z, pts[i - 1], pts[i])); return d; };
  const palms = coast && !has("nopalm") ? beachPalms({ heightAt: land.heightAt, slopeAt: land.slopeAt, shoreX: SHORE, area: [1130, 1420, -1100, 1100], queue,
    avoid: (x, z) => nearPath(x, z, 6) || armD(x, z) < 42 || harbor?.contains(x, z, 6) || (EDGE && Math.abs(z) > 1150 && EDGE.sd(x, z) > -24) || land.heightAt(x, z) < SEA.level + 0.2,
    rocky: (x, z) => THREE.MathUtils.smoothstep(armD(x, z), 110, 45),
    onTree: (p) => emit("tree", p) }) : null;
  if (palms) stage.scene.add(palms.group);
  // sương vùng chết: mỏng ở mép thảo nguyên, dày đặc vào sâu, che bớt tầm nhìn
  const deadMist = DEAD && !has("nomist") ? createMist({
    heightAt: (x, z) => Math.max(land.heightAt(x, z), land.waterAt(x, z)?.level ?? -1e9), size: 2400, layers: [1.4, 4.5, 10], step: 8, color: 0xb9bdb6, opacity: 0.5,
    density: (x, z) => (z > -440 ? 0 : deadK(x, z) * (0.55 + 0.45 * deadN.fbm(x / 90 + 7, z / 90, 2)) * (1 - THREE.MathUtils.smoothstep(land.slopeAt(x, z), 0.08, 0.3))),   // dốc: tan (mặt sương phẳng cắt sườn gò thành mảng cứng)
  }) : null;
  if (deadMist) stage.scene.add(deadMist.group);
  // dải sương trôi chậm dọc lòng khe suối (mood.js createMistBanks: tấm mờ quay theo máy quay), dâng tới miệng khe (trên mặt nước 3,5-6 m)
  const brookMist = banks && !GRASSY && !has("nomist") ? (() => {
    const spots = [];
    for (let s = 10; s < banks.length; s += 18 + Math.random() * 10) {
      const p = banks.at(s);
      if (crossings.some(([cx, cz]) => Math.hypot(p.x - cx, p.z - cz) < BRIDGE_W + 8)) continue;              // chừa chỗ cầu (thấy rõ quân qua cầu)
      spots.push([p.x, land.riverLevel(p.t) + (GRASSY ? 0.8 + Math.random() : 3.5 + Math.random() * 2.5), p.z]);
    }
    const m = createMistBanks(stage.scene, { spots, color: 0xe4ebe6, opacity: 0.5, size: [34, 10], drift: 1.2 });
    m.items.forEach((it) => { it.m.userData.noCast = true; });
    return m;
  })() : null;
  mark("cổng, sương");

  // ---------- Thác nước (waterfall.js): nước chảy theo khe xả phía đông hồ trên núi, tới mép vách thì rơi tự do (3 luồng, đá chia dòng) xuống vũng đầu suối ----------
  // vách lòng chảo ốp cột đá xếp tầng (scenery.js cliff), đá chia dòng ở mép, đá quanh vũng, đá vụn chân vách (rocks.js)
  const fallSpots = [];
  const fall = MASSIF && STREAM ? (() => {
    const L = MASSIF.lakes[0], F = { x: -640, z: -250, r: 24 }, poolY = land.waterAt(F.x, F.z)?.level ?? 27;
    const lipX = F.x - F.r - 1, lipY = L.level - 0.5, R = rng(131), g = new THREE.Group();
    const strands = [{ off: -4.6, w: 3.6 }, { off: 1.7, w: 5.2, sp: 1.1 }, { off: 7.2, w: 2.0, sp: 0.8 }];
    const ff = createFreeFall({ lip: [lipX, lipY, F.z], dir: [1, 0], bottom: poolY, strands, speed: 3.6 });
    const flow = createWaterfall({ heightAt: land.heightAt, width: [9, 11], mist: 0, foamR: 0.01, from: [L.x + L.r * 0.9, L.level, L.z], to: [lipX + 0.5, lipY, F.z] });   // dòng chảy trong khe
    stage.scene.add(ff.group, flow.group);
    const put = (m, x, z, y = land.heightAt(x, z)) => { m.position.set(x, y, z); m.rotation.y = R() * 6.28; g.add(m); return m; };
    // đá chia dòng ở mép thác (giữa các luồng) + 2 tảng chặn 2 bên khe
    for (const [off, v] of [[-1.3, 14], [4.6, 9], [-9, 26], [11, 22]]) { put(rock({ kind: "block", volume: v, seed: 40 + Math.round(off * 3) }), lipX - 1.5, F.z + off, lipY - 1.2); fallSpots.push([lipX - 1.5, F.z + off, Math.cbrt(v) * 0.7]); }
    // cột đá ốp vách quanh lòng chảo (chừa khoảng sau màn nước - sau này làm hang)
    for (const [row, da, rr0, hk, r0] of [[0, 0.14, 5, 1, 5], [1, 0.2, 1, 0.55, 3.5]]) {          // hàng sau: cột cao tới mép vách · hàng trước: cột thấp xen kẽ, gờ đá nhô
      for (let a = 1.6 + row * 0.07; a <= 4.7; a += da + R() * 0.07) {
        if (Math.abs(a - Math.PI) < (row ? 0.42 : 0.3)) continue;
        const rr = F.r + rr0 + R() * 3, x = F.x + Math.cos(a) * rr, z = F.z + Math.sin(a) * rr, top = land.heightAt(x, z);
        const h = Math.max(4, (top - poolY + 3) * hk * (0.75 + R() * 0.45)), r = r0 + R() * 3;
        put(cliff({ r, h, seed: 300 + row * 50 + Math.floor(a * 100), lean: [(F.x - x) * 0.05, (F.z - z) * 0.05], step: 2.5, seg: 14 }), x, z, poolY - 1.5);
      }
    }
    // sau màn nước: vách lùi vào, cột đá thấp tối (chỗ cửa hang sau này)
    for (const dz of [-9, -3, 3, 9]) put(cliff({ r: 3.5 + R(), h: lipY - poolY - 2, seed: 520 + dz, step: 2.5, seg: 12 }), F.x - F.r - 6 - R() * 2, F.z + dz, poolY - 1);
    // đá quanh vũng (chừa phía đông - suối chảy ra) + vài tảng giữa vũng
    for (let i = 0; i < 18; i++) {                                    // 3 tảng giữa vũng, còn lại lấn mép nước (bờ vũng lởm chởm)
      const a = Math.PI * (0.3 + R() * 1.4) * (R() < 0.5 ? 1 : -1), rr = i < 3 ? 5 + R() * 6 : 13 + R() * 7, x = F.x + Math.cos(a) * rr, z = F.z + Math.sin(a) * rr;
      if (Math.cos(a) > 0.6 && rr > 12) continue;
      const v = i < 3 ? 3 + R() * 4 : 2 + R() * 22;
      put(rock({ kind: R() < 0.5 ? "round" : "block", volume: v, seed: 70 + i }), x, z, Math.min(land.heightAt(x, z), poolY + 0.3) - 0.4);
      fallSpots.push([x, z, Math.cbrt(v) * 0.6]);
    }
    mergeStatic(g);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    stage.scene.add(g);
    if (!LIVE) bakeLight([g], { sun: stage.sun, cell: 1, aoRange: 4 });
    // đá vụn chân vách
    const scree = scatterRocks({ heightAt: land.heightAt, area: [F.x - 38, F.x + 30, F.z - 40, F.z + 40], count: 45, sizes: [0.3, 5], seed: 141, queue,
      avoid: (x, z) => land.nearLake(x, z, 1) || streamD(x, z) < SW + 2 || Math.hypot(x - F.x, z - F.z) > F.r + 14,
      onBuilt: (m) => { if (LIVE) return; bakeLight([m], { sun: stage.sun, cell: 1 }); m.castShadow = false; gs?.add([m]); } });
    stage.scene.add(scree.group);
    return { update: (dt, cam) => { ff.update(dt, cam); flow.update(dt, cam); }, scree };
  })() : null;

  // ---------- Bướm + chim (fauna.js - trang phải await loadFauna() trước): bướm ven suối / quanh làng / trảng rừng sồi, đại bàng lượn quanh đỉnh núi tây, hải âu trên vịnh - nofauna: không có ----------
  const FA = has("nofauna") ? null : fauna();
  const bugs = FA ? FA.butterflies({ heightAt: land.heightAt, span: 0.3, spots: [
    ...(STREAM ? STREAM.slice(0, -1).flatMap(([ax, az], i) => [0.3, 0.75].map((f) => [ax + (STREAM[i + 1][0] - ax) * f, az + (STREAM[i + 1][1] - az) * f + 10, 16, 9])) : []),   // ven suối
    ...[0.4, 1.4, 2.5, 3.6, 4.7, 5.6].map((a) => [Math.cos(a) * 112, Math.sin(a) * 112, 18, 7]),                      // bãi cỏ quanh làng (trong vòng trụ đá)
    ...(WEST ? GLADES.map(([x, z, r]) => [x, z, r * 0.7, 6]) : []),                                                // trảng rừng sồi
  ] }) : null;
  if (bugs) stage.scene.add(bugs.group);
  const eagles = FA && MASSIF ? FA.birds("eagle", { heightAt: (x, z) => Math.max(land.heightAt(x, z) + 25, 150), rings: MASSIF.peaks.slice(0, 2).map(([x, z], i) => [x, z, 110 + i * 40, 35, 1 + (i === 0 ? 1 : 0)]) }) : null;
  if (eagles) stage.scene.add(eagles.group);
  const gulls = FA && SEA ? FA.birds("gull", { heightAt: () => SEA.level, minY: SEA.level + 6, seed: 11, rings: [[1300, 40, 60, 16, 4], [1480, -150, 90, 20, 5], [1620, 260, 120, 26, 4]] }) : null;
  if (gulls) stage.scene.add(gulls.group);
  // cá (fauna.js fish): ven suối, hồ dưới thác + hồ trên núi tây, biển đông gần bờ - chỗ nước nông quá thì bầy tự bỏ / thu vòng
  const seaW = SEA ? { level: SEA.level } : null;
  const fishes = FA?.fish ? FA.fish({ waterAt: (x, z) => land.waterAt(x, z) ?? (seaW && x > SHORE(z) - 10 && land.heightAt(x, z) < SEA.level - 0.3 ? seaW : null), heightAt: land.heightAt, schools: [
    ...(STREAM ? STREAM.slice(0, -1).map(([ax, az], i) => [(ax + STREAM[i + 1][0]) / 2, (az + STREAM[i + 1][1]) / 2, 6, 4, 0.28]) : []),
    ...(MASSIF ? [[-640, -250, 14, 8, 0.4], ...MASSIF.lakes.map((L) => [L.x, L.z, L.r * 0.6, 9, 0.4])] : []),
    ...(SEA ? [[-120, 22, 10, 0.55, 55], [140, 26, 12, 0.6, 75], [420, 20, 9, 0.5, 50], [-380, 24, 10, 0.6, 80], [40, 30, 14, 0.7, 120]].map(([z, r, n, l, off]) => [SHORE(z) + off, z, r, n, l]) : []),   // ngoài mép nước SHORE(z)
  ] }) : null;
  if (fishes) stage.scene.add(fishes.group);
  // mây mù quấn đỉnh núi tây (mountainfog.js): dày dần lên đỉnh; #noclouds: tắt
  const clouds = MASSIF && !has("noclouds") ? createMountainFog({ massif: MASSIF, heightAt: land.heightAt, seed: 3,
    avoid: (x, z) => nearPath(x, z, 140) || Math.hypot(x + 690, z + 250) < 170 }) : null;
  if (clouds) stage.scene.add(clouds.group);

  // ---------- Không khí vùng (regionmood.js) + nền núi xa ----------
  const F = stage.scene.fog, backdrop = createBackdrop(stage.scene, { radius: 2400, haze: 0xd2dde4, seed: 7 });
  const mood = createRegionMood(stage, { field: biomes, vignette }), M = mood.cur;

  // ---------- Bóng vẽ sẵn (bakelight.js), tắt hẳn bóng đổ tính trực tiếp (tra bóng từng điểm ảnh: ~8 FPS ở màn 1920 x 1080):
  //  - nhà, cổng, trụ đá: tự che + tối góc ghi vào màu đỉnh (bakeLight)
  //  - bóng nhà / trụ đá / cổng / cây to đổ xuống đất: ảnh bóng nhìn từ trên xuống (bakeGroundShadow) - đất, sân, bụi, lính đọc ảnh này
  // liveshadow: cách cũ (bóng tính trực tiếp) để so sánh ----------
  const recv = (o) => { if (gs) o.traverse((m) => { if (m.isMesh) gs.apply(m.material); }); };
  if (LIVE) {
    bakeLight([cliffs], { sun: stage.sun, cell: 1.5 });
    cliffs.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = false; });
    land.group.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  } else {
    // trụ đá: vẽ sẵn bóng từng khối trong hàng đợi (ưu tiên sớm: như gần hơn 80 m); nhà dựng sau: bake lúc dựng xong (onBuilt)
    cliffs.traverse((m) => { if (!m.isMesh) return; m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere.center; queue.add(() => bakeLight([m], { sun: stage.sun, cell: 1.5 }), c.x, c.z, -80); });
    bakeLight([...gates, ...bridges], { sun: stage.sun, cell: 0.5, aoRange: 4 });
    gs = bakeGroundShadow([...gates, ...bridges, cliffs, ...(banks ? [banks.group] : []), ...(SOUTH ? [mountain, ruins.debris] : [])], { renderer: stage.renderer, sun: stage.sun, heightAt: land.heightAt, area: [-lim - 20, lim + 20, -limS - 20, lim + 20] });
    recv(land.group); recv(greens.group);
    if (steppeGrass) gs.apply(steppeGrass.material);
    village.group.children.forEach((m) => { if (!village.buildings.includes(m)) recv(m); });   // sân, phố lát đá
    stage.sun.castShadow = false;
    stage.scene.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    queue.onDone(() => gs.redraw());                                 // dựng xong hết: vẽ lại cả ảnh bóng (mép mờ đều)
  }

  return {
    massif: MASSIF,
    backdrop, land, biomes, village, cliffs, ring, banks, bridges, gates, rocks, mountain, ruins, greens, steppeGrass, mist, gs, edge: EDGE, cliffsEdge, dead, deadGrass, deadMist, ponds: PONDS,
    size: SIZE, bounds: [-WIDE, SEA ? 1400 : WIDE, -WIDE, WIDE], coast, islands: ISL, harbor, fleet,
    viewBounds: [-WIDE, SEA ? 2900 : WIDE, -WIDE, WIDE],                // máy quay đi được ra biển tới đảo chợ (lưới đường đi vẫn dùng bounds)
    viewHeightAt: ISL ? (x, z) => Math.max(land.heightAt(x, z), ISL.heightAt(x, z)) : land.heightAt, sea: SEA, fishes, palms, forest, herbs, herds, glades: GLADES, mines, northRocks, pass, core: [-lim, lim, -limS, lim], paths: PATHS, crossings, streamD, nearPath, stream: STREAM, live: LIVE,
    receive: recv,
    whenBuilt(fn) { listeners.push(fn); built.forEach(([kind, obj]) => fn(obj, kind)); },   // fn(vật, "building" | "ruin" | "tree" | "rock" (đá tảng to, userData.rock) | "herb" (bãi linh thảo) | "gold" / "stone" / "spirit" (mỏ vàng / mỏ đá / linh mạch))
    // Chặn lưới đường đi (nav.js createNavGrid): nước, khe suối, vách dốc, trụ đá, đá tảng, núi đá, cây chết, chân cổng; mở lại chỗ cầu.
    // Nhà / nhà đổ / cây to dựng dần: tự chặn khi dựng xong. Gọi 1 lần sau khi tạo nav.
    blockNav(nav, cell = 3) {
      const [x0, x1, z0, z1] = [-WIDE - 40, SEA ? SHORE(0) + 60 : WIDE + 40, -WIDE - 40, WIDE + 40];
      // suối cỏ: không chặn (lính lội qua, land.standAt ngập ~0,75 m)
      for (let x = x0 + cell / 2; x < x1; x += cell) for (let z = z0 + cell / 2; z < z1; z += cell)
        if ((land.isWater(x, z) && !(GRASSY && streamD(x, z) < SW + 4 && !land.nearLake(x, z))) || land.slopeAt(x, z) > 0.6 || (!GRASSY && streamD(x, z) < SW + 3) || (EDGE && EDGE.sd(x, z) > -8 && !(SEA && x > 1100 && Math.abs(z) < 1080)) || (SEA && coast.isSea(x - 2, z))) nav.block(x, z, cell * 0.5, cell * 0.5);
      for (const [x, z, r] of [...ring.userData.solids, ...pillars.userData.solids]) nav.blockCircle(x, z, r);
      if (SEA) for (const pts of ARMS) for (let i = 1; i < pts.length; i++) for (let t = 0; t < 1; t += 0.1) nav.blockCircle(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, 30);   // mũi đá
      if (dead) for (const [x, z, r] of dead.spots) nav.blockCircle(x, z, Math.max(0.6, r));   // cây khô, bộ xương khổng lồ
      if (forest) for (const [x, z, r] of forest.spots) nav.blockCircle(x, z, Math.max(0.6, r));   // gốc sồi, gỗ đổ
      for (const [x, z, r] of [...fallSpots, ...(fall ? fall.scree.spots : [])]) nav.blockCircle(x, z, Math.max(0.6, r));   // đá thác nước, đá vụn chân vách
      if (palms) for (const [x, z, r] of palms.spots) nav.blockCircle(x, z, Math.max(0.6, r));   // gốc cọ
      if (northRocks) for (const [x, z, r] of [...northRocks.spots, ...northSpots]) nav.blockCircle(x, z, Math.max(0.6, r));
      for (const m of mines) nav.blockCircle(m.position.x, m.position.z, (m.userData.radius ?? 3) * 0.8);
      if (pass) for (const sx of [-1, 1]) nav.blockCircle(pass.position.x + sx * 9, pass.position.z, 1.6);
      if (SOUTH) {
        for (const [x, z, r] of [...rocks.spots, ...mountain.userData.spots]) nav.blockCircle(x, z, Math.max(0.6, r));
        for (const [x, z, r] of ruins.spots) if (r < 3) nav.blockCircle(x, z, 0.7);           // cây chết (nhà đổ: chặn khi dựng xong)
      }
      for (const g of gates) for (const sx of [-1, 1]) nav.blockCircle(g.position.x + Math.cos(g.rotation.y) * sx * 5.5, g.position.z - Math.sin(g.rotation.y) * sx * 5.5, 1.3);   // 2 chân cổng núi
      if (harbor) {
        for (const [x, z, w, d, r] of harbor.blocks) nav.block(x, z, w * 0.85, d * 0.85, r);
        for (const [x, z, r] of harbor.solids) nav.blockCircle(x, z, r);
        for (const p of harbor.piers) nav.unblock((p.a.x + p.b.x) / 2, p.a.z, p.b.x - p.a.x, 4.2, 0);
      }
      for (const [a, b] of land.bridges) nav.unblock((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) + 8, BRIDGE_W - 0.8, -Math.atan2(b.z - a.z, b.x - a.x));
      // vật dựng dần: nhà / nhà đổ chặn theo khung nền (xoay theo nhà), cây to chặn gốc
      const inv = new THREE.Matrix4(), box = new THREE.Box3(), tmp = new THREE.Box3(), m4 = new THREE.Matrix4();
      this.whenBuilt((o, kind) => {
        if (kind === "rock") return;                                   // đá: đã chặn theo vòng tròn ở trên
        if (kind === "tree") { nav.blockCircle(o.position.x, o.position.z, (o.userData.trunkRadius ?? 0.5) * o.scale.x + 0.6); return; }
        o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert(); box.makeEmpty();
        o.traverse((m) => { if (!m.isMesh || m.isSprite) return; m.geometry.computeBoundingBox(); tmp.copy(m.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld)); box.union(tmp); });
        if (box.isEmpty()) return;
        const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), w = c.clone().applyMatrix4(o.matrixWorld);
        nav.block(w.x, w.z, sz.x * 0.85, sz.z * 0.85, o.rotation.y);
      });
    },
    // mỗi khung hình: sương / không khí theo chỗ máy quay nhìn, gió cây cỏ, lửa khói làng hoang
    update(dt, t, controls) {
      mood.update(dt, controls.target.x, controls.target.z);
      const k = controls.tiltK;
      const far = Math.max(0, stage.camera.position.distanceTo(controls.target) - 90);   // lùi xa hơn tầm trong game: sương lùi theo
      F.near = M.fogNear * (1 - 0.4 * k) + far; F.far = M.fogFar * (1 - 0.23 * k) + far * 1.6;
      if (SEA) { const sk = THREE.MathUtils.smoothstep(controls.target.x, 1120, 1380) * (1 - THREE.MathUtils.smoothstep(-controls.target.z, 250, 450)); F.near += (300 - F.near) * sk; F.far += (2600 - F.far) * sk; }   // ra biển: trời trong, thấy đảo xa (trừ bãi biển sương mù phía nam)
      F.color.copy(M.sky).lerp(M.haze, k);
      if (SEA) { const bm = THREE.MathUtils.smoothstep(controls.target.x, 1000, 1180) * THREE.MathUtils.smoothstep(-controls.target.z, 250, 450); F.near += (40 - F.near) * bm; F.far += (300 - F.far) * bm; F.color.lerp(M.haze, bm * 0.5); }   // bãi biển sương mù đông nam
      stage.scene.background.copy(F.color);
      backdrop.setHaze(M.haze); backdrop.update(stage.camera);
      land.update(t); land.updateDetail(controls.target.x, controls.target.z);
      mist?.update(t, stage.camera);
      brookMist?.update(t);
      greens.update(t, stage.camera);
      steppeGrass?.update(t, stage.camera);
      coast?.update(t, sunDir.subVectors(stage.sun.position, stage.sun.target.position));
      deadGrass?.update(t, stage.camera);
      deadMist?.update(t, stage.camera);
      ruins?.update(t, dt);
      forest?.update(controls.target, dt);
      palms?.update(controls.target, dt);
      fleet?.update(dt);
      fall?.update(dt, stage.camera.position);
      clouds?.update(dt);
      bugs?.update(dt, stage.camera.position); eagles?.update(dt, stage.camera.position); gulls?.update(dt, stage.camera.position); fishes?.update(dt, stage.camera.position);
      harbor?.update(t);
      ISL?.update(t, stage.camera.position, controls.target, dt);
    },
  };
}
