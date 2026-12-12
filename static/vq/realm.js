// Map "Thế giới" kiểu chiến thuật (Warcraft): làng mình + 2-3 làng tộc máy đặt ngẫu nhiên trên thảo nguyên,
// đường đất dẫn ra các lãnh địa rồng ở rìa xa. Bước 2a: địa hình + làng + xe + người + camera chiến thuật + thanh % chờ tải.
// 2b: chọn quân, ra lệnh (units.js, rts_input.js). 2c: thanh điều khiển dưới màn hình, bản đồ nhỏ, sương mù chiến tranh.
// 2d: đánh nhau, đi săn. 2e: kinh tế (thực phẩm, gỗ, đá, vàng), xây nhà, tường / cổng / tháp nâng cấp, nhà chính 5 cấp,
//     nhiều loại lính, lò rèn, xe chỉ có khi nhà chính lên cấp 5 (bãi xe).
// 2f: bầy địch kéo tới đánh làng theo đợt (raids.js). 3: rồng canh 4 lãnh địa + kaiju (bosses.js), hạ rồng thì chiếm lãnh địa.
// 4: lưu ván chơi vào máy (rts_save.js). 5: lãnh địa khủng long phía đông bắc.
// 6: rồng bay khi đánh nhau + trùm nhiều chiêu (bosses.js, skillfx.js); anh hùng (heroes.js)
// 7: âm thanh (battle_sound.js) + chiêu anh hùng hiện thời gian hồi trên nút
// 8: màn hình bắt đầu chọn bộ tộc (rts_start.js) - 4 tộc khác hẳn nhau (tribes.js), mỗi tộc 4 anh hùng riêng;
//    tộc máy tự xây làng, tự đánh nhau và đánh mình (ai_tribe.js); làng đặt ngẫu nhiên, bản đồ nhỏ chỗ chưa tới tối đen.
// 9: tu tiên (cultivation.js): cảnh giới Luyện Khí -> Hóa Thần, bình cảnh + đan dược, linh thạch + linh mạch, pháp bảo, thiên kiếp;
//    bình nhỏ màu xanh giấu trong 1 di tích: ai giữ thì ruộng linh thảo mọc nhanh gấp 5.
//    Thắng: hạ cả 4 rồng HOẶC phá hết nhà chính tộc máy. Thua: nhà chính mình bị phá.
// 10: bản đồ rộng gấp 3 (cạnh 5,6 km); mỗi bộ tộc 1 vùng đất riêng (biomes.js): Vương quốc đồng cỏ xanh, Bộ lạc Thú thảo nguyên
//    vàng + cây keo + gò đá, Rừng xanh rừng rậm + ao, Sa mạc đồi cát + xương rồng + ốc đảo chà là; ván nào cũng đủ 4 vùng.
//    Chạy thử không cần chọn: /the-gioi?tribe=forest&ai=2&seed=5 (ai: số tộc máy hoặc "desert,beast")
import { THREE, mergeStatic } from "../lib3d/core.js";
import { createStage, mapControls, naturalGround } from "../lib3d/world.js";
import { createTerrain } from "../lib3d/terrain.js";
import { createMist } from "../lib3d/mist.js";
import { makeVillage, lairMark } from "./lib3d/village.js";
import { makeBigTree, treeWind } from "../lib3d/bigtree.js";
import { rng, makeTree } from "../lib3d/nature.js";
import { createNavGrid } from "../lib3d/nav.js";
import { makeMarker } from "../lib3d/drive.js";
import { createUnits, MARK, OWNER_MARK, isVillage } from "./lib3d/units.js";
import { createRtsInput } from "./rts_input.js";
import { createRtsHud } from "./rts_hud.js";
import { createMinimap } from "./rts_minimap.js";
import { createFogOfWar } from "./lib3d/fogofwar.js";
import { createCombat } from "./lib3d/combat.js";
import { spawnHerds } from "./lib3d/wildherds.js";
import { createLoader } from "../loader.js";
import { createLod } from "../lib3d/lod.js";
import { createBank } from "./rts_bank.js";
import { createGather } from "./lib3d/gather.js";
import { goldMine, stoneQuarry } from "./lib3d/resources.js";
import { createBuild, BUILDINGS } from "./lib3d/build.js";
import { TRIBES, TRIBE_KEYS, tribeMark } from "./lib3d/tribes.js";
import { createProduction, makeUnit } from "./lib3d/production.js";
import { createRaids } from "./lib3d/raids.js";
import { createBosses } from "./lib3d/bosses.js";
import { createSkillFx } from "./lib3d/skillfx.js";
import { createHeroes, HEROES } from "./lib3d/heroes.js";
import { createCultivation } from "./lib3d/cultivation.js";
import { createAiTribe } from "./lib3d/ai_tribe.js";
import { spiritVein, herbPatch, ruin, greenBottle } from "./lib3d/xianxia.js";
import { createBattleSound } from "./battle_sound.js";
import { createSave } from "./rts_save.js";
import { startScreen } from "./rts_start.js";
import { BIOMES, createBiomeField } from "./lib3d/biomes.js";
import { createPerfMeter } from "../lib3d/perf.js";
import { colorGrade, vignette } from "./lib3d/mood.js";
import { createRegionMood } from "./lib3d/regionmood.js";
import { createBackdrop } from "../lib3d/backdrop.js";
import { gate as mountainGate } from "../lib3d/scenery.js";
import { loadPaladins } from "./lib3d/paladin_crowd.js";

const holder = document.getElementById("stage");
const load = createLoader();
load.add(13);

// ---------- Kích thước thế giới ----------
const K = 1.75;                           // bản đồ cũ 3,2 km -> nhân 1,75 cạnh = diện tích gấp 3
const WORLD = 5600;                       // cạnh bản đồ (m)
const sc = (o) => ({ ...o, x: Math.round(o.x * K), z: Math.round(o.z * K) });
const lim = WORLD / 2 - 120;              // camera không đi quá mép
const VILLAGE_R = 85;                     // bán kính hàng rào làng

// 4 lãnh địa rồng ở rìa xa, mỗi nơi 1 màu rồng
const LAIRS = [
  { key: "fire",  x: -800, z: -1000, color: 0xe63946, en: "fire dragon land",   vi: "lãnh địa rồng lửa" },
  { key: "jade",  x: 1080, z: 260,   color: 0x2a9d8f, en: "jade dragon land",   vi: "lãnh địa rồng ngọc" },
  { key: "ice",   x: 380,  z: 1120,  color: 0x4dabf7, en: "ice dragon land",    vi: "lãnh địa rồng băng" },
  { key: "gold",  x: -1120, z: -320, color: 0xffb703, en: "golden dragon land", vi: "lãnh địa rồng vàng" },
].map(sc);
const KAIJU = sc({ key: "kaiju", x: -560, z: 960, color: 0x7b2cbf, en: "kaiju land", vi: "vùng đất kaiju" });
const DINO_LAND = sc({ key: "dino", x: 820, z: -760, color: 0x8a5a2b, en: "dinosaur land", vi: "lãnh địa khủng long" });
const LANDS = [...LAIRS, KAIJU, DINO_LAND];
const RIVER = [[-560, -1600], [-650, -1150], [-560, -760], [-700, -420], [-640, -60], [-760, 320], [-700, 640], [-860, 900]].map(([x, z]) => [x * K, z * K]);
const LAKES = [{ x: -900, z: 1080, r: 190 }, { x: 640, z: 520, r: 120 }].map((L) => ({ ...sc(L), r: Math.round(L.r * 1.4) }));
const FORESTS = [
  { x: 0, z: -1250, r: 420, d: 0.7 }, { x: 1300, z: -300, r: 380, d: 0.7 }, { x: -1350, z: 700, r: 360, d: 0.6 },
  { x: -620, z: -400, r: 200, d: 0.45 }, { x: 900, z: 1250, r: 300, d: 0.5 }, { x: 420, z: -520, r: 140, d: 0.35 },
].map((F) => ({ ...sc(F), r: Math.round(F.r * K) }));

// ---------- Bước 8: chọn bộ tộc (hoặc chơi tiếp ván đã lưu) ----------
const SAVE_KEY = "the-gioi-rong-v3";                               // v3: bản đồ to gấp 3 (ván v2 không mở được)
let saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch {}
if (saved && !saved.setup) saved = null;
const Q = new URLSearchParams(location.search);
let pick;
if (Q.get("tribe") && TRIBES[Q.get("tribe")]) {                       // chạy thử: chọn sẵn qua địa chỉ trang
  const me = Q.get("tribe"), a = Q.get("ai") || "2", rest = TRIBE_KEYS.filter((k) => k !== me);
  pick = { mode: "new", tribe: me, ai: /^\d$/.test(a) ? rest.slice(0, +a) : a.split(",").filter((k) => TRIBES[k] && k !== me), seed: +(Q.get("seed") || 7) };
} else pick = await startScreen({ tribes: TRIBES, heroes: HEROES, saved });
if (pick.mode === "new") localStorage.removeItem(SAVE_KEY);
const setup = pick.mode === "continue" ? saved.setup : { seed: pick.seed, tribes: [pick.tribe, ...pick.ai] };
const OWNERS = setup.tribes.map((_, i) => (i === 0 ? "player" : "ai" + i));
const TRIBE_OF = Object.fromEntries(OWNERS.map((o, i) => [o, TRIBES[setup.tribes[i]]]));
const ME = TRIBE_OF.player;
OWNERS.slice(1).forEach((o) => { OWNER_MARK[o] = TRIBE_OF[o].key === "kingdom" ? 0x9d4edd : tribeMark(TRIBE_OF[o]); });   // đĩa dưới chân quân tộc máy: màu bộ tộc (Vương quốc của máy: tím, khỏi lẫn với quân mình)
const R = rng(setup.seed);

