// Hẻm Nanh Heo (/hem-nanh-heo): map riêng của tộc người heo, sang từ cổng ở cửa ải bắc Vương quốc (portal.js).
// Bước 1: cổng về ở đầu nam, quân tới từ Vương quốc hiện trước cổng. Bước 2: hẻm núi (canyon.js) - lòng hẻm uốn lượn ~700 m giữa vách đá dựng
// 60-90 m (edgewall.js), có chỗ thắt, đá đổ dọc chân vách, cuối hẻm mở ra lòng chảo (chỗ làng heo - bước sau).
// Các bước sau: lòng chảo đất đỏ, làng người heo (pigvillage.js), đánh nhau.
// #shot: chụp ảnh (chạy thử ngầm) · không có quân mang sang (mở thẳng trang): có sẵn 6 lính để thử
import { keybinds } from "../lib3d/keybinds.js";                             // ĐẦU TIÊN: bộ đổi phím nghe keydown trước mọi bộ khác
import { gfxSettings, createSettings } from "../lib3d/settings.js";
import { autoResolution } from "../lib3d/autores.js";
import { THREE, mergeStatic } from "../lib3d/core.js";
import { createStage, mapControls, addOverview } from "../lib3d/world.js";
import { createFullscreen } from "../lib3d/fullscreen.js";
import { colorGrade, vignette } from "./lib3d/mood.js";
import { createPerfMeter } from "../lib3d/perf.js";
import { createBuildQueue } from "../lib3d/buildqueue.js";
import { preloadTextures } from "../lib3d/texcache.js";
import { createBiomeField } from "./lib3d/biomes.js";
import { createNavGrid } from "../lib3d/nav.js";
import { createUnits } from "./lib3d/units.js";
import { makeUnit } from "./lib3d/production.js";
import { TRIBES } from "./lib3d/tribes.js";
import { makeMarker } from "../lib3d/drive.js";
import { createRtsInput } from "./rts_input.js";
import { createLod } from "../lib3d/lod.js";
import { gate as mountainGate, cliff } from "../lib3d/scenery.js";
import { loadPaladins } from "./lib3d/paladin_crowd.js";
import { portalGlow, watchPortal, askTravel, sendParty, takeParty, setWhere } from "./lib3d/portal.js";
import { createSave } from "./rts_save.js";
import { canyonOutline, canyonWall, polyOutline } from "./lib3d/canyon.js";
import { slopeStairs, stoneGate } from "./lib3d/stairs.js";
import { edgeWall } from "./lib3d/edgewall.js";
import { deadLand } from "../lib3d/deadland.js";
import { createTerrain, makeNoise } from "../lib3d/terrain.js";
import { scatterRocks } from "../lib3d/rocks.js";
import { bakeLight } from "./lib3d/bakelight.js";
import { volcano } from "./lib3d/volcano.js";
import { loadPigman, pigUnit, KINDS as PIG_KINDS } from "./lib3d/pigman.js";
import { pigCamp } from "./lib3d/pigvillage.js";
import { loadPhoenix, phoenixNest } from "./lib3d/phoenix.js";
import { createLairs } from "./lib3d/lairs.js";
import { createCombat } from "./lib3d/combat.js";
import { createFogOfWar } from "./lib3d/fogofwar.js";
import { createParty } from "./lib3d/hero_unit.js";
import { getPick } from "./lib3d/gamepick.js";
import { attachRunSave } from "./lib3d/runsaves.js";
import { fogCull } from "./lib3d/fogcull.js";
import { createMistBanks } from "./lib3d/mood.js";
import { createRpg } from "./lib3d/rpg.js";
import { monsterStats } from "./lib3d/power.js";
import { createPhoenixHunt } from "./lib3d/phoenix_hunt.js";
import { isPhoenixTamed } from "./lib3d/phoenix_mount.js";
import { mobileRpg } from "./lib3d/mobilemode.js";
import { attachMapUi } from "./lib3d/mapui.js";
import { createMapEvents, EV } from "./lib3d/mapevents.js";

await preloadTextures();
const party = takeParty("pigland");                               // quân từ Vương quốc sang (null: mở thẳng trang)
const HOME = { name: "Vương quốc", url: mobileRpg() ? "index.html" : "index.html" };   // bản điện thoại (mobilemode.js) về /dien-thoai
// chưa có ván chơi (chưa chọn tướng + thú cưỡi): về Vương quốc chọn trước
const PICK = getPick();
if (!PICK && !location.hash.includes("notuong")) { localStorage.setItem("realm-where", "kingdom"); location.replace(HOME.url); await new Promise(() => {}); }
// Hẻm: đường giữa từ cổng (nam) uốn lên bắc, rộng 30-70 m, chỗ thắt ~28 m ở giữa; cuối hẻm là lòng chảo r 230 m
const LINE = [[0, -585], [8, -520], [38, -450], [-15, -370], [-55, -290], [5, -205], [48, -120], [12, -35], [-28, 50], [0, 140]];
const BASIN = { x: 0, z: 350, r: 230 };
const CANYON = canyonOutline({ line: LINE, basin: BASIN, jag: 5, seed: 11,
  half: (t) => Math.max(14, 26 + 8 * Math.sin(t * 17 + 1) + 5 * Math.sin(t * 41) - 12 * Math.exp(-(((t - 0.52) / 0.06) ** 2)) + 8 * Math.exp(-(((t - 0.8) / 0.08) ** 2))) });   // nửa bề rộng: chỗ thắt vẫn >= 14 m (lối đi ~18 m sau khi trừ chân vách)
