// TỬ VÂN CỐC (/tu-van-coc): map thơ mộng - lòng chảo giữa vòng núi mây vắt sườn, hồ lớn giữa thung, đảo nhỏ nối bờ bằng doi cát,
// THẦN THỤ LÁ TÍM trên đảo (cánh hoa rơi, linh thạch quanh gốc), rừng cây tím ven hồ, thác đổ từ núi bắc, đồng cỏ, đom đóm, cá, bướm.
// Sang từ cổng cuối đường tây Vương quốc (portal.js). Kế hoạch: docs/ke_hoach_tu_van_coc.md · thư viện cảnh: lib3d/purpletree.js
// Vài trại Người cây canh linh thạch (lairs.js) - dẹp được thưởng. Tướng Arissa nhập vai (V) dùng được ở đây.
// #shot: chụp ảnh (chạy thử ngầm) · #noquai: không có trại · #notuong: không có Arissa · không có quân mang sang (mở thẳng trang): 6 lính thử
import { keybinds } from "../lib3d/keybinds.js";                             // ĐẦU TIÊN: bộ đổi phím nghe keydown trước mọi bộ khác
import { gfxSettings, createSettings } from "../lib3d/settings.js";
import { autoResolution } from "../lib3d/autores.js";
import { THREE, mergeStatic } from "../lib3d/core.js";
import { createStage, mapControls, addOverview } from "../lib3d/world.js";
import { createFullscreen } from "../lib3d/fullscreen.js";
import { colorGrade, vignette, createMistBanks } from "./lib3d/mood.js";
import { createPerfMeter } from "../lib3d/perf.js";
import { createBuildQueue } from "../lib3d/buildqueue.js";
import { preloadTextures } from "../lib3d/texcache.js";
import { BIOMES, createBiomeField } from "./lib3d/biomes.js";
import { createNavGrid } from "../lib3d/nav.js";
import { createUnits } from "./lib3d/units.js";
import { makeUnit } from "./lib3d/production.js";
import { TRIBES } from "./lib3d/tribes.js";
import { makeMarker } from "../lib3d/drive.js";
import { createRtsInput } from "./rts_input.js";
import { createLod } from "../lib3d/lod.js";
import { gate as mountainGate } from "../lib3d/scenery.js";
import { loadPaladins } from "./lib3d/paladin_crowd.js";
import { portalGlow, watchPortal, askTravel, sendParty, takeParty, setWhere } from "./lib3d/portal.js";
import { createSave } from "./rts_save.js";
import { createTerrain, makeNoise } from "../lib3d/terrain.js";
import { makeMassif } from "./lib3d/massif.js";
import { createMountainFog } from "./lib3d/mountainfog.js";
import { createWaterfall } from "./lib3d/waterfall.js";
import { clearWater } from "./lib3d/shoreline.js";
import { scatterRocks } from "../lib3d/rocks.js";
import { bakeLight } from "./lib3d/bakelight.js";
import { tallGrass } from "../lib3d/tallgrass.js";
import { plantGreens } from "./lib3d/greenery.js";
import { setTreeWind } from "../lib3d/bigtree.js";
import { loadFauna, fauna } from "./lib3d/fauna.js";
import { loadPurple } from "../lib3d/purpletree.js";
import { createLairs } from "./lib3d/lairs.js";
import { createCombat } from "./lib3d/combat.js";
import { createFogOfWar } from "./lib3d/fogofwar.js";
import { loadMonsters, monsterUnit, MONSTERS } from "../lib3d/monster.js";
import { MON_STATS } from "./lib3d/kingdommonsters.js";
import { createParty } from "./lib3d/hero_unit.js";
import { getPick } from "./lib3d/gamepick.js";
import { attachRunSave } from "./lib3d/runsaves.js";
import { fogCull } from "./lib3d/fogcull.js";
import { createRpg } from "./lib3d/rpg.js";
import { mobileRpg } from "./lib3d/mobilemode.js";
import { attachMapUi } from "./lib3d/mapui.js";
import { createMapEvents, EV } from "./lib3d/mapevents.js";

const has = (k) => location.hash.includes(k);
await preloadTextures();
const party = takeParty("tuvan");                                  // quân từ Vương quốc sang (null: mở thẳng trang)
const HOME = { name: "Vương quốc", url: mobileRpg() ? "index.html" : "index.html" };   // bản điện thoại (mobilemode.js) về /dien-thoai
// chưa có ván chơi (chưa chọn tướng + thú cưỡi): về Vương quốc chọn trước
const PICK = getPick();
if (!PICK && !location.hash.includes("notuong")) { localStorage.setItem("realm-where", "kingdom"); location.replace(HOME.url); await new Promise(() => {}); }
const HX0 = -660, HX1 = 660, HZ0 = -660, HZ1 = 660;                // khung map
const LAKE = { x: 0, z: -30, r: 118, level: 0 };                   // hồ giữa thung
const ISLE = { x: 18, z: -36, r: 30 };                             // đảo thần thụ
const SPIT = [[ISLE.x + 4, ISLE.z + ISLE.r - 6], [22, 40], [34, 112]];   // doi cát nối đảo với bờ nam
const GATE = { x: 0, z: 330 };                                     // cổng về Vương quốc (bờ nam, chân núi)
const FALL = { from: [-70, -372], to: [-34, -138] };               // thác: từ sườn núi bắc xuống mép bắc hồ
const PATH = [[GATE.x, GATE.z - 12], [8, 250], [30, 170], [34, 118]];   // đường mòn cổng -> đầu doi cát
const RING = 560;                                                  // vòng sống núi
const N = makeNoise(303);
const segD = (x, z, [ax, az], [bx, bz]) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(x - ax - vx * t, z - az - vz * t); };
const lineD = (x, z, L) => { let d = Infinity; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, z, L[i - 1], L[i])); return d; };
const pathD = (x, z) => lineD(x, z, PATH);
const spitD = (x, z) => lineD(x, z, SPIT);
const lakeD = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r;