// ---------- Chỗ đặt làng: ngẫu nhiên, xa sông / hồ / núi / lãnh địa, các làng cách nhau xa ----------
function segDist(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
function okSite(x, z) {
  if (x < -1150 * K || x > 980 * K || z < -820 * K || z > 1150 * K) return false;     // núi bắc, núi đông, mép bản đồ
  for (let i = 1; i < RIVER.length; i++) if (segDist(x, z, RIVER[i - 1], RIVER[i]) < 210) return false;
  if (LAKES.some((L) => Math.hypot(x - L.x, z - L.z) < L.r + 190)) return false;
  if (LANDS.some((L) => Math.hypot(x - L.x, z - L.z) < 600)) return false;
  if (FORESTS.some((F) => Math.hypot(x - F.x, z - F.z) < F.r * 0.55)) return false;
  return true;
}
function pickSites(n) {
  for (let gap = 1150; gap >= 450; gap -= 50) {
    const out = [];
    for (let k = 0; k < 4000 && out.length < n; k++) {
      const x = Math.round((R() * 2 - 1) * 1150 * K), z = Math.round((R() * 2 - 1) * 1150 * K);
      if (okSite(x, z) && out.every((s) => Math.hypot(s.x - x, s.z - z) > gap)) out.push({ x, z });
    }
    if (out.length === n) return out;
  }
  return [{ x: 0, z: 0 }, { x: 980, z: 1575 }, { x: -525, z: 980 }, { x: 350, z: -1050 }].slice(0, n);
}
setup.sites ??= pickSites(OWNERS.length);
const SITES = setup.sites.map((s, i) => ({ ...s, owner: OWNERS[i], tribe: TRIBE_OF[OWNERS[i]] }));
const ME_SITE = SITES[0];
// ---------- Bước 10: vùng đất theo bộ tộc - mỗi làng giữa vùng của tộc mình; tộc không ai chơi vẫn có vùng ở chỗ trống xa các làng ----------
setup.biomes ??= (() => {
  const out = SITES.map((s) => ({ kind: s.tribe.key, x: s.x, z: s.z }));
  TRIBE_KEYS.filter((k) => !out.some((b) => b.kind === k)).forEach((kind) => {
    let best = null, bd = -1;
    for (let k = 0; k < 600; k++) {
      const x = Math.round((R() * 2 - 1) * 1300 * K), z = Math.round((R() * 2 - 1) * 1300 * K);
      const d = Math.min(...out.map((b) => Math.hypot(b.x - x, b.z - z)));
      if (d > bd) { bd = d; best = { kind, x, z }; }
    }
    out.push(best);
  });
  return out;
})();
const biomes = createBiomeField(setup.biomes, { blend: 160 });
// Cổng làng: về phía 2 lãnh địa gần nhất + về phía làng gần nhất
const angTo = (s, t) => Math.atan2(t.z - s.z, t.x - s.x);
const angGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
SITES.forEach((s, i) => {
  const lands = [...LANDS].sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).slice(0, 2);
  const other = SITES.filter((o) => o !== s).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
  s.links = [];
  [...lands.map((L) => ({ to: L, land: true })), ...(other ? [{ to: other }] : [])].forEach((l) => {
    const a = angTo(s, l.to);
    if (s.links.some((o) => angGap(o.a, a) < 0.7)) return;
    s.links.push({ ...l, a });
  });
  s.gates = s.links.map((l) => l.a);
  // khu làm ăn (kho, ruộng, mỏ, rừng nhỏ): giữa khoảng trống rộng nhất giữa các cổng
  const g = [...s.gates].sort((a, b) => a - b);
  let best = 0, work = g[0] + Math.PI;
  g.forEach((a, k) => { const b = k + 1 < g.length ? g[k + 1] : g[0] + Math.PI * 2; if (b - a > best) { best = b - a; work = (a + b) / 2; } });
  s.work = work;
});
// ốc đảo cạnh làng sa mạc, ao nhỏ cạnh làng rừng xanh: chỗ không vướng cổng / đường / khu làm ăn
const SITE_LAKES = SITES.filter((s) => s.tribe.key === "desert" || s.tribe.key === "forest").map((s) => {
  const a = [1.2, -1.2, 1.7, -1.7, 2.3, -2.3, Math.PI].map((o) => s.work + o).find((x) => s.gates.every((g) => angGap(g, x) > 0.55)) ?? s.work + Math.PI;
  const d = s.tribe.key === "desert" ? 250 : 230;
  return { x: Math.round(s.x + Math.cos(a) * d), z: Math.round(s.z + Math.sin(a) * d), r: s.tribe.key === "desert" ? 60 : 45 };
});
// Đường đất: ngoằn ngoèo nhẹ từ sân giữa làng qua cổng, ra tới lãnh địa / làng bên cạnh
function makePath(s, ga, T, endBack) {
  const pts = [[s.x + Math.cos(ga) * 12, s.z + 8 + Math.sin(ga) * 12]];
  const dx = T.x - s.x, dz = T.z - s.z, n = 6, nx = -Math.sin(ga), nz = Math.cos(ga), d = Math.atan2(dz, dx);
  for (let i = 1; i < n; i++) {
    const t = i / n, side = (R() - 0.5) * 160 * Math.sin(t * Math.PI), k = i === 1 ? 0 : 1;
    pts.push([s.x + dx * t + Math.cos(ga) * VILLAGE_R * 1.3 * (1 - t) + nx * side * k, s.z + dz * t + Math.sin(ga) * VILLAGE_R * 1.3 * (1 - t) + nz * side * k]);
  }
  pts.push([T.x - Math.cos(d) * endBack, T.z - Math.sin(d) * endBack]);
  return pts;
}
const paths = [];
SITES.forEach((s) => s.links.forEach((l) => {
  if (!l.land && SITES.indexOf(l.to) < SITES.indexOf(s) && l.to.links.some((o) => o.to === s)) return;   // 2 làng cùng nối nhau: 1 đường
  paths.push(makePath(s, l.a, l.to, l.land ? 30 : VILLAGE_R * 1.3));
}));
// ---------- Thung lũng vùng Vương quốc (như ảnh thung lũng núi tuyết): 2 vách núi dựng song song, làng giữa thung ----------
// Trục thung chọn theo hướng các cổng làng (đường ra vào ít phải xuyên vách nhất); đường cắt qua vách thì terrain tự xẻ khe, đặt cổng núi ở khe
const VALLEYS = setup.biomes.filter((b) => b.kind === "kingdom").map((b) => {
  const site = SITES.find((s) => s.x === b.x && s.z === b.z), gates = site?.gates ?? [];
  let angle = Math.abs(b.x * 0.0013 + b.z * 0.0007) % Math.PI, best = gates.length ? Infinity : -1;   // không dùng R(): giữ nguyên chuỗi số ngẫu nhiên của ván cũ
  for (let a = 0; a < Math.PI; a += Math.PI / 36) {
    const cost = gates.reduce((sum, g) => sum + Math.abs(Math.sin(g - a)), 0);
    if (cost < best - 1e-6) { best = cost; angle = a; }
  }
  const clear = [...LANDS.map((L) => [L.x, L.z, 280]), ...SITES.filter((s) => s !== site).map((s) => [s.x, s.z, VILLAGE_R + 160]), ...LAKES.map((L) => [L.x, L.z, L.r + 60])];
  return { x: b.x, z: b.z, angle, inner: 340, len: 1500, h: 105, clear };
});
// khu làm ăn: toạ độ gốc (làng cũ ở giữa bản đồ, khu làm ăn phía đông nam) xoay theo hướng s.work
const WORK0 = -0.38;
function workAt(s, x, z, rot = 0) {
  const d = s.work - WORK0, c = Math.cos(d), n = Math.sin(d);
  return [s.x + x * c - z * n, s.z + x * n + z * c, rot - d];
}

// ---------- Sân khấu + camera chiến thuật (chéo từ trên xuống) ----------
const VIEW_DIR = new THREE.Vector3(0, 1.15, 1).normalize();
const focus = new THREE.Vector3(ME_SITE.x, 0, ME_SITE.z + 20);
const stage = createStage(holder, {
  camera: focus.clone().addScaledVector(VIEW_DIR, 85).toArray(), target: focus.toArray(),
  sky: 0xb4dcf2, fogFar: 2200, shadowSize: 90, sunPos: [80, 130, 50], followShadow: true, near: 1,
});
stage.paused = true;
colorGrade(stage.renderer, { shadow: 0x2f4a5a, light: 0xe8eadf, tint: 0.3, saturation: 0.86, contrast: 1.05 });   // màu phim như cảnh mẫu (nhẹ hơn: map nhiều màu phe; chung cả map)
const vig = vignette(holder, { strength: 1 });     // độ đậm tối góc đổi theo vùng (regionmood.js)
const perf = createPerfMeter(stage.renderer, { key: "F3", scene: stage.scene, camera: stage.camera, sun: stage.sun });   // F3: FPS, tam giác, lệnh vẽ; Shift+F3: loại vật tốn nhất
await load.step("Đang dựng địa hình…");
// lính kiếm khiên Paladin (mô hình Mixamo vẽ hàng loạt, paladin_crowd.js): tải trước khi sinh quân; lỗi tải thì dùng người dựng code như cũ
const PAL = await loadPaladins({ scene: stage.scene }).catch((e) => { console.warn("Paladin: không tải được", e); return null; });
if (PAL) stage.onFrame((dt) => PAL.update(dt, stage.camera));