const GATE = { x: LINE[0][0], z: LINE[0][1] + 20 };               // cổng về: đầu nam lòng hẻm, vách đóng ngay sau lưng
const HX0 = -420, HX1 = 720, HZ0 = -660, HZ1 = 700;               // khung map (phía đông rộng hơn: chỗ núi lửa - bước 2b)
// rìa map: vách núi cao bao quanh cao nguyên (hình chữ nhật bo góc, lùi vào trong khung 45 m)
const BORDER = (() => {
  const [x0, x1, z0, z1, r] = [HX0 + 45, HX1 - 45, HZ0 + 45, HZ1 - 45, 140], pts = [];
  const corner = (cx, cz, a0) => { for (let k = 0; k <= 8; k++) { const a = a0 + (k / 8) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  corner(x1 - r, z1 - r, 0); corner(x0 + r, z1 - r, Math.PI / 2); corner(x0 + r, z0 + r, Math.PI); corner(x1 - r, z0 + r, Math.PI * 1.5);
  const fine = [];                                                  // chia nhỏ cạnh dài (mép lồi lõm đều)
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 10)); for (let k = 0; k < n; k++) fine.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  return polyOutline(fine, { jag: 14, seed: 5, cell: 6, pad: 120 });
})();
// sườn dốc lên cao nguyên (vách hở, có cầu thang đá): gần cổng lên cao nguyên tây · giữa hẻm lên cao nguyên đông (đường tới núi lửa) · trong lòng chảo
const RAMPS = [[-60, -420], [110, -130], [262, 405]].map(([x, z]) => ({ ...CANYON.edgeNear(x, z), w: 30, run: 130 }));
const PN = makeNoise(77);
const hills = (x, z) => 7 * PN.fbm(x / 200 + 3, z / 200, 2) + 3 * Math.max(0, PN.ridged(x / 110, z / 110 + 5, 2) - 0.4);   // gò đồi thoải trên cao nguyên
const SHAPE = CANYON.shape(68, { ramps: RAMPS, hills });
// núi lửa trên cao nguyên đông (tổ phượng hoàng trên vành miệng - bước 2c); 3 dòng dung nham chảy tây nam / bắc / đông nam, chừa sườn tây (lối từ cầu thang giữa hẻm lên)
const VOLC = volcano({ x: 430, z: -150, R: 220, H: 165, crater: 48, depth: 38, flows: [2.5, 4.4, 0.6], seed: 13 });
const hot = (x, z) => VOLC.cover(x, z) > 0.05;

const holder = document.getElementById("stage");
const GFX = gfxSettings();                                                       // bảng ⚙ Cài đặt: đọc trước khi tạo sân khấu (khử răng cưa)
const stage = createStage(holder, { antialias: GFX.aa, camera: [GATE.x, 50, GATE.z + 75], target: [GATE.x, 0, GATE.z + 30], sky: 0xc9c2b4, fogFar: 1100, shadowSize: 90, sunPos: [60, 120, -40], followShadow: true, near: 1 });
colorGrade(stage.renderer, { shadow: 0x4a3a34, light: 0xefe2cf, tint: 0.3, saturation: 0.85, contrast: 1.06 });
vignette(holder, { strength: 1 });
const queue = createBuildQueue({ budget: 10, focus: () => stage.controls.target });
const PAL = await loadPaladins({ scene: stage.scene }).catch(() => null);
const PHX = await loadPhoenix().catch((e) => { console.warn("Phượng hoàng: không tải được", e); return null; });
const PIGS = await loadPigman().catch((e) => { console.warn("Người heo: không tải được", e); return null; });
if (PAL) stage.onFrame((dt) => PAL.update(dt, stage.camera));
const perf = createPerfMeter(stage.renderer, { key: "F3", show: false, scene: stage.scene, camera: stage.camera, sun: stage.sun });
const ares = autoResolution(stage.renderer, { target: GFX.target, min: GFX.min });   // máy yếu: tự hạ độ nét giữ FPS
stage.onFrame((dt) => ares.update(dt));
const settings = createSettings({ stage, ares, perf, top: 210, right: 16 });   // nút ⚙ / F10: đồ hoạ + thẻ ⌨️ Phím (dưới nút ⛶)
settings.addTab(keybinds.tab());

// ---------- Đất: lòng hẻm sỏi đá (thung lũng đá cao), ngoài viền dâng thành cao nguyên sau vách; đường mòn dọc đường giữa ----------
const biomes = createBiomeField([{ kind: "highvalley", x: 0, z: -200 }, { kind: "redearth", x: BASIN.x, z: BASIN.z + 60 }], { blend: 120 });   // nam: thung lũng đá · bắc: lòng chảo đất đỏ
const land = createTerrain({
  size: 1400, seg: 225, extent: [HX0, HX1, HZ0, HZ1], tiles: 5, seed: 41, biomes, look: "real", farR: 700,
  shape: (x, z, h) => SHAPE(x, z, h * 0.4) + VOLC.height(x, z),   // nền đất gốc bớt lồi lõm (x0,4) mountains: { north: null, east: null }, river: [[-3000, -3000], [-3100, -3100]], forests: [], lakes: [],
  flat: [[GATE.x - 30, GATE.x + 30, GATE.z - 12, GATE.z + 40]], path: [[GATE.x, GATE.z], ...LINE.slice(1), [BASIN.x, BASIN.z - 60]],
  soil: { bareAt: (x, z) => { const d = CANYON.sd(x, z); return d > 0 ? Math.max(0.55 * SHAPE.rampAt(x, z), 0.75 + 0.25 * PN.fbm(x / 40, z / 40, 2)) : 0.35 * THREE.MathUtils.smoothstep(d, -14, -2); } },   // chân vách: sỏi; cao nguyên: đất đá trơ loang; sườn dốc: cỏ xen đất
});
stage.scene.add(land.group);
const controls = mapControls(stage, { bounds: [HX0 + 70, HX1 - 70, HZ0 + 70, HZ1 - 70], minDist: 18, maxDist: 90, heightAt: land.heightAt, tilt: [41, 84], tiltDist: [21.6, 49.5] });
addOverview(stage, { key: "m", center: [(HX0 + HX1) / 2, 0], dist: 1450 });          // phím M: xem toàn cảnh hẻm + lòng chảo, bấm lại để về