// ---------- vòng núi (massif.js): sống núi khép kín quanh lòng chảo, đỉnh cao thấp xen kẽ; phía nam thấp hơn (cổng) ----------
const MASSIF = makeMassif({ seed: 29, radius: 250, rough: 1.1,
  ridge: Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + 0.2, south = Math.max(0, Math.sin(a)); return [Math.cos(a) * RING, Math.sin(a) * RING, (135 + 70 * N.fbm(i * 0.7, 3)) * (1 - 0.45 * south ** 3)]; }) });
const SC = 0.4;                                                    // đất gốc bớt lồi lõm (x0,4); núi cộng sau (mây núi đặt theo đúng độ cao núi)
const isle = (x, z) => { const d = Math.hypot(x - ISLE.x, z - ISLE.z) / ISLE.r; return d < 1.35 ? 2.8 * (1 - (d / 1.35) ** 2) - 0.9 + 0.5 * N.fbm(x / 9, z / 9) : -Infinity; };
const spit = (x, z) => { const d = spitD(x, z); return d < 9 ? 0.55 - (d / 9) ** 2 * 1.6 : -Infinity; };

const holder = document.getElementById("stage");
const GFX = gfxSettings();                                                       // bảng ⚙ Cài đặt: đọc trước khi tạo sân khấu (khử răng cưa)
const stage = createStage(holder, { antialias: GFX.aa, camera: [GATE.x + 10, 60, GATE.z + 70], target: [GATE.x, 0, GATE.z - 20], sky: 0xe6d6f0, fogFar: 2600, shadowSize: 90, sunPos: [-90, 85, -60], followShadow: true, near: 1 });
stage.scene.fog.color.set(0xeef0f3); stage.scene.background.set(0xe8ecf0); stage.scene.fog.near = 140; stage.scene.fog.far = 1000;   // sương trắng (2026-11-14)
colorGrade(stage.renderer, { shadow: 0x3c3458, light: 0xfff0e6, tint: 0.34, saturation: 0.95, contrast: 1.04 });
vignette(holder, { strength: 0.8 });
const queue = createBuildQueue({ budget: 10, focus: () => stage.controls.target });
const PAL = await loadPaladins({ scene: stage.scene }).catch(() => null);
await loadFauna().catch((e) => console.warn("Bướm / cá: không tải được", e));
const PT = await loadPurple();
if (PAL) stage.onFrame((dt) => PAL.update(dt, stage.camera));
const perf = createPerfMeter(stage.renderer, { key: "F3", show: false, scene: stage.scene, camera: stage.camera, sun: stage.sun });
const ares = autoResolution(stage.renderer, { target: GFX.target, min: GFX.min });   // máy yếu: tự hạ độ nét giữ FPS
stage.onFrame((dt) => ares.update(dt));
const settings = createSettings({ stage, ares, perf, top: 210, right: 16 });   // nút ⚙ / F10: đồ hoạ + thẻ ⌨️ Phím (dưới nút ⛶)
settings.addTab(keybinds.tab());

// ---------- Đất: đồng cỏ xanh thoai thoải, hồ khoét giữa thung, đảo + doi cát nổi lên khỏi mặt nước ----------
// vùng đất riêng: cỏ xanh như Vương quốc nhưng không rải cây tròn / rừng mặc định (cây là rừng cây tím + liễu dựng riêng), thêm hoa
BIOMES.tuvan ??= { ...BIOMES.kingdom, key: "tuvan", vi: "thung lũng mây tím", forest: 0, trees: 0, lone: null, flowers: 0.07, boulder: 0, bigTrees: [], herds: [] };
const biomes = createBiomeField([{ kind: "tuvan", x: 0, z: 0 }], { blend: 100 });
const lakeMat = clearWater({ depthK: 2.2, waves: 0.35, colors: { shallow: 0x9fe4dc, mid: 0x3a9cb0, deep: 0x204a7a, sky: 0xe8dcf4 } });
const land = createTerrain({
  size: HX1 - HX0, seg: 210, extent: [HX0, HX1, HZ0, HZ1], tiles: 5, seed: 57, biomes, look: "real", farR: 700,
  mountains: { north: null, east: null }, river: [[-4000, -4000], [-4100, -4100]], forests: [],
  lakes: [{ ...LAKE, depth: 7, bank: 34, sand: false, disc: 1.12, wobble: 0.18, material: lakeMat }],
  shape: (x, z, h) => Math.max(h * SC + MASSIF.height(x, z), isle(x, z), spit(x, z)),
  flat: [[GATE.x - 30, GATE.x + 30, GATE.z - 40, GATE.z + 20]], path: [...PATH, ...SPIT.slice().reverse()],
  soil: { wear: 0.35, dry: 0.15 }, slopeRocks: false,
});
stage.scene.add(land.group);
// lưới mặt nước hồ: đỉnh nằm trên đảo / doi cát thì hạ xuống dưới đất (khỏi lớp nước mờ phủ lên đảo khi nhìn xa)
land.group.traverse((o) => {
  if (!o.isMesh || o.material !== lakeMat) return;
  const P = o.geometry.attributes.position;
  for (let i = 0; i < P.count; i++) { const g = land.heightAt(o.position.x + P.getX(i), o.position.z + P.getZ(i)) - o.position.y; if (g > -0.05) P.setY(i, -g - 1.5); }
  P.needsUpdate = true; o.geometry.computeBoundingSphere();
});
// nước thật: trong đĩa hồ nhưng đất cao hơn mặt nước (đảo, doi cát) thì không phải nước
const waterAt = (x, z) => { const w = land.waterAt(x, z); return w && land.heightAt(x, z) < w.level + 0.05 ? w : null; };
const controls = mapControls(stage, { bounds: [HX0 + 120, HX1 - 120, HZ0 + 120, HZ1 - 120], minDist: 18, maxDist: 90, heightAt: (x, z) => Math.max(land.heightAt(x, z), LAKE.level), tilt: [41, 84], tiltDist: [21.6, 49.5] });
addOverview(stage, { key: "m", center: [0, 0], dist: 1300 });