// ---------- Địa hình: thảo nguyên vàng xanh, núi phía bắc và đông, sông phía tây, 2 hồ ----------
stage.scene.add(naturalGround(WORLD + 6000, { y: -5 }));            // dưới đáy hồ / sông (-4,4 m), không che mặt nước
const flatR = VILLAGE_R + 25;
const land = createTerrain({
  size: WORLD + 300, seg: 500, seed: 21, biomes, farR: 1100, nearR: 260,
  flat: SITES.map((s) => [s.x - flatR, s.x + flatR, s.z - flatR, s.z + flatR]),
  mountains: { north: [-950 * K, -1500 * K], east: [1150 * K, 1550 * K], scale: 1 },
  river: RIVER, lakes: [...LAKES, ...SITE_LAKES], forests: FORESTS, path: paths, look: "real", valleys: VALLEYS,
  palette: { grass: 0x86a845, grass2: 0x5e8a36, dirt: 0xc79a5e },   // cỏ xanh đậm vừa, đường đất nâu ấm -> thú, người, nhà nổi rõ
  meadow: { tuft: 0.8, log: 1, clear: SITES.flatMap((s) => { const [x, z] = workAt(s, 125, -50); return [[s.x, s.z, VILLAGE_R + 6], [x, z, 60]]; }) },
});
stage.scene.add(land.group);
// Rừng huyền bí: sương bám đất trong vùng Rừng xanh, loãng dần vào làng (vẫn nhìn rõ quân / nhà)
const mist = createMist({
  heightAt: land.heightAt, size: WORLD + 300,
  density: (x, z) => {
    const f = biomes.mix(x, z, (B) => (B.key === "forest" ? 1 : 0));
    if (f < 0.05) return 0;
    let v = 1;
    for (const s of SITES) v = Math.min(v, Math.max(0, (Math.hypot(x - s.x, z - s.z) - VILLAGE_R) / 160));
    return f * (0.25 + 0.75 * v);
  },
});
stage.scene.add(mist.group);
// Trong rừng (xa làng) máy quay tự hạ sát đất nhìn gốc cây, rễ, dương xỉ; ra rừng / vào làng thì nâng lại
const controls = mapControls(stage, {
  bounds: [-lim, lim, -lim, lim], minDist: 18, maxDist: 90, heightAt: land.heightAt, tilt: [41, 84],
  low: {
    at: (x, z) => {
      const f = THREE.MathUtils.smoothstep(biomes.mix(x, z, (B) => (B.key === "forest" ? 1 : 0)), 0.45, 0.85);
      if (f === 0) return 0;
      let v = 1;
      for (const s of SITES) v = Math.min(v, THREE.MathUtils.smoothstep(Math.hypot(x - s.x, z - s.z), VILLAGE_R + 60, VILLAGE_R + 140));
      return f * v;
    },
  },
});
// Không khí theo vùng (regionmood.js): vùng Vương quốc như cảnh mẫu cổng núi (âm u, sương dày); vùng khác như cũ, chờ cảnh mẫu riêng.
// Phóng to (máy quay nghiêng thấy chân trời): sương xa dày dần, ngả màu sương vùng -> có chiều sâu như cảnh mẫu; dãy núi tuyết xa ở chân trời
{
  const FOREST_HAZE = new THREE.Color(0xc4d2bc), F = stage.scene.fog;
  const backdrop = createBackdrop(stage.scene, { radius: 2400, haze: 0xd2dde4, seed: setup.seed });
  const mood = createRegionMood(stage, { field: biomes, vignette: vig }), M = mood.cur;
  stage.onFrame((dt) => {
    mood.update(dt, controls.target.x, controls.target.z);
    const k = controls.tiltK;
    F.near = M.fogNear * (1 - 0.4 * k); F.far = M.fogFar * (1 - 0.23 * k);
    F.color.copy(M.sky).lerp(M.haze, k);
    backdrop.setHaze(M.haze);
    // máy quay hạ thấp trong rừng: rõ trong ~10 m, mờ dần tới ~35 m, ~45 m gần như trắng xanh lá -> rừng sâu hun hút
    const L = controls.lowK;
    if (L > 0) { F.near += (10 - F.near) * L; F.far += (48 - F.far) * L; F.color.lerp(FOREST_HAZE, L); }
    if (stage.scene.background?.isColor) stage.scene.background.copy(F.color);
    mist.fade(1 - L);                               // lớp sương phẳng cắt ngang thân cây khi nhìn sát -> nhường cho sương xa
    backdrop.mesh.visible = L < 0.95;                // núi tuyết xa không ăn sương -> ẩn khi đã ở trong rừng
    backdrop.update(stage.camera);
  });
}
// Cổng núi ở chỗ đường xuyên qua vách thung lũng (giữa khe núi), quay theo hướng đường
const valleyGates = [];
paths.forEach((pts) => VALLEYS.forEach((V) => {
  const c = Math.cos(V.angle), s = Math.sin(V.angle), side = (x, z) => -(x - V.x) * s + (z - V.z) * c;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4);
    for (let k = 1; k <= n; k++) {
      const x0 = ax + ((bx - ax) * (k - 1)) / n, z0 = az + ((bz - az) * (k - 1)) / n, x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      const mid = V.inner + 70, p0 = Math.abs(side(x0, z0)), p1 = Math.abs(side(x, z));
      if ((p0 - mid) * (p1 - mid) > 0 || Math.abs((x - V.x) * c + (z - V.z) * s) > V.len - 150) continue;
      if (valleyGates.some((g) => Math.hypot(g.position.x - x, g.position.z - z) < 120)) continue;
      const g = mountainGate({ span: 11, height: 8 });
      mergeStatic(g);
      g.position.set(x, land.heightAt(x, z), z);
      g.rotation.y = Math.atan2(bx - ax, bz - az);
      stage.scene.add(g);
      valleyGates.push(g);
    }
  }
}));
await load.step("Đang xây làng…");

// ---------- Làng các phe: nhà chính, nhà tranh, giếng (đổi màu theo bộ tộc) ----------
const villages = SITES.map((s, i) => {
  const v = makeVillage({ radius: VILLAGE_R, gates: s.gates, fence: false, lot: false, seed: 3 + i * 7, color: s.tribe.color });
  v.group.position.set(s.x, 0, s.z);
  stage.scene.add(v.group);
  s.tribe.dress?.(v.group);
  v.group.updateMatrixWorld(true);
  v.buildings.forEach((b) => stage.scene.attach(b));                  // nhà ra thẳng cảnh (toạ độ thật) để làm quân "building"
  v.plazaW = { x: s.x + v.plaza.x, z: s.z + v.plaza.z };
  return v;
});
const village = villages[0];
await load.step("Đang trồng cây to…");

// ---------- Vài cây to quanh mỗi làng (loại cây theo vùng: sa mạc là dừa, rừng xanh cổ thụ, đa...) ----------
const BIG = [[210, 60], [-200, 120], [60, -230], [-150, -210], [240, -150], [120, 230]];
const bigTrees = [];
SITES.forEach((s, si) => BIG.slice(0, si ? 3 : 6).forEach(([dx, dz], i) => {
  const x = s.x + dx, z = s.z + dz, kinds = BIOMES[s.tribe.key].bigTrees, kind = kinds[i % kinds.length];
  if (land.isWater(x, z) || land.slopeAt(x, z) > 0.3) return;
  const t = makeBigTree(kind, { seed: 40 + i + si * 9, size: 0.9 });
  t.position.set(x, land.heightAt(x, z), z);
  t.rotation.y = R() * Math.PI * 2;
  stage.scene.add(t);
  bigTrees.push(t);
}));
await load.step("Đang dựng lãnh địa rồng…");

// ---------- Lãnh địa rồng + vùng đất kaiju bên hồ lớn phía tây nam + lãnh địa khủng long ----------
const lairs = LAIRS.map((L, i) => {
  const m = lairMark({ color: L.color, seed: 5 + i, en: L.en, vi: L.vi });
  m.position.set(L.x, land.heightAt(L.x, L.z), L.z);
  stage.scene.add(m);
  return m;
});
while (land.isWater(KAIJU.x, KAIJU.z) || land.isWater(KAIJU.x - 30, KAIJU.z)) KAIJU.x += 20;   // đứng trên bờ, không lội nước
const kaijuMark = lairMark({ color: KAIJU.color, seed: 9, r: 34, en: KAIJU.en, vi: KAIJU.vi });
kaijuMark.position.set(KAIJU.x, land.heightAt(KAIJU.x, KAIJU.z), KAIJU.z);
stage.scene.add(kaijuMark);
while (land.isWater(DINO_LAND.x, DINO_LAND.z) || land.slopeAt(DINO_LAND.x, DINO_LAND.z) > 0.3) { DINO_LAND.x -= 15; DINO_LAND.z += 10; }
const dinoMark = lairMark({ color: DINO_LAND.color, seed: 12, r: 52, en: DINO_LAND.en, vi: DINO_LAND.vi });
dinoMark.position.set(DINO_LAND.x, land.heightAt(DINO_LAND.x, DINO_LAND.z), DINO_LAND.z);
stage.scene.add(dinoMark);
[["ancient", 70, 30], ["sao", -60, 55], ["bang", 40, -75], ["ancient", -80, -40]].forEach(([kind, dx, dz], i) => {
  const t = makeBigTree(kind, { seed: 70 + i, size: 1.15 }), x = DINO_LAND.x + dx, z = DINO_LAND.z + dz;
  t.position.set(x, land.heightAt(x, z), z);
  t.rotation.y = i * 1.7;
  stage.scene.add(t);
  bigTrees.push(t);
});
const LAND_MARK = { kaiju: kaijuMark, dino: dinoMark };
const landOf = (key) => LAIRS.find((L) => L.key === key) ?? (key === DINO_LAND.key ? DINO_LAND : KAIJU);
await load.step("Đang vẽ đường đi cho quân…");

// ---------- Lưới tìm đường: chặn nước, dốc đứng, cây, đá, nhà (tường / tháp / nhà mới tự chặn trong build.js), mở lại chỗ cầu ----------
const NAV_CELL = 3, NH = WORLD / 2;
const nav = createNavGrid({ minX: -NH, maxX: NH, minZ: -NH, maxZ: NH, cell: NAV_CELL });
for (let x = -NH + NAV_CELL / 2; x < NH; x += NAV_CELL) {
  for (let z = -NH + NAV_CELL / 2; z < NH; z += NAV_CELL) {
    if (land.isWater(x, z) || land.slopeAt(x, z) > 0.6) nav.block(x, z, 0.5, 0.5);
  }
}
land.bridges.forEach(([a, b]) => {
  nav.unblock((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) + 8, 5, -Math.atan2(b.z - a.z, b.x - a.x));
});
land.forEachSolid((x, z, r) => nav.blockCircle(x, z, r));
bigTrees.forEach((t) => nav.blockCircle(t.position.x, t.position.z, t.userData.trunkRadius * t.scale.x + 0.6));
valleyGates.forEach((g) => [-1, 1].forEach((sx) => nav.blockCircle(g.position.x + Math.cos(g.rotation.y) * sx * 5.5, g.position.z - Math.sin(g.rotation.y) * sx * 5.5, 1.3)));   // 2 chân cổng núi
villages.forEach((v) => v.buildings.forEach((b) => {
  const bb = new THREE.Box3().setFromObject(b), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  nav.block(c.x, c.z, sz.x * 0.85, sz.z * 0.85);
}));

// ---------- Quân, sương mù chiến tranh, bản nhẹ ở xa (LOD) ----------
const army = createUnits({ scene: stage.scene, nav, heightAt: land.standAt });           // trên cầu thì đi trên mặt cầu
const fow = createFogOfWar({ size: WORLD, res: 448 });                  // ô sương ~12,5 m như bản đồ cũ
const lod = createLod(stage.camera, { near: 55, far: 140, best: false, renderer: stage.renderer, scene: stage.scene });   // xa hơn 224 m: thú / quái thành tấm ảnh vẽ hàng loạt (impostor.js)            // ở gần cũng dùng da thô cho nhẹ
villages.forEach((v) => v.buildings.forEach((b) => { if (b !== v.hall) lod.add(b); }));   // nhà chính thành "nhà" của build.js (tự thêm)
bigTrees.forEach((t) => lod.add(t));
const marker = makeMarker(0x5cff7a);
stage.scene.add(marker);
let markerT = 0;
function showMarker(p) {
  marker.position.set(p.x, land.heightAt(p.x, p.z), p.z);
  marker.visible = true; markerT = 1.6;
}
let hud = null;
const refreshHud = () => hud && hud.refresh();