// ---------- Vách hẻm: vách đá dựng 60-90 m bao kín lòng hẻm + lòng chảo (canyonWall: đá phân tầng, gờ, khe nứt, rêu trên gờ; 1 lệnh vẽ) ----------
// cầu thang đá trên mỗi sườn dốc: từ đáy hẻm uốn chữ S lên tới cao nguyên
const STAIRS = RAMPS.map((r, k) => {
  const pts = [];
  for (let t = 0; t <= 1.0001; t += 0.05) { const al = -16 + t * (r.run + 30), lat = 4.5 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI); pts.push([r.x + r.nx * al - r.nz * lat, r.z + r.nz * al + r.nx * lat]); }
  const S = slopeStairs({ points: pts, heightAt: land.heightAt, width: 4.5, seed: 5 + k });
  stage.scene.add(S.mesh);
  return S;
});
const stairD = (x, z) => { let d = Infinity; for (const S of STAIRS) for (const [px, pz] of S.path) d = Math.min(d, Math.hypot(x - px, z - pz)); return d; };
// cổng đá ở chân mỗi cầu thang (chỗ bước từ đáy hẻm lên sườn dốc)
const GATES2 = STAIRS.map((S, k) => {
  const i = 11, [x, z] = S.path[i], q = S.path[i + 3], p = S.path[i - 3], g = stoneGate({ width: 6, height: 6.2, seed: 3 + k });
  g.position.set(x, land.heightAt(x, z) - 0.3, z); g.rotation.y = Math.atan2(q[0] - p[0], q[1] - p[1]);
  stage.scene.add(g);
  return g;
});
const walls = canyonWall({ outline: CANYON, heightAt: land.heightAt, height: 72, back: 45, seed: 23, gaps: RAMPS, clear: (x, z) => stairD(x, z) - 6, lite: location.hash.includes("litewall") });
stage.scene.add(walls);
// rìa map: dải núi đá cao quanh cao nguyên (edgewall.js như rìa Vương quốc)
const rim = edgeWall({ outline: BORDER, heightAt: land.heightAt, height: 120, back: 220, step: 6, rows: 16, seed: 31 });
stage.scene.add(rim);
// đá đổ dọc chân vách (dày sát vách, thưa giữa hẻm, chừa đường mòn)
const pathD = (x, z) => { let d = Infinity; for (let i = 0; i < CANYON.line.length; i += 2) { const p = CANYON.line[i]; d = Math.min(d, Math.hypot(x - p[0], z - p[1])); } return d; };
const RR = (() => { let a = 99; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const rocks = scatterRocks({ heightAt: land.heightAt, area: [HX0 + 20, HX1 - 20, HZ0 + 20, BASIN.z - 120], count: 520, sizes: [0.8, 500], seed: 61, queue,
  avoid: (x, z) => { const d = CANYON.sd(x, z); return d > -2 || pathD(x, z) < 7 || stairD(x, z) < 8 || Math.hypot(x - GATE.x, z - GATE.z) < 26 || RR() > 0.15 + 0.85 * THREE.MathUtils.smoothstep(d, -16, -4); },
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 4 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(rocks.group);
// đá vụn rơi từ vách: dải đá nhỏ dồn sát chân vách
const scree = scatterRocks({ heightAt: land.heightAt, area: [HX0 + 20, HX1 - 20, HZ0 + 20, HZ1 - 20], count: 1400, sizes: [0.15, 4], seed: 71, queue, chunk: 90,
  avoid: (x, z) => { const d = CANYON.sd(x, z); return d > -1.5 || d < -11 || pathD(x, z) < 6 || stairD(x, z) < 6 || Math.hypot(x - GATE.x, z - GATE.z) < 22 || RR() > 0.25 + 0.75 * THREE.MathUtils.smoothstep(d, -11, -3); },
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 3 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(scree.group);
// cột đá đứng tách khỏi vách (chỗ hẻm rộng, xa đường mòn)
const PILLARS = [];
for (let i = 8; i < CANYON.line.length - 8 && PILLARS.length < 9; i += 11) {
  const [cx, cz] = CANYON.line[i], h = CANYON.halfAt(i);
  if (h < 26) continue;
  for (const side of [-1, 1]) {
    const a = CANYON.line[i + 1], nx = (a[1] - cz), nz = -(a[0] - cx), l = Math.hypot(nx, nz), r = 3 + RR() * 3, x = cx + (nx / l) * side * (h - r - 7), z = cz + (nz / l) * side * (h - r - 7);
    if (CANYON.sd(x, z) > -(r + 3) || pathD(x, z) < r + 8 || RR() < 0.45) continue;
    const p = cliff({ r, h: 18 + RR() * 22, seed: 80 + i, lean: [(RR() - 0.5) * 3, (RR() - 0.5) * 3], step: 2.5 });
    p.position.set(x, land.heightAt(x, z) - 1, z); p.rotation.y = RR() * 6.28;
    stage.scene.add(p); PILLARS.push([x, z, r]);
  }
}
// cao nguyên: đá tảng + cây khô, xương thú (deadland.js) rải trên gò đồi, chừa sườn dốc + mép vách
const onPlate = (x, z) => !hot(x, z) && CANYON.sd(x, z) > 65 && BORDER.sd(x, z) < -30 && SHAPE.rampAt(x, z) < 0.05 && stairD(x, z) > 10;
const plateRocks = scatterRocks({ heightAt: land.heightAt, area: [HX0 + 50, HX1 - 50, HZ0 + 50, HZ1 - 50], count: 420, sizes: [0.6, 260], seed: 91, queue, chunk: 140,
  avoid: (x, z) => !onPlate(x, z) || RR() > 0.55,
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 4 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(plateRocks.group);
// đá tảng lăn dọc 2 bên sườn dốc (che mặt đất dốc, thành sườn đồi đá)
const rampRocks = scatterRocks({ heightAt: land.heightAt, area: [HX0 + 40, HX1 - 40, HZ0 + 40, HZ1 - 40], count: 700, sizes: [1, 380], seed: 97, queue, chunk: 120,
  avoid: (x, z) => { const k = SHAPE.rampAt(x, z); return k < 0.04 || k > 0.92 || stairD(x, z) < 7 || CANYON.sd(x, z) < 2 || RR() > 0.2 + 0.8 * Math.min(1, land.slopeAt(x, z) * 1.6); },
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 4 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(rampRocks.group);
const dead = deadLand({ heightAt: land.heightAt, slopeAt: land.slopeAt, area: [HX0 + 50, HX1 - 50, HZ0 + 50, HZ1 - 50], seed: 33, trees: 520, bones: 70, mud: 0, queue,
  depth: (x, z) => 0.35 + 0.4 * THREE.MathUtils.smoothstep(PN.fbm(x / 120, z / 120 + 9, 2), -0.2, 0.4), avoid: (x, z) => !onPlate(x, z) || plateRocks.near(x, z) < 2,
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 3 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(dead.group);
// ---------- Lối bậc đá chữ chi lên sườn tây núi lửa (giữa 2 dòng dung nham) -> vành miệng; tổ phượng hoàng trên vành ----------
VOLC.ground(land.heightAt);
const TRAIL = (() => {
  const A = Math.PI, pts = [], d0 = VOLC.R * 0.93, d1 = VOLC.rim.r + 5, legs = 7;
  for (let k = 0; k <= legs * 10; k++) {
    const t = k / (legs * 10), d = d0 + (d1 - d0) * t, zig = Math.sin(t * legs * Math.PI) * Math.min(1, t * 6, (1 - t) * 6) * 15;   // chữ chi ±15 m
    const a = A + zig / d;
    pts.push([VOLC.rim.x + Math.cos(a) * d, VOLC.rim.z + Math.sin(a) * d]);
  }
  const S = slopeStairs({ points: pts, heightAt: VOLC.surfaceAt, width: 3.6, landing: 10, seed: 41 });
  return S;
})();
const NEST = (() => {
  const a = Math.PI + 0.3, d = VOLC.rim.r + 2, x = VOLC.rim.x + Math.cos(a) * d, z = VOLC.rim.z + Math.sin(a) * d;
  const N = phoenixNest({ r: 4.6 });
  N.group.position.set(x, VOLC.surfaceAt(x, z) - 0.3, z);
  return { ...N, x, z };
})();
if (!location.hash.includes("novolc")) {                           // #novolc: bỏ tấm phủ + khói núi lửa (so FPS)
  stage.scene.add(VOLC.build({ heightAt: land.heightAt, camera: stage.camera }));
  stage.onFrame((dt) => VOLC.update(dt));
}
stage.scene.add(TRAIL.mesh, NEST.group);
stage.onFrame((dt) => NEST.update(dt));
// phượng hoàng hoang: săn + thuần hoá (phoenix_hunt.js) - dựng sau đội tướng (cuối trang)

// ---------- Trại người heo (pigvillage.js): rải NHIỀU TRẠI NHỎ khắp map, độ khó tăng dần từ cổng vào sâu ----------
// đáy hẻm (gần cổng: dễ) -> cao nguyên 2 bên -> quanh núi lửa + lòng chảo (làng lớn, tù trưởng): depth 0..1
const CAMPS = (() => {
  const out = [], ok = (x, z, gap) => out.every((c) => Math.hypot(c.x - x, c.z - z) > gap);
  const pathD0 = (x, z) => { let d = Infinity; for (let i = 0; i < LINE.length - 1; i++) { const [ax, az] = LINE[i], [bx, bz] = LINE[i + 1], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
  // đáy hẻm: chỗ rộng, lệch khỏi đường giữa, cách cổng > 110 m
  for (let k = 0; k < 400 && out.filter((c) => c.zone === "canyon").length < 5; k++) {
    const i = 2 + Math.floor(RR() * (LINE.length - 3)), [ax, az] = LINE[i], x = ax + (RR() - 0.5) * 60, z = az + (RR() - 0.5) * 50;
    if (CANYON.sd(x, z) < -16 && pathD0(x, z) > 9 && Math.hypot(x - GATE.x, z - GATE.z) > 110 && stairD(x, z) > 25 && ok(x, z, 70)) out.push({ x, z, zone: "canyon", depth: 0.05 + 0.3 * (z - GATE.z) / (BASIN.z - GATE.z), size: "small" });
  }
  // cao nguyên: trại nhỏ rải đều, càng gần núi lửa / lòng chảo càng khó
  for (let k = 0; k < 3000 && out.filter((c) => c.zone === "plate").length < 9; k++) {
    const x = HX0 + 80 + RR() * (HX1 - HX0 - 160), z = HZ0 + 80 + RR() * (HZ1 - HZ0 - 160);
    if (!onPlate(x, z) || land.slopeAt(x, z) > 0.25 || !ok(x, z, 120)) continue;
    const dv = Math.hypot(x - 430, z + 150), dg = Math.hypot(x - GATE.x, z - GATE.z);
    out.push({ x, z, zone: "plate", depth: THREE.MathUtils.clamp(0.25 + dg / 2200 + (dv < 330 ? 0.35 * (1 - dv / 330) : 0), 0.2, 0.85), size: "small" });
  }
  // lòng chảo: làng lớn ở giữa (tù trưởng) + 3 trại nhỏ quanh
  out.push({ x: BASIN.x + 10, z: BASIN.z + 30, zone: "basin", depth: 1, size: "big", boss: true });
  for (let k = 0, n = 0; k < 400 && n < 3; k++) {
    const a = RR() * Math.PI * 2, d = 90 + RR() * 70, x = BASIN.x + Math.cos(a) * d, z = BASIN.z + Math.sin(a) * d;
    if (CANYON.sd(x, z) < -18 && pathD0(x, z) > 12 && stairD(x, z) > 25 && ok(x, z, 60)) { out.push({ x, z, zone: "basin", depth: 0.7, size: "small" }); n++; }
  }
  return out;
})();
const campGfx = CAMPS.map((c, i) => {
  const g = pigCamp({ x: c.x, z: c.z, r: c.size === "big" ? 20 : 9, heightAt: land.heightAt, seed: 300 + i, size: c.size, gateAng: Math.atan2(GATE.x - c.x, GATE.z - c.z) });
  stage.scene.add(g.group);
  return g;
});
stage.onFrame((dt) => { const T = stage.controls.target; for (let i = 0; i < campGfx.length; i++) if (Math.hypot(CAMPS[i].x - T.x, CAMPS[i].z - T.z) < 300) campGfx[i].update(dt); });

// ---------- Cổng về Vương quốc: cổng đá + mặt cổng xoáy sáng (như cửa ải bắc bên kia) ----------
const gy = land.heightAt(GATE.x, GATE.z);
const arch = mountainGate({ span: 18, height: 12, text: "王 國" });
mergeStatic(arch);
arch.position.set(GATE.x, gy, GATE.z);
stage.scene.add(arch);
const glow = portalGlow({ w: 17, h: 9.4 });
glow.position.set(GATE.x, gy + 1.2, GATE.z);
stage.scene.add(glow);
stage.onFrame((dt, t) => glow.userData.update(t));

// ---------- Lưới đường đi + quân ----------
const NAV_CELL = 3;
const nav = createNavGrid({ minX: HX0, maxX: HX1, minZ: HZ0, maxZ: HZ1, cell: NAV_CELL });
for (let x = HX0 + NAV_CELL / 2; x < HX1; x += NAV_CELL) for (let z = HZ0 + NAV_CELL / 2; z < HZ1; z += NAV_CELL) {
  const d = CANYON.sd(x, z), wall = d > -5 && d < 58;   // vách hẻm + mép đá trên đỉnh vách + sườn dốc (chỉ chừa lối cầu thang, mở bên dưới)
  if (wall || BORDER.sd(x, z) > -12 || land.slopeAt(x, z) > 0.6 || VOLC.heat(x, z) > 0.45 || VOLC.solid(x, z)) nav.block(x, z, NAV_CELL, NAV_CELL);
}
for (const [x, z, r] of [...rocks.spots, ...scree.spots, ...plateRocks.spots, ...rampRocks.spots, ...dead.spots]) nav.blockCircle(x, z, Math.max(0.6, r));   // đá, cây khô (chỗ đặt có sẵn, hình dựng dần)
for (const [x, z, r] of PILLARS) nav.blockCircle(x, z, r * 0.95);
for (const g of campGfx) for (const [x, z, r] of g.solids) nav.blockCircle(x, z, r);   // lều, rào cọc, vật tổ
for (const S of STAIRS) S.path.forEach(([x, z], i) => { const q = S.path[Math.min(S.path.length - 1, i + 1)], p = S.path[Math.max(0, i - 1)]; nav.unblock(x, z, 3.5, S.width + 0.5, -Math.atan2(q[1] - p[1], q[0] - p[0])); });   // lối cầu thang (mở sau cùng: đá rải không bít lối)
for (const g of GATES2) for (const [lx, lz, r] of g.userData.posts) { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y); nav.blockCircle(g.position.x + lx * c + lz * s, g.position.z - lx * s + lz * c, r * 0.7); }   // 2 trụ cổng đá
for (const sx of [-1, 1]) nav.blockCircle(GATE.x + sx * 9, GATE.z, 1.6);   // 2 chân cổng
for (const S of STAIRS) S.path.forEach(([x, z], i) => { const q = S.path[Math.min(S.path.length - 1, i + 1)], p = S.path[Math.max(0, i - 1)]; nav.unblock(x, z, 2, 1.5, -Math.atan2(q[1] - p[1], q[0] - p[0])); });   // tim lối cầu thang luôn thông (qua giữa cổng đá)
nav.block(GATE.x, GATE.z - 8, 30, 12);
TRAIL.path.forEach(([x, z], i) => { const q = TRAIL.path[Math.min(TRAIL.path.length - 1, i + 1)], p = TRAIL.path[Math.max(0, i - 1)]; nav.unblock(x, z, 3, TRAIL.width + 0.5, -Math.atan2(q[1] - p[1], q[0] - p[0])); });   // lối lên núi lửa
{ const a = Math.PI, d = VOLC.rim.r + 5; for (let k = -6; k <= 14; k++) { const aa = a + k * 0.035, x = VOLC.rim.x + Math.cos(aa) * d, z = VOLC.rim.z + Math.sin(aa) * d; nav.unblock(x, z, 4, 4, 0); } }   // khoảng vành miệng tới tổ                             // sau cổng: không đi vòng ra sau

// mặt đi của lính: đất, trên cầu thang thì mặt bậc (không lún vào bậc)
const groundAt = (x, z) => { let h = land.heightAt(x, z); for (const S of STAIRS) h = Math.max(h, S.topAt(x, z)); h = Math.max(h, TRAIL.topAt(x, z)); return VOLC.solid(x, z) ? Math.max(h, VOLC.surfaceAt(x, z)) : h; };   // núi lửa: mặt núi thật (lưới núi cao hơn đất)
const army = createUnits({ scene: stage.scene, nav, heightAt: groundAt });
const lod = createLod(stage.camera, { near: 55, far: 140, best: false, renderer: stage.renderer, scene: stage.scene });
const tribe = TRIBES.kingdom;
const put = (d, x, z, i, rot = 0) => {
  let u = null;
  try { u = makeUnit(d.ukey ?? d.k, { scene: stage.scene, units: army, heightAt: groundAt, x, z, seed: 400 + i, rot, owner: "player", tribe }); }
  catch (e) { console.warn("Không dựng được quân", d.ukey ?? d.k, e); return null; }
  if (d.hp) u.hp = Math.max(1, Math.min(u.maxHp, d.hp));
  lod.add(u.obj);
  return u;
};
// ván đã lưu ở map heo (quân đang ở đây): luôn nạp lại; quân mới qua cổng thì đứng trước cổng
const SAVE_KEY = "pigland-save";
let SAVED = null;
try { SAVED = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* hỏng thì bỏ */ }
SAVED?.units?.forEach((r, i) => { const ok = CANYON.sd(r.x, r.z) < -6; put(r, ok ? r.x : GATE.x - 6 + (i % 5) * 3, ok ? r.z : GATE.z + 22 + Math.floor(i / 5) * 3, 1000 + i, r.rot); });
const arrive = party?.units ?? (SAVED ? [] : ["swordsman", "swordsman", "spearman", "spearman", "archer", "farmer"].map((ukey) => ({ ukey })));   // mở thẳng trang lần đầu: 6 lính thử
arrive.forEach((d, i) => put(d, GATE.x - 6 + (i % 5) * 3, GATE.z + 16 + Math.floor(i / 5) * 3, i));
if (SAVED?.cam && !party) {                                         // máy quay về chỗ đang nhìn lúc lưu (dời cả máy quay lẫn điểm nhìn)
  const T = stage.controls.target, d = new THREE.Vector3(SAVED.cam[0] - T.x, 0, SAVED.cam[1] - T.z);
  T.add(d); stage.camera.position.add(d);
}
let leaving = new Set();
let FOW = null;                                                     // (sương mù chiến tranh dựng ở dưới) - lưu chỗ đã đi qua
let LAIRS = null;                                                   // (dựng ở dưới) - lưu các trại đã dẹp
const save = createSave({ key: SAVE_KEY, notify: null, apply: () => {},
  collect: () => ({ v: 1, fow: FOW?.save(), cam: [+stage.controls.target.x.toFixed(1), +stage.controls.target.z.toFixed(1)], cleared: LAIRS ? LAIRS.camps.filter((c) => c.cleared).map((c) => c.id) : SAVED?.cleared ?? [],
    units: army.list.filter((u) => u.owner === "player" && !u.dead && u.ukey && !leaving.has(u)).map((u) => ({ k: u.ukey, x: +u.root.position.x.toFixed(1), z: +u.root.position.z.toFixed(1), rot: +u.root.rotation.y.toFixed(3), hp: Math.round(u.hp) })) }) });
if (army.list.length) { setWhere("pigland"); save.now(true); }
attachRunSave({ notify: (t) => toast(t), before: () => save.now(true) });   // ván có tên: tự lưu lên máy chủ mỗi 2 phút + nút 📜        // còn quân ở đây: mở lại game thì về map heo

const marker = makeMarker(0x5cff7a);
marker.visible = false;
stage.scene.add(marker);
let markerT = 0;
let onAtk = null;
const input = createRtsInput({ stage, units: army, heightAt: land.heightAt, onAttack: (sel, target) => onAtk?.(sel, target),
  onOrder: (o) => { if (o.type === "move") { marker.position.set(o.point.x, land.heightAt(o.point.x, o.point.z), o.point.z); marker.visible = true; markerT = 1.6; } } });

// quân vào cổng, đứng yên -> hỏi về Vương quốc
const portal = watchPortal({ x: GATE.x, z: GATE.z + 3, r: 11, units: army, onEnter: async (inGate) => {
  const ok = await askTravel({ title: `Về ${HOME.name}?`, go: "Về (Enter)", stay: "Ở lại (Esc)",
    text: `${inGate.length} quân đang đứng trong cổng sẽ về cửa ải bắc Vương quốc.` });
  if (!ok) return;
  leaving = new Set(inGate); save.now(true); save.off = true;      // quân ở lại map heo vẫn được lưu
  sendParty(HOME.url, { from: "pigland", to: "kingdom", units: inGate, text: `Đang về ${HOME.name}…` });
} });

// ---------- Đánh nhau + quái trong trại (lairs.js: trại gần máy quay mới thức, đuổi xa thì về trại) ----------
const combat = createCombat({ units: army, scene: stage.scene, heightAt: groundAt, nav });
onAtk = (sel, target) => combat.attack(sel, target);
const PIG_STATS = {
  villager: { hp: 60, atk: { style: "melee", vi: "Đấm", icon: "👊", range: 1.2, dmg: 6, cd: 1.4 } },
  warrior: { hp: 110, atk: { style: "melee", vi: "Bổ rìu", icon: "🪓", range: 1.6, dmg: 13, cd: 1.6 } },
  chief: { hp: 260, atk: { style: "melee", vi: "Bổ rìu", icon: "🪓", range: 1.9, dmg: 22, cd: 1.8 } },
};
const lairs = createLairs({ units: army, combat, heightAt: groundAt, nav, focus: () => stage.controls.target, seed: 9, camera: stage.camera, raid: { every: 150, first: 100, n: 4, range: 170 },
  spawn: (kind, x, z, { scale = 1 } = {}) => {
    if (!PIGS) return null;
    const root = pigUnit({ kind, camera: stage.camera, scale });
    root.position.set(x, groundAt(x, z), z); root.rotation.y = Math.random() * Math.PI * 2;
    stage.scene.add(root);
    const S = PIG_STATS[kind], u = army.add(root, { kind: "person", name: PIG_KINDS[kind].vi, icon: "🐗", hp: S.hp, owner: "enemy", radius: 0.55 });
    u.atkSpec = { ...S.atk }; u.h = 2.1 * scale; u.ukey = null;
    return u;
  } });
const toast = (t) => { let el = document.getElementById("pg-toast"); if (!el) { el = document.createElement("div"); el.id = "pg-toast"; el.style.cssText = "position:fixed;top:84px;left:50%;transform:translateX(-50%);z-index:120;padding:6px 14px;border-radius:8px;background:#301208d9;color:#ffe9d6;font:14px sans-serif;pointer-events:none;transition:opacity .4s;max-width:80vw;text-align:center"; document.body.appendChild(el); } el.textContent = t; el.style.opacity = 1; clearTimeout(el._t); el._t = setTimeout(() => (el.style.opacity = 0), 4000); };
const DONE = new Set(SAVED?.cleared ?? []);
CAMPS.forEach((c, i) => {
  const d = c.depth, n = c.size === "big" ? 9 : 3 + Math.round(d * 4) + (i % 2);
  const war = Math.round(n * (0.3 + d * 0.6));
  lairs.add({ x: c.x, z: c.z, r: c.size === "big" ? 18 : 8, depth: d, name: c.size === "big" ? "Làng Nanh Heo" : "Trại heo",
    realm: c.boss ? 17 : 14 + Math.round(d * 3),                   // cảnh giới (power.js): trại heo Kết Đan hậu -> Nguyên Anh hậu
    members: c.boss ? [["warrior", 5, { role: "elite" }], ["warrior", 3]] : [["warrior", war], ["villager", n - war], ...(d > 0.5 ? [["warrior", 1, { role: "elite" }]] : [])],
    boss: c.boss ? ["chief", { name: "Tù trưởng Nanh Heo (Hóa Thần)", role: "final", dL: 3, scale: 1.3, skills: [{ type: "roar", cd: 14, r: 25, buff: 1.5, dur: 8 }, { type: "slam", cd: 9, r: 6, dmg: 28, stun: 1.4 }, { type: "summon", cd: 22, kind: "warrior", n: 2 }] }]
      : d > 0.6 ? ["chief", { name: "Đầu lĩnh heo", role: "boss", scale: 0.9, skills: [{ type: "slam", cd: 11, r: 5, dmg: 18, stun: 1 }] }] : null });
  const L = lairs.camps[lairs.camps.length - 1]; L.id = i;
  if (DONE.has(i)) { L.cleared = true; campGfx[i].douse(); }      // trại đã dẹp ở ván trước: không có heo, lửa tắt
});
LAIRS = lairs;
lairs.onCleared = (c) => { campGfx[c.id]?.douse(); toast(`🐗 Đã dẹp ${c.name}! (${lairs.camps.filter((q) => q.cleared).length} / ${lairs.camps.length} trại)`); save.now(true); };
lairs.onRaid = (c, list) => toast(`⚠️ ${list.length} người heo từ ${c.name} đang kéo tới đánh quân ta!`);

// ---------- ĐỘI TƯỚNG NHẬP VAI Arissa + Jenifer (hero_unit.js): đứng sau cổng · V nhập vai · Tab đổi tướng · G phượng hoàng (khi đã thuần) ----------
const HEROES = !PICK ? null : await createParty({ stage, units: army, combat, land: { heightAt: land.heightAt, standAt: groundAt }, nav, spawn: [GATE.x + 7, GATE.z + 30], bounds: [HX0 + 40, HX1 - 40, HZ0 + 40, HZ1 - 40], notify: toast, heroes: [PICK.hero], mount: PICK.mount })
  .catch((e) => { console.warn("Tướng: lỗi", e); return null; });
// phượng hoàng hoang trên tổ vành núi lửa: chưa thuần thì săn được; đã thuần thì nó là thú cưỡi (G)
const PST = monsterStats("boss", 17, { hp: 2600, atk: { dmg: 20, cd: 1 } });
const HUNT = PHX && !isPhoenixTamed() ? createPhoenixHunt({ PX: PHX, stage, units: army, combat, party: HEROES, groundAt, notify: toast, hp: PST.hp, realm: 3, onTamed: () => RPG?.addItem("phuongvu", 1, "thuần phượng hoàng"),
  nest: { x: NEST.x, y: NEST.group.position.y, z: NEST.z }, center: { x: VOLC.rim.x, y: VOLC.surfaceAt(NEST.x, NEST.z), z: VOLC.rim.z } }) : null;

if (HUNT) Object.assign(HUNT.unit, { dmgMul: PST.dmgMul, realmL: 17, role: "boss" });
// ---------- TU LUYỆN (rpg.js): tu vi, túi đồ... dùng chung với Vương quốc (luyện đan / rèn chỉ ở làng) ----------
const RPG = !HEROES ? null : createRpg({ party: HEROES, combat, units: army, stage, notify: toast, map: "pigland", lairs: [lairs], heightAt: groundAt });
if (RPG) combat.hooks.kill.push((u) => { if (u.boss && u.role === "final" && u.mkind === "chief") RPG.addItem("nanhheo", 1, "hạ Tù trưởng"); });

// ---------- SƯƠNG ĐỎ (khói núi lửa): sương đỏ sẫm toàn hẻm + dải sương đỏ trôi quanh các trại heo; sau bức sương không vẽ ----------
stage.scene.fog.color.set(0x8a4636); stage.scene.background.set(0x7a3e32); stage.scene.fog.near = 90; stage.scene.fog.far = 620;
const redMist = createMistBanks(stage.scene, { spots: CAMPS.flatMap((c, i) => [0, 1].map((k) => { const a = i * 2.1 + k * 3, r = 18 + k * 14; return [c.x + Math.cos(a) * r, groundAt(c.x, c.z) + 3 + k, c.z + Math.sin(a) * r]; })), color: 0xc0503a, opacity: 0.3, size: [48, 10], drift: 2 });
fogCull(stage, { min: 200 });
// ---------- SƯƠNG MÙ CHIẾN TRANH (như Vương quốc): chưa tới tối đen, đã qua thì mờ, quanh quân mình sáng; quái chỗ không thấy bị ẩn · |nofog để tắt ----------
const FOW_ON = !location.hash.includes("nofog");
const fow = createFogOfWar({ size: 1480, res: 228 });            // ô sương ~6,5 m (lưới vuông giữa gốc toạ độ, phủ cả khung map)
if (SAVED?.fow) { try { fow.load(SAVED.fow); } catch { /* hỏng thì bỏ */ } }
const fowV = new THREE.Vector3();
const fowViewers = () => army.list.filter((u) => u.owner === "player" && !u.inside && u.hp > 0 && !u.dead).map((u) => {
  if (u.hero) { const p = u.root.getWorldPosition(fowV); return { x: p.x, z: p.z, r: u.held ? 110 : Math.max(u.sight ?? 45, 60) }; }   // tướng (đang cưỡi thú bay: nhìn xa hơn)
  return { x: u.root.position.x, z: u.root.position.z, r: u.sight ?? 40 };
});
let fowSprites = [], fowT = 0, fowN = 0;
const refog = () => { fow.apply(stage.scene); fowSprites = []; stage.scene.traverse((o) => { if (o.isSprite) fowSprites.push(o); }); };
if (FOW_ON) {
  combat.fow = fow; refog();
  stage.onFrame((dt) => {
    if (fow.update(dt, fowViewers())) fowSprites.forEach((o) => { o.visible = fow.explored(o.position.x, o.position.z); });
    if ((fowT += dt) > (fowN < 20 ? 1 : 5)) { fowT = 0; fowN++; refog(); }   // vật nạp dần / quân mới: vá vật liệu (20 s đầu mỗi giây, sau đó 5 s)
  });
}
FOW = fow;
// bản điện thoại: khung nhiệm vụ + bản đồ lớn + vàng (mapui.js -> party.ui, touch.js đọc)
attachMapUi({ party: HEROES, rpg: RPG, lairs, stage, units: army, fow, heightAt: land.heightAt, size: 1480, nav, title: "🗺 Bản đồ Hẻm Nanh Heo",
  main: { icon: "🐗", text: "Dẹp các trại tộc heo trong hẻm", done: "Hẻm Nanh Heo đã sạch bóng heo!" }, gate: { x: GATE.x, z: GATE.z, name: "Cổng về Vương quốc" },
  marks: [{ x: VOLC.rim.x, z: VOLC.rim.z, r: 10, color: "#e0502a", icon: "🌋", name: "Núi lửa" }, { x: NEST.x, z: NEST.z, r: 6, color: "#ff9a3a", icon: "🔥", name: "Tổ phượng hoàng" }],
  palette: { low: [120, 70, 50], mid: [100, 72, 58], high: [80, 66, 60] } });
// SỰ KIỆN NGẪU NHIÊN (mapevents.js): núi lửa phun, heo phục kích, dân bị bắt, hang dung nham ẩn - mỗi lần vào hẻm khác nhau, không báo trên bản đồ · #ev=volcano / ambush / escort / lavacave để thử
const MEV = HEROES ? createMapEvents({ stage, heightAt: groundAt, combat, units: army, lairs, party: HEROES, rpg: RPG, notify: toast, nav },
  [EV.volcano({ from: { x: VOLC.rim.x, z: VOLC.rim.z } }), EV.ambush(),
   EV.escort({ spots: () => LINE.slice(1), home: { x: GATE.x, z: GATE.z } }), EV.lavacave({ spots: () => LINE.slice(1) })]) : null;   // đợt 2: dân bị bắt, hang dung nham ẩn
if (MEV) stage.onFrame((dt) => MEV.update(dt));

let detT = 0;
stage.onFrame((dt, t) => {
  redMist.update(t);
  army.update(dt, t);
  combat.update(dt, t);
  lairs.update(dt);
  portal.update(dt);
  save.auto(dt);
  lod.update(dt);
  queue.update();
  perf.update();
  if ((detT -= dt) < 0) { detT = 0.5; land.updateDetail?.(stage.controls.target.x, stage.controls.target.z); }
  if (markerT > 0) { markerT -= dt; marker.userData.update?.(t); if (markerT <= 0) marker.visible = false; }
});
requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("loading")?.remove()));
window.__pig = { stage, land, army, HEROES, HUNT, nav, portal, party, canyon: CANYON, ramps: RAMPS, stairs: STAIRS, volc: VOLC, trail: TRAIL, nest: NEST, lairs, combat, camps: CAMPS, THREE };
console.log(`PROBE pig ready party ${party ? party.units.length : "none"} units ${army.list.length}`);

if (location.hash.includes("shot")) {
  let n = 0;
  stage.onFrame(() => {
    if (++n !== 60) return;
    stage.renderer.render(stage.scene, stage.camera);
    console.log("PROBE shot " + stage.renderer.domElement.toDataURL("image/jpeg", 0.8));
  });
}

createFullscreen({ top: 172 });   // nút ⛶ / F11: toàn màn hình