// vòm trời ảnh toàn cảnh (rừng thông + mây) hoà vào sương tím
PT.skyDome(stage, { r: 1450, tint: 0xf4e8ff, fogMix: 0.45 });
// mây vắt sườn núi + quấn đỉnh (chừa phía nam - cổng)
const clouds = has("noclouds") ? null : createMountainFog({ massif: MASSIF, heightAt: land.heightAt, seed: 5, avoid: (x, z) => z > 250 && Math.abs(x) < 220 });
if (clouds) stage.scene.add(clouds.group);
// sương mỏng lững lờ trên mặt hồ
const lakeMist = createMistBanks(stage.scene, { spots: Array.from({ length: 14 }, (_, i) => { const a = i * 2.39, r = 25 + (i * 37) % 85; return [LAKE.x + Math.cos(a) * r, LAKE.level + 2.5, LAKE.z + Math.sin(a) * r]; }), color: 0xffffff, opacity: 0.36, size: [42, 9], drift: 1.4 });
const valleyMist = createMistBanks(stage.scene, { spots: Array.from({ length: 22 }, (_, i) => { const a = i * 2.39, r = 160 + (i * 71) % 520, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, land.heightAt(x, z) + 4, z]; }), color: 0xffffff, opacity: 0.28, size: [70, 12], drift: 2.2 });   // sương trắng trôi khắp thung

// ---------- Thác: nước bám sườn núi bắc đổ xuống hồ (chỗ dốc trắng xoá, chỗ thoải xanh trong) ----------
const fallTop = land.heightAt(...FALL.from);
const fall = createWaterfall({ heightAt: land.heightAt, width: [7, 11], from: [FALL.from[0], fallTop + 0.3, FALL.from[1]], to: [FALL.to[0], LAKE.level, FALL.to[1]] });
stage.scene.add(fall.group);
const fallD = (x, z) => segD(x, z, FALL.from, FALL.to);

// ---------- THẦN THỤ + rừng cây tím (purpletree.js: 4 mức theo khoảng cách) ----------
const RR = (() => { let a = 4242; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const TREES = [{ x: ISLE.x, z: ISLE.z, s: 34, rot: 0.6 }];
const GROVES = [[-190, 60, 55, 9], [175, 95, 50, 8], [-150, -215, 60, 9], [215, -150, 55, 8], [-60, 205, 40, 5], [120, 230, 35, 4]];   // [x, z, r, số cây]
const clearOf = (x, z, m) => lakeD(x, z) > m && pathD(x, z) > 9 && fallD(x, z) > 16 && Math.hypot(x - GATE.x, z - GATE.z) > 45 && Math.hypot(x, z) < RING - 300;
for (const [gx, gz, gr, n] of GROVES) for (let k = 0, got = 0; k < 200 && got < n; k++) {
  const a = RR() * 6.283, d = Math.sqrt(RR()) * gr, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
  if (!clearOf(x, z, 14) || land.slopeAt(x, z) > 0.3 || TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 14 + t.s * 0.25)) continue;
  TREES.push({ x, z, s: 11 + RR() * 9, rot: RR() * 6.28 }); got++;
}
TREES.forEach((t) => (t.y = land.heightAt(t.x, t.z) - 0.25));
const forest = PT.forest(stage.scene, TREES, { camera: stage.camera });
// linh thạch: quanh gốc thần thụ, chân núi, ven thác
const CRY = [];
const cluster = (cx, cz, n, s0, s1, r) => {
  for (let k = 0, got = 0; k < 60 && got < n; k++) {
    const a = RR() * 6.283, d = r * Math.sqrt(RR()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (waterAt(x, z) || pathD(x, z) < 5) continue;
    CRY.push({ x, z, y: land.heightAt(x, z) - 0.2, s: s0 + RR() * (s1 - s0), rot: RR() * 6.28, tilt: (RR() - 0.5) * 0.5 }); got++;
  }
};
for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; cluster(ISLE.x + Math.cos(a) * 11, ISLE.z + Math.sin(a) * 11, 2, 0.8, 2.2, 2.5); }
const FOOT = [];                                                   // cụm linh thạch chân núi (trại người cây đặt cạnh vài cụm)
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2 + 0.25 + (RR() - 0.5) * 0.2;
  if (Math.sin(a) > 0.75) continue;                                // phía cổng
  let r = 300; while (r < 420 && land.slopeAt(Math.cos(a) * r, Math.sin(a) * r) < 0.32) r += 6;
  const x = Math.cos(a) * (r - 14), z = Math.sin(a) * (r - 14);
  if (fallD(x, z) < 25) continue;
  cluster(x, z, 5 + Math.floor(RR() * 4), 1.4, 5.5, 9); FOOT.push([x, z]);
}
cluster(FALL.to[0] - 14, FALL.to[1] - 10, 4, 1, 3, 6);
const crystals = PT.crystals(stage.scene, CRY, { camera: stage.camera });
// cánh hoa rơi dưới tán + đom đóm
const petals = PT.petals(stage.scene, { camera: stage.camera, range: 110, sources: TREES.map((t) => ({ x: t.x, y: t.y, z: t.z, r: t.s * 0.75, h: t.s, ground: t.y + 0.1 })) });
const flies = PT.fireflies(stage.scene, { area: [HX0, HX1, HZ0, HZ1], heightAt: (x, z) => Math.max(land.heightAt(x, z), LAKE.level), camera: stage.camera, n: 240 });