// ---------- Kinh tế: mỗi phe 1 kho, 1 bộ xây nhà, 1 bộ sinh quân; khai thác dùng chung (nộp về kho phe mình) ----------
const START = { food: 200, wood: 150, stone: 50, gold: 50 };
const banks = {}, builds = {}, prods = {}, heroesOf = {}, cults = {}, ais = [];
OWNERS.forEach((o) => {
  banks[o] = createBank({ root: o === "player" ? document.getElementById("res") : null, start: START,
    pop: () => (prods[o] ? prods[o].pop() : 0), popMax: () => (builds[o] ? builds[o].popMax() : 0) });
});
const bank = banks.player;
const notify = (msg, type) => bank.notify(msg, type);
// Âm thanh: to nhỏ + trái phải theo chỗ camera đang nhìn
const sfx = createBattleSound({
  listener: () => {
    const T = stage.controls.target, e = stage.camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1;
    return { x: T.x, z: T.z, dist: stage.camera.position.distanceTo(T), rx: e[0] / l, rz: e[2] / l };
  },
});
const sound = (name, p, power) => sfx.play(name, p, power);
const fx = createSkillFx({ scene: stage.scene, heightAt: land.heightAt });   // hiệu ứng chiêu dùng chung (trùm + anh hùng + thiên kiếp)
// bình nhỏ màu xanh (bước 9): ai giữ thì ruộng linh thảo mọc nhanh gấp 5
const relic = { ruin: 0, holder: null, said: new Set() };
const gather = createGather({
  units: army, scene: stage.scene, nav, heightAt: land.heightAt, bank: (o) => banks[o] ?? bank, onChange: refreshHud,
  growMul: (o) => (TRIBE_OF[o]?.grow ?? 1) * (relic.holder && relic.holder === o ? 5 : 1),
  rateMul: (o, res) => TRIBE_OF[o]?.rate(res) ?? 1,
});
// Đánh nhau / đi săn: thú hoang bị hạ thành xác để nông dân xẻ thịt (người đi săn là nông dân thì tự xẻ luôn)
const combat = createCombat({
  units: army, scene: stage.scene, heightAt: land.heightAt, nav, fow, onSound: sound,
  onKill: (u, by, hunters = []) => {
    OWNERS.forEach((o) => heroesOf[o]?.onKill(u));                   // anh hùng đứng gần được tu vi
    if (u.bkey === "hall" && isVillage(u.owner)) { hallLost(u, by); return; }
    if ((u.owner !== "wild" && u.owner !== "enemy") || u.kind !== "animal") return;
    const node = gather.addCarcass(u, Math.round(u.maxHp * 0.6));
    const farmers = hunters.filter((o) => isVillage(o.owner) && o.role === "farmer");
    if (by && by.role === "farmer" && isVillage(by.owner) && !farmers.includes(by)) farmers.push(by);
    if (farmers.length) gather.assign(farmers.filter((f) => f.owner === farmers[0].owner), node);
  },
});
OWNERS.forEach((o) => {
  const mine = o === "player";
  builds[o] = createBuild({ scene: stage.scene, units: army, nav, heightAt: land.heightAt, isWater: land.isWater, bank: banks[o], gather, fow, lod, bounds: lim, onChange: mine ? refreshHud : null, owner: o, tribe: TRIBE_OF[o] });
  prods[o] = createProduction({ scene: stage.scene, units: army, build: builds[o], bank: banks[o], combat, heightAt: land.heightAt, fow, lod, gather, nav, onChange: mine ? refreshHud : null, owner: o, tribe: TRIBE_OF[o] });
});
const build = builds.player, prod = prods.player;
SITES.forEach((s, i) => builds[s.owner].add("hall", villages[i].hall, { level: 1 }));
await load.step("Đang dựng tường thành…");

// đặt 1 nhà có sẵn (đã xây xong) cho phe o
const put = (o, key, x, z, rot = 0, opt = {}) => {
  const B = builds[o], obj = B.makeObj(key, 1, opt.seed ?? 0, opt.len);
  obj.position.set(x, land.heightAt(x, z) - (key === "wall" ? 0.1 : 0.05), z);
  obj.rotation.y = rot;
  return B.add(key, obj, { done: true, len: opt.len ?? 0 });
};
// ---------- Tường gỗ quanh mỗi làng: mỗi cổng có 2 tháp canh 2 bên; nâng cấp lên tường đá, tháp nỏ... ----------
SITES.forEach((s) => {
  const RW = VILLAGE_R, on = (a) => [s.x + Math.cos(a) * RW, s.z + Math.sin(a) * RW];
  const gates = [...s.gates].sort((a, b) => a - b), GAP = 11.5 / RW;   // nửa cổng + tháp
  gates.forEach((ga, i) => {
    const [gx, gz] = on(ga);
    put(s.owner, "gate", gx, gz, -Math.atan2(Math.cos(ga), -Math.sin(ga)));   // trục x của cổng chạy dọc tường
    [-1, 1].forEach((sg) => { const a = ga + (sg * 9.5) / RW, [x, z] = on(a); put(s.owner, "tower", x, z, -a); });
    const a0 = ga + GAP, a1 = (i + 1 < gates.length ? gates[i + 1] : gates[0] + Math.PI * 2) - GAP;
    const n = Math.max(1, Math.round(((a1 - a0) * RW) / 6));
    for (let j = 0; j < n; j++) {
      const [x0, z0] = on(a0 + ((a1 - a0) * j) / n), [x1, z1] = on(a0 + ((a1 - a0) * (j + 1)) / n);
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.25;
      put(s.owner, "wall", (x0 + x1) / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), { len, seed: j });
    }
  });
});
await load.step("Đang khai hoang ruộng, mỏ…");

// ---------- Khu làm ăn ngoài cổng mỗi làng: kho, 3 ruộng, mỏ vàng, mỏ đá, rừng nhỏ để chặt gỗ ----------
let nodeId = 0;
function addRes(kind, obj, x, z, amount) {
  obj.position.set(x, land.heightAt(x, z), z);
  obj.rotation.y = R() * Math.PI * 2;
  stage.scene.add(obj);
  lod.add(obj);
  nav.blockCircle(x, z, (obj.userData.radius ?? 1) * 0.8);
  const n = gather.addNode(kind, obj, { amount });
  n.id = nodeId++;
  return n;
}
const dryAt = (x, z) => !land.isWater(x, z) && land.slopeAt(x, z) < 0.35;
SITES.forEach((s) => {
  { const [x, z, r] = workAt(s, 110, -22, -0.3); put(s.owner, "store", x, z, r); }
  [[136, -6, -0.15], [140, -38, -0.35], [114, -52, -0.6]].forEach(([fx0, fz0, fr], i) => {
    const [x, z, r] = workAt(s, fx0, fz0, fr);
    if (dryAt(x, z) && builds[s.owner].fits("field", x, z, r)) put(s.owner, "field", x, z, r, { seed: 70 + i });
  });
  { const [x, z] = workAt(s, 92, -84); addRes("gold", goldMine({ seed: 3 }), x, z, 1500); }
  { const [x, z] = workAt(s, 66, -104); addRes("stone", stoneQuarry({ seed: 4 }), x, z, 1500); }
  const [tx, tz] = workAt(s, 160, -76);
  for (let i = 0, placed = 0; i < 80 && placed < 16; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 18, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
    if (gather.nodes.some((n) => n.kind === "tree" && Math.hypot(n.x - x, n.z - z) < 4.5) || nav.isBlocked(x, z) || !dryAt(x, z)) continue;
    const t = makeTree(R() < 0.6 ? "pine" : "round", { seed: 900 + i, size: 1 + R() * 0.4 });
    t.userData.radius ??= 1;
    addRes("tree", t, x, z, 100);
    placed++;
  }
});
// ---------- Bước 9: linh mạch (linh thạch 💎) + bãi linh thảo hoang 🌿 quanh các lãnh địa (và 1 chỗ nhỏ gần mỗi làng) ----------
function spotNear(cx, cz, r0, r1) {
  for (let k = 0; k < 40; k++) {
    const a = R() * Math.PI * 2, d = r0 + R() * (r1 - r0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (Math.abs(x) > lim || Math.abs(z) > lim || !dryAt(x, z) || nav.isBlocked(x, z)) continue;
    if (SITES.some((s) => Math.hypot(s.x - x, s.z - z) < VILLAGE_R + 70)) continue;
    return [x, z];
  }
  return null;
}
LANDS.forEach((L, i) => {
  for (let k = 0; k < 2; k++) { const p = spotNear(L.x, L.z, 110, 200); if (p) addRes("spirit", spiritVein({ seed: 30 + i * 3 + k }), p[0], p[1], 500); }
  for (let k = 0; k < 2; k++) { const p = spotNear(L.x, L.z, 90, 210); if (p) addRes("herb", herbPatch({ seed: 60 + i * 3 + k }), p[0], p[1], 40); }
});
SITES.forEach((s, i) => {
  const h = spotNear(s.x, s.z, 170, 240); if (h) addRes("herb", herbPatch({ seed: 90 + i }), h[0], h[1], 30);
  const v = spotNear(s.x, s.z, 260, 340); if (v) addRes("spirit", spiritVein({ seed: 95 + i }), v[0], v[1], 200);
});
// ---------- Di tích cổ: 8 nơi, bình nhỏ màu xanh giấu trong 1 nơi (anh hùng tới gần mới thấy) ----------
const ruins = [];
for (let k = 0; k < 4000 && ruins.length < 8; k++) {
  const x = (R() * 2 - 1) * 1250 * K, z = (R() * 2 - 1) * 1250 * K;
  if (!dryAt(x, z) || nav.isBlocked(x, z) || land.slopeAt(x, z) > 0.15) continue;
  if (SITES.some((s) => Math.hypot(s.x - x, s.z - z) < 300) || LANDS.some((L) => Math.hypot(L.x - x, L.z - z) < 220) || ruins.some((r) => Math.hypot(r.position.x - x, r.position.z - z) < 650)) continue;
  const m = ruin({ seed: 7 + k });
  m.position.set(x, land.heightAt(x, z) - 0.1, z);
  m.rotation.y = R() * Math.PI * 2;
  stage.scene.add(m); lod.add(m);
  nav.blockCircle(x, z, 2);                                           // bệ đá giữa (đi vào giữa các cột được)
  ruins.push(m);
}
relic.ruin = Math.floor(R() * ruins.length);
const bottle = greenBottle();
function bottleHome() {
  const r = ruins[relic.ruin];
  if (!r) return;
  bottle.position.copy(r.userData.pedestal);
  r.add(bottle);
}
bottleHome();
await load.step("Đang gọi dân làng…");

// ---------- Quân ban đầu mỗi làng: 8 nông dân + 4 lính quanh quảng trường; làng mình có thêm bầy thú ----------
const spawn = (o, key, x, z, seed) => {
  const u = makeUnit(key, { scene: stage.scene, units: army, heightAt: land.heightAt, x, z, seed, rot: R() * Math.PI * 2, owner: o, tribe: TRIBE_OF[o] });
  lod.add(u.obj);
  return u;
};
const people = [];
SITES.forEach((s, si) => {
  const P = villages[si].plazaW, T = s.tribe;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + R() * 0.3, d = 7 + R() * 16;
    const u = spawn(s.owner, i < 8 ? T.farmer : T.soldiers[0], P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 100 + i + si * 40);
    if (!si) people.push(u);
  }
});
const PETS = [["lion", -30, 4], ["wolf", -26, 12], ["wolf", -34, 13], ["elephant", -40, -2], ["rhino", -28, -6]];
const pets = PETS.map(([type, x, z], i) => spawn("player", type, village.plazaW.x + x, village.plazaW.z + z, 300 + i * 7));
// tu tiên + 4 anh hùng mỗi phe đứng sẵn cạnh quảng trường (chết thì sống lại ở nhà chính)
SITES.forEach((s, si) => {
  const o = s.owner, P = villages[si].plazaW, mine = o === "player";
  cults[o] = createCultivation({
    owner: o, units: army, combat, fx, heightAt: land.heightAt, bank: banks[o], build: builds[o], ai: !mine,
    onEvent: mine ? notify : null, onSound: sound, hallPos: () => builds[o].hall?.root.position,
  });
  heroesOf[o] = createHeroes({
    units: army, scene: stage.scene, heightAt: land.standAt, combat, fx, cult: cults[o], lod, fow, owner: o, tribe: s.tribe, ai: !mine,
    home: () => ({ x: P.x, z: P.z + 8 }), onEvent: mine ? notify : null, onSound: sound, voice: (obj) => sfx.monster(obj),
  });
  heroesOf[o].spawnAll(P.x + 12, P.z - 6);
});
const heroes = heroesOf.player;
bank.refresh();