// ---------- Cỏ cao, bụi, liễu ven hồ ----------
const meadow = (x, z) => (lakeD(x, z) < 6 || pathD(x, z) < 4 || waterAt(x, z) ? 0 : THREE.MathUtils.clamp(0.25 + 0.75 * N.fbm(x / 70, z / 70 + 4), 0, 1) * (1 - THREE.MathUtils.smoothstep(land.slopeAt(x, z), 0.25, 0.5)));
const grass = tallGrass({ heightAt: land.heightAt, area: [-380, 380, -380, 380], perM2: 0.9, height: [0.5, 1.1], queue, density: meadow });
stage.scene.add(grass.group);
const WILLOWS = [];
for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + RR() * 0.2, r = LAKE.r + 10 + RR() * 12, x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r; if (pathD(x, z) > 12 && fallD(x, z) > 18 && spitD(x, z) > 14) WILLOWS.push([x, z, "lieu"]); }
const greens = plantGreens({ heightAt: land.heightAt, slopeAt: land.slopeAt, area: [-420, 420, -420, 420], queue, trees: WILLOWS,
  avoid: (x, z) => Math.hypot(x, z) > 300 || waterAt(x, z) || pathD(x, z) < 5 || Math.hypot(x - GATE.x, z - GATE.z) < 30 || TREES.some((t) => Math.hypot(t.x - x, t.z - z) < t.s * 0.08 + 1.5),
  dense: (x, z) => { let d = 0.12; for (const [gx, gz, gr] of GROVES) d = Math.max(d, 0.75 * (1 - THREE.MathUtils.smoothstep(Math.hypot(x - gx, z - gz), gr * 0.4, gr * 1.3))); if (lakeD(x, z) > 0 && lakeD(x, z) < 16) d = Math.max(d, 0.5); return d; },
  hot: GROVES.map(([x, z, r]) => [x, z, r * 1.3]) });
stage.scene.add(greens.group);
// đá rải chân núi + ven hồ
const rocks = has("norocks") ? { group: new THREE.Group(), spots: [] } : scatterRocks({ heightAt: land.heightAt, area: [-450, 450, -450, 450], count: 140, sizes: [0.4, 40], seed: 77, queue,
  avoid: (x, z) => waterAt(x, z) || pathD(x, z) < 6 || Math.hypot(x - GATE.x, z - GATE.z) < 30 || Math.hypot(x, z) > 310 || RR() > 0.15 + 0.85 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 240, 380),
  onBuilt: (m) => { bakeLight([m], { sun: stage.sun, cell: 1, aoRange: 4 }); m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); } });
stage.scene.add(rocks.group);

// ---------- Cá trong hồ, bướm trên đồng cỏ ----------
const FA = fauna();
const fishes = FA?.fish ? FA.fish({ waterAt, heightAt: land.heightAt, schools: [[-40, -40, 30, 10, 0.45], [50, -80, 26, 9, 0.4], [-30, 40, 22, 8, 0.35], [60, 20, 20, 7, 0.5], [FALL.to[0], FALL.to[1] + 20, 14, 6, 0.3]] }) : null;
if (fishes) stage.scene.add(fishes.group);
const bugs = FA ? FA.butterflies({ heightAt: land.heightAt, span: 0.3, spots: [...GROVES.map(([x, z, r]) => [x, z, r, 7]), [ISLE.x, ISLE.z, 16, 6], [20, 170, 30, 6]] }) : null;
if (bugs) stage.scene.add(bugs.group);

// ---------- Cổng về Vương quốc ----------
const gy = land.heightAt(GATE.x, GATE.z);
const arch = mountainGate({ span: 18, height: 12, text: "王 國" });
mergeStatic(arch); arch.position.set(GATE.x, gy, GATE.z); stage.scene.add(arch);
const glow = portalGlow({ w: 17, h: 9.4, color: 0xe6b8ff, deep: 0x5a2a9a });
glow.position.set(GATE.x, gy + 1.2, GATE.z); stage.scene.add(glow);
stage.onFrame((dt, t) => glow.userData.update(t));

// ---------- Lưới đường đi + quân ----------
const NAV_CELL = 3;
const nav = createNavGrid({ minX: HX0, maxX: HX1, minZ: HZ0, maxZ: HZ1, cell: NAV_CELL });
for (let x = HX0 + NAV_CELL / 2; x < HX1; x += NAV_CELL) for (let z = HZ0 + NAV_CELL / 2; z < HZ1; z += NAV_CELL) {
  if (waterAt(x, z) || land.slopeAt(x, z) > 0.6 || Math.hypot(x, z) > RING - 150) nav.block(x, z, NAV_CELL, NAV_CELL);
}
for (const [x, z, r] of rocks.spots) nav.blockCircle(x, z, Math.max(0.6, r));
for (const t of TREES) nav.blockCircle(t.x, t.z, t.s * 0.05 + 0.6);
for (const c of CRY) nav.blockCircle(c.x, c.z, c.s * 0.25);
for (const sx of [-1, 1]) nav.blockCircle(GATE.x + sx * 9, GATE.z, 1.6);
nav.block(GATE.x, GATE.z + 8, 30, 12);                            // sau cổng: không đi vòng ra sau
SPIT.forEach((p, i) => { if (i) { const q = SPIT[i - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]); for (let s = 0; s <= l; s += 2) nav.unblock(q[0] + (p[0] - q[0]) * s / l, q[1] + (p[1] - q[1]) * s / l, 4, 4, 0); } });   // doi cát luôn đi được

const groundAt = (x, z) => land.standAt ? land.standAt(x, z) : land.heightAt(x, z);
const army = createUnits({ scene: stage.scene, nav, heightAt: groundAt });
const lod = createLod(stage.camera, { near: 55, far: 140, best: false, renderer: stage.renderer, scene: stage.scene });
const tribe = TRIBES.kingdom;
const put = (d, x, z, i, rot = Math.PI) => {
  let u = null;
  try { u = makeUnit(d.ukey ?? d.k, { scene: stage.scene, units: army, heightAt: groundAt, x, z, seed: 500 + i, rot, owner: "player", tribe }); }
  catch (e) { console.warn("Không dựng được quân", d.ukey ?? d.k, e); return null; }
  if (d.hp) u.hp = Math.max(1, Math.min(u.maxHp, d.hp));
  lod.add(u.obj);
  return u;
};
const SAVE_KEY = "tuvan-save";
let SAVED = null;
try { SAVED = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* hỏng thì bỏ */ }
SAVED?.units?.forEach((r, i) => { const ok = !nav.isBlocked(r.x, r.z); put(r, ok ? r.x : GATE.x - 6 + (i % 5) * 3, ok ? r.z : GATE.z - 22 - Math.floor(i / 5) * 3, 1000 + i, r.rot); });
const arrive = party?.units ?? (SAVED ? [] : ["swordsman", "swordsman", "spearman", "spearman", "archer", "farmer"].map((ukey) => ({ ukey })));
arrive.forEach((d, i) => put(d, GATE.x - 6 + (i % 5) * 3, GATE.z - 18 - Math.floor(i / 5) * 3, i));
if (SAVED?.cam && !party) { const T = stage.controls.target, d = new THREE.Vector3(SAVED.cam[0] - T.x, 0, SAVED.cam[1] - T.z); T.add(d); stage.camera.position.add(d); }
let leaving = new Set(), lairs = null, FOW = null;                // FOW: sương mù chiến tranh (dựng ở dưới) - lưu chỗ đã đi qua
const save = createSave({ key: SAVE_KEY, notify: null, apply: () => {},
  collect: () => ({ v: 1, fow: FOW?.save(), cam: [+stage.controls.target.x.toFixed(1), +stage.controls.target.z.toFixed(1)], cleared: lairs?.camps.filter((c) => c.cleared).map((c) => c.id) ?? [],
    units: army.list.filter((u) => u.owner === "player" && !u.dead && u.ukey && !leaving.has(u)).map((u) => ({ k: u.ukey, x: +u.root.position.x.toFixed(1), z: +u.root.position.z.toFixed(1), rot: +u.root.rotation.y.toFixed(3), hp: Math.round(u.hp) })) }) });
if (army.list.length) { setWhere("tuvan"); save.now(true); }
attachRunSave({ notify: (t) => toast(t), before: () => save.now(true) });   // ván có tên: tự lưu lên máy chủ mỗi 2 phút + nút 📜

const marker = makeMarker(0xe6b8ff); marker.visible = false; stage.scene.add(marker);
let markerT = 0, onAtk = null;
createRtsInput({ stage, units: army, heightAt: land.heightAt, onAttack: (sel, target) => onAtk?.(sel, target),
  onOrder: (o) => { if (o.type === "move") { marker.position.set(o.point.x, land.heightAt(o.point.x, o.point.z), o.point.z); marker.visible = true; markerT = 1.6; } } });