// ---------- Thú hoang quanh mỗi làng theo vùng đất (sa mạc: lạc đà, đà điểu; thảo nguyên: ngựa vằn, sư tử...); làng máy chỉ có con mồi ----------
const HERDS = SITES.flatMap((s, si) => BIOMES[s.tribe.key].herds.slice(0, si ? 3 : 99).map(([type, count, dx, dz, r]) => ({ type, count, x: s.x + dx, z: s.z + dz, r: r ?? 20 })))
  .filter((h) => Math.abs(h.x) < lim && Math.abs(h.z) < lim && dryAt(h.x, h.z) && SITES.every((s) => Math.hypot(s.x - h.x, s.z - h.z) > VILLAGE_R + 25));
const wild = spawnHerds({ units: army, scene: stage.scene, heightAt: land.standAt, nav, seed: 31, herds: HERDS });
wild.herds.forEach((h) => h.members.forEach((u) => lod.add(u.obj)));
// đĩa màu dưới chân thú hoang: vàng = con mồi (săn được), đỏ = thú dữ (sẽ tấn công)
wild.herds.forEach((h) => h.members.forEach((u) => army.setMark(u, combat.isPrey(u) ? MARK.prey : MARK.enemy)));

// ---------- Bước 3: rồng canh 4 lãnh địa + kaiju bên hồ lớn + khủng long. Hạ rồng -> chiếm lãnh địa (mỗi phút có vàng, đá, linh thạch); hạ đủ 4 rồng là thắng ----------
const captured = new Set();
let save = null;
const lairIndex = (key) => LAIRS.findIndex((L) => L.key === key);
const bosses = createBosses({
  units: army, scene: stage.scene, heightAt: land.standAt, combat, fow, lod, nav, fx, onSound: sound,
  onEnrage: (b) => notify(`😡 ${b.u.name} nổi điên! Đánh mạnh hơn, ra chiêu nhanh hơn`, "warn"),
  onAlert: (b) => { notify(`${b.kind === "dragon" ? "🐉" : b.C.icon ?? "🦖"} ${b.u.name} nổi giận!`, "warn"); if (b.species !== "raptor") sfx.play("alarm", null, 0.7); },
  onDefeat: (b) => {
    const RW = BOSS_REWARD[b.kind];
    Object.entries(RW).forEach(([k, n]) => bank.add(k, n));
    if (b.kind === "dino") {                                        // cả lãnh địa khủng long: hạ hết mới chiếm được
      const left = bosses.list.filter((x) => x.lair === b.lair && !x.u.dead).length;
      if (left) { notify(`🏆 Đã hạ ${b.u.name}! +${bank.costText(RW)} · còn ${left} con khủng long canh lãnh địa`); return; }
      Object.entries(LAND_REWARD.dino).forEach(([k, n]) => bank.add(k, n));
      claim(b.lair);
      notify(`🏆 Đã dẹp yên lãnh địa khủng long! +${bank.costText(LAND_REWARD.dino)} · mỗi phút +${bank.costText(INCOME.dino)}`);
      return;
    }
    claim(b.key);
    notify(`🏆 Đã hạ ${b.u.name}! +${bank.costText(RW)} · lãnh địa thành của làng (mỗi phút +${bank.costText(INCOME[b.kind])})`);
    if (b.kind === "dragon" && LAIRS.every((L) => captured.has(L.key))) showEnd(true, "dragons");
  },
});
function claim(key) {                                                 // lãnh địa thành của làng: tinh thể đổi màu xanh của làng
  if (captured.has(key)) return;
  captured.add(key);
  const i = lairIndex(key), m = i >= 0 ? lairs[i] : LAND_MARK[key], c = m.userData.crystal;
  c.material = c.material.clone(); c.material.color.setHex(MARK.player); c.material.emissive?.setHex(MARK.player);
  const mk = miniMarks.find((x) => x.key === key);
  if (mk) { mk.color = "#2f8cff"; mk.hidden = false; }
}
const BOSS_REWARD = { dragon: { food: 300, stone: 300, gold: 400, spirit: 150 }, kaiju: { food: 600, wood: 400, gold: 800, spirit: 300 }, dino: { food: 120, gold: 100, spirit: 30 } };
const LAND_REWARD = { dino: { food: 800, wood: 400, stone: 400, gold: 900, spirit: 200 } };      // thưởng thêm khi dẹp yên cả lãnh địa
const INCOME = { dragon: { stone: 40, gold: 40, spirit: 15 }, kaiju: { food: 80, gold: 60, spirit: 20 }, dino: { food: 60, stone: 40, gold: 60, spirit: 15 } };
const DRAGON_OF = { fire: ["red", 2400], jade: ["green", 3600], ice: ["white", 4200], gold: ["gold", 5000] };
LAIRS.forEach((L) => {
  const [color, hp] = DRAGON_OF[L.key], a = Math.atan2(-L.z, -L.x);                // nằm phía trước ổ (hướng về giữa bản đồ)
  bosses.addDragon({ key: L.key, x: L.x + Math.cos(a) * 12, z: L.z + Math.sin(a) * 12, color, hp, vi: "Rồng " + L.vi.replace("lãnh địa rồng ", "") });
});
bosses.addKaiju({ key: KAIJU.key, x: KAIJU.x, z: KAIJU.z, color: "ocean", hp: 9000, vi: "Kaiju biển sâu" });
await load.step("Đang thả khủng long…");
// khủng long canh lãnh địa: mỗi con 1 góc, bầy raptor 4 con đi chung
[["trex", -12, 4, 5200, "T-rex bạo chúa"], ["giga", 26, 22, 4600, "Giganotosaurus"], ["spino", -24, 30, 4800, "Spinosaurus"],
  ["trike", 28, -22, 3000, "Triceratops"], ["ankylo", -26, -24, 3600, "Ankylosaurus"],
  ...[0, 1, 2, 3].map((i) => ["raptor", 40 + (i % 2) * 3, -4 + i * 3, 500, "Velociraptor " + (i + 1)])].forEach(([species, dx, dz, hp, vi], i) => {
  const x = DINO_LAND.x + dx, z = DINO_LAND.z + dz;
  bosses.addDino({ key: "dino-" + species + (species === "raptor" ? i : ""), species, lair: DINO_LAND.key, group: species === "raptor" ? "raptors" : null, x, z, hp, vi, seed: 11 + i });
});
let incomeT = 60;
function income(dt) {
  if ((incomeT -= dt) > 0) return;
  incomeT = 60;
  const sum = {};
  captured.forEach((k) => { const I = INCOME[k === KAIJU.key ? "kaiju" : k === DINO_LAND.key ? "dino" : "dragon"]; for (const r in I) sum[r] = (sum[r] || 0) + I[r]; });
  if (!Object.keys(sum).length) return;
  Object.entries(sum).forEach(([k, n]) => bank.add(k, n));
  notify(`💎 Lãnh địa nộp: +${bank.costText(sum)}`);
}