const toast = (t) => { let el = document.getElementById("tv-toast"); if (!el) { el = document.createElement("div"); el.id = "tv-toast"; el.style.cssText = "position:fixed;top:84px;left:50%;transform:translateX(-50%);z-index:120;padding:6px 14px;border-radius:8px;background:#2a1640d9;color:#f6eaff;font:14px sans-serif;pointer-events:none;transition:opacity .4s"; document.body.appendChild(el); } el.textContent = t; el.style.opacity = 1; clearTimeout(el._t); el._t = setTimeout(() => (el.style.opacity = 0), 3500); };
const portal = watchPortal({ x: GATE.x, z: GATE.z - 3, r: 11, units: army, onEnter: async (inGate) => {
  const ok = await askTravel({ title: `Về ${HOME.name}?`, go: "Về (Enter)", stay: "Ở lại (Esc)", text: `${inGate.length} quân đang đứng trong cổng sẽ về cuối đường tây Vương quốc.` });
  if (!ok) return;
  leaving = new Set(inGate); save.now(true); save.off = true;
  sendParty(HOME.url, { from: "tuvan", to: "kingdom", units: inGate, text: `Đang về ${HOME.name}…` });
} });

// ---------- Đánh nhau + trại Người cây canh linh thạch chân núi (lairs.js) ----------
const combat = createCombat({ units: army, scene: stage.scene, heightAt: groundAt, nav });
onAtk = (sel, target) => combat.attack(sel, target);
if (!has("noquai")) {
  await loadMonsters(["treeman", "warrok", "alien", "maw", "skeleton"]).catch((e) => console.warn("Quái Tử Vân Cốc: không tải được", e));
  lairs = createLairs({ units: army, combat, heightAt: groundAt, nav, focus: () => stage.controls.target, seed: 17, camera: stage.camera,
    spawn: (kind, x, z, { scale = 1 } = {}) => {
      const root = monsterUnit({ name: kind, camera: stage.camera, scale });
      if (!root) return null;
      root.position.set(x, groundAt(x, z), z); root.rotation.y = RR() * Math.PI * 2; stage.scene.add(root);
      const S = MON_STATS[kind], u = army.add(root, { kind: "person", name: MONSTERS[kind].vi, icon: MONSTERS[kind].icon, hp: S.hp, owner: "enemy", radius: 0.5 * scale * (kind === "treeman" ? 1.6 : 1), speed: S.speed });
      u.atkSpec = { ...S.atk }; u.h = MONSTERS[kind].h * scale; u.ukey = null;
      return u;
    } });
  const done = new Set(SAVED?.cleared ?? []);
  FOOT.filter((_, i) => i % 3 === 1).slice(0, 4).forEach(([x, z], i) => {
    const a = Math.atan2(z, x), cx = x - Math.cos(a) * 22, cz = z - Math.sin(a) * 22, d = 0.15 + i * 0.2;
    const c = lairs.add({ x: cx, z: cz, r: 9, depth: d, name: i === 3 ? "Rừng Người cây cổ" : "Người cây canh linh thạch", realm: 12 + i, respawn: 900,   // Kết Đan -> Nguyên Anh sơ, 15 phút mọc lại
      members: [["warrok", 1 + i], ...(i >= 2 ? [["warrok", 1, { role: "elite" }]] : [])], boss: ["treeman", { role: "boss", dL: i === 3 ? 1 : 0, name: i === 3 ? "Thụ Linh cổ thụ" : "Người cây", scale: 0.75 + i * 0.12, skills: [{ type: "slam", cd: 10, r: 5 + i, dmg: 16 + i * 6, stun: 1 }, ...(i === 3 ? [{ type: "heal", cd: 18, pct: 0.3 }] : [])] }] });
    c.id = i; if (done.has(i)) c.cleared = true;
  });
  // 2026-11-21 người dùng: "map Tử Vân Cốc và trên đỉnh núi cao hiện không có quái" -> thêm (số hiệu từ 4, trại cũ giữ nguyên):
  //   THUNG LŨNG: 10 trại rải vành 150..390 m quanh hồ (tránh nước, dốc, đường mòn, cổng) - Warrok / Dị thể, Kết Đan sơ -> trung
  //   ĐỈNH NÚI: sống núi vòng quanh (bay thú cưỡi lên) - mở lối 36 x 36 m quanh trại, Maw + Xác khô, Nguyên Anh; dẹp xong 15 phút mọc lại
  const used = FOOT.map(([x, z]) => [x, z]), far = (x, z, g) => used.every(([a, b]) => Math.hypot(a - x, b - z) > g);
  let vn = 0;
  for (let k = 0; k < 4000 && vn < 10; k++) {
    const t = RR() * Math.PI * 2, r = 150 + RR() * 240, x = Math.cos(t) * r, z = Math.sin(t) * r;
    if (waterAt(x, z) || lakeD(x, z) < 25 || nav.isBlocked(x, z) || land.slopeAt(x, z) > 0.3 || pathD(x, z) < 18 || Math.hypot(x - GATE.x, z - GATE.z) < 90 || !far(x, z, 75)) continue;
    used.push([x, z]);
    const d = (r - 150) / 240, id = 4 + vn, el = d > 0.5;
    const c = lairs.add({ x, z, r: 8, depth: d, name: el ? "Ổ Dị thể mây tím" : "Ổ Warrok thung lũng", realm: 8 + Math.round(d * 4), respawn: 900,
      members: el ? [["alien", 2], ["warrok", 1], ["alien", 1, { role: "elite" }]] : [["warrok", 2 + (vn % 2)], ...(vn % 3 === 2 ? [["warrok", 1, { role: "elite" }]] : [])],
      boss: el && vn % 2 ? ["alien", { role: "boss", dL: 1, name: "Dị thể đầu đàn", scale: 1.15, skills: [{ type: "spit", cd: 6, range: 16, dmg: 18 }] }] : null });
    c.id = id; if (done.has(id)) c.cleared = true; vn++;
  }
  const peaks = MASSIF.ridge.slice().sort((p, q) => q[2] - p[2]).slice(0, 6);
  peaks.forEach(([px, pz, ph], i) => {
    const a = Math.atan2(pz, px), x = px - Math.cos(a) * 40, z = pz - Math.sin(a) * 40, id = 20 + i;   // lệch vào trong lòng chảo 40 m: sườn trên
    nav.unblock(x, z, 36, 36, 0);
    const c = lairs.add({ x, z, r: 8, depth: 0.7 + i * 0.05, name: i ? "Sống núi Maw" : "Đỉnh Tử Vân", realm: i ? 14 + (i % 3) : 18, respawn: 900,
      members: [["skeleton", 3], ["warrok", 1, { role: "elite" }]],
      boss: ["maw", { role: "boss", dL: i ? 1 : 2, name: i ? "Maw canh đỉnh" : "Maw chúa Tử Vân", scale: i ? 1.1 : 1.35, skills: [{ type: "slam", cd: 10, r: 7, dmg: 30 + (i ? 0 : 14), stun: 1.2 }, { type: "roar", cd: 16, r: 24, buff: 1.5, dur: 8 }] }] });
    c.id = id; if (done.has(id)) c.cleared = true;
  });
  console.log(`PROBE tuvan quái thung lũng ${vn} đỉnh ${peaks.length} (cao ${peaks.map((p) => Math.round(land.heightAt(p[0] - Math.cos(Math.atan2(p[1], p[0])) * 40, p[1] - Math.sin(Math.atan2(p[1], p[0])) * 40))).join(",")})`);
}

// ---------- Tướng nhập vai Arissa (V) ----------
// Tử Vân Tinh Thạch (cơ duyên Nguyên Anh Đan): Thụ Linh cổ thụ chắc chắn rơi, Người cây khác 30 %
const HERO = !PICK ? null : await createParty({ stage, units: army, combat, land: { heightAt: land.heightAt, standAt: groundAt, waterAt }, nav, spawn: [GATE.x + 8, GATE.z - 26], bounds: [HX0 + 60, HX1 - 60, HZ0 + 60, HZ1 - 60], notify: toast, heroes: [PICK.hero], mount: PICK.mount })
  .catch((e) => { console.warn("Tướng: lỗi", e); return null; });

const RPG = !HERO ? null : createRpg({ party: HERO, combat, units: army, stage, notify: toast, map: "tuvan", lairs: [lairs], heightAt: groundAt });
if (RPG) combat.hooks.kill.push((u) => { if (u.mkind === "treeman" && u.boss) { if (u.name === "Thụ Linh cổ thụ" || Math.random() < 0.3) RPG.addItem("tuvantinh", 1, "hạ " + u.name); } });
fogCull(stage, { min: 220 });                                     // sau bức sương: không vẽ
// ---------- SƯƠNG MÙ CHIẾN TRANH (như Vương quốc): chưa tới tối đen, đã qua thì mờ, quanh quân mình sáng; quái chỗ không thấy bị ẩn · |nofog để tắt ----------
const FOW_ON = !location.hash.includes("nofog");
const fow = createFogOfWar({ size: 1340, res: 206 });            // ô sương ~6,5 m (lưới vuông giữa gốc toạ độ, phủ cả khung map)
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
attachMapUi({ party: HERO, rpg: RPG, lairs, stage, units: army, fow, heightAt: land.heightAt, size: 1340, nav, title: "🗺 Bản đồ Tử Vân Cốc",
  main: { icon: "🌳", text: "Dẹp trại quái quanh Tử Vân Cốc", done: "Tử Vân Cốc đã yên bình!" }, gate: { x: GATE.x, z: GATE.z, name: "Cổng về Vương quốc" },
  marks: [{ x: ISLE.x, z: ISLE.z, r: 7, color: "#b07ae0", icon: "🌳", name: "Đảo thần thụ", sub: "giữa hồ, qua doi đất" }, { x: FALL.to[0], z: FALL.to[1] - 6, r: 6, color: "#5ab0e0", icon: "💧", name: "Chân thác", sub: "mép bắc hồ" },
    { x: LAKE.x, z: LAKE.z + LAKE.r - 6, r: 6, color: "#4a90c0", icon: "🌊", name: "Bờ nam hồ Tử Vân", sub: "ngắm hồ, ảo ảnh sương" }],
  palette: { low: [86, 120, 92], mid: [110, 96, 120], high: [150, 140, 160] } });