// ---------- Bước 2f: bầy địch kéo tới đánh làng mình theo đợt (đợt đầu sau 5 phút, rồi 4 phút / đợt) ----------
const dirVi = (x, z) => { const a = Math.atan2(-(z - ME_SITE.z), x - ME_SITE.x) * 180 / Math.PI; return a > 135 || a < -135 ? "phía tây" : a > 45 ? "phía bắc" : a > -45 ? "phía đông" : "phía nam"; };
const SPAWNS = [];
for (let k = 0; k < 16 && SPAWNS.length < 6; k++) {
  const a = (k / 16) * Math.PI * 2 + 0.2, x = ME_SITE.x + Math.cos(a) * 430, z = ME_SITE.z + Math.sin(a) * 430;
  if (Math.abs(x) < lim && Math.abs(z) < lim && !land.isWater(x, z) && land.slopeAt(x, z) < 0.4 && !nav.isBlocked(x, z)) SPAWNS.push({ x, z, vi: dirVi(x, z) });
}
let raidMark = null;
const raids = createRaids({
  units: army, scene: stage.scene, heightAt: land.standAt, nav, lod, fow, spawns: SPAWNS, first: 300, every: 240,
  target: () => (build.hall && !build.hall.dead ? build.hall : build.list.find((b) => !b.dead)),
  onWave: ({ wave, from, units: pack, text }) => {
    pack.forEach((u) => army.setMark(u, MARK.enemy));
    notify(`⚠️ Đợt ${wave}: ${text} đang kéo tới từ ${from.vi}!`, "warn");
    sfx.play("alarm");                                               // tù và báo động (nghe ở đâu cũng thấy)
    if (raidMark) miniMarks.splice(miniMarks.indexOf(raidMark), 1);
    raidMark = { x: from.x, z: from.z, r: 9, color: "#ff3b3b", label: "⚠️" };
    miniMarks.push(raidMark);
  },
  onClear: (wave) => {
    const RW = { food: 40 * wave, gold: 20 * wave };
    Object.entries(RW).forEach(([k, n]) => bank.add(k, n));
    notify(`✅ Đã đánh lui đợt ${wave}! Thưởng +${bank.costText(RW)}`);
    if (raidMark) { miniMarks.splice(miniMarks.indexOf(raidMark), 1); raidMark = null; }
  },
});
// đồng hồ đợt địch trên thanh tài nguyên (bấm để tạm dừng / chạy tiếp)
const raidEl = document.createElement("span");
raidEl.className = "res raid";
raidEl.title = "Bấm để tạm dừng / cho bầy địch tới tiếp";
document.getElementById("res").appendChild(raidEl);
raidEl.addEventListener("click", () => { raids.paused = !raids.paused; notify(raids.paused ? "🕊️ Tạm dừng bầy địch" : "⚔️ Bầy địch sẽ tới tiếp"); });
// bộ tộc mình + số tộc máy còn lại + bình nhỏ màu xanh (nếu đang giữ)
const tribeEl = document.createElement("span");
tribeEl.className = "res raid";
document.getElementById("res").prepend(tribeEl);
let raidT = 0;
function raidClock(dt) {
  if ((raidT -= dt) > 0) return;
  raidT = 0.5;
  const n = raids.alive(), s = Math.max(0, Math.ceil(raids.left)), mm = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  raidEl.textContent = raids.paused ? "🕊️ Bình yên" : n ? `⚔️ Đợt ${raids.wave} · còn ${n} địch` : `⚔️ Đợt ${raids.wave + 1} sau ${mm}`;
  raidEl.classList.toggle("full", n > 0);
  const left = ais.filter((a) => !a.dead).length;
  tribeEl.textContent = `${ME.icon} ${ME.vi} · 🤖 ${left}/${ais.length}${relic.holder === "player" ? " · 🧪" : ""}`;
  tribeEl.title = `Bộ tộc của mình: ${ME.vi} · còn ${left} bộ tộc máy` + (relic.holder === "player" ? "\n🧪 Đang giữ bình nhỏ màu xanh: ruộng linh thảo mọc nhanh gấp 5" : "");
}

// ---------- Bộ tộc máy (bước 8): tự làm ăn, xây, sinh quân, đánh làng gần nhất ----------
SITES.slice(1).forEach((s) => ais.push(createAiTribe({
  owner: s.owner, tribe: s.tribe, site: s, units: army, build: builds[s.owner], prod: prods[s.owner], bank: banks[s.owner], gather,
  heroes: heroesOf[s.owner], cult: cults[s.owner], combat, onEvent: notify,
  rivals: () => OWNERS.filter((o) => o !== s.owner).map((o) => ({ owner: o, hall: builds[o].hall })).filter((r) => r.hall && !r.hall.dead),
})));
// Nhà chính 1 làng bị phá: làng mình -> thua; tộc máy -> bị loại (giữ bình xanh thì bình về tay phe phá làng)
function hallLost(u, by) {
  if (u.owner === "player") { showEnd(false); return; }
  const T = TRIBE_OF[u.owner], killer = by && isVillage(by.owner) ? by.owner : null;
  if (killer === "player") { notify(`🏆 Đã phá nhà chính của ${T.icon} ${T.vi}!`); sfx.play("levelUp", null, 1); }
  else notify(`💥 Làng ${T.icon} ${T.vi} đã bị ${killer ? TRIBE_OF[killer].vi : "kẻ địch"} phá!`, "warn");
  if (relic.holder === u.owner) {
    relic.holder = killer;
    if (!killer) bottleHome();
    if (killer === "player") notify("🧪 Lấy lại được bình nhỏ màu xanh! Ruộng linh thảo mọc nhanh gấp 5");
  }
  const mk = miniMarks.find((m) => m.key === u.owner);
  if (mk) { mk.color = "#555"; mk.label = "💥"; }
  setTimeout(() => { if (ais.every((a) => a.dead)) showEnd(true, "tribes"); }, 0);
}
// bình nhỏ màu xanh: anh hùng phe nào tới gần (9 m) di tích có bình thì lấy được
let relicT = 0;
function relicUpdate(dt, t) {
  if (!relic.holder) { bottle.rotation.y = t * 1.2; bottle.position.y = 1.6 + Math.sin(t * 2) * 0.1; }
  if ((relicT -= dt) > 0) return;
  relicT = 0.5;
  for (const o of OWNERS) for (const h of heroesOf[o].list) {
    const u = h.u;
    if (!u || u.dead) continue;
    ruins.forEach((r, i) => {
      if (Math.hypot(u.root.position.x - r.position.x, u.root.position.z - r.position.z) > 9) return;
      if (i === relic.ruin && !relic.holder) {
        relic.holder = o;
        bottle.removeFromParent();
        fx.column(r.position, 0x2ecc71, 10, 1.6);
        if (o === "player") { notify(`🧪 ${h.H.vi} tìm thấy BÌNH NHỎ MÀU XANH! Ruộng linh thảo của làng mọc nhanh gấp 5`); sfx.play("levelUp", r.position, 1.4); }
        else notify(`⚠️ ${TRIBE_OF[o].icon} ${TRIBE_OF[o].vi} đã lấy được bình nhỏ màu xanh! Phá nhà chính của họ để cướp lại`, "warn");
      } else if (o === "player" && !relic.said.has(i)) {
        relic.said.add(i);
        notify(i === relic.ruin ? "🏛️ Di tích này từng giấu bảo vật... nhưng đã có người lấy mất" : "🏛️ Di tích cổ trống trơn - bảo vật ở nơi khác");
      }
    });
  }
}

// ---------- Hết ván: mất nhà chính = thua; hạ đủ 4 rồng hoặc phá hết làng tộc máy = thắng (chơi tiếp được) ----------
function showEnd(win, why = "dragons") {
  if (document.querySelector(".rts-end")) return;
  if (!win && save) { save.off = true; save.clear(); }                // thua: không lưu ván này nữa
  const d = document.createElement("div");
  d.className = "rts-end" + (win ? " win" : "");
  const winText = why === "tribes" ? `Bé đã phá hết làng của các bộ tộc máy - ${ME.icon} ${ME.vi} làm chủ thảo nguyên!` : "Bé đã hạ cả 4 con rồng và chiếm hết lãnh địa rồng.";
  d.innerHTML = win
    ? `<div><h2>🏆 Chiến thắng!</h2><p>${winText}</p><button type="button" data-a="go">Chơi tiếp</button></div>`
    : `<div><h2>💥 Nhà chính bị phá!</h2><p>Kẻ địch đã phá được làng. Thử lại nhé: xây thêm tháp, tường đá, lính và cho anh hùng tu luyện.</p><button type="button" data-a="new">Chơi ván mới</button></div>`;
  d.addEventListener("click", (e) => {
    const a = e.target.dataset?.a;
    if (a === "go") d.remove();
    if (a === "new") { save?.clear(); location.href = location.pathname; }
  });
  document.body.appendChild(d);
}

// ---------- Chuột: chuột phải vào cây / mỏ / ruộng / xác thú / linh mạch = nông dân đi làm; vào nhà đang xây = xây tiếp; nhà đang chọn = điểm tập trung ----------
const posOf = (n) => new THREE.Vector3(n.x, 0, n.z);
const input = createRtsInput({
  stage, units: army, heightAt: land.heightAt,
  onAttack: (sel, target) => combat.attack(sel, target),
  onOrder: (o) => showMarker(o.type === "move" ? o.point : o.type === "attack" ? o.target.root.position : o.vehicle.root.position),
  targets: () => gather.nodes.map((n) => n.obj),
  onRightClick: ({ sel, unit, obj, point }) => {
    if (build.placing) return true;
    const node = unit ? (unit.node && !unit.site ? unit.node : null) : obj ? gather.nodeOf(obj) : null;
    if (sel.length === 1 && sel[0].kind === "building") {                      // nhà: điểm tập trung cho quân mới
      const b = sel[0], p = node ? posOf(node) : unit ? unit.root.position : point;
      if (b.owner !== "player" || !p) return true;
      prod.setRally(b, p, node);
      showMarker(p);
      return true;
    }
    const farmers = sel.filter((u) => u.role === "farmer" && u.owner === "player"), rest = sel.filter((u) => !farmers.includes(u));
    let done = false;
    if (farmers.length && node && (node.kind !== "field" || !node.owner || node.owner === "player")) done = gather.assign(farmers, node) > 0;
    else if (farmers.length && unit && unit.kind === "building" && unit.owner === "player" && build.needsWork(unit)) done = build.assign(farmers, unit) > 0;
    if (!done) return false;
    if (rest.length && point) army.moveTo(rest, point);
    showMarker(node ? posOf(node) : unit.root.position);
    return true;
  },
  onPointer: (e, p) => build.pointer(e, p),
  onHover: (p) => build.hover(p),
  // con trỏ: nông dân rê lên cây -> rìu, mỏ / linh mạch -> cuốc, ruộng / linh thảo -> liềm, xác thú -> dao xẻ thịt, nhà đang xây / hỏng -> búa
  cursorOf: ({ sel, unit, obj }) => {
    if (build.placing) return null;
    const farmer = sel.some((u) => u.role === "farmer" && u.owner === "player");
    const node = unit ? (unit.node && !unit.site ? unit.node : null) : obj ? gather.nodeOf(obj) : null;
    if (farmer && node) return { tree: "chop", stone: "mine", gold: "mine", spirit: "mine", field: "harvest", herb: "harvest", carcass: "meat" }[node.kind] ?? undefined;
    if (farmer && unit && unit.kind === "building" && unit.owner === "player" && build.needsWork(unit)) return "build";
    return undefined;
  },
});
window.addEventListener("keydown", (e) => { if (build.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // đang đặt nhà: R xoay, Esc thôi

// ---------- Sương mù chiến tranh: chỗ chưa tới tối đen, quanh quân mình sáng rõ, làng mình luôn thấy ----------
const viewers = () => [
  { x: ME_SITE.x, z: ME_SITE.z, r: VILLAGE_R + 70 },
  ...army.list.filter((u) => u.owner === "player" && !u.inside && u.hp > 0 && u.bkey !== "wall" && u.bkey !== "gate").map((u) => ({ x: u.root.position.x, z: u.root.position.z, r: u.sight })),
  ...[...captured].map((k) => { const L = landOf(k); return { x: L.x, z: L.z, r: 90 }; }),   // lãnh địa đã chiếm: luôn thấy
];

// ---------- Bản đồ nhỏ: địa hình vẽ 1 lần + sương mù (chỗ chưa tới đen kịt, không lộ gì) + quân + khung camera ----------
const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const miniMarks = [
  { x: ME_SITE.x, z: ME_SITE.z, r: 7, color: ME.css, label: "🏠" },
  ...SITES.slice(1).map((s) => ({ key: s.owner, x: s.x, z: s.z, r: 7, color: hex(OWNER_MARK[s.owner]), label: s.tribe.icon, hidden: true })),
  ...LAIRS.map((L) => ({ key: L.key, x: L.x, z: L.z, r: 7, color: hex(L.color), label: "🐉", hidden: true })),
  { key: KAIJU.key, x: KAIJU.x, z: KAIJU.z, r: 7, color: hex(KAIJU.color), label: "🦖", hidden: true },
  { key: DINO_LAND.key, x: DINO_LAND.x, z: DINO_LAND.z, r: 7, color: hex(DINO_LAND.color), label: "🦕", hidden: true },
  ...ruins.map((r) => ({ x: r.position.x, z: r.position.z, r: 5, color: "#b7b0a2", label: "🏛", hidden: true })),
];
const mini = createMinimap({
  canvas: document.getElementById("minimap"), size: WORLD, stage, units: army, fow,
  marks: miniMarks,
  onOrder: (p) => { if (army.selected.length) { army.moveTo(army.selected, p); showMarker(p); } },
  paint(ctx, px) {
    const W = ctx.canvas.width, H = ctx.canvas.height, img = ctx.createImageData(W, H), trees = new Float32Array(W * H);
    land.forEachSolid((x, z) => { const [cx, cy] = px(x, z), i = Math.floor(cx), k = Math.floor(cy); if (i >= 0 && k >= 0 && i < W && k < H) trees[k * W + i]++; });
    for (let k = 0; k < H; k++) {
      for (let i = 0; i < W; i++) {
        const x = ((i + 0.5) / W - 0.5) * WORLD, z = ((k + 0.5) / H - 0.5) * WORLD, h = land.heightAt(x, z);
        let c;
        if (land.isWater(x, z)) c = [86, 150, 200];
        else if (land.slopeAt(x, z) > 0.6 || h > 60) c = h > 110 ? [236, 240, 244] : [150, 138, 120];
        else {
          const l = 1 + Math.max(-0.15, Math.min(0.25, h / 120)), f = Math.min(1, trees[k * W + i] / 6);
          c = [169 * l * (1 - f * 0.55), 181 * l * (1 - f * 0.35), 82 * l * (1 - f * 0.4)];
        }
        img.data.set([c[0], c[1], c[2], 255], (k * W + i) * 4);
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = "#c9a56b"; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
    paths.forEach((pts) => { ctx.beginPath(); pts.forEach(([x, z], j) => { const [cx, cy] = px(x, z); j ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); }); ctx.stroke(); });
    SITES.forEach((s) => {
      const [vx, vy] = px(s.x, s.z), vr = (VILLAGE_R / WORLD) * W;
      ctx.beginPath(); ctx.arc(vx, vy, vr, 0, Math.PI * 2); ctx.fillStyle = "#d8bc85"; ctx.fill(); ctx.strokeStyle = s.tribe.css; ctx.lineWidth = 1.5; ctx.stroke();
    });
  },
});
const focusOn = (list) => {
  if (!list.length) return;
  const c = list.reduce((a, u) => a.add(u.root.position), new THREE.Vector3()).divideScalar(list.length);
  mini.jump(c.x, c.z);
};

// ---------- Thanh điều khiển dưới màn hình: ảnh quân, máu, nút lệnh ----------
const plaza = new THREE.Vector3(village.plazaW.x, 0, village.plazaW.z + 4);
const freeCar = (from) => army.list.filter((v) => v.kind === "vehicle" && v.owner === "player" && v.passengers.length < v.seats)
  .sort((a, b) => a.root.position.distanceTo(from) - b.root.position.distanceTo(from))[0];
// Nút lệnh đổi theo thứ đang chọn: nhà -> sinh quân / rèn / nâng cấp / luyện đan; nông dân -> thêm "Xây nhà" (mở bảng các loại nhà)
let menu = null;                                                   // "build": đang mở bảng xây nhà
const BKEY = { house: "c", field: "r", store: "k", barracks: "d", range: "t", pen: "p", smithy: "l", stable: "n", tower: "o", wall: "w", gate: "g", garage: "e", herbfield: "h", alchemy: "q", forge: "f" };
const farmersOf = (sel) => sel.filter((u) => u.role === "farmer" && u.owner === "player" && !u.dead);
const UNIT_CMDS = [
  { id: "build", icon: "🔨", label: "Xây nhà", key: "b", show: (sel) => farmersOf(sel).length > 0, run: () => { menu = "build"; } },
  { id: "stop", icon: "🛑", label: "Dừng lại", key: "s", run: (sel) => { sel.forEach((u) => { gather.stop(u); u.task = null; }); army.stop(sel); } },
  { id: "home", icon: "🏠", label: "Về làng", key: "h", run: (sel) => { army.moveTo(sel, plaza); showMarker(plaza); } },
  {
    id: "heroes", icon: "🦸", label: "Chọn anh hùng", key: "y", show: () => true,
    run: () => { const l = heroes.list.map((h) => h.u).filter((u) => !u.dead); army.select(l); focusOn(l); },
  },
  {
    id: "board", icon: "🚗", label: "Lên xe gần nhất", key: "v",
    show: (sel) => sel.some((u) => u.kind === "person") && !!freeCar(sel[0].root.position),
    run: (sel) => {
      let left = sel.filter((u) => u.kind === "person");
      while (left.length) {                                          // xe gần nhất đầy thì người còn lại sang xe kế
        const v = freeCar(left[0].root.position);
        if (!v) break;
        const n = army.board(left, v);
        if (!n) break;
        showMarker(v.root.position);
        left = left.slice(n);
      }
    },
  },
  {
    id: "unload", icon: "🚪", label: "Xuống xe", key: "x",
    show: (sel) => sel.some((u) => u.kind === "vehicle" && u.passengers.length),
    run: (sel) => sel.filter((u) => u.kind === "vehicle").forEach((v) => army.unload(v)),
  },
  { id: "focus", icon: "🎯", label: "Camera tới quân", key: "f", run: (sel) => focusOn(sel) },
  {
    id: "idle", icon: "💤", label: "Nông dân rảnh", key: "i", show: () => true,
    run: () => { const l = army.list.filter((u) => u.role === "farmer" && u.owner === "player" && !u.dead && !u.task && !u.path.length); army.select(l); focusOn(l); },
  },
  {
    id: "army", icon: "⚔️", label: "Chọn cả quân lính", key: "q", show: () => true,
    run: () => army.select(army.list.filter((u) => u.role === "soldier" && u.owner === "player" && !u.dead && !u.inside)),
  },
  {
    id: "pets", icon: "🐾", label: "Chọn cả bầy thú", key: "a", show: () => true,
    run: () => army.select(army.list.filter((u) => u.role === "beast" && u.owner === "player" && !u.dead)),
  },
];
const cult = cults.player;
function commands(sel) {
  const one = sel.length === 1 ? sel[0] : null;
  if (one && one.kind === "building") {
    if (one.owner !== "player") return [];
    const work = cult.buildingMenu(one);                               // Luyện Đan Phòng / Luyện Khí Các
    if (work) return work;
    const out = prod.menu(one), U = build.upgradeInfo(one);
    if (U && !U.max) {
      out.push({
        id: "upgrade", icon: "⏫", label: U.label, key: "u", cost: U.cost, lock: U.lock, poor: !bank.can(U.cost), show: () => true,
        tip: U.count > 1 ? `Nâng cả ${U.count} đoạn cùng lúc` : `Mất ${U.time} giây`,
        progress: one.upgrading ? one.upgrading.t / one.upgrading.dur : 0, run: () => build.upgrade(one),
      });
    } else if (U && U.max) out.push({ id: "upmax", icon: "⭐", label: "Cấp tối đa", lock: "Đã lên cấp cao nhất", show: () => true, run: () => {} });
    return out;
  }
  if (menu === "build" && farmersOf(sel).length) {
    const out = build.menuKeys.map((k) => {
      const T = BUILDINGS[k], req = T.req ?? 1, vi = build.viOf(k);
      return {
        id: "b-" + k, icon: build.iconOf(k), label: T.wall ? `${vi} (6 m)` : vi, key: BKEY[k], cost: T.cost, tip: T.tip, show: () => true,
        lock: build.hallLevel < req ? `Cần nhà chính cấp ${req} (${BUILDINGS.hall.names[req]})` : null, poor: !bank.can(T.cost),
        run: (s) => { menu = null; build.beginPlace(k, farmersOf(s)); },
      };
    });
    out.push({ id: "back", icon: "◀", label: "Quay lại", key: "z", show: () => true, run: () => { menu = null; build.cancel(); } });
    return out;
  }
  menu = null;
  const hc = heroes.commands(sel);                                    // 1 anh hùng: chiêu (E, R, T) + tu tiên lên trước
  return hc.length ? [...hc, ...UNIT_CMDS.filter((c) => !hc.some((h) => h.key === c.key))] : UNIT_CMDS;
}
hud = createRtsHud({
  root: document.getElementById("hud"), units: army, onFocus: (u) => focusOn([u]), costText: bank.costText, commands,
  onDeny: (c) => { sfx.play("deny"); notify(`⏳ ${c.icon} ${c.label}: chưa sẵn sàng (còn ${Math.ceil(c.cd)} giây)`); },
  onReady: () => sfx.play("ready", null, 0.6),
  describe: (u) => {
    if (u.kind === "building") {
      const B = builds[u.owner];
      if (!B) return "";
      const tag = u.owner === "player" ? "" : `${TRIBE_OF[u.owner].icon} ${TRIBE_OF[u.owner].vi}`;
      return u.owner === "player" ? [B.info(u), prod.describe(u), cult.describe(u)].filter(Boolean).join("<br>") : tag;
    }
    if (u.boss) return bosses.info(u);
    const tag = isVillage(u.owner) && u.owner !== "player" ? `${TRIBE_OF[u.owner].icon} ${TRIBE_OF[u.owner].vi} · ` : "";
    if (u.hero) return tag + heroesOf[u.owner].info(u) + " · " + combat.info(u);
    return tag + [gather.info(u) || build.info(u), combat.info(u)].filter(Boolean).join(" · ");
  },
});
document.getElementById("hud").onCancel = (b, i) => b && (b.custom ? cult.cancel(b, i) : prod.cancel(b, i));   // bấm 1 ô trong hàng chờ: huỷ, hoàn tiền
army.onChange = () => { menu = null; heroes.list.forEach((h) => { h.sub = null; }); hud.refresh(); };
await load.step("Sắp xong…");
nav.findPath(new THREE.Vector3(ME_SITE.x, 0, ME_SITE.z), new THREE.Vector3(ME_SITE.x + 1, 0, ME_SITE.z + 1), 1);   // tính sẵn bản đồ khoảng cách lúc tải

// Tiếng làm việc (chặt cây, đào mỏ, đóng búa xây nhà) + trận đánh căng cỡ nào (nhạc nền đổi sang trống trận)
const WORK_SND = { tree: "chop", stone: "mine", gold: "mine", spirit: "mine", carcass: "chop" };
let battleT = 0, battle = 0;
function sounds(dt) {
  const T = stage.controls.target;
  army.list.forEach((u) => {
    if (u.dead || u.kind !== "person") return;
    const name = u.task?.build && u.bphase === "work" ? "hammer" : u.task?.gather && u.job?.phase === "work" ? WORK_SND[u.job.node?.kind] : null;
    if (!name) { u.sndT = Math.random() * 0.5; return; }
    if ((u.sndT = (u.sndT ?? 0) - dt) > 0) return;
    u.sndT = (name === "hammer" ? 0.55 : 0.85) + Math.random() * 0.3;
    if (Math.abs(u.root.position.x - T.x) < 90 && Math.abs(u.root.position.z - T.z) < 90 && u.root.visible !== false) sfx.play(name, u.root.position, 0.6);
  });
  if ((battleT -= dt) <= 0) {
    battleT = 0.5;
    const near = (p, r) => Math.hypot(p.x - T.x, p.z - T.z) < r;
    const boss = bosses.list.some((b) => !b.u.dead && b.state === "fight" && near(b.u.root.position, 160));
    const fighting = army.list.filter((u) => !u.dead && u.owner === "player" && u.target && !u.target.dead && u.target.owner !== "wild" && near(u.root.position, 120)).length;
    const trib = heroes.list.some((h) => h.trib);
    battle = boss || trib ? 1 : raids.alive() > 0 ? Math.max(0.6, Math.min(1, fighting / 8)) : Math.min(0.7, fighting / 10);
  }
  sfx.update(dt, { battle });
}

// ---------- Mỗi khung hình ----------
stage.onFrame((dt, t) => {
  perf.update();
  land.update(t);
  mist.update(t, stage.camera);
  land.updateDetail(stage.controls.target.x, stage.controls.target.z);   // cỏ cao chỉ vẽ quanh chỗ đang nhìn
  army.update(dt, t);
  combat.update(dt, t);
  gather.update(dt, t);
  OWNERS.forEach((o) => { builds[o].update(dt, t); prods[o].update(dt); heroesOf[o].update(dt, t); });
  ais.forEach((a) => a.update(dt));
  raids.update(dt);
  bosses.update(dt, t);
  fx.update(dt);
  sounds(dt);
  income(dt);
  raidClock(dt);
  relicUpdate(dt, t);
  save && save.auto(dt);
  lod.update(dt);
  wild.update(dt);
  fow.update(dt, viewers());
  hud.update(dt);
  mini.update(dt);
  if (markerT > 0) { markerT -= dt; marker.userData.update(t); if (markerT <= 0) marker.visible = false; }
  villages.forEach((v) => v.update(t));
  treeWind.uWT.value = t;                                          // lá cây to rung theo gió
  [...lairs, kaijuMark, dinoMark].forEach((m, i) => { const c = m.userData.crystal; c.rotation.y = t * 0.8 + i; c.position.y = 4.5 + Math.sin(t * 1.5 + i) * 0.4; });
});

bosses.list.forEach((b) => { b.u.obj.userData.sound = sfx.monster(b.u.obj); });
const topbar = document.querySelector(".topbar");
if (topbar) topbar.insertBefore(sfx.mount(topbar), topbar.querySelector(".user"));
fow.apply(stage.scene);                                           // mọi vật đã dựng xong -> vá vật liệu cho sương mù
fow.update(1, viewers());
await load.finish(stage);
notify(`${ME.icon} Bộ tộc ${ME.vi} · ${ais.length} bộ tộc máy đang ở đâu đó trên thảo nguyên - đi khám phá nhé!`);

// ---------- Bước 4: lưu ván chơi vào máy (tự lưu mỗi phút + nút 💾) ----------
const unitsOf = (o) => army.list.filter((u) => u.owner === o && u.kind !== "building" && !u.dead && u.ukey && !u.summon).map((u) => {
  const P = (u.inside ?? u).root.position;
  return { k: u.ukey, x: +P.x.toFixed(1), z: +P.z.toFixed(1), rot: +u.root.rotation.y.toFixed(3), hp: Math.round(u.hp) };
});
const collect = () => ({
  v: 2, setup,
  summary: `${ME.icon} ${ME.vi} · 🏛️ ${BUILDINGS.hall.names[build.hallLevel]} · 👥 ${prod.pop()} quân · ⚔️ đã qua ${raids.wave} đợt địch · 🐉 chiếm ${captured.size} lãnh địa · 🤖 còn ${ais.filter((a) => !a.dead).length}/${ais.length} tộc máy`,
  sides: OWNERS.map((o) => ({
    o, bank: banks[o].state, done: { ...prods[o].done }, buildings: builds[o].serialize(), units: unitsOf(o),
    heroes: heroesOf[o].save(), cult: cults[o].save(), ai: ais.find((a) => a.owner === o)?.save(),
  })),
  nodes: gather.nodes.filter((n) => n.id != null).map((n) => [n.id, +n.amount.toFixed(1)]),
  fow: fow.save(), raids: raids.save(), relic: { holder: relic.holder, said: [...relic.said] },
  bosses: bosses.list.map((b) => ({ key: b.key, hp: Math.round(b.u.hp), dead: b.u.dead })),
  cam: [+stage.controls.target.x.toFixed(1), +stage.controls.target.z.toFixed(1)],
});
function applySave(d) {
  army.select([]);
  d.sides.forEach((S) => {
    const o = S.o, B = builds[o];
    if (!B) return;
    army.list.filter((u) => u.owner === o && u.kind !== "building" && !u.hero).forEach((u) => { lod.remove(u.obj); army.remove(u); });   // bỏ quân, nhà của ván mới
    B.list.filter((u) => u.bkey !== "hall").forEach((u) => B.remove(u));
    banks[o].set(S.bank);
    prods[o].restore(S.done);
    S.buildings.forEach((r) => B.restore(r));
    S.units.forEach((r, i) => {
      const u = makeUnit(r.k, { scene: stage.scene, units: army, heightAt: land.heightAt, x: r.x, z: r.z, seed: 2000 + i, rot: r.rot, owner: o, tribe: TRIBE_OF[o] });
      fow.apply(u.root); lod.add(u.obj);
      u.hp = Math.max(1, Math.min(u.maxHp, r.hp));
    });
    cults[o].load(S.cult);
    heroesOf[o].load(S.heroes ?? []);
    const ai = ais.find((a) => a.owner === o);
    if (ai) ai.load(S.ai);
    if (!S.buildings.some((r) => r.k === "hall") && B.hall) {         // làng đã bị phá trong ván cũ
      const h = B.hall;
      B.remove(h); h.root.removeFromParent(); h.dead = true;
      const mk = miniMarks.find((m) => m.key === o);
      if (mk) { mk.color = "#555"; mk.label = "💥"; }
    }
  });
  const left = new Map(d.nodes);
  gather.nodes.filter((n) => n.id != null).forEach((n) => {                 // cây đã chặt hết / mỏ đã đào hết thì bỏ
    if (!left.has(n.id)) { gather.removeNode(n); lod.remove(n.obj); n.obj.removeFromParent(); return; }
    n.amount = left.get(n.id);
    n.obj.userData.setAmount?.(n.amount / n.max);
  });
  fow.load(d.fow);
  raids.load(d.raids);
  d.bosses.forEach((s) => {
    const b = bosses.list.find((x) => x.key === s.key);
    if (!b) return;
    if (s.dead) { b.u.dead = true; lod.remove(b.u.obj); army.remove(b.u); }
    else b.u.hp = s.hp;
  });
  bosses.list.forEach((b) => { if (b.u.dead && bosses.list.every((x) => x.lair !== b.lair || x.u.dead)) claim(b.lair); });   // lãnh địa đã dẹp yên hết
  relic.holder = d.relic?.holder ?? null;
  (d.relic?.said ?? []).forEach((i) => relic.said.add(i));
  if (relic.holder) bottle.removeFromParent();
  if (d.cam) mini.jump(d.cam[0], d.cam[1]);
  bank.refresh();
  fow.update(1, viewers());
  notify("▶ Chơi tiếp ván đã lưu");
}
save = createSave({ key: SAVE_KEY, collect, apply: applySave, notify });
save.button(document.getElementById("res"));
if (pick.mode === "continue") {
  try { applySave(saved); }
  catch (err) { console.error(err); notify("Ván đã lưu bị lỗi - bắt đầu ván mới", "warn"); save.clear(); }
}
// Cho chạy thử tự động: xem nhanh trạng thái trong Console
window.__realm = {
  sfx, heroes, heroesOf, cults, cult, fx, stage, land, village, villages, people, pets, lairs, LAIRS, treeWind, bigTrees, nav, army, fow, hud, mini, combat, wild, lod, perf,
  bank, banks, gather, build, builds, prod, prods, ais, OWNERS, TRIBE_OF, SITES, setup, relic, ruins, bottle, BUILDINGS, raids, bosses, captured, KAIJU, DINO_LAND,
  input, showEnd, save, collect, applySave, makeUnit,
};