// SỰ KIỆN NGẪU NHIÊN (mapevents.js): đêm trăng tím, ảo ảnh sương hồ (gần hồ), cá chép vượt thác (gần chân thác), Thụ Linh lang thang · #ev=moon / mirage / koi / wanderer để thử
const MEV = HERO && lairs ? createMapEvents({ stage, heightAt: groundAt, combat, units: army, lairs, party: HERO, rpg: RPG, notify: toast, nav },
  [EV.moon({ spots: () => CRY.map((c) => [c.x ?? c.position?.x, c.z ?? c.position?.z]).filter(([x]) => x != null) }), EV.mirage({ near: (p) => lakeD(p.x, p.z) < 70 }),
   EV.koi({ base: { x: FALL.to[0], z: FALL.to[1] }, top: { x: FALL.from[0], y: fallTop, z: FALL.from[1] }, level: LAKE.level }), EV.wanderer({ ok: (x, z) => lakeD(x, z) > 8 && !waterAt(x, z) })]) : null;   // đợt 2: cá chép vượt thác, Thụ Linh lang thang
if (MEV) stage.onFrame((dt) => MEV.update(dt));
let detT = 0, wasCleared = 0;
stage.onFrame((dt, t) => {
  army.update(dt, t);
  combat.update(dt, t);
  lairs?.update(dt);
  portal.update(dt);
  save.auto(dt);
  lod.update(dt);
  queue.update();
  perf.update();
  PT.update(dt); forest.update(dt); crystals.update(dt); petals.update(dt); flies.update(dt);
  fall.update(dt, stage.camera.position);
  clouds?.update(dt, stage.camera);
  lakeMist.update(t); valleyMist.update(t);
  grass.update(t, stage.camera); greens.update(t, stage.camera);
  fishes?.update(dt, stage.camera.position); bugs?.update(dt, stage.camera.position);
  if ((detT -= dt) < 0) {
    detT = 0.5; land.updateDetail?.(stage.controls.target.x, stage.controls.target.z);
    const n = lairs ? lairs.camps.filter((c) => c.cleared).length : 0;
    if (n > wasCleared) { if (wasCleared || !SAVED) toast("🌳 Đã dẹp 1 trại Người cây · linh thạch quanh đó sáng rực hơn"); wasCleared = n; save.now(true); }
  }
  if (markerT > 0) { markerT -= dt; marker.userData.update?.(t); if (markerT <= 0) marker.visible = false; }
});
setTreeWind({ strength: 0.6 });
requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("loading")?.remove()));
window.__tv = { stage, land, army, nav, portal, party, forest, crystals, TREES, CRY, lairs, combat, HERO, waterAt, THREE };
console.log(`PROBE tuvan ready trees ${TREES.length} crystals ${CRY.length} camps ${lairs?.camps.length ?? 0} units ${army.list.length} island h ${land.heightAt(ISLE.x, ISLE.z).toFixed(2)} spit h ${land.heightAt(22, 40).toFixed(2)} lake h ${land.heightAt(-40, -60).toFixed(2)} water ${!!waterAt(-40, -60)}/${!!waterAt(ISLE.x, ISLE.z)} gate h ${gy.toFixed(1)} fall top ${fallTop.toFixed(1)} peak ${Math.max(...MASSIF.peaks.map((p) => land.heightAt(p[0], p[1]))).toFixed(0)}`);

setTimeout(() => console.log(`PROBE rừng ${JSON.stringify(forest.counts())} đá ${JSON.stringify(crystals.counts())} cây ${TREES.slice(1, 6).map((t) => [t.x, t.y, t.z, t.s].map((v) => v.toFixed(0)).join("/")).join(" ")} cam ${stage.camera.position.toArray().map((v) => v.toFixed(0))}`), 12000);
if (has("shot")) {
  const m = location.hash.match(/cam=([-\d.,]+)/), n0 = +(location.hash.match(/wait=(\d+)/)?.[1] ?? 240);
  let n = 0;
  stage.onFrame(() => {
    if (++n === 5 && m) { const [x, y, z, tx, ty, tz] = m[1].split(",").map(Number); stage.renderer.setSize(1280, 720); stage.camera.aspect = 16 / 9; stage.camera.updateProjectionMatrix(); controls.rpg = true; stage.camera.position.set(x, y, z); stage.controls.target.set(tx, ty, tz); stage.camera.lookAt(tx, ty, tz); }
    if (n !== n0) return;
    const hide = location.hash.match(/hide=(\d+)/); if (hide) stage.scene.children[+hide[1]].visible = false;
    console.log("PROBE vật " + stage.scene.children.map((o, i) => { let n = 0, inst = 0; o.traverse((q) => { if (q.isMesh || q.isPoints || q.isSprite) n++; if (q.isInstancedMesh) inst += q.count; }); return `${i}:${o.type}:${o.name || ""}:${n}${inst ? "/" + inst : ""}`; }).join(" "));
    forest.update(1, true); stage.renderer.render(stage.scene, stage.camera);
    console.log(`PROBE lúc chụp rừng ${JSON.stringify(forest.counts())} cam ${stage.camera.position.toArray().map((v) => v.toFixed(0))}`);
    console.log("PROBE shot " + stage.renderer.domElement.toDataURL("image/jpeg", 0.8));
  });
}

createFullscreen({ top: 172 });   // nút ⛶ / F11: toàn màn hình
