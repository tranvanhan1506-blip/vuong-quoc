// Game mới (đường 2): cảnh vùng Vương quốc (lib3d/kingdomregion.js, làm đẹp ở mảnh mẫu) + ghép dần phần chơi từ realm.js.
// Bước 1: lưới đường đi chặn trụ đá / đá tảng / núi đá / suối / nhà (qua suối bằng cầu), quân chọn + ra lệnh đi (units.js, rts_input.js).
// Bước 2: thanh điều khiển dưới màn hình (rts_hud.js), bản đồ nhỏ (rts_minimap.js), sương mù chiến tranh (fogofwar.js).
// Bước 3a: kho tài nguyên (rts_bank.js) + khai thác (gather.js): chặt cây to, đục đá tảng bên kia suối, mỏ vàng + mỏ đá cạnh làng.
// Bước 3b: xây nhà (build.js): chòi, ruộng, kho, doanh trại, tháp, tường, cổng...; nâng cấp nhà chính; nông dân xây / sửa.
// Bước 3d: tường thành chắn 2 khe vòng trụ đá (gapwall.js) + cổng + tháp; người chơi tự nâng tường khi nhà chính đủ cấp.
// Bước 3d phần 2: lên thành (rampart.js): bậc thang sát mặt trong tường, quân leo lên đứng dọc tường (tường cấp 2 trở lên).
// Bước 3c: sinh quân (production.js): nhà chính -> nông dân, doanh trại -> lính, trường bắn -> cung thủ; hàng chờ, điểm tập trung.
// Các bước sau: giao diện (thanh dưới, bản đồ nhỏ, sương mù chiến tranh) -> kinh tế + xây nhà -> đánh nhau -> mở rộng map -> phần còn lại.
// Trang: /the-gioi-moi   #x|z|khoảng cách: nhìn chỗ khác lúc mở · |fog: bật sương mù chiến tranh (đang tắt khi làm map) · |shot: chụp ảnh (chạy thử ngầm) · |go: tự ra lệnh quân qua cầu (chạy thử)
import { keybinds } from "../lib3d/keybinds.js";                             // ĐẦU TIÊN: bộ đổi phím phải nghe keydown trước mọi bộ khác
import { THREE, mergeStatic } from "../lib3d/core.js";
import { createStage, mapControls } from "../lib3d/world.js";
import { colorGrade, vignette } from "./lib3d/mood.js";
import { createPerfMeter } from "../lib3d/perf.js";
import { blobShadows, bakeLight } from "./lib3d/bakelight.js";
import { autoResolution } from "../lib3d/autores.js";
import { gfxSettings, createSettings } from "../lib3d/settings.js";
import { createBuildQueue } from "../lib3d/buildqueue.js";
import { preloadTextures } from "../lib3d/texcache.js";
import { createKingdomRegion } from "./lib3d/kingdomregion.js";
import { createNavGrid } from "../lib3d/nav.js";
import { createUnits } from "./lib3d/units.js";
import { makeUnit, createProduction } from "./lib3d/production.js";
import { TRIBES } from "./lib3d/tribes.js";
import { makeMarker } from "../lib3d/drive.js";
import { createRtsInput } from "./rts_input.js";
import { createLod } from "../lib3d/lod.js";
import { createFogOfWar } from "./lib3d/fogofwar.js";
import { createMinimap } from "./rts_minimap.js";
import { createHeroMap } from "./lib3d/heromap.js";
import { createBigMap } from "./lib3d/bigmap.js";
import { createRtsHud } from "./rts_hud.js";
import { createBank } from "./rts_bank.js";
import { createGather } from "./lib3d/gather.js";
import { goldMine, stoneQuarry } from "./lib3d/resources.js";
import { createBuild, BUILDINGS, BUILD_MENU } from "./lib3d/build.js";
import { createBuildLabels } from "./lib3d/buildlabels.js";   // bản điện thoại: biển tên nhà
import { clearInstances } from "./lib3d/clearing.js";
import { planGapWall, sealRing, planRingWall } from "./lib3d/gapwall.js";
import { createRampart, STAIRS } from "./lib3d/rampart.js";
import { cityWall, stoneStairs, marketGate } from "../lib3d/kientruc.js";
import { loadPaladins } from "./lib3d/paladin_crowd.js";
import { loadPeasants, makePeasant } from "./lib3d/peasant_crowd.js";
import { createMarket } from "./lib3d/market.js";
import * as TP from "./lib3d/townplan.js";
import { loadErika } from "./lib3d/hero_erika.js";
import { loadArchers } from "./lib3d/archer_crowd.js";
import { loadRealTrees } from "../lib3d/realtree.js";
import { loadFauna } from "./lib3d/fauna.js";
import { createKingdomWild } from "./lib3d/kingdomwild.js";
import { createSave } from "./rts_save.js";
import { createCombat } from "./lib3d/combat.js";
import { createKingdomMonsters } from "./lib3d/kingdommonsters.js";
import { createAiKingdom } from "./lib3d/aikingdom.js";
import { createParty } from "./lib3d/hero_unit.js";
import { getPick, showPick, newRun } from "./lib3d/gamepick.js";
import { chooseRun, attachRunSave } from "./lib3d/runsaves.js";
import { createRpg } from "./lib3d/rpg.js";
import { fogCull } from "./lib3d/fogcull.js";
import { monsterStats, realmOf, REALMS } from "./lib3d/power.js";
import { loadBeast } from "../lib3d/beast_glb.js";
import { createSkyBoss } from "./lib3d/phoenix_hunt.js";
import { MOUNTS } from "./lib3d/mounts.js";
import { gate as mountainGate } from "../lib3d/scenery.js";
import { portalGlow, watchPortal, askTravel, sendParty, takeParty, whereNow, setWhere } from "./lib3d/portal.js";
import { createDarkSound } from "../dark_sound.js";
import { getSamples } from "../lib3d/samples.js";
import { createAmbience } from "../lib3d/ambience.js";
import { createKeyHelp } from "./lib3d/keyhelp.js";
import { createQuestLog } from "./lib3d/questlog.js";
import { createFullscreen } from "../lib3d/fullscreen.js";
import { createLoadScreen } from "../lib3d/loadscreen.js";
import { createFortGuard } from "./lib3d/fortguard.js";
import { createShop } from "./lib3d/shop.js";
import { mobileRpg } from "./lib3d/mobilemode.js";
const MOBILE = mobileRpg();                                       // BẢN ĐIỆN THOẠI (/dien-thoai): chỉ nhập vai - không quân máy, không nhiệm vụ xây nhà (mobilemode.js)

// ---------- MÀN CHỜ (loadscreen.js): ảnh nền nhật thực theo tướng (static/vq/img/bg_*.jpg, dựng bằng _anh_nen.html) + thanh % theo từng chặng ----------
const LS = createLoadScreen({ bg: `static/vq/img/bg_${getPick()?.hero ?? "canh"}.jpg`, title: "Vương quốc", tips: [
  "Bấm nhanh <b>Shift</b> để né, <b>Space</b> để nhảy, <b>Space</b> lần 2 trên không để lộn nhào.", "<b>F10</b> mở Cài đặt: chỉnh đồ hoạ cho máy yếu.", "Chiêu tốn <b>linh lực</b> 💧 - xây <b>🏮 Dược Phường</b> để mua bình máu, bình linh lực; phím <b>5</b> / <b>6</b> để uống.", "<b>V</b> chuyển giữa góc nhìn RTS và nhập vai tướng.",
  "<b>J</b> mở bảng nhiệm vụ, <b>M</b> mở bản đồ lớn.", "<b>C</b> mở bảng nhân vật: cảnh giới, tu vi, túi đồ.", "Dẹp trại quái gần làng để nhận vàng thưởng.",
  "Thành máy ở đồng bằng đông bắc sẽ kéo quân đánh làng sau khoảng 12 phút.", "Bấm <b>?</b> để xem toàn bộ phím.", "Ván tự lưu mỗi 2 phút, nút 📜 để lưu ngay."] });
// ---------- VÁN CÓ TÊN (runsaves.js): mở game -> chọn ván đã lưu / ván mới (mỗi phiên trình duyệt hỏi 1 lần) ----------
await chooseRun();
// lần trước đang ở Hẻm Nanh Heo (quân còn bên đó) -> mở lại game thì về luôn map heo, không dựng Vương quốc
if (whereNow() === "tuvan") { await LS.step(5, "🌸 Đang về Tử Vân Cốc…"); location.replace("tu-van-coc.html"); await new Promise(() => {}); }
if (whereNow() === "pigland") { await LS.step(5, "🌀 Đang về Hẻm Nanh Heo…"); location.replace("hem-nanh-heo.html"); await new Promise(() => {}); }
// ---------- VÁN CHƠI: lần đầu / sau 🆕 ván mới -> chọn 1 tướng + 1 thú cưỡi (khoá cả ván, gamepick.js) ----------
const PICK = location.hash.includes("notuong") ? null : getPick() ?? await showPick();
LS.setBg(`static/vq/img/bg_${PICK?.hero ?? "canh"}.jpg`);
await LS.step(6, "Đang nạp ảnh dán…");
await preloadTextures();                           // ảnh dán vẽ sẵn thành file (static/tex/)
const t0 = performance.now();
const [fx = "0", fz = "30", dist = "60"] = location.hash.slice(1).split("|");
let controls = null;
const queue = createBuildQueue({ budget: 10, focus: () => controls?.target ?? { x: +fx, z: +fz } });   // dựng dần, gần máy quay trước

// ---------- Sân khấu (như mảnh mẫu) ----------
const holder = document.getElementById("stage");
const VIEW_DIR = new THREE.Vector3(0, 1.15, 1).normalize(), focus = new THREE.Vector3(+fx, 0, +fz);
const GFX = gfxSettings();                                                       // bảng ⚙ Cài đặt (settings.js): đọc trước khi tạo sân khấu (khử răng cưa)
const stage = createStage(holder, { antialias: GFX.aa,
  camera: focus.clone().addScaledVector(VIEW_DIR, +dist).toArray(), target: focus.toArray(),
  sky: 0xb4dcf2, fogFar: 2200, shadowSize: 90, sunPos: [80, 130, 50], followShadow: true, near: 1,
});
colorGrade(stage.renderer, { shadow: 0x2f4a5a, light: 0xe8eadf, tint: 0.3, saturation: 0.86, contrast: 1.05 });
const vig = vignette(holder, { strength: 1 });
const ares = autoResolution(stage.renderer, { target: GFX.target, min: GFX.min });         // máy yếu màn to: tự hạ độ nét giữ ~45 FPS
stage.onFrame((dt) => ares.update(dt));
stage.scene.environment = null;
// lính kiếm khiên Paladin (mô hình Mixamo vẽ hàng loạt, paladin_crowd.js): tải trước khi sinh quân; lỗi tải thì dùng người dựng code như cũ
await LS.step(18, "Đang tải lính Paladin…");
const PAL = await loadPaladins({ scene: stage.scene }).catch((e) => { console.warn("Paladin: không tải được", e); return null; });
// nông dân nam / nữ Mixamo (peasant_crowd.js) - lỗi tải thì dùng người dựng code
await loadErika({ camera: stage.camera }).catch((e) => console.warn("Erika (Thần xạ): không tải được", e));   // tướng cung thủ Mixamo (hero_erika.js)
const ARC = await loadArchers({ scene: stage.scene }).catch((e) => { console.warn("Lính cung thủ Erika: không tải được", e); return null; });   // archer_crowd.js
const PEA = location.hash.includes("nonongdan") ? null : await loadPeasants({ scene: stage.scene }).catch((e) => { console.warn("Nông dân: không tải được", e); return null; });
await LS.step(28, "Đang tải chim, bướm…");
await loadFauna().catch((e) => console.warn("Bướm / chim: không tải được", e));   // bướm, đại bàng, hải âu (fauna.js)
await LS.step(34, "Đang tải cây cối…");
await loadRealTrees().catch((e) => console.warn("Cây thật: không tải được", e));   // cổ thụ ven đường / trong làng (realtree.js)
if (PAL) stage.onFrame((dt) => PAL.update(dt, stage.camera));
if (PEA) stage.onFrame((dt) => PEA.update(dt, stage.camera));
if (ARC) stage.onFrame((dt) => ARC.update(dt, stage.camera));
const perf = createPerfMeter(stage.renderer, { key: "F3", show: false, scene: stage.scene, camera: stage.camera, sun: stage.sun });
const settings = createSettings({ stage, ares, perf, top: 172, right: 112 });   // nút ⚙ / F10: đồ hoạ (độ nét, khử răng cưa, người xa, FPS)
settings.addTab(keybinds.tab());                                                  // thẻ ⌨️ Phím: đổi phím nhập vai

// ---------- Cảnh vùng Vương quốc ----------
await LS.step(42, "Đang dựng vùng đất Vương quốc…");
const region = createKingdomRegion(stage, { queue, vignette: vig, flags: location.hash });
const { land, village } = region;
controls = mapControls(stage, { bounds: region.viewBounds ?? region.bounds, minDist: 18, maxDist: 90, heightAt: region.viewHeightAt ?? land.heightAt, tilt: [41, 84], tiltDist: [21.6, 49.5] });

await LS.step(58, "Đang vẽ lưới đường đi…");
// ---------- Lưới tìm đường (ô 3 m): cảnh tự chặn nước, khe suối, vách, trụ đá, đá, núi đá, nhà; mở lại chỗ cầu ----------
const NAV_CELL = 3, [bx0, bx1, bz0, bz1] = region.bounds;
const nav = createNavGrid({ minX: bx0 - 60, maxX: bx1 + 60, minZ: bz0 - 60, maxZ: bz1 + 60, cell: NAV_CELL });
region.blockNav(nav, NAV_CELL);

// ---------- Quân: 8 nông dân + 6 lính quanh sân làng ----------
const army = createUnits({ scene: stage.scene, nav, heightAt: land.standAt });       // trên cầu thì đi trên mặt cầu
const lod = createLod(stage.camera, { near: 55, far: 140, best: false, renderer: stage.renderer, scene: stage.scene });   // xa hơn 224 m: thú / quái thành tấm ảnh vẽ hàng loạt (impostor.js)            // bản nhẹ: da thô, xa thì ẩn chi tiết nhỏ (như realm.js)
const tribe = TRIBES.kingdom, R = Math.random, P = village.plaza;
const spawn = (key, x, z, seed) => { const u = makeUnit(key, { scene: stage.scene, units: army, heightAt: land.heightAt, x, z, seed, rot: R() * Math.PI * 2, owner: "player", tribe }); lod.add(u.obj); return u; };
for (let i = 0; i < 14; i++) {
  if (MOBILE && i < 8) continue;                                   // bản điện thoại: không có nông dân (thành dựng sẵn, nông dân thành thương nhân ở chợ)
  const a = (i / 14) * Math.PI * 2 + R() * 0.2, d = 14 + R() * 5;
  spawn(i < 8 ? (i % 2 ? tribe.farmerF : tribe.farmer) : tribe.soldiers[i % 3], P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 100 + i);   // 4 nam + 4 nữ
}
// bóng: quân đọc ảnh bóng vẽ sẵn + bóng tròn mờ dưới chân
army.list.forEach((u) => region.receive(u.obj));
// ---------- Đánh nhau + QUÁI theo vùng (kingdommonsters.js: rừng sồi, vùng chết, làng cháy, bãi biển sương mù, biên giới) ----------
// trại gần máy quay mới thức; quái tự đánh quân mình tới gần, quân mình tự đánh lại; dẹp xong trại thì được thưởng (lưu vào ván). #noquai: không có quái
const combat = createCombat({ units: army, scene: stage.scene, heightAt: land.standAt, nav });
await LS.step(66, "Đang thả quái vào các trại…");
const KM = location.hash.includes("noquai") ? null : await createKingdomMonsters({ stage, region, units: army, nav, combat, focus: () => controls.target,
  onCleared: (c) => { const g = Math.round(40 + c.depth * 160) * (c.boss ? 2 : 1); bank.add("gold", g); bank.notify(`⚔️ Đã dẹp ${c.name} · +${g} 💰`); save?.now?.(true); } })
  .catch((e) => { console.warn("Quái Vương quốc: lỗi", e); return null; });
// ---------- Thú hoang (kingdomwild.js): nai sừng tấm + gấu ở trảng rừng sồi, voi trên thảo nguyên nam (mô hình GLB), lợn rừng / thỏ / sói dựng code
// #nothu: không có thú
await LS.step(74, "Đang thả thú hoang…");
const WILD = location.hash.includes("nothu") ? null : await createKingdomWild({ stage, region, units: army, nav, combat, avoid: [[520, 900, 380, 820]], onSpawn: (u) => { if (!u.beast) lod.add(u.obj); } })
  .catch((e) => { console.warn("Thú hoang Vương quốc: lỗi", e); return null; });
if (WILD) stage.onFrame((dt) => WILD.update(dt));
if (WILD) console.log(`PROBE thú đàn ${WILD.herds.length} (quanh thành ${WILD.herds.filter((h) => h.spec?.near).length}) con ${WILD.count()}`);
// ---------- Âm thanh u ám (dark_sound.js): gió hú / tiếng rên / quạ gần vùng chết, làng cháy, bãi sương mù; quái gầm, chết; tim đập khi đánh nhau gần ----------
const DS_KEY = "kq-dark-muted";
// 2026-11-25: tiếng quái / chiêu / tiếng nền / nhạc dùng FILE THU SẴN (static/vq/sfx, CC0 - NGUON.md), thiếu file thì tiếng tự tạo như cũ
const SM = getSamples("static/vq/sfx/");
const ds = createDarkSound({ muted: () => localStorage.getItem(DS_KEY) === "1", vol: 0.9, samples: SM });
const amb = createAmbience(SM, { town: { x: 0, z: 0, r: 122 }, market: MOBILE ? { x0: 18, x1: 57, z: 0 } : null });
{ const b = document.createElement("button"); b.type = "button"; b.title = "Bật / tắt âm thanh (tiếng quái, chiêu, tiếng nền, nhạc)";
  b.className = "m-mapbtn"; b.style.cssText = "position:fixed;right:14px;top:58px;z-index:60;border:0;border-radius:12px;padding:6px 10px;font-size:20px;background:rgba(20,24,32,.75);color:#fff;cursor:pointer";
  const draw = () => { b.textContent = localStorage.getItem(DS_KEY) === "1" ? "🔇" : "🔊"; };
  b.onclick = () => { ds.start(); localStorage.setItem(DS_KEY, localStorage.getItem(DS_KEY) === "1" ? "0" : "1"); draw(); b.blur(); };
  draw(); document.body.append(b); }
{
  const ZW = { dead: 1, ruin: 0.95, beach: 0.8, border: 0.7, oak: 0.45 };
  const seen = new WeakMap();
  let growlT = 3;
  const at = (x, z, k = 1) => { const c = stage.camera, dx = x - c.position.x, dz = z - c.position.z, d = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements; return { vol: k / (1 + d / 35), pan: (dx * e[0] + dz * e[2]) / d * 0.8 }; };
  stage.onFrame((dt) => {
    if (!ds.ready) return;
    const c = controls.target, camps = KM ? KM.lairs.camps : [];
    let gloom = Math.min(0.9, Math.max(0, (-c.z - 420) / 260)) * (c.x > -700 ? 1 : 0.6), threat = 0;   // rừng sương mù phía nam
    const near = [];
    for (const k of camps) {
      const d = Math.hypot(k.x - c.x, k.z - c.z);
      if (!k.cleared) gloom = Math.max(gloom, (ZW[k.zone] ?? 0.5) * Math.min(1, Math.max(0, 1 - (d - 50) / 220)));
      if (!k.awake) continue;
      for (const u of k.units) {
        const p = u.root.position, du = Math.hypot(p.x - c.x, p.z - c.z), live = u && !u.dead && u.hp > 0;
        const was = seen.get(u);
        if (was && !live && du < 160) ds.play("die", { ...at(p.x, p.z), pitch: (u.scale || 1) > 1.3 ? 0.7 : 1 });
        if (was && was.fight === false && live && u.target && du < 160) ds.play("roar", { ...at(p.x, p.z, 1.2), pitch: k.boss && u === k.units[k.units.length - 1] ? 0.65 : 1 });
        seen.set(u, live ? { fight: !!u.target } : 0);
        if (!live || du > 120) continue;
        near.push(u);
        if (u.target) threat = Math.max(threat, 1 - du / 120);
      }
    }
    if (near.length && (growlT -= dt) <= 0) { growlT = 2 + Math.random() * 3.5; const u = near[Math.random() * near.length | 0], p = u.root.position; ds.play("growl", { ...at(p.x, p.z), pitch: 0.8 + Math.random() * 0.35 }); }
    if (threat > 0.2 && Math.random() < dt * 2.5) { const u = near.find((o) => o.target); if (u) ds.play("swipe", at(u.root.position.x, u.root.position.z, 0.7)); }
    ds.update(dt, { gloom, dream: 0, threat });
    const off = localStorage.getItem(DS_KEY) === "1"; SM.mute(off); amb.mute(off);
    const HP = window.__game?.HERO, hp = HP?.cam?.active ? HP.cur?.root.position : null;   // nhập vai: tiếng nền theo chỗ tướng đứng (đọc qua __game: heroParty khai báo sau, khung hình chạy từ lúc đang tải)
    amb.update(dt, { x: hp?.x ?? c.x, z: hp?.z ?? c.z, gloom, threat });
  });
}
await LS.step(78, "Đang dựng tường thành…");   // 2026-11-28: thêm mốc giữa 74 và 90 (điện thoại đứng ở 74% - để biết kẹt ở chặng nào)
const blobs = blobShadows({ sun: stage.sun });
stage.scene.add(blobs.mesh);
stage.onFrame(() => blobs.update(army.list.filter((u) => u.kind !== "building" && !u.inside), (u, v) => v.set(u.root.position.x, u.lane ? u.ground : land.standAt(u.root.position.x, u.root.position.z), u.root.position.z)));   // trên tường: bóng trên mặt tường

// sương mù chiến tranh (vẽ ở dưới): tạo trước để nhà mới đặt cũng bị che
const WORLD = 3200;                                               // ô vuông 3,2 km quanh tâm (vùng chơi ±1200 m + bãi cát phía đông tới 1500 m)
const fow = createFogOfWar({ size: WORLD, res: 490 });            // ô sương 6,5 m
if (!location.hash.includes("nofog")) combat.fow = fow;              // quân lạ / quái ở chỗ không nhìn thấy: ẩn

// ---------- Kinh tế: kho + khai thác. Nông dân nộp đồ về nhà chính / kho ----------
let build = null, prod = null;
const bank = createBank({ root: document.getElementById("res"), start: { food: 200, wood: 150, stone: 50, gold: 50 },
  pop: () => prod?.pop() ?? army.list.filter((u) => u.owner === "player" && !u.dead && u.kind !== "building").length, popMax: () => build?.popMax() ?? 30 });   // chòi: +5 chỗ
let refreshHud = () => {};
// Dược Phường 🏮: túi thuốc chung của đội tướng (lib3d/shop.js) - mua khi chọn nhà Dược Phường, uống phím 5 / 6 (nhập vai) hoặc nút khi chọn tướng
const shop = createShop({ bank, combat, notify: (t) => bank.notify(t), heroes: () => heroParty?.heroes ?? [], cur: () => heroParty?.cur });
let AIK = null;                                                   // đội quân máy Thiết Vương quốc (aikingdom.js) - nông dân máy nộp vào kho riêng
const gather = createGather({ units: army, scene: stage.scene, nav, heightAt: land.heightAt, bank: (o) => (AIK && o === AIK.owner ? AIK.bankOf : bank), onChange: () => refreshHud() });
// ván đã lưu (luôn chơi tiếp - nút 🆕 Ván mới để chơi lại từ đầu): đọc sớm để cây / đá / mỏ dựng dần nhận lại lượng còn lại ngay khi dựng xong
const SAVE_KEY = "kingdom-save";
let SAVED = null;
try { SAVED = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* hỏng thì bỏ */ }
if (SAVED?.v !== 1) SAVED = null;
const nodeLeft = new Map(SAVED?.nodes ?? []), allNodes = [];
const nodeKey = (n) => `${n.kind}:${Math.round(n.x)}:${Math.round(n.z)}`;    // chỗ khai thác nhận theo vị trí (dựng dần nên thứ tự không cố định)
const track = (n) => {
  allNodes.push(n);
  const k = nodeKey(n);
  if (!nodeLeft.has(k)) return n;
  n.amount = Math.min(n.max, nodeLeft.get(k));
  if (n.amount <= 0.001) { n.amount = 0; gather.removeNode(n); n.obj.userData.setAmount?.(0); n.obj.visible = false; }   // đã chặt / đào hết
  else n.obj.userData.setAmount?.(n.amount / n.max);
  return n;
};
// cây to quanh làng / ven đường / chân vách: chặt được (dựng dần -> thêm khi dựng xong); hết gỗ thì cây đổ
// bản điện thoại: chợ, sân giếng, lối khu nghề phải thông - cây mọc trong các ô này thì bỏ (townplan, 2026-11-26)
const KEEP_CLEAR = MOBILE ? [[37.5, 0, 42, 22], [48, 33, 54, 38], [41, -30, 30, 32], [41, -29.5, 38, 9], [24, -29.5, 7, 11], [14, -29.5, 14, 8], [-30, -40, 4, 6]] : [];
const inClear = (x, z, pad = 0) => KEEP_CLEAR.some(([cx, cz, L, W]) => Math.abs(x - cx) < L / 2 + pad && Math.abs(z - cz) < W / 2 + pad);
region.whenBuilt((o, kind) => {
  if (kind === "tree" && inClear(o.position.x, o.position.z, 1.5)) { const r = (o.userData.trunkRadius ?? 0.5) * o.scale.x + 0.8; o.visible = false; o.removeFromParent(); nav.unblock(o.position.x, o.position.z, 2 * r, 2 * r, 0); return; }
  if (kind === "tree") track(gather.addNode("tree", o, { amount: 200, r: (o.userData.trunkRadius ?? 0.5) * o.scale.x + 0.8 }));
  if (kind === "herb") track(gather.addNode("herb", o, { amount: 40, r: 2 }));          // bãi linh thảo hoang ở trảng rừng sồi
  if (kind === "gold" || kind === "stone" || kind === "spirit") {                 // mỏ ở thung lũng bắc (vùng đất đã đặt sẵn, đã chặn đường đi)
    lod.add(o); region.receive(o);
    track(gather.addNode(kind, o, { amount: kind === "spirit" ? 300 : 2500 }));
  }
  if (kind === "rock") {                                          // đá tảng to bên kia suối: đục dần thì nhỏ dần, hết thì mất
    const k = o.userData.rock, s0 = o.scale.x;
    o.userData.radius = k.r;
    o.userData.setAmount = (f) => { o.scale.setScalar(s0 * (0.35 + 0.65 * f)); if (f <= 0) o.visible = false; };
    track(gather.addNode("stone", o, { amount: Math.round(Math.min(2500, k.V * 10)), r: k.r + 0.6 }));
  }
});
// mỏ vàng + mỏ đá ngay ngoài làng (đầu ván chưa phải đi xa)
const addRes = (kind, obj, x, z, amount) => {
  obj.position.set(x, land.heightAt(x, z), z);
  obj.rotation.y = R() * Math.PI * 2;
  stage.scene.add(obj); lod.add(obj); region.receive(obj);
  nav.blockCircle(x, z, (obj.userData.radius ?? 1) * 0.8);
  return track(gather.addNode(kind, obj, { amount }));
};
addRes("gold", goldMine({ seed: 3 }), -98, -48, 1500);
addRes("stone", stoneQuarry({ seed: 4 }), 100, -55, 1500);

// ---------- Xây nhà (build.js): nhà cổ trang của tộc Vương quốc (kientruc.js). Chỗ đặt tự dọn bụi / cỏ cao,
// nhà xây xong: tô sẵn sáng tối (bakeLight) + đổ bóng xuống đất (ảnh bóng vẽ sẵn) ----------
const SKIP = ["garage"];                                         // xe: bước sau · tu tiên (ruộng linh thảo, Luyện Đan Phòng, Luyện Khí Các) đã bật - rpg.js
// tường thành Vương quốc: cấp 2 trở lên dày 3-4 m, có lối đi trên mặt (đứng gác được); bậc thang lên thành tự hút vào mặt trong tường
const WALL_H = [0, 2.6, 4, 5], WALL_T = [0, 0.9, 3, 4];
WALL_T.forEach((t, i) => { BUILDINGS.wall.thick[i] = t; });
BUILDINGS.stairs = { vi: "Bậc thang lên thành", icon: "🪜", size: [STAIRS.L, STAIRS.w], cost: { stone: 30 }, time: 8, hp: 300, req: 2, walk: true,
  tip: "Tự đặt sát mặt trong tường thành · quân leo lên đứng gác (tường cấp 2 trở lên)", snap: (x, z) => rampart.snapStairs(x, z) };
if (!BUILD_MENU.includes("stairs")) BUILD_MENU.push("stairs");
let bulk = false;                                                 // đang đặt hàng loạt (tường lúc vào ván): vẽ lại ảnh bóng 1 lần ở cuối
const shade = (u) => {                                            // hình nhà mới: sáng tối + bóng đổ
  if (region.live || !region.gs) return;
  bakeLight([u.root], { sun: stage.sun, cell: 0.5, aoRange: 4 });
  u.root.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  region.gs.add([u.root]); if (!bulk) region.gs.redraw();
};
build = createBuild({
  scene: stage.scene, units: army, nav, heightAt: land.heightAt, isWater: land.isWater, bank, gather, fow, lod,
  bounds: region.bounds[1] - 30, onChange: () => refreshHud(), tribe: { ...tribe, buildMenu: [...tribe.buildMenu.filter((k) => !SKIP.includes(k)), "stairs"],
    models: { ...tribe.models, wall: (lv, s, len) => cityWall({ len, H: WALL_H[lv], T: WALL_T[lv] }), stairs: () => stoneStairs({ H: rampart.stairsH() }) } },
  onModel: (u, how) => {
    if (u.root === village.hall) return;                          // nhà chính của làng: cảnh tự lo bóng
    if (how === "add") {                                          // chỗ đặt: dọn bụi, dương xỉ, cỏ cao
      const [w, d] = u.bkey === "wall" ? [u.len, 2] : [u.w, u.d];
      clearInstances([region.greens.group, region.steppeGrass?.group], u.root.position.x, u.root.position.z, w, d, u.root.rotation.y, 1);
      if (u.bkey === "stairs") rampart.addStairs(u);
    }
    if (how === "swap") { shade(u); if (u.bkey === "wall") stairsDirty = true; }   // lên cấp: hình mới; tường cao lên -> bậc thang cao theo
  },
  onComplete: (u) => { if (u.root !== village.hall) shade(u); },
});
build.add("hall", village.hall, { level: 1, keep: true });        // nhà chính có sẵn (dựng dần): nơi nộp đồ, lên cấp mở thêm nhà
region.whenBuilt((o) => { if (o === village.hall && build.hall) build.hall.h = undefined; });   // thân nhà chính dựng xong: tính lại chỗ thanh máu
// ---------- Lên thành (rampart.js): tường cấp 2 trở lên dày, có lối đi trên mặt; bậc thang sát mặt trong tường (có sẵn 1 bậc mỗi nửa
// tường cạnh tháp, xây thêm được). Chuột phải lên tường: quân tới bậc gần nhất, leo lên, đứng dàn hàng dọc tường ----------
const rampart = createRampart({ units: army, heightAt: land.heightAt, wallH: (lv) => WALL_H[lv], wallT: (lv) => WALL_T[lv] });
let stairsDirty = false;                                          // tường lên cấp: dựng lại bậc thang cho cao bằng tường
const remakeStairs = (u, H) => { const n = stoneStairs({ H }); u.root.clear(); n.children.slice().forEach((c) => u.root.add(c)); fow.apply(u.root); shade(u); };

// ---------- Tường thành chắn 2 khe của vòng trụ đá (đầu bắc, đầu nam; 2 bên đã là trụ đá): đoạn tường + cổng chỗ đường qua + 2 tháp canh.
// Nhà chính lên cấp chỉ mở khoá: người chơi tự nâng tường (cả bức cùng cấp nâng một lượt) ----------
for (const k of ["wall", "gate"]) { BUILDINGS[k].levels[2].req = 2; BUILDINGS[k].levels[3].req = 3; }   // nhà chính cấp 2 -> tường cấp 2 ...
const put = (key, x, z, rot, len = 0, seed = 0) => {
  const obj = build.makeObj(key, 1, seed, len);
  obj.position.set(x, land.heightAt(x, z) - (key === "wall" ? 0.1 : 0.05), z);
  obj.rotation.y = rot;
  return build.add(key, obj, { done: true, len });
};
{
  const solids = region.ring.userData.solids;
  sealRing(nav, solids);                                          // khe hẹp giữa các trụ: chặn (chỉ vào làng qua 2 cổng)
  bulk = true;
  [Math.PI / 2, -Math.PI / 2].forEach((ga, i) => {
    const W = planGapWall({ solids, angle: ga, path: region.paths[i] });
    if (!W) return;
    put("gate", ...W.gate);
    W.towers.forEach(([x, z, r]) => put("tower", x, z, r));
    const segs = W.walls.map(([x, z, len, r, h], j) => [put("wall", x, z, r, len, j), h]);
    W.halves.forEach(([a, b], h) => {
      rampart.addSection({ a, b, segs: segs.filter((s) => s[1] === h).map((s) => s[0]), inward: [-W.gate[0], -W.gate[1]] });
      const end = h ? a : b, S = rampart.snapStairs(end[0], end[1]);     // bậc thang sẵn ở đầu sát tháp canh
      if (S.ok) put("stairs", S.x, S.z, S.rot);
    });
  });
  bulk = false;
  region.gs?.redraw();
}
// ---------- VÒNG TƯỜNG KÍN quanh làng (2026-11-21): bán kính 122 m (bọc làng, rừng gỗ, 2 mỏ), cổng ở chỗ các đường cắt qua, tháp 2 bên cổng + rải đều.
// 2 bức tường khe bắc / nam ở vòng trụ đá giữ làm lớp ngoài. #novongtuong: không có ----------
if (!location.hash.includes("novongtuong")) {
  bulk = true;
  const RW = planRingWall({ r: 122, paths: region.paths ?? [] });
  RW.gates.forEach(([x, z, rot]) => { put("gate", x, z, rot).inner = true; });
  const WU = RW.walls.map(([x, z, len, rot], j) => (land.isWater(x, z) ? null : put("wall", x, z, rot, len, 500 + j)));
  RW.towers.forEach(([x, z, rot]) => { if (!land.isWater(x, z)) put("tower", x, z, rot); });
  // lối đi trên vòng tường (rampart.js khúc gấp khúc): mỗi cung giữa 2 cổng (đứt chỗ nước) 1 khúc; bậc thang ~40 m một cái, tránh tháp / cổng
  const avoid = [...RW.towers.map(([x, z]) => [x, z, 9]), ...RW.gates.map(([x, z]) => [x, z, 14])];
  const addRun = (pts, segs) => {
    if (segs.length < 2) return;
    const sec = rampart.addSection({ pts, segs, inward: (x, z) => [-x, -z] });
    for (let s = 20; s < sec.span - 6; s += 40) for (const ds of [0, 6, -6, 12, -12]) {
      const t = Math.min(sec.span - 6, Math.max(6, s + ds)), g = sec.L.find((q) => t <= q.s0 + q.len) ?? sec.L.at(-1);
      const S = rampart.snapStairs(g.x + g.ux * (t - g.s0) + g.nx * 3, g.z + g.uz * (t - g.s0) + g.nz * 3);
      if (S.ok && !avoid.some(([x, z, r]) => Math.hypot(S.x - x, S.z - z) < r) && !land.isWater(S.x, S.z)) { put("stairs", S.x, S.z, S.rot); break; }
    }
  };
  for (const run of RW.runs) {
    let pts = null, segs = [];
    run.walls.forEach((j, k) => {
      if (!WU[j]) { if (pts) addRun(pts, segs); pts = null; segs = []; return; }
      if (!pts) pts = [run.pts[k]];
      pts.push(run.pts[k + 1]); segs.push(WU[j]);
    });
    if (pts) addRun(pts, segs);
  }
  bulk = false;
}
if (MOBILE) await LS.step(82, "Đang dựng nhà cửa trong thành…");
// ---------- BẢN ĐIỆN THOẠI (2026-11-25): THÀNH DỰNG SẴN - không xây nhà / tạo quân nên vào ván là thành đã hoàn thiện:
// cung điện (nhà chính cấp tối đa), tường / cổng / tháp cấp 3, khu nhà phía đông nam (Dược Phường, lò rèn, Luyện Khí Các, Luyện Đan Phòng, kho, doanh trại...),
// nhà dân 2 dãy phía bắc chợ; chợ dọc đường đông (market.js) - nông dân đổi thành thương nhân đứng sạp ----------
if (MOBILE) {
  bulk = true;
  // 2026-11-26 sắp lại 3 khu (TP = townplan bên dưới): KHU DÂN bắc chợ quanh sân giếng (48, 32), KHU NGHỀ nam chợ 2 bên lối lát đá z −29,5,
  // KHU QUÂN tây nam (doanh trại, trường bắn, kho)
  const TOWN = [
    ["shop", 34, -21, Math.PI], ["smithy", 48, -21, Math.PI], ["alchemy", 34, -40, 0], ["forge", 48, -40, 0],
    // nhà dân cách nhau >= 3 m (build.js chặn lối rộng hơn móng ~1,5 m - sát nhau thì nhà sau không đặt được)
    ...[37, 59].map((x) => ["house", x, 22, 0]), ...[36, 48, 60].map((x) => ["house", x, 45, Math.PI]),
    ...[27, 37].map((z) => ["house", 26, z, Math.PI / 2]), ...[27, 37].map((z) => ["house", 70, z, -Math.PI / 2]),
    ["barracks", -42, -48, Math.PI / 2], ["range", -44, -66, Math.PI / 2], ["store", -40, -30, Math.PI / 2],
  ];
  let miss = [];
  TOWN.forEach(([k, x, z, rot], i) => {
    for (const [dx, dz] of [[0, 0], [0, -3], [0, 3], [3, 0], [-3, 0], [0, -6], [0, 6]]) {
      if (!build.fits(k, x + dx, z + dz, rot)) continue;
      put(k, x + dx, z + dz, rot, 0, 700 + i); return;
    }
    miss.push(k);
  });
  if (miss.length) console.warn("Thành dựng sẵn: không đặt được", miss.join(", "));
  bulk = false;
  region.gs?.redraw();
}
const FIXED = build.list.slice();                                  // nhà có sẵn lúc vào ván (nhà chính, tường, cổng, tháp, bậc thang): nạp ván chỉ đổi cấp / máu
// ---------- THÀNH TRÌ (fortguard.js, 2026-11-21): tường / cổng / tháp có sẵn lên cấp ĐÁ từ đầu ván, cổng tự đóng khi giặc tới, lính gác 2 cổng ----------
const FORT_LV = MOBILE ? 3 : 2;
const fortUp = () => { bulk = true; FIXED.forEach((u) => { if (!u.dead && ["wall", "gate", "tower"].includes(u.bkey) && u.level < FORT_LV) { build.setLevel(u, FORT_LV); u.hp = u.maxHp; } }); bulk = false; stairsDirty = true; region.gs?.redraw(); };
fortUp();
const FG = createFortGuard({ units: army, combat, nav, build, notify: (t, k) => bank.notify(t, k) });
function makeGarrison() {                                          // gác các cổng vòng tường trong (không có: cổng khe ngoài): 3 khiên kiếm sau cổng + 2 cung thủ lùi vào
  const inner = FIXED.some((g) => g.inner);
  FIXED.filter((g) => g.bkey === "gate" && !g.dead && (g.inner || !inner)).forEach((g, gi) => {
    const P = g.root.position, L = Math.hypot(P.x, P.z) || 1, nx = -P.x / L, nz = -P.z / L, tx = -nz, tz = nx;
    const rot = Math.atan2(nz, -nx);                                 // quay mặt ra ngoài cổng
    const put1 = (k, a, b, i) => { const x = P.x + nx * a + tx * b, z = P.z + nz * a + tz * b, u = spawn(k, x, z, 4000 + gi * 20 + i); u.root.rotation.y = rot; region.receive(u.obj); FG.addPost(u, x, z); };
    [-3, 0, 3].forEach((b, i) => put1("swordsman", 6, b, i));
    [-2.5, 2.5].forEach((b, i) => put1("archer", 12, b, 10 + i));
  });
}
if (!SAVED) makeGarrison();
// bản điện thoại: nhà có sẵn lên cấp tối đa (gọi cả sau khi nạp ván - ván cũ còn nhà chính cấp thấp)
function mobileMax() {
  if (!MOBILE) return;
  bulk = true;
  if (build.hall && build.hallLevel < BUILDINGS.hall.maxLevel) build.setLevel(build.hall, BUILDINGS.hall.maxLevel);
  FIXED.forEach((u) => { const mx = BUILDINGS[u.bkey]?.maxLevel; if (!u.dead && mx && u.level < mx && u.bkey !== "hall") { build.setLevel(u, mx); u.hp = u.maxHp; } });
  bulk = false; stairsDirty = true; region.gs?.redraw();
}
// lính cung trên thành: mỗi bậc thang 1 người leo lên đứng gác (không lưu vào ván - vào ván nào cũng dựng lại)
function makeWallGuards() {
  if (!MOBILE) return;
  rampart.stairs.forEach((st, i) => {
    const S = st.u.root.position, L = Math.hypot(S.x, S.z) || 1, x = S.x - (S.x / L) * 5, z = S.z - (S.z / L) * 5;
    if (nav.isBlocked(x, z)) return;
    const u = spawn("archer", x, z, 6000 + i); u.wallGuard = true; region.receive(u.obj);
    rampart.up([u], st.sec, S);
  });
}
if (MOBILE) await LS.step(86, "Đang mở chợ, gọi thương nhân…");
// chợ + thương nhân (market.js) dọc đường đông, từ sân làng ra cổng
const dressTown = (o) => { clearInstances([region.greens.group, region.steppeGrass?.group], o.position.x, o.position.z, 5, 4, o.rotation.y, 1); if (!region.live && region.gs) { bakeLight([o], { sun: stage.sun, cell: 0.5, aoRange: 4 }); region.gs.add([o]); } };
const MK = !MOBILE ? null : createMarket({ scene: stage.scene, heightAt: land.heightAt, nav, x0: 24, x1: 51, z: 0,
  makePerson: PEA ? (g, tint) => makePeasant({ gender: g, kit: "kingdom", tint }) : null,   // tint: màu áo theo nghề
  bank, shop, rpg: () => heroParty?.rpg, hero: () => heroParty?.cur, notify: (t) => bank.notify(t),
  onStall: dressTown });
if (MOBILE) {                                                          // sân giếng khu dân + lối lát đá, cổng, biển khu nghề (townplan.js)
  const H = land.heightAt, put1 = (o, x, z, rot = 0) => { o.position.set(x, H(x, z), z); o.rotation.y = rot; stage.scene.add(o); return o; };
  stage.scene.add(TP.pave({ heightAt: H, cx: 48, cz: 33, L: 30, W: 16 }), TP.pave({ heightAt: H, cx: 48, cz: 20, L: 9, W: 12, color: 0xc4bcae }));   // sân + lối từ chợ lên
  dressTown(put1(TP.well(), 48, 33)); nav.block(48, 33, 2.8, 2.8, 0);
  const post = (o, x, z, rot) => { put1(o, x, z, rot); for (const [dx] of o.userData.posts) nav.block(x + Math.cos(rot) * dx, z - Math.sin(rot) * dx, 0.4, 0.4, 0); };   // biển cắm bên lề (townplan signPost)
  post(TP.signPost({ title: "🏡 KHU DÂN", sub: "Giếng làng · nhà ở", w: 3.4 }), 40, 14.5, 0);
  stage.scene.add(TP.pave({ heightAt: H, cx: 41, cz: -29.5, L: 36, W: 8, color: 0xa8a29a }));
  const gt = put1(marketGate({ text: "工 坊", span: 7.5 }), 24, -29.5, Math.PI / 2); dressTown(gt);
  for (const sz of [-1, 1]) nav.block(24, -29.5 + sz * 3.75, 1.3, 1.3, 0);
  post(TP.signPost({ title: "⚒️ KHU LUYỆN CHẾ", sub: "Dược Phường · Lò rèn · Luyện Đan · Luyện Khí", w: 4.4 }), 24, -22.8, Math.PI / 2);
  post(TP.signPost({ title: "⚔️ KHU QUÂN", sub: "Doanh trại · Trường bắn · Kho", w: 3.4 }), -30, -40, Math.PI / 2);
}
if (MK) { region.gs?.redraw(); stage.onFrame((dt) => MK.update(dt)); }

// sinh quân: quân mới ra cửa nhà, có điểm tập trung thì đi tới đó (nông dân: điểm tập trung là cây / mỏ / ruộng thì đi làm luôn)
prod = createProduction({
  scene: stage.scene, units: army, build, bank, combat: { mods: {} }, heightAt: land.heightAt, fow, lod, gather, nav, tribe,   // combat: bước 4
  onSpawn: (u) => region.receive(u.obj), onChange: () => refreshHud(),
});

// ---------- ĐỘI QUÂN MÁY "Thiết Vương quốc" (aikingdom.js, docs/ke_hoach_doi_quan_may.md): thành ở đồng bằng đông bắc, tự xây nhà / ruộng / tháp,
// tự sinh quân, 4 tướng lĩnh tu tiên (Trúc Cơ .. Kết Đan) hô hào lính gần mình +15% sát thương; khoảng 12 phút sau tướng dẫn quân tới đánh nhà chính làng mình,
// đợt sau đông hơn. Phá nhà chính máy -> ván sau không dựng lại. #noai: không có ----------
if (!location.hash.includes("noai") && !MOBILE) {
  try {
    await LS.step(82, "Thiết Vương quốc đang dựng thành…");
    AIK = await createAiKingdom({ stage, land, units: army, nav, combat, gather, fow, lod, receive: (o) => region.receive(o), saved: SAVED?.aik ?? null,
      bounds: region.bounds[1] - 30, rival: () => build.hall, notify: (t, type) => bank.notify(t, type), box: [520, 900, 380, 820],
      onModel: (u, how) => { if (how === "add") clearInstances([region.greens.group, region.steppeGrass?.group], u.root.position.x, u.root.position.z, u.w, u.d, u.root.rotation.y, 1); if (how === "swap") shade(u); },
      playerStage: () => RPG?.state?.L ?? 0,                       // trần cảnh giới tướng địch theo tướng mình (RPG dựng sau: lỗi TDZ được bắt trong aikingdom.js)
      onComplete: (u) => shade(u) });
  } catch (e) { console.warn("Thiết Vương quốc: lỗi dựng", e); AIK = null; }
}

// ---------- Cổng dịch chuyển ở cửa ải bắc (portal.js): quân mình đứng yên trong cổng -> hỏi sang Hẻm Nanh Heo (map riêng: /hem-nanh-heo, pigland.js).
// Map nào cũng là 1 trang riêng -> nạp nhanh, không phải nới map Vương quốc. Quân từ hẻm về: hiện ở trước cửa ải ----------
const PIG = { name: "Hẻm Nanh Heo", url: "hem-nanh-heo.html" };
let portal = null;
if (region.pass) {
  const ps = region.pass.position, glow = portalGlow({ w: 17, h: 9.4 });
  glow.position.set(ps.x, ps.y + 1.2, ps.z); glow.rotation.y = region.pass.rotation.y;
  stage.scene.add(glow);
  stage.onFrame((dt, t) => glow.userData.update(t));
  portal = watchPortal({ x: ps.x, z: ps.z - 3, r: 11, units: army, onEnter: async (list) => {
    const ok = await askTravel({ title: `Sang ${PIG.name}?`, go: "Đi (Enter)", stay: "Ở lại (Esc)",
      text: `${list.length} quân đang đứng trong cổng sẽ đi qua.<br><small>Làng Vương quốc chưa được lưu (bước sau mới lưu): quay về thì làng như lúc mới vào.</small>` });
    if (!ok) return;
    leaving = new Set(list); save.now(true); save.off = true;     // lưu làng (trừ quân đi qua cổng) rồi mới đi; tắt tự lưu lúc rời trang
    sendParty(PIG.url, { from: "kingdom", to: "pigland", units: list, text: `Đang sang ${PIG.name}…` });
  } });
}
// ---------- Cổng tây (cuối đường tây): sang TỬ VÂN CỐC (/tu-van-coc, tuvan.js - map thơ mộng, thần thụ lá tím) ----------
const TUVAN = { name: "Tử Vân Cốc", url: "tu-van-coc.html" };
const WEST = (() => {
  const P = region.paths?.[3]; if (!P) return null;
  const x = P[P.length - 1][0] + 40, z = P[P.length - 1][1], y = land.heightAt(x, z);
  const g = mountainGate({ span: 18, height: 12, text: "紫 雲" }); mergeStatic(g);
  g.position.set(x, y, z); g.rotation.y = Math.PI / 2; stage.scene.add(g);
  const glow = portalGlow({ w: 17, h: 9.4, color: 0xe6b8ff, deep: 0x5a2a9a });
  glow.position.set(x, y + 1.2, z); glow.rotation.y = Math.PI / 2; stage.scene.add(glow);
  stage.onFrame((dt, t) => glow.userData.update(t));
  for (const sz of [-1, 1]) nav.blockCircle(x, z + sz * 9, 1.6);
  const zone = watchPortal({ x: x + 3, z, r: 11, units: army, onEnter: async (list) => {
    const ok = await askTravel({ title: `Sang ${TUVAN.name}?`, go: "Đi (Enter)", stay: "Ở lại (Esc)", text: `${list.length} quân đang đứng trong cổng sẽ đi qua.<br><small>Làng được lưu lại trước khi đi.</small>` });
    if (!ok) return;
    leaving = new Set(list); save.now(true); save.off = true;
    sendParty(TUVAN.url, { from: "kingdom", to: "tuvan", units: list, text: `Đang sang ${TUVAN.name}…` });
  } });
  stage.onFrame((dt) => zone.update(dt));
  return { x, z };
})();
let leaving = new Set();                                          // quân đang đi qua cổng: không lưu vào làng
const back = takeParty("kingdom");                                // quân từ Hẻm Nanh Heo về: thêm sau khi nạp làng (ở dưới)

// ---------- Chuột: chọn quân, chuột phải đi tới (dấu xanh chỗ đến) ----------
const marker = makeMarker(0x5cff7a);
marker.visible = false;
stage.scene.add(marker);
let markerT = 0;
const showMarker = (p) => { marker.position.set(p.x, land.standAt(p.x, p.z), p.z); marker.visible = true; markerT = 1.6; };
const posOf = (n) => new THREE.Vector3(n.x, 0, n.z);
const farmersOf = (sel) => sel.filter((u) => u.role === "farmer" && u.owner === "player" && !u.dead);
createRtsInput({
  stage, units: army, heightAt: land.heightAt,
  onAttack: (sel, target) => combat.attack(sel.filter((u) => u.owner === "player"), target),   // chuột phải vào quái / thú: đánh
  onOrder: (o) => { if (o.type === "move") showMarker(o.point); },
  targets: () => gather.nodes.map((n) => n.obj),
  // chuột phải vào cây / đá / mỏ / ruộng: nông dân đang chọn đi làm; vào nhà đang xây / hỏng: xây tiếp, sửa; quân khác đi theo tới đó
  onRightClick: (o) => rightClick(o),
  onPointer: (e, p) => build.pointer(e, p),                       // đang đặt nhà: chuột trái đặt, chuột phải thôi
  onHover: (p) => build.hover(p),
  // con trỏ: nông dân rê lên cây -> rìu, đá / mỏ -> cuốc, ruộng -> liềm, nhà đang xây / hỏng -> búa
  cursorOf: ({ sel, unit, obj }) => {
    if (build.placing) return null;
    const farmer = farmersOf(sel).length > 0, node = unit ? (unit.node && !unit.site ? unit.node : null) : obj ? gather.nodeOf(obj) : null;
    if (farmer && node) return { tree: "chop", stone: "mine", gold: "mine", field: "harvest" }[node.kind];
    if (farmer && unit && unit.kind === "building" && unit.owner === "player" && build.needsWork(unit)) return "build";
    return undefined;
  },
});
// đi tới 1 điểm (quân đang trên tường: xuống bậc thang trước)
function go(sel, p) {
  const high = sel.filter(rampart.isOn), low = sel.filter((u) => !high.includes(u));
  if (low.length) army.moveTo(low, p);
  rampart.down(high, (u) => army.moveTo([u], p));
}
// chuột phải: lên thành / điểm tập trung / nông dân đi làm, xây / sửa; quân đang trên tường làm việc dưới đất thì xuống trước
function rightClick({ sel, unit, obj, point }) {
  if (build.placing) return true;
  const movers = sel.filter((u) => u.kind !== "building" && u.owner === "player" && !u.dead);
  if (unit && unit.bkey === "wall" && unit.owner === "player" && movers.length && !(farmersOf(sel).length && build.needsWork(unit))) {
    const sec = rampart.sectionOf(unit);
    if (!sec) return false;
    if (!rampart.walkable(sec)) { bank.notify("🧱 Tường cấp 2 trở lên mới đứng lên được - chọn tường, bấm ⏫ Nâng cấp", "warn"); return true; }
    if (!sec.stairs.length) { bank.notify("🪜 Đoạn tường này chưa có bậc thang - nông dân xây 🪜 Bậc thang lên thành", "warn"); return true; }
    rampart.up(movers, sec, point ?? unit.root.position);
    showMarker(point ?? unit.root.position);
    return true;
  }
  const high = movers.filter(rampart.isOn);
  if (high.length) {
    const rest = sel.filter((u) => !high.includes(u)), again = (list) => { if (!rightClick({ sel: list, unit, obj, point }) && point) army.moveTo(list, point); };
    rampart.down(high, (u) => again([u]));
    if (rest.length) again(rest);
    if (point) showMarker(point);
    return true;
  }
  const node = unit ? (unit.node && !unit.site ? unit.node : null) : obj ? gather.nodeOf(obj) : null;
  if (sel.length === 1 && sel[0].kind === "building") {                      // nhà: điểm tập trung cho quân mới
    const b = sel[0], p = node ? posOf(node) : unit ? unit.root.position : point;
    if (b.owner !== "player" || !p || !prod.trainable(b).length) return true;
    prod.setRally(b, p, node);
    showMarker(p); hud.refresh();
    return true;
  }
  const farmers = farmersOf(sel), rest = sel.filter((u) => !farmers.includes(u));
  let done = false;
  if (farmers.length && node) done = gather.assign(farmers, node) > 0;
  else if (farmers.length && unit && unit.kind === "building" && unit.owner === "player" && build.needsWork(unit)) done = build.assign(farmers, unit) > 0;
  if (!done) return false;
  if (rest.length && point) army.moveTo(rest, point);
  showMarker(node ? posOf(node) : unit.root.position);
  return true;
}
window.addEventListener("keydown", (e) => { if (build.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // đang đặt nhà: R xoay, Esc thôi

// ---------- Sương mù chiến tranh: chỗ chưa tới tối đen, quanh quân mình sáng rõ, làng mình luôn thấy ----------
// Cảnh dựng dần -> vá vật liệu cho vật mới mỗi giây tới khi dựng xong. Tấm vẽ quay theo máy quay (khói, lửa, dải sương) không vá được:
// chỗ chưa khám phá thì ẩn hẳn.
// Tạm tắt khi đang làm map (xem được cả map): mở cả bản đồ. Thêm |fog vào cuối link để bật lại
const FOG = !location.hash.includes("nofog");                    // (2026-11-14 bật lại: |nofog để tắt khi làm map)
const vw = new THREE.Vector3();
const viewers = () => !FOG ? [{ x: 0, z: 0, r: WORLD }] : [
  { x: 0, z: 0, r: 155 },                                         // làng mình
  ...army.list.filter((u) => u.owner === "player" && !u.inside && u.hp > 0).map((u) => {
    if (u.hero) { const p = u.root.getWorldPosition(vw); return { x: p.x, z: p.z, r: u.held ? 110 : Math.max(u.sight ?? 45, 60) }; }   // tướng (đang cưỡi thú bay: nhìn xa hơn)
    return { x: u.root.position.x, z: u.root.position.z, r: u.sight };
  }),
];
let sprites = [], fowT = 0;
const refog = () => { fow.apply(stage.scene); sprites = []; stage.scene.traverse((o) => { if (o.isSprite) sprites.push(o); }); };
refog();
queue.onDone(refog);
stage.onFrame((dt) => {
  if (fow.update(dt, viewers())) sprites.forEach((o) => { o.visible = fow.explored(o.position.x, o.position.z); });
  if (queue.left && (fowT += dt) > 1) { fowT = 0; refog(); }
});

// ---------- Bản đồ nhỏ: địa hình vẽ 1 lần (cỏ, suối, vách, trụ đá, đá, núi đá, đường, làng) + sương mù + quân + khung máy quay ----------
// trại quái trên bản đồ nhỏ: màu theo cảnh giới (xanh lá Luyện Khí -> tím Hóa Thần), ☠ = trùm cuối; dẹp xong thì mất
const CAMP_MARKS = (region.campMarks ?? []).filter((m) => m.realm != null).map((m) => ({ x: m.x, z: m.z, hidden: true, camp: m.camp,
  get r() { return m.camp.cleared ? 0.01 : m.realm >= 17 ? 6 : 3.5; }, get color() { return m.camp.cleared ? "rgba(0,0,0,0)" : REALMS[realmOf(m.realm)].color; }, get label() { return m.camp.cleared ? "" : m.realm >= 17 ? "☠" : ""; } }));
// màu đất 1 điểm nhìn từ trên xuống (bản đồ nhỏ + bản đồ lớn 🗺)
const terrainColor = (x, z, h = land.heightAt(x, z)) => {
  if (land.isWater(x, z) || region.streamD(x, z) < 5) return [60, 110, 120];
  if (land.slopeAt(x, z) > 0.6 || h > 40) { const l = 0.9 + Math.min(0.35, Math.max(0, (h - 40) / 200)); return [120 * l, 116 * l, 104 * l]; }   // núi: càng cao càng sáng
  const l = 1 + Math.max(-0.15, Math.min(0.2, h / 80)), dry = THREE.MathUtils.smoothstep(-z, 312, 345);
  return [(92 + dry * 40) * l, (140 + dry * 10) * l, (64 - dry * 6) * l];
};
const mini = createMinimap({
  canvas: document.getElementById("minimap"), size: WORLD, stage, units: army, fow,
  marks: [
    { x: 0, z: 0, r: 7, color: tribe.css, label: "🏠" },
    ...(region.ruins ? [{ x: -150, z: -405, r: 6, color: "#6b5a4a", label: "🔥", hidden: true }] : []),
    ...(region.mountain ? [{ x: region.mountain.position.x, z: region.mountain.position.z, r: 6, color: "#8a8a86", label: "⛰", hidden: true }] : []),
    ...CAMP_MARKS,
  ],
  onOrder: (p) => { if (army.selected.length) { go(army.selected, p); showMarker(p); } },
  paint(ctx, px) {
    const W = ctx.canvas.width, H = ctx.canvas.height, img = ctx.createImageData(W, H);
    for (let k = 0; k < H; k++) for (let i = 0; i < W; i++) {
      const x = ((i + 0.5) / W - 0.5) * WORLD, z = ((k + 0.5) / H - 0.5) * WORLD, c = terrainColor(x, z);
      img.data.set([c[0], c[1], c[2], 255], (k * W + i) * 4);
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = "#c9a56b"; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
    region.paths.forEach((pts) => { ctx.beginPath(); pts.forEach(([x, z], j) => { const [cx, cy] = px(x, z); j ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); }); ctx.stroke(); });
    const dot = (x, z, r, col) => { const [cx, cy] = px(x, z); ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.8, (r / WORLD) * W), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); };
    for (const [x, z, r] of [...region.cliffs.children.flatMap((g) => g.userData.solids ?? [])]) dot(x, z, r, "#9c968a");
    if (region.rocks) for (const [x, z, r] of region.rocks.spots) dot(x, z, r, "#8f8a80");
    if (region.mountain) dot(region.mountain.position.x, region.mountain.position.z, 40, "#7d7a72");
    const [vx, vy] = px(0, 0); ctx.beginPath(); ctx.arc(vx, vy, (85 / WORLD) * W, 0, Math.PI * 2); ctx.fillStyle = "#d8bc85"; ctx.fill(); ctx.strokeStyle = tribe.css; ctx.lineWidth = 1.5; ctx.stroke();
  },
});
const focusOn = (list) => {
  if (!list.length) return;
  const c = list.reduce((a, u) => a.add(u.root.position), new THREE.Vector3()).divideScalar(list.length);
  mini.jump(c.x, c.z);
};

// ---------- Thanh điều khiển dưới màn hình: ảnh quân, máu, nút lệnh; nông dân: menu xây nhà; nhà: nâng cấp (bước sau: sinh quân) ----------
const home = new THREE.Vector3(P.x, 0, P.z + 4);
const mine = (u) => u.owner === "player" && !u.dead && !u.inside;
let menu = null;
const BKEY = { shop: "y", house: "c", field: "r", store: "k", barracks: "d", range: "t", pen: "p", smithy: "l", stable: "n", tower: "o", wall: "w", gate: "g", stairs: "x" };
const UNIT_CMDS = [
  { id: "build", icon: "🔨", label: "Xây nhà", key: "b", show: (sel) => farmersOf(sel).length > 0, run: () => { menu = "build"; } },
  { id: "stop", icon: "🛑", label: "Dừng lại", key: "s", run: (sel) => { sel.forEach((u) => { gather.stop(u); u.task = null; }); army.stop(sel); } },
  // về làng / camera: chưa chọn ai -> áp cho tướng; đang nhập vai -> về góc RTS trước (góc nhập vai tự lái tướng + máy quay riêng)
  { id: "home", icon: "🏠", label: "Về làng", key: "h", show: () => true, tip: "Chưa chọn quân: tướng về làng",
    run: (sel) => { const s = rtsSel(sel); if (!s.length) return; go(s, home); showMarker(home); } },
  { id: "focus", icon: "🎯", label: "Camera tới quân", key: "f", show: () => true, tip: "Chưa chọn quân: máy quay tới tướng (phím Space cũng được)",
    run: (sel) => focusOn(rtsSel(sel)) },
  { id: "idle", icon: "💤", label: "Nông dân rảnh", key: "i", show: () => true,
    run: () => { const l = army.list.filter((u) => u.role === "farmer" && mine(u) && !u.task && !u.path.length); army.select(l); focusOn(l); } },
  { id: "army", icon: "⚔️", label: "Chọn cả quân lính", key: "q", show: () => true, run: () => army.select(army.list.filter((u) => u.role === "soldier" && mine(u))) },
];
// tướng (hero_unit.js party.commands): chọn 1 tướng / đang nhập vai -> khung lệnh = chiêu Q E F (R) + nhập vai V + thú cưỡi G + lệnh chung
//   (Q / F của quân thường nhường cho chiêu: camera tới quân = Space, chọn cả quân lính = Ctrl+Q - 2 phím này dùng được mọi lúc)
let heroCmds = null, heroDescribe = null, heroParty = null;
const rtsSel = (sel) => {                                          // lệnh cần góc RTS: thoát nhập vai, chưa chọn ai thì lấy tướng đang điều khiển
  if (heroParty?.active) heroParty.toggle();
  const s = sel.filter((u) => !u.dead);
  return s.length ? s : heroParty?.cur && !heroParty.cur.dead ? [heroParty.cur.unit] : [];
};                                             // gán sau khi dựng đội tướng (HERO ở dưới)
const cmdOf = (id) => UNIT_CMDS.find((c) => c.id === id);
const HERO_EXTRA = () => [...shop.cmds(heroParty?.cur), cmdOf("stop"), cmdOf("home"), { ...cmdOf("focus"), key: null, kbd: "Space" }, { ...cmdOf("army"), key: null, kbd: "Ctrl+Q" }]
  .map((c) => ({ ...c, group: "cmd", groupLabel: "🏰 Lệnh Vương quốc · Quân", groupCols: 3 }));   // cụm phải (rts_hud.js group), tách khỏi cụm chiêu tướng
function commands(sel) {
  const hc = heroCmds?.();
  if (hc) { menu = null; return [...hc, ...HERO_EXTRA()]; }
  const one = sel.length === 1 ? sel[0] : null;
  if (one && one.kind === "building") {                           // nhà: nâng cấp (nhà chính, tháp, tường, cổng)
    if (one.owner !== "player" || one.site) return [];
    const out = prod.menu(one), U = build.upgradeInfo(one);       // sinh quân + nâng cấp
    if (one.bkey === "shop") out.push(...shop.menu());            // Dược Phường: nút mua thuốc
    if (U && !U.max) out.push({
      id: "upgrade", icon: "⏫", label: U.label, key: "u", cost: U.cost, lock: U.lock, poor: !bank.can(U.cost), show: () => true,
      tip: U.count > 1 ? `Nâng cả ${U.count} đoạn cùng lúc` : `Mất ${U.time} giây`,
      progress: one.upgrading ? one.upgrading.t / one.upgrading.dur : 0, run: () => build.upgrade(one),
    });
    else if (U && U.max) out.push({ id: "upmax", icon: "⭐", label: "Cấp tối đa", lock: "Đã lên cấp cao nhất", show: () => true, run: () => {} });
    return out;
  }
  if (menu === "build" && farmersOf(sel).length) {                 // menu xây nhà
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
  return UNIT_CMDS;
}
const hud = createRtsHud({ root: document.getElementById("hud"), units: army, onFocus: (u) => focusOn([u]), commands, costText: bank.costText,
  describe: (u) => {
    if (u.kind === "building") return [build.info(u), prod.describe(u)].filter(Boolean).join("<br>");
    if (u.hero && heroDescribe) return heroDescribe(u);
    return gather.info(u) || build.info(u) || (u.role === "farmer" ? "Nông dân rảnh" : u.atkSpec ? `${u.atkSpec.icon} ${u.atkSpec.vi} · tầm ${u.atkSpec.range} m` : "");
  } });
// phím chung (dùng được cả khi đang chọn tướng): Space = camera tới quân đang chọn · Ctrl+Q = chọn cả quân lính
window.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, select, textarea") || e.altKey || e.metaKey) return;
  if (e.code === "Space" && !e.ctrlKey) { focusOn(rtsSel(army.selected)); e.preventDefault(); }
  else if (e.code === "KeyQ" && e.ctrlKey && !e.repeat) { cmdOf("army").run(army.selected); e.preventDefault(); }
});
// bảng phím gọn (keyhelp.js): nút ❔ / phím ? - thay bảng chữ dài giữa màn hình; lần đầu vào map tự hiện 9 giây
const L = (...c) => c.map((x) => keybinds.label(x)).join(" ");                    // phím nhập vai theo bảng đổi phím
createKeyHelp({ id: "kingdom", show: MOBILE ? 0 : 9, replace: document.querySelector(".town-hint"), top: 172, sections: () => [
  { title: "🗺️ Góc RTS", rows: [["Chuột trái", "chọn quân / nhà (kéo khung: chọn nhiều)"], ["Chuột phải", "đi tới / chặt gỗ / đục đá / đào vàng / đánh"],
    ["Lăn chuột", "gần / xa"], ["Chuột giữa / sát mép", "di chuyển máy quay"], ["Alt + kéo / , / .", "xoay máy quay"], ["PageUp / PageDown", "ngẩng nhìn trời · Home: về như cũ"],
    ["Space", "camera tới quân đang chọn"], ["Ctrl+Q", "chọn cả quân lính"], ["I", "nông dân rảnh"], ["S", "dừng"], ["H", "về làng"], ["B", "xây nhà (chọn nông dân)"], ["U", "nâng cấp (chọn nhà)"],
    ["M", "bản đồ lớn"], ["J", "bảng nhiệm vụ"], ["?", "bảng phím này"], ["F3", "đo FPS"], ["F10 / ⚙", "cài đặt (đồ hoạ)"]] },
  { title: "⚔️ Tướng (cả 2 góc)", rows: [["F1", "chọn tướng (bấm đúp: máy quay tới)"], ["Q / E / F / R", "chiêu - góc RTS: về phía con trỏ chuột · nhập vai: theo hướng nhìn"],
    ["V", "nhập vai / về góc RTS"], ["G", "gọi thú cưỡi / lên / hạ cánh"], ["C", "bảng nhân vật (tu luyện, túi đồ, truy nã)"]] },
  { title: "🎮 Nhập vai", rows: [[L("KeyW", "KeyA", "KeyS", "KeyD"), "chạy theo hướng máy quay"], ["Giữ " + L("ShiftLeft"), "chạy nhanh hơn · bấm nhanh: né (theo hướng W A S D)"], [L("Space"), "nhảy · lần 2 trên không: lộn nhào"], ["Trên không", "chuột trái: bổ nhào chém xuống · bấm nhanh Shift: lướt"], [L("Digit5") + " / " + L("Digit6"), "uống bình máu / linh lực (mua ở 🏮 Dược Phường)"], [L("KeyQ", "KeyE", "KeyF", "KeyR").replace(/ /g, " / "), "chiêu"], ["Chuột trái", "chém (bấm liên tục ra combo)"], ["Giữ chuột phải + kéo", "xoay nhìn · lăn chuột: gần / xa"], [L("KeyZ") + " / chuột giữa", "khoá mục tiêu (bấm lại / lăn chuột: đổi mục tiêu · giữ " + L("KeyZ") + ": bỏ khoá)"], [L("Tab"), "đổi tướng"], ["Esc / " + L("KeyV"), "về góc RTS"], ["F10 → ⌨️ Phím", "đổi phím nhập vai"]] },
  { title: "🐉 Cưỡi thú", rows: [[L("KeyW", "KeyA", "KeyS", "KeyD"), "bay theo hướng nhìn"], [L("Space") + " / " + L("KeyC"), "lên / xuống"], [L("ShiftLeft"), "tăng tốc"], [L("KeyF"), "phun lửa"], [L("KeyG"), "hạ cánh"]] },
] });
refreshHud = () => hud.refresh();
document.getElementById("hud").onCancel = (b, i) => b && prod.cancel(b, i);   // bấm 1 ô trong hàng chờ: huỷ, hoàn tiền
army.onChange = () => { menu = null; hud.refresh(); };
bank.refresh();
hud.refresh();

// ---------- Lưu ván (rts_save.js, bộ nhớ trình duyệt): luôn chơi tiếp; tự lưu mỗi phút + nút 💾, lưu lúc qua cổng / rời trang; 🆕 Ván mới: chơi lại ----------
const collect = () => ({
  v: 1,
  summary: `🏛️ ${BUILDINGS.hall.names[build.hallLevel]} · 👥 ${prod.pop()} quân`,
  bank: bank.state, done: { ...prod.done }, buildings: build.serialize(), fort: { v: 2, posts: FG.posts() }, g2: 1,
  units: army.list.filter((u) => u.owner === "player" && u.kind !== "building" && !u.dead && u.ukey && !leaving.has(u) && !u.wallGuard).map((u) => {
    const onWall = rampart.isOn(u) && u.wall?.st, p = onWall ? u.wall.st.u.root.position : (u.inside ?? u).root.position;   // trên tường: lưu chỗ chân bậc thang
    return { k: u.ukey, x: +p.x.toFixed(1), z: +p.z.toFixed(1), rot: +u.root.rotation.y.toFixed(3), hp: Math.round(u.hp) };
  }),
  nodes: allNodes.filter((n) => n.amount < n.max - 0.01).map((n) => [nodeKey(n), +n.amount.toFixed(1)]),
  quai: KM?.cleared() ?? [],
  aik: AIK?.save() ?? null,                                       // đội quân máy: đã bị phá chưa, đợt thứ mấy, cảnh giới tướng                                     // trại quái đã dẹp
  fow: fow.save(), cam: [+controls.target.x.toFixed(1), +controls.target.z.toFixed(1)],
  shop: shop.save(),                                              // túi thuốc (Dược Phường)
  hero: heroSpot(),                                               // tướng đứng đâu (thoát ra vào lại: đứng đúng chỗ cũ, không về làng)
});
function heroSpot() {
  const H = heroParty?.cur; if (!H || H.dead || !H.unit || H.unit.hp <= 0) return null;
  const p = H.unit.root.getWorldPosition(new THREE.Vector3());
  return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), rot: +H.root.rotation.y.toFixed(3), hp: Math.round(H.unit.hp), mp: Math.round(H.mp ?? 0) };
}
function applySave(d) {
  army.select([]);
  army.list.filter((u) => u.owner === "player" && u.kind !== "building" && !u.hero).forEach((u) => { lod.remove(u.obj); army.remove(u); u.root.removeFromParent(); });   // bỏ quân của ván mới
  bulk = true;
  for (const r of d.buildings) {
    const f = r.k === "hall" ? null : FIXED.find((u) => u.bkey === r.k && Math.hypot(u.root.position.x - r.x, u.root.position.z - r.z) < 1.5);
    if (!f) { if (!MOBILE) build.restore(r); continue; }          // bản điện thoại không xây được: nhà lạ trong ván = thành dựng sẵn bố cục cũ -> bỏ
    if (r.lv !== f.level) build.setLevel(f, r.lv);
    f.hp = Math.max(1, Math.min(f.maxHp, r.hp));
    if (r.up) f.upgrading = r.up;
  }
  bulk = false;
  stairsDirty = true;                                             // tường đổi cấp: dựng lại bậc thang cho cao bằng tường
  region.gs?.redraw();
  bank.set(d.bank);
  shop.load(d.shop);
  prod.restore(d.done ?? {});
  let fi = 0;
  d.units.forEach((r, i) => {
    if (!d.g2 && r.k === "farmer" && fi++ % 2) r.k = "farmer_f";   // ván cũ (trước khi có nông dân nữ): nông dân xen kẽ nam / nữ
    if (MOBILE && (r.k === "farmer" || r.k === "farmer_f")) return;   // bản điện thoại: không có nông dân
    const u = spawn(r.k, r.x, r.z, 2000 + i);
    u.root.rotation.y = r.rot; u.hp = Math.max(1, Math.min(u.maxHp, r.hp));
    region.receive(u.obj);
  });
  if (d.fort) FG.adopt(army.list.filter((u) => u.owner === "player" && !u.dead && u.kind !== "building"), d.fort.posts ?? []);
  if (!d.fort) fortUp();
  if (d.fort?.v !== 2) makeGarrison();                             // ván cũ (trước khi có vòng tường trong): thêm lính gác các cổng trong                               // ván cũ (trước khi có thành trì): lên cấp thành + thêm lính gác
  KM?.markCleared(d.quai);
  if (d.fow) fow.load(d.fow);
  if (d.cam) mini.jump(d.cam[0], d.cam[1]);
  bank.refresh(); hud.refresh();
}
const save = createSave({ key: SAVE_KEY, collect, apply: applySave, notify: (t, k) => bank.notify(t, k) });
save.button(document.getElementById("res"));
{ // 🆕 Ván mới: xoá ván đã lưu, nạp lại trang
  const b = document.createElement("span");
  b.className = "res save"; b.textContent = "🆕"; b.title = "Ván mới / chọn ván khác (ván đang chơi vẫn được giữ)";
  b.addEventListener("click", async () => {
    if (!(await askTravel({ title: "Về màn chọn ván?", text: "Ván đang chơi được lưu lại - ở màn chọn ván bấm 🆕 Ván mới để chơi lại từ đầu.", go: "Về màn chọn ván", stay: "Thôi" }))) return;
    save.now(true); sessionStorage.removeItem("run-asked"); location.reload();   // về màn chọn ván (ván đang chơi vẫn giữ trên máy chủ) -> bấm 🆕 Ván mới ở đó
  });
  document.getElementById("res").appendChild(b);
}
attachRunSave({ notify: (t) => bank.notify(t), before: () => save.now(true) });   // tự lưu ván lên máy chủ mỗi 2 phút + nút 📜
if (SAVED) {
  try { applySave(SAVED); bank.notify(back ? "▶ Làng vẫn như lúc rời đi" : "▶ Chơi tiếp ván đã lưu"); }
  catch (err) { console.error(err); bank.notify("Ván đã lưu bị lỗi - bắt đầu ván mới", "warn"); save.clear(); }
}
mobileMax(); makeWallGuards();
if (MOBILE) {                                                          // biển tên nổi trên nhà chức năng khi tướng tới gần (buildlabels.js)
  const BL = createBuildLabels({ scene: stage.scene, build, BUILDINGS, keys: ["hall", "shop", "smithy", "forge", "store", "alchemy", "barracks", "range", "stable", "herbfield"],
    near: () => window.__game?.HERO?.cur?.root.position ?? null });
  stage.onFrame((dt) => BL.update(dt), "biển tên nhà");
}
if (back?.units.length && back.from === "tuvan" && WEST) {          // quân từ Tử Vân Cốc về: đứng trước cổng tây
  back.units.forEach((d, i) => {
    const u = spawn(d.ukey, WEST.x + 16 + Math.floor(i / 5) * 3, WEST.z - 6 + (i % 5) * 3, 300 + i); u.root.rotation.y = 0; region.receive(u.obj);
    if (d.hp) u.hp = Math.min(u.maxHp, d.hp);
  });
  mini.jump(WEST.x + 24, WEST.z);
  bank.notify(`🌸 ${back.units.length} quân từ ${TUVAN.name} đã về cổng tây`);
  save.now(true);
} else if (back?.units.length && region.pass) {                    // quân từ Hẻm Nanh Heo về: đứng trước cửa ải, máy quay tới đó
  const ps = region.pass.position;
  back.units.forEach((d, i) => {
    const x = ps.x - 6 + (i % 5) * 3, z = ps.z - 16 - Math.floor(i / 5) * 3;
    const u = spawn(d.ukey, x, z, 300 + i); u.root.rotation.y = Math.PI; region.receive(u.obj);
    if (d.hp) u.hp = Math.min(u.maxHp, d.hp);
  });
  mini.jump(ps.x, ps.z - 24);
  bank.notify(`🌀 ${back.units.length} quân từ ${PIG.name} đã về cửa ải bắc`);
  save.now(true);
}

// ---------- TƯỚNG NHẬP VAI + THÚ CƯỠI chọn đầu ván (hero_unit.js, flymount.js) - V / nút 🎮: góc sau lưng, WASD đi, chuột trái chém, G thú cưỡi · #notuong: không có ----------
// chỗ tướng xuất hiện: vừa từ Tử Vân Cốc về -> trước cổng tây · từ Hẻm Nanh Heo về -> trước cửa ải bắc · còn lại: cạnh nhà chính
// vào lại ván đã lưu (không qua cổng): đứng đúng chỗ lúc thoát (bỏ qua nếu chỗ đó bị chặn / ngoài bản đồ)
const SH = !back && SAVED?.hero, savedOk = SH && Number.isFinite(SH.x) && Number.isFinite(SH.z) && !nav.isBlocked(SH.x, SH.z);
const heroAt = back?.from === "tuvan" && WEST ? [WEST.x + 22, WEST.z] : back && back.from !== "tuvan" && region.pass ? [region.pass.position.x, region.pass.position.z - 22] : savedOk ? [SH.x, SH.z] : [P.x + 6, P.z + 6];
await LS.step(90, "Đang gọi tướng…");
const HERO = !PICK ? null : await createParty({ stage, units: army, combat, land, nav, spawn: heroAt, home: [P.x + 6, P.z + 6], bounds: region.bounds, notify: (t) => bank.notify(t), heroes: [PICK.hero], mount: PICK.mount })
  .catch((e) => { console.warn("Tướng: lỗi", e); return null; });
if (HERO) {                                                        // chiêu tướng vào khung lệnh RTS (cả 2 góc), F1 bấm đúp: máy quay tới tướng
  HERO.useHud = true;
  HERO.onFocus = (H) => focusOn([H.unit]);
  heroCmds = HERO.commands; heroDescribe = HERO.describe; heroParty = HERO; HERO.shop = shop;   // phím 5 / 6 uống thuốc (hero_unit.js)
  if (savedOk && HERO.cur) {                                       // máu + hướng lúc thoát, máy quay tới tướng
    HERO.cur.root.rotation.y = SH.rot ?? 0;
    if (SH.hp > 0) HERO.cur.unit.hp = Math.min(HERO.cur.unit.maxHp, SH.hp);
    if (SH.mp != null) HERO.cur.mp = Math.min(HERO.cur.mpMax ?? 100, SH.mp);
    mini.jump(SH.x, SH.z);
  }
  hud.refresh();
}

// F3: đo riêng từng hệ trong vòng lặp chính (tên ngắn) + số quân / quái đang sống - tìm chỗ tụt FPS lúc đánh nhau
perf.watch({ "vùng (region)": region, "quân đi (army)": army, "đánh nhau (combat)": combat, "trại quái (KM)": KM, "phe máy (AIK)": AIK, "nhặt (gather)": gather,
  "nhà (build)": build, "lính gác (FG)": FG, "xa gần (lod)": lod, "khung lệnh (hud)": hud, "bản đồ nhỏ": mini });
perf.extra = () => { let me = 0, foe = 0, near = 0; const c = controls.target;
  for (const u of army.list) { if (u.dead || u.kind === "building") continue; if (u.owner === "player") me++; else foe++;
    if (Math.abs(u.root.position.x - c.x) < 60 && Math.abs(u.root.position.z - c.z) < 60) near++; }
  const A = army.prof, n = Math.max(1, perfFrames); perfFrames = 0;
  const line = `quân đi chia nhỏ (ms/khung): động tác ${(A.anim / n).toFixed(1)} (${Math.round(A.anims / n)} con) · né nhau ${(A.sep / n).toFixed(1)} · tìm đường lại ${(A.path / n).toFixed(1)} (${A.paths} lần)`;
  for (const k in A) A[k] = 0;
  return `Quân ta ${me} · địch/thú ${foe} · trong 60 m quanh máy quay ${near}\n${line}`; };
let perfFrames = 0; stage.onFrame(() => { perfFrames++; }, "đếm khung F3");
army.camPos = stage.camera.position;                               // units.js: quân xa máy quay cập nhật động tác thưa hơn

// ---------- TRÙM BAY: các thú cưỡi KHÔNG chọn ở ván này làm trùm (phoenix_hunt.js createSkyBoss) - máy quay tới gần (< 450 m) mới nạp; hạ rồi thì cả ván không gặp lại ----------
const BOSS_SPOTS = {
  demon: { x: 190, z: -428, top: region.mountain ? 55 : 0, len: 17, hp: 3600, L: 20, role: "final", name: "Hắc Viêm Ma Long (Hóa Thần)" },   // đỉnh núi đá nam - TRÙM CUỐI
  blue: { x: -260, z: 760, top: 0, len: 15, hp: 3000, L: 17, role: "boss", drop: "longhuyet", name: "Lam Long Hoang" },                // bãi đá bắc - Nguyên Anh hậu kỳ
  baby: { x: -640, z: 240, top: 0, len: 12, hp: 3200, L: 17, role: "boss", drop: "longhuyet", name: "Hỏa Long Mẹ" },                   // rừng tây (mẹ của rồng con)
};
const BOSS_RESPAWN = 30 * 60 * 1000;                               // hạ rồi 30 phút sau trùm quay lại (Long Huyết Thảo lấy lại được)
const BOSSES = {};
if (PICK && !location.hash.includes("notrum")) {
  let downAt = {}; try { const d = JSON.parse(localStorage.getItem("bosses-down") || "{}"); downAt = Array.isArray(d) ? {} : d; } catch { /* hỏng */ }   // (ván cũ lưu mảng: coi như đã hồi sinh)
  const wait = Object.entries(BOSS_SPOTS).filter(([id]) => id !== PICK.mount);
  let acc = 0;
  stage.onFrame((dt) => {
    if ((acc += dt) < 1 || !wait.length) return; acc = 0;
    const c = controls.target;
    for (let i = wait.length - 1; i >= 0; i--) {
      const [id, S] = wait[i];
      if (!(Math.hypot(c.x - S.x, c.z - S.z) <= 450)) continue;          // NaN (máy quay chưa đặt) cũng bỏ qua
      if (Date.now() - (downAt[id] ?? 0) < BOSS_RESPAWN) continue;
      wait.splice(i, 1);
      loadBeast(id).then((B) => {
        const g = land.standAt(S.x, S.z), top = Math.max(g + S.top, HERO?.sky?.at(S.x, S.z) ?? g);
        const st = monsterStats(S.role, S.L, { hp: S.hp, atk: { dmg: 20, cd: 1 } });          // đòn bay ~20 / giây gốc -> nhân theo bảng
        const Bo = BOSSES[id] = createSkyBoss({ creature: B.create({ length: S.len }), name: S.name, icon: MOUNTS[id].icon, hp: st.hp, power: 1, span: S.len, realm: realmOf(S.L),
          stage, units: army, combat, party: HERO, groundAt: land.standAt, notify: (t) => bank.notify(t),
          nest: { x: S.x, y: top, z: S.z }, center: { x: S.x, y: top, z: S.z },
          onDown() { downAt[id] = Date.now(); localStorage.setItem("bosses-down", JSON.stringify(downAt)); wait.push([id, S]); } });
        Object.assign(Bo.unit, { dmgMul: st.dmgMul, realmL: S.L, role: S.role, drop: S.drop ? { item: S.drop, chance: 1 } : null });
        console.log(`PROBE trùm ${id} xuất hiện ở ${S.x},${S.z}`);
      }).catch((e) => console.warn("Trùm " + id + ": lỗi", e));
    }
  });
}

// ---------- TU LUYỆN (rpg.js): cảnh giới, tu vi, đột phá / độ kiếp, túi đồ, luyện đan, khắc ngọc, lính 5 bậc, truy nã · C / khung dưới trái ----------
// cơ duyên mọc: Thiên Niên Linh Chi 20 phút / lần sâu trong rừng sồi tây / vùng chết nam (có quái Kết Đan canh) · rương cổ (kỳ ngộ) 10 phút / lần ở nơi xa làng
const freeAt = (gen) => { for (let k = 0; k < 60; k++) { const [x, z] = gen(); if (!nav.isBlocked(x, z) && land.slopeAt(x, z) < 0.35) return [x, z]; } return null; };
let guardN = 0;
const RPG = !HERO ? null : createRpg({ party: HERO, combat, units: army, stage, notify: (t) => bank.notify(t), map: "kingdom", lairs: [KM?.lairs], bank, build, heightAt: land.standAt,
  pickups: [
    { id: "linhchi", every: 1200, first: 420, color: 0x7dffb0, say: "🍄 Có Thiên Niên Linh Chi vừa mọc (cột sáng xanh) - sâu trong rừng sồi tây hoặc vùng chết nam!",
      where: () => freeAt(() => (Math.random() < 0.5 ? [-950 - Math.random() * 200, -500 + Math.random() * 1500] : [-250 + Math.random() * 500, -950 - Math.random() * 200])),
      guard: (x, z) => { const c = KM?.lairs.add({ x: x + 6, z: z + 6, r: 6, realm: 13, name: "Quái canh Linh Chi", members: [["warrok", 2], ["warrok", 1, { role: "elite" }]] }); if (c) c.id = 1000 + guardN++; },
      take: () => RPG.addItem("linhchi", 1, "rừng sâu") },
    { id: "chest", every: 600, first: 300, color: 0xffd36a, say: "🎁 Có rương cổ (cột sáng vàng) xuất hiện ở nơi xa làng - kỳ ngộ!",
      where: () => freeAt(() => { const a = Math.random() * Math.PI * 2, r = 500 + Math.random() * 600; return [Math.cos(a) * r, Math.sin(a) * r]; }), take: () => RPG.chest() },
  ] });

// ---------- NỐI 2 LỚP LỐI CHƠI: tướng tu luyện <-> Vương quốc ----------
//   cảnh giới tướng -> +2 chỗ quân mỗi bậc (điều thêm binh) · nâng nhà chính xong -> tướng +40 % tu vi bậc đang tu · dẹp trại -> tu vi + linh thạch (rpg.js)
const POP_PER_REALM = 2;
if (RPG) {
  build.popBonus = () => POP_PER_REALM * RPG.L;
  build.onUpgraded = (u, to) => {
    if (u !== build.hall) return;
    const n = Math.round(RPG.xpNeed * 0.4); RPG.gain(n, "(nâng nhà chính)");
    bank.notify(`🏛️ Nhà chính lên cấp ${to}: tướng nhận ${n} tu vi`); bank.refresh();
  };
  let lastL = RPG.L;
  setInterval(() => { if (RPG.L !== lastL) { if (RPG.L > lastL) bank.notify(`👥 Cảnh giới mới: +${POP_PER_REALM * (RPG.L - lastL)} chỗ quân (giới hạn dân số)`); lastL = RPG.L; bank.refresh(); } }, 1000);
  bank.refresh();
}

// ---------- BẢNG NHIỆM VỤ (questlog.js): nút 📜 / phím J - nhiệm vụ chính (giải phóng cảng Tinh Hải khỏi tộc heo), nâng nhà chính, truy nã (rpg.js) · 📍 đưa máy quay tới ----------
const camPos = () => (HERO?.cur ? HERO.cur.root.getWorldPosition(new THREE.Vector3()) : controls.target);
const nearestCamp = (list) => { const p = camPos(); let b = null, bd = Infinity; for (const c of list) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; b = c; } } return b; };
createFullscreen({ top: 248 });   // nút ⛶ / F11: toàn màn hình -> kéo chuột sát mép trên / dưới vẫn cuộn bản đồ
const QLOG = createQuestLog({ id: "kingdom", top: 210,
  onGo: (x, z) => { if (HERO?.active) HERO.toggle(); mini.jump(x, z); },
  onMore: RPG ? () => RPG.openTab("bounty") : null,
  items: () => {
    const out = [];
    const pigs = (KM?.lairs.camps ?? []).filter((c) => c.zone === "pig");
    if (pigs.length) {
      const left = pigs.filter((c) => !c.cleared), next = nearestCamp(left), port = pigs.find((c) => c.name === "Bến cảng bị chiếm");
      out.push({ main: true, icon: "⚓", text: "Giải phóng cảng Tinh Hải khỏi tộc heo", done: !left.length,
        sub: left.length ? `Còn ${left.length} / ${pigs.length} trại heo dọc đường đông${port && !port.cleared ? " · thủ lĩnh heo đang chiếm quảng trường cảng" : ""}${next ? ` · gần nhất: ${next.name}` : ""}` : "Cảng đã sạch bóng heo!",
        at: next ? [next.x, next.z] : null, link: "→ dẹp trại: tướng + tu vi + 💎 linh thạch", campRealm: next?.realm });
    }
    if (!MOBILE && build.hall && build.hallLevel < BUILDINGS.hall.maxLevel) {
      const nx = build.hallLevel + 1, p = build.hall.root.position;
      out.push({ icon: "🏛️", text: `Nâng nhà chính lên ${BUILDINGS.hall.names[nx]} (cấp ${nx})`, sub: build.hall.upgrading ? `Đang nâng cấp ${Math.round((build.hall.upgrading.t / build.hall.upgrading.dur) * 100)}%` : "Bấm vào nhà chính rồi bấm ⏫ Nâng cấp (phím U)", at: [p.x, p.z],
        link: "→ xong: tướng + tu vi · mở nhà, quân mới", hall: true });
    }
    const B = RPG?.bounty;
    for (const b of B?.list ?? []) {
      const tg = b.kind === "camp" ? { x: b.at[0], z: b.at[1] } : nearestCamp(RPG.camps().filter((c) => !c.cleared && c.members.some((m) => m[0] === b.mkind)));
      out.push({ icon: b.kind === "camp" ? "🏴" : "🎯", done: b.done, text: b.kind === "kill" ? `Truy nã: hạ ${b.need} ${b.vi} (${b.have}/${b.need})` : `Truy nã: dẹp ${b.camp}`,
        sub: `Thưởng ${b.xp} tu vi · ${b.gold} 💰${b.gem ? " · 💎 ngọc" : ""}${b.done ? "" : ` · đổi sau ${Math.ceil(B.left / 60)} phút`}`, at: tg ? [tg.x, tg.z] : null,
        link: `→ tu vi lên cảnh giới: +${POP_PER_REALM} chỗ quân mỗi bậc, đánh trại dễ hơn`, grind: b.kind === "kill" });
    }
    pickPriority(out);
    return out;
  } });

// MỤC TIÊU ƯU TIÊN: đánh dấu 1 nhiệm vụ "Nên làm tiếp" (đưa lên đầu) - người chơi mới khỏi phân vân giữa nhiều việc
//   tướng đủ sức trại heo gần nhất -> đánh trại · chưa đủ mà đủ tiền nâng nhà chính -> nâng · còn lại -> truy nã cày tu vi
function pickPriority(out) {
  const L = RPG?.L ?? 0, open = out.filter((q) => !q.done && !q.hot);
  const main = open.find((q) => q.main), hall = open.find((q) => q.hall), grind = open.find((q) => q.grind);
  const H = build.hall, U = H ? build.upgradeInfo(H) : null, canHall = hall && U && !U.lock && !U.max && bank.can(U.cost) && !H.upgrading;
  let hot = null, why = "";
  if (main && (main.campRealm == null || L + 1 >= main.campRealm)) { hot = main; why = "tướng đủ sức đánh trại gần nhất"; }
  else if (canHall) { hot = hall; why = "đã đủ tài nguyên để nâng"; }
  else if (grind) { hot = grind; why = main ? "cày tu vi cho tướng đủ sức đánh trại heo" : "cày tu vi cho tướng"; }
  else hot = main ?? hall ?? open[0] ?? null;
  if (!hot) return;
  hot.hot = true; hot.why = why;
  out.splice(out.indexOf(hot), 1); out.unshift(hot);
}

// ---------- Mỗi khung hình ----------
stage.onFrame((dt, t) => {
  region.update(dt, t, controls);
  army.update(dt, t);
  combat.update(dt, t);
  KM?.update(dt);
  AIK?.update(dt, t);
  gather.update(dt, t);
  build.update(dt, t);
  FG.update(dt);
  prod.update(dt);
  portal?.update(dt);
  save.auto(dt);
  rampart.update();
  if (stairsDirty && !build.list.some((u) => u.bkey === "wall" && u.upgrading)) { stairsDirty = false; rampart.refresh(remakeStairs); }
  lod.update(dt);
  hud.update(dt);
  mini.update(dt);
  queue.update();
  perf.update();
  if (markerT > 0) { markerT -= dt; marker.userData.update?.(t); if (markerT <= 0) marker.visible = false; }
});
fogCull(stage, { min: 220, backdrop: region.backdrop });            // sau bức sương: không vẽ (tầm vẽ bám theo sương từng vùng)
queue.onDone(() => console.log(`PROBE ready ${Math.round(performance.now() - t0)}ms cam ${stage.camera.position.toArray().map((v) => v.toFixed(0))}`));
requestAnimationFrame(() => requestAnimationFrame(() => LS.done()));      // màn chờ: chạy nốt 100% rồi mờ dần
// ---------- BẢN ĐỒ LỚN 2D (nút 🗺 cạnh bản đồ nhỏ / phím M): núi, biển, đường, cổng sang Hẻm Nanh Heo / Tử Vân Cốc, trại - chỉ chỗ đã khám phá ----------
const BIG = createBigMap({
  size: WORLD, stage, units: army, fow: FOG ? fow : null, heightAt: land.heightAt, colorAt: terrainColor, paths: region.paths ?? [],
  title: "🗺 Bản đồ Vương quốc", anchor: document.getElementById("minimap"),
  dirs: { up: "▲ Nam", down: "Bắc ▼", left: "◀ Tây", right: "Đông ▶" },   // (bản đồ nhìn cùng chiều bản đồ nhỏ: bắc = +z ở dưới)
  marks: [
    { x: 0, z: 0, r: 10, color: tribe.css, icon: "🏠", name: "Làng", hidden: false },
    ...(region.pass ? [{ x: region.pass.position.x, z: region.pass.position.z, r: 9, color: "#c0503a", icon: "⛩", name: "Cổng Hẻm Nanh Heo" }] : []),
    ...(WEST ? [{ x: WEST.x, z: WEST.z, r: 9, color: "#9a5ad0", icon: "⛩", name: "Cổng Tử Vân Cốc" }] : []),
    ...(region.mountain ? [{ x: region.mountain.position.x, z: region.mountain.position.z, r: 8, color: "#7d7a72", icon: "⛰", name: "Núi đá" }] : []),
    ...(region.ruins ? [{ x: -150, z: -405, r: 7, color: "#6b5a4a", icon: "🔥", name: "Làng cháy" }] : []),
    ...(region.harbor ? [{ x: 1236, z: 0, r: 8, color: "#2f7fa8", icon: "⚓", name: "Cảng Tinh Hải" }] : []),
    ...Object.values(BOSS_SPOTS).map((S) => ({ x: S.x, z: S.z, r: 8, color: "#a02828", icon: "🐉", name: S.name })),
    ...CAMP_MARKS.map((m) => ({ x: m.x, z: m.z, get r() { return m.r < 1 ? 0 : m.r + 1.5; }, get color() { return m.color; }, get icon() { return m.label; } })),
  ],
  labels: [
    { x: 0, z: 140, text: "Thung lũng Vương quốc", big: true },
    ...(region.sea ? [{ x: 1420, z: 260, text: "Biển Tinh Hải", big: true }, { x: 1100, z: -380, text: "bãi biển sương mù" }] : []),
    { x: -1050, z: 350, text: "Rừng sồi", big: true }, { x: 0, z: -1100, text: "Vùng chết", big: true }, { x: 0, z: 1000, text: "Thung lũng đá bắc", big: true },
  ],
  onJump: (x, z) => mini.jump(x, z),
  onOrder: (p) => { if (army.selected.length) { go(army.selected, p); showMarker(p); } },
});
// 12/12: bản đồ nhỏ góc nhập vai - vùng quanh tướng, xoay theo máy quay (heromap.js), bấm = bản đồ lớn
if (HERO) createHeroMap({ stage, party: HERO, size: WORLD, colorAt: terrainColor, paths: region.paths ?? [], buildings: () => build.list, sizes: BUILDINGS,
  marks: () => CAMP_MARKS, units: army, fow: FOG ? fow : null, onOpen: () => BIG.toggle(), solidAt: (x, z) => nav.isBlocked(x, z) && land.slopeAt(x, z) < 0.5 && !land.isWater(x, z) });
// bản điện thoại / cảm ứng: khung nhiệm vụ gọn + nút bản đồ lớn + vàng ở bố cục nút mới (touch.js đọc party.ui)
if (HERO) HERO.ui = { map: () => BIG.toggle(), quests: () => QLOG.items(), gold: () => bank.has("gold") ?? 0,
  places: () => {                                                     // 12/12 nút 🧭 Tìm (touch.js): chỗ hay cần tới -> mũi tên dẫn đường (guide.js)
    const L = [], B = (k) => build.list.find((u) => u.bkey === k && !u.dead), H = HERO.cur?.root.position;
    for (const m of MK?.merchants ?? []) if (["potion", "pill", "smith", "general", "food"].includes(m.kind)) L.push({ icon: m.icon, name: m.vi, sub: m.sub, x: m.x, z: m.z * 0.6, g: "Chợ" });
    for (const [k, sub] of [["alchemy", "luyện đan, độ kiếp"], ["forge", "luyện pháp khí"], ["smithy", "rèn binh khí"], ["hall", "về làng"]]) { const u = B(k); if (u) L.push({ icon: BUILDINGS[k]?.icon ?? "🏠", name: BUILDINGS[k]?.vi ?? k, sub, x: u.root.position.x, z: u.root.position.z, g: "Làng" }); }
    if (H) { const c = CAMP_MARKS.filter((m) => m.r >= 1).sort((a, b) => Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z))[0]; if (c) L.push({ icon: "⚔️", name: "Trại quái gần nhất", sub: String(c.label ?? ""), x: c.x, z: c.z, g: "Ngoài làng" }); }
    if (region.pass) L.push({ icon: "⛩", name: "Cổng Hẻm Nanh Heo", sub: "map tộc heo", x: region.pass.position.x, z: region.pass.position.z, g: "Ngoài làng" });
    if (WEST) L.push({ icon: "⛩", name: "Cổng Tử Vân Cốc", sub: "map tây", x: WEST.x, z: WEST.z, g: "Ngoài làng" });
    if (region.harbor) L.push({ icon: "⚓", name: "Cảng Tinh Hải", sub: "bờ biển đông", x: 1236, z: 0, g: "Ngoài làng" });
    return L;
  },
  merchant: () => { const H = HERO.cur; return MK && H && !H.dead ? MK.near(H.root.position.x, H.root.position.z) : null; }, trade: (m) => MK?.open(m) };
window.__game = { amb, SM, stage, region, HERO, BOSSES, RPG, army, nav, controls, fow, mini, BIG, hud, bank, gather, build, prod, combat, KM, THREE, MK };

// #thutest=i (chạy thử): in các đàn thú hoang (kingdomwild.js), 6 lính đứng cách đàn i 25 m rồi đánh 1 con; log máu / vị trí / động tác
{
  const m = location.hash.match(/thutest=(\d+)/);
  if (m && WILD) queue.onDone(() => {
    const H = WILD.herds, h = H[+m[1]], pos = (u) => `${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)}`;
    console.log("PROBE cá " + (region.fishes ? region.fishes.list.length + " con, bầy " + [...new Set(region.fishes.list.map((f) => f.cx.toFixed(0) + "," + f.cz.toFixed(0)))].join(" ") : "không có"));
    console.log("PROBE thu " + H.map((h, i) => `${i}:${h.type}x${h.members.length}@${h.home.x.toFixed(0)},${h.home.z.toFixed(0)}`).join(" "));
    const c = h.members[0].root.position, mine = [];
    mini.jump(c.x, c.z + 12);
    for (let i = 0; i < 6; i++) { const u = spawn(tribe.soldiers[i % 3], c.x + 25 + (i % 3) * 2.5, c.z + Math.floor(i / 3) * 2.5, 950 + i); mine.push(u); }
    const clip = (u) => { const M = u.obj.userData.monster; return M ? `${M.level}` : "-"; };
    const log = (tag) => console.log(`PROBE ${tag} đàn ${h.type}: ${h.members.map((u) => `${u.name}:${Math.round(u.hp)}/${u.maxHp}@${pos(u)} v${u.v.toFixed(1)} L${clip(u)}${u.target ? "!" : ""}${u.fleeT > 0 ? "~" : ""}`).join(" ")} · lính ${mine.map((u) => Math.round(u.hp)).join(",")} · sống ${WILD.count()}`);
    setTimeout(() => { log("t3"); combat.attack(mine, h.members[0]); }, 3000);
    [8000, 15000, 30000].forEach((t) => setTimeout(() => log("t" + t / 1000), t));
  });
}
// #quaitest=i (chạy thử): in danh sách trại quái, đưa máy quay tới trại i, 8 lính đứng cách trại 30 m rồi xông vào; log trận + chụp ảnh (PROBE cam)
{
  const m = location.hash.match(/quaitest=(\d+)/);
  if (m && KM) queue.onDone(() => {
    console.log("PROBE quai " + KM.summary().join(" | "));
    const c = KM.lairs.camps[+m[1]], x0 = c.x + 30, z0 = c.z + 30;
    mini.jump(c.x + 10, c.z + 22);
    const mine = [];
    for (let i = 0; i < 8; i++) { const x = x0 + (i % 4) * 2.5, z = z0 + Math.floor(i / 4) * 2.5, u = spawn(tribe.soldiers[i % 3], x, z, 900 + i); region.receive(u.obj); mine.push(u); }
    setTimeout(() => { const t = c.units.find((u) => !u.dead); if (t) combat.attack(mine, t); else army.moveTo(mine, new THREE.Vector3(c.x, 0, c.z)); }, 5000);   // như bấm chuột phải vào quái
    const log = (tag) => console.log(`PROBE ${tag} camp ${c.name} awake ${c.awake} quái ${c.units.filter((u) => !u.dead && u.hp > 0).length}/${c.units.length} [${c.units.map((u) => `${u.name}:${Math.round(u.hp)}`).join(",")}] · lính ${mine.filter((u) => !u.dead && u.hp > 0).length}/8 @${mine.slice(0, 3).map((u) => `${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)}${u.path?.length ? "*" + u.path.length : ""}${u.target ? "!" : ""}`).join(" ")} quái@${c.units.slice(0, 2).map((u) => `${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)}${u.asleep ? "z" : ""}${u.root.visible ? "" : "h"}`).join(" ")} blk ${nav.isBlocked(c.x, c.z)}/${nav.isBlocked(x0, z0)} tg ${c.units.map((u) => (u.target ? u.target.name ?? u.target.kind : "-") + "/" + (u.atk?.style ?? "?") + "/" + (u.act?.kind ?? "")).join(",")} hpL ${mine.map((u) => Math.round(u.hp)).join(",")} · ${JSON.stringify(KM.lairs.stats())}`);
    [4000, 15000, 30000, 50000].forEach((t) => setTimeout(() => log("t" + t), t));
    const shotAt = +(location.hash.match(/shot=(\d+)/)?.[1] ?? 14000);
    setTimeout(() => {                                             // chạy ngầm: khung vẽ lúc dựng = 0 px -> máy quay NaN; đặt lại rồi chụp
      const T = mine.find((u) => !u.dead)?.root.position ?? new THREE.Vector3(c.x, 0, c.z), y = land.heightAt(T.x, T.z);
      stage.renderer.setSize(960, 540); stage.camera.aspect = 16 / 9; stage.camera.updateProjectionMatrix();
      controls.target.set(T.x, y, T.z); stage.camera.position.set(T.x + 10, y + 11, T.z + 16); stage.camera.lookAt(T.x, y + 1, T.z);
      setTimeout(() => { stage.renderer.render(stage.scene, stage.camera); console.log(`PROBE camat ${stage.camera.position.toArray().map((v) => v.toFixed(0))}`); console.log("PROBE cam " + stage.renderer.domElement.toDataURL("image/jpeg", 0.8)); }, 1500);
    }, shotAt);
  });
}

// |go (chạy thử): cả toán đi qua cầu sang thảo nguyên; log vị trí sau 80 s (có tới nơi, có lội xuống khe không)
if (location.hash.includes("go")) {
  const dest = new THREE.Vector3(-20, 0, -345), list = army.list.filter((u) => u.kind === "person");
  list.forEach((u, i) => { const x = -8 + (i % 5) * 3, z = -235 - Math.floor(i / 5) * 3; u.root.position.set(x, land.standAt(x, z) + u.lift, z); u.ground = land.standAt(x, z); });   // đứng sẵn gần cầu cho nhanh
  setTimeout(() => army.moveTo(list, dest), 500);
  let tick = 0;
  stage.onFrame((dt) => { if ((tick += dt) < 10) return; tick = 0; console.log(`PROBE go t ${list.map((u) => `${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)}${u.path?.length ? '*' + u.path.length : ''}`).join(' ')}`); });
  { // dò: đường tìm được + ô bị chặn dọc đường nam (chạy thử)
    const path = nav.findPath(new THREE.Vector3(0, 0, -20), dest, 1);
    console.log(`PROBE path ${path ? path.length : "null"} ${path ? path.filter((_, i) => i % 5 === 0).map((p) => `${p.x.toFixed(0)},${p.z.toFixed(0)}`).join(" ") : ""}`);
    const PTH = region.paths[1]; let line = "";
    for (let i = 1; i < PTH.length; i++) for (let t = 0; t < 1; t += 0.05) { const x = PTH[i - 1][0] + (PTH[i][0] - PTH[i - 1][0]) * t, z = PTH[i - 1][1] + (PTH[i][1] - PTH[i - 1][1]) * t; if (nav.isBlocked(x, z)) line += ` ${x.toFixed(0)},${z.toFixed(0)}`; }
    console.log(`PROBE blockedOnPath${line}`);
    for (let z = -280; z >= -360; z -= 3) { let row = ""; for (let x = -45; x <= 30; x += 3) row += nav.isBlocked(x, z) ? "#" : "."; console.log(`PROBE map ${z} ${row}`); }
  }
  let minY = Infinity;
  stage.onFrame(() => { for (const u of list) { const p = u.root.position; if (Math.abs(p.z + 290) < 20) minY = Math.min(minY, p.y); } });
  setTimeout(() => {
    const far = list.map((u) => u.root.position.distanceTo(new THREE.Vector3(dest.x, u.root.position.y, dest.z)));
    console.log(`PROBE go pos ${list.map((u) => `${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)}${u.path?.length ? '*' + u.path.length : ''}`).join(' ')}`);
    console.log(`PROBE go arrived ${far.filter((d) => d < 12).length}/${list.length} maxD ${Math.max(...far).toFixed(0)} minYnearStream ${minY.toFixed(1)}`);
  }, 80000);
}
// |work (chạy thử): 4 nông dân chặt cây gần nhất, 4 đào mỏ vàng; log kho sau 115 s
if (location.hash.includes("work")) {
  const fs = army.list.filter((u) => u.role === "farmer");
  const count = (k) => gather.nodes.filter((n) => n.kind === k).length;
  setTimeout(() => {
    const tree = gather.nodes.filter((n) => n.kind === "tree").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], gold = gather.nodes.find((n) => n.kind === "gold");
    console.log(`PROBE work nodes tree ${count("tree")} stone ${count("stone")} gold ${count("gold")}`);
    if (tree) gather.assign(fs.slice(0, 4), tree);
    if (gold) gather.assign(fs.slice(4, 8), gold);
  }, 25000);
  setTimeout(() => console.log(`PROBE work res ${document.getElementById("res").textContent.replace(/\s+/g, " ")} | ${fs.slice(0, 8).map((u) => gather.info(u)).join(" | ")}`), 115000);
}
// |build (chạy thử): thêm gỗ đá, 8 nông dân đặt chòi + ruộng + kho gần làng; log tiến độ 60 s sau, chụp ảnh (thêm |shot)
if (location.hash.includes("build")) {
  const fs = army.list.filter((u) => u.role === "farmer");
  const near = (key, x0, z0) => { for (let r = 0; r < 60; r += 3) for (let a = 0; a < 6.28; a += 0.5) { const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (build.fits(key, x, z, 0)) return [x, z]; } return null; };
  setTimeout(() => {
    bank.refund({ wood: 500, stone: 200 });
    const out = [["house", 26, 22, fs.slice(0, 3)], ["field", 36, 46, fs.slice(3, 6)], ["store", -40, 30, fs.slice(6, 8)]].map(([k, x, z, w]) => {
      const p = near(k, x, z), s = p && build.placeAt(k, p[0], p[1], 0, w);
      return `${k} ${p ? p.map((v) => v.toFixed(0)).join(",") : "no spot"} ${s ? "ok" : "fail"}`;
    });
    build.upgrade(build.hall);
    console.log(`PROBE build place ${out.join(" | ")} · hall ${build.hall?.bkey} lv ${build.hallLevel} pop ${build.popMax()}`);
  }, 20000);
  setTimeout(() => console.log(`PROBE build after ${build.list.map((u) => `${u.bkey}:${u.site ? Math.round(u.progress * 100) + "%" : "xong"}`).join(" ")} · hall lv ${build.hallLevel} · pop ${build.popMax()} · ${document.getElementById("res").textContent.replace(/\s+/g, " ")}`), 75000);
}
// |train (chạy thử): nhà chính sinh 2 nông dân (điểm tập trung: cây gần nhất -> tự đi chặt), 8 nông dân xây doanh trại rồi sinh 2 lính giáo
if (location.hash.includes("train")) {
  const fs = army.list.filter((u) => u.role === "farmer"), n0 = army.list.length;
  let bar = null;
  setTimeout(() => {
    bank.refund({ food: 400, wood: 300, stone: 100 });
    const tree = gather.nodes.filter((n) => n.kind === "tree").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    prod.setRally(build.hall, posOf(tree), tree);
    prod.train(build.hall, "farmer"); prod.train(build.hall, "farmer");
    for (let r = 0; r < 60 && !bar; r += 3) for (let a = 0; a < 6.28 && !bar; a += 0.5) bar = build.placeAt("barracks", 30 + Math.cos(a) * r, 20 + Math.sin(a) * r, 0, fs);
    console.log(`PROBE train start barracks ${bar ? "ok" : "fail"} queue ${build.hall.queue.length}`);
  }, 20000);
  setTimeout(() => { const ok = bar && !bar.site && prod.train(bar, "spearman") && prod.train(bar, "spearman"); console.log(`PROBE train barracks ${bar?.site ? Math.round(bar.progress * 100) + "%" : "xong"} spear ${ok}`); }, 70000);
  setTimeout(() => {
    const nu = army.list.slice(n0).filter((u) => u.kind !== "building");
    console.log(`PROBE train new ${nu.map((u) => `${u.ukey}:${gather.info(u) || (u.path.length ? "đi" : "đứng")}`).join(" | ")} · pop ${prod.pop()}/${build.popMax()}`);
  }, 110000);
}
// |nongdan (chạy thử): nông dân nam / nữ Mixamo - nút sinh 2 loại; cả nhóm lẫn bấm bụi linh thảo -> nữ hái, nam sang cây gần nhất;
// dịch chuyển tới chỗ làm (headless chậm), 1 người đầy tay -> vác về; in động tác / dụng cụ / bó đồ
if (location.hash.includes("nongdan")) setTimeout(() => {
  const fs = army.list.filter((u) => u.role === "farmer" && u.owner === "player" && !u.dead);
  const tag = (u) => `${u.gender}${u.obj.userData.peasant ? "*" : ""}`;
  console.log(`PROBE nd farmers ${fs.map(tag).join(",")} · hall ${prod.trainable(build.hall).join(",")} · ai ${army.list.filter((u) => u.owner !== "player" && u.role === "farmer" && !u.dead).map(tag).join(",")}`);
  const Q = fs[0].root.position, dQ = (n) => Math.hypot(n.x - Q.x, n.z - Q.z);
  const tree = gather.nodes.filter((n) => n.kind === "tree").sort((a, b) => dQ(a) - dQ(b))[0];
  const ho = new THREE.Object3D(); ho.position.set(tree.x + 12, land.heightAt(tree.x + 12, tree.z), tree.z); stage.scene.add(ho);
  gather.addNode("herb", ho, { amount: 50, r: 0.6 });                // bụi linh thảo giả cạnh cây
  gather.assign(fs, tree);
  console.log(`PROBE nd giao ${fs.map((u) => tag(u) + ":" + (u.job?.node?.kind ?? "-")).join(" ")}`);
  fs.forEach((u) => { if (u.job) { u.root.position.set(u.job.at.x, land.heightAt(u.job.at.x, u.job.at.z), u.job.at.z); u.path = []; } });
  const full = fs.find((u) => u.gender === "m" && u.job?.node?.kind === "tree");
  setTimeout(() => { if (full) { full.job.carry = 9.99; full.job.res = "wood"; } }, 8000);
  setTimeout(() => {
    console.log(`PROBE nd lam ${fs.map((u) => `${tag(u)}:${u.job?.phase}/${u.obj.userData.peasant?.clip}/t${u.obj.userData.peasant?.tool}/c${u.obj.userData.peasant?.carry} x${gather.jobMul ? "" : ""}${(u.job?.carry ?? 0).toFixed(2)}`).join(" | ")}`);
    console.log("PROBE nd XONG");
  }, 30000);
}, 40000);
// |erikathu (chạy thử): Thần xạ dùng mô hình Erika (hero_erika.js) - in tướng nào là Erika, thả 1 con sói gần cho bắn
if (location.hash.includes("erikathu")) setTimeout(() => {
  const es = army.list.filter((u) => u.obj.userData.erika);
  console.log(`PROBE erika tướng ${army.list.filter((u) => u.hero).map((u) => u.name + (u.obj.userData.erika ? "*" : "") + "@" + u.owner).join(", ")}`);
  const e = es[0];
  if (e) {
    const w = makeUnit("wolf", { scene: stage.scene, units: army, heightAt: land.heightAt, x: e.root.position.x + 14, z: e.root.position.z, seed: 9, owner: e.owner === "player" ? "ai9" : "player" });
    combat.attack([e], w);
    setTimeout(() => console.log(`PROBE erika bắn sói hp ${Math.round(w.hp)}/${w.maxHp} dead ${w.dead} · Erika ${e.hp}/${e.maxHp}`), 40000);
  }
  setTimeout(() => console.log("PROBE erika XONG"), 42000);
}, 30000);
// |vongthu (chạy thử): lối đi trên vòng tường 122 m - số khúc / bậc thang; 4 lính đứng gần 1 bậc thang, leo lên rồi đi dọc tường 25 m (qua các đỉnh gấp)
if (location.hash.includes("vongthu")) setTimeout(() => {
  const ring = rampart.sections.filter((sec) => sec.L.length > 2);
  console.log(`PROBE vong khúc ${ring.length} (${ring.map((sec) => Math.round(sec.span) + "m/" + sec.stairs.length + "bậc").join(", ")}) walkable ${ring.map((sec) => +rampart.walkable(sec)).join("")}`);
  const sec = ring.find((q) => q.stairs.length && rampart.walkable(q)); if (!sec) return;
  const st = sec.stairs[0], P = st.u.root.position, sol = army.list.filter((u) => u.owner === "player" && u.role === "soldier" && !u.dead).slice(0, 4);
  sol.forEach((u, i) => { u.root.position.set(P.x + i * 0.8, land.heightAt(P.x, P.z), P.z); u.ground = u.root.position.y; u.path = []; u.target = null; });
  const t1 = Math.min(sec.span - 2, st.s + 25), g = sec.L.find((q) => t1 <= q.s0 + q.len) ?? sec.L.at(-1);
  const goal = new THREE.Vector3(g.x + g.ux * (t1 - g.s0), 0, g.z + g.uz * (t1 - g.s0));
  rampart.up(sol, sec, goal);
  const rep = (tag) => console.log(`PROBE vong ${tag} ` + sol.map((u) => `${u.lane ? "TREN" : "duoi"} ${u.wall?.stage ?? "-"} y${u.root.position.y.toFixed(1)} cách đích ${Math.round(Math.hypot(u.root.position.x - goal.x, u.root.position.z - goal.z))}`).join(" | "));
  setTimeout(() => rep("120s"), 120000);
  setTimeout(() => { rep("260s"); console.log(`PROBE vong top ${sec.segs.map((w) => (w.root.position.y + WALL_H[w.level]).toFixed(1)).slice(0, 3)}`); console.log("PROBE vong XONG"); }, 260000);
}, 35000);
// |onithu (chạy thử): Quỷ Cơ - lưới nào đang hiện (kiếm đỏ / đao lưng / đao tay) lúc thường, lúc chém, 8 s sau
if (location.hash.includes("onithu")) setTimeout(() => {
  const H = HERO?.heroes.find((h) => h.kit === "oni" || h.key === "oni") ?? HERO?.cur;
  const vis = () => { const o = {}; H.root.traverse((m) => { if (m.isMesh && /^oni_(kiem_do|khopesh)/.test(m.name)) o[m.name] = m.layers.mask === 1 ? "HIEN" : "an"; }); return JSON.stringify(o); };
  console.log("PROBE oni thường " + vis());
  H.click?.();
  setTimeout(() => console.log("PROBE oni chém " + vis()), 1500);
  setTimeout(() => { console.log("PROBE oni 8s " + vis()); console.log("PROBE oni XONG"); }, 14000);
}, 30000);
// |rpgthu (chạy thử): nhập vai V, giữ W 15 s rồi Shift+W 15 s - log quãng đi, U.drive, tốc
if (location.hash.includes("rpgthu")) setTimeout(() => {
  const kd = (code, type = "keydown") => window.dispatchEvent(new KeyboardEvent(type, { code, key: code.replace("Key", "").toLowerCase(), bubbles: true }));
  const H = HERO?.cur, P0 = H?.root.position.clone();
  if (!H) { console.log("PROBE rpg không có tướng"); return; }
  const log = (tag) => { const U = H.unit ?? army.list.find((u) => u.root === H.root); console.log(`PROBE rpg ${tag} state ${JSON.stringify(H.A?.state)} busy ${H.S?.busy} base ${H.A?.base} đi ${H.root.position.distanceTo(P0).toFixed(2)} m · drive ${JSON.stringify(U?.drive)} · lane ${!!U?.lane} · task ${JSON.stringify(U?.task)} · held ${U?.held} · cam ${HERO.cam?.active ?? "?"} · keys ${[...(HERO.keys ?? [])]}`); };
  kd("KeyV"); kd("KeyV", "keyup"); log("V");
  setTimeout(() => { kd("KeyW"); log("W bấm"); }, 2000);
  setTimeout(() => { log("W 15s"); P0.copy(H.root.position); kd("ShiftLeft"); }, 17000);
  setTimeout(() => { log("ShiftW 15s"); kd("KeyW", "keyup"); kd("ShiftLeft", "keyup"); console.log("PROBE rpg XONG"); }, 32000);
}, 30000);
// |cungthu (chạy thử): lính cung thủ Erika (archer_crowd.js) - đếm cung thủ mới / cũ mỗi phe, thả 1 sói trước 1 cung thủ gác cho bắn
if (location.hash.includes("cungthu")) setTimeout(() => {
  const ar = army.list.filter((u) => u.ukey === "archer" && !u.dead);
  console.log(`PROBE cung ${ar.map((u) => (u.owner === "player" ? "p" : "m") + (u.obj.userData.archer ? "*" : "")).join(",")} · crowd ${JSON.stringify(ARC?.stats)}`);
  const e = ar.find((u) => u.owner === "player");
  if (e) {
    const w = makeUnit("wolf", { scene: stage.scene, units: army, heightAt: land.heightAt, x: e.root.position.x + 12, z: e.root.position.z, seed: 9, owner: "ai9" });
    combat.attack([e], w);
    setTimeout(() => console.log(`PROBE cung bắn sói hp ${Math.round(w.hp)}/${w.maxHp} dead ${w.dead} · clip ${e.obj.userData.archer?.clip}`), 25000);
  }
  setTimeout(() => console.log("PROBE cung XONG"), 27000);
}, 30000);
// |fortthu (chạy thử): lính gác, cấp tường / cổng / tháp, rừng gỗ; thả 3 giặc ngoài cổng bắc -> cổng phải đóng, giặc chuyển sang đập cổng
if (location.hash.includes("fortthu")) setTimeout(() => {
  const lv = FIXED.filter((u) => ["wall", "gate", "tower"].includes(u.bkey)).map((u) => u.bkey[0] + u.level).join("");
  const trees = allNodes.filter((n) => n.kind === "tree" && Math.hypot(n.x + 62, n.z - 40) < 30).length;
  const g = FIXED.filter((u) => u.bkey === "gate" && u.inner).sort((a, b) => b.root.position.z - a.root.position.z)[0] ?? FIXED.find((u) => u.bkey === "gate"), P = g.root.position, L = Math.hypot(P.x, P.z);
  const inn = FIXED.filter((u) => Math.abs(Math.hypot(u.root.position.x, u.root.position.z) - 122) < 9), cnt = (k) => inn.filter((u) => u.bkey === k).length;
  console.log(`PROBE fort guards ${FG.guards.length} pop ${prod.pop()} rung ${trees} vong wall ${cnt("wall")} gate ${cnt("gate")} ${inn.filter((u) => u.bkey === "gate").map((u) => Math.round(Math.atan2(u.root.position.z, u.root.position.x) * 57.3)).join("/")} tower ${cnt("tower")} lv ${[...new Set(inn.map((u) => u.level))]} gacCong ${FG.guards.map((u) => Math.round(Math.hypot(u.post[0], u.post[1]))).join(",")}`);
  const foes = [0, 1, 2].map((i) => { const x = P.x * (L + 28) / L + (i - 1) * 3, z = P.z * (L + 28) / L; const u = makeUnit("swordsman", { scene: stage.scene, units: army, heightAt: land.heightAt, x, z, seed: 9000 + i, owner: "enemy", tribe }); combat.attack([u], build.hall); return u; });
  setTimeout(() => {
    const out = new THREE.Vector3(P.x * (L + 20) / L, 0, P.z * (L + 20) / L);
    const gt = region.greens?.trees ?? [], near = gt.filter((t) => Math.hypot(t.position.x + 62, t.position.z - 40) < 30).length;
    console.log(`PROBE fort rung2 nodes ${allNodes.filter((n) => n.kind === "tree" && Math.hypot(n.x + 62, n.z - 40) < 30).length} greens ${near}/${gt.length} pop ${prod.pop()} nonguard ${army.list.filter((u) => u.owner === "player" && !u.dead && u.kind !== "building" && !u.garrison).map((u) => u.ukey ?? (u.hero ? "hero" : "?")).join(",")}`);
    console.log(`PROBE fort closed ${!!g.closed} name ${g.name} siege ${build.hall.siegeTarget?.(out) === g} foeTargets ${foes.map((u) => u.target?.bkey ?? "-").join(",")} path ${nav.findPath(out, new THREE.Vector3(0, 0, 0), 1) ? "co" : "khong"}`);
  }, 9000);
  setTimeout(() => console.log(`PROBE fort rung3 nodes ${allNodes.filter((n) => n.kind === "tree" && Math.hypot(n.x + 62, n.z - 40) < 34).length} gate ${g.closed ? "dong" : "mo"} ${Math.round(g.hp)}/${g.maxHp} foes ${foes.map((u) => Math.round(u.hp) + "/" + u.maxHp + "@" + Math.round(u.root.position.distanceTo(P))).join(",")} towers ${FIXED.filter((t) => t.bkey === "tower").map((t) => (t.target ? "ban" : "-") + Math.round(t.root.position.distanceTo(P))).join(",")} guards ${FG.guards.filter((u) => u.target).length} t ${Math.round(performance.now() / 1000)}`), 120000);
}, 12000);
// |aifort (chạy thử): thành Thiết Vương quốc có tường / cổng / tháp / lính gác
if (location.hash.includes("aifort")) setTimeout(() => {
  if (!AIK?.build) { console.log("PROBE aifort khong co AIK"); return; }
  const L = AIK.build.list, c = (k) => L.filter((u) => u.bkey === k).length;
  console.log(`PROBE aifort site ${AIK.site.x.toFixed(0)},${AIK.site.z.toFixed(0)} wall ${c("wall")} gate ${c("gate")} tower ${c("tower")} lv ${[...new Set(L.filter((u) => ["wall", "gate", "tower"].includes(u.bkey)).map((u) => u.level))]} guards ${AIK.fort.guards.length} hall ${AIK.build.hall?.maxHp}`);
  const fr = () => army.list.filter((u) => u.owner === AIK.owner && u.role === "farmer" && !u.dead).map((u) => Math.round(Math.hypot(u.root.position.x - AIK.site.x, u.root.position.z - AIK.site.z)) + ":" + (gather.info(u) || AIK.build.info(u) || "ranh").slice(0, 14)).join(" | ");
  setTimeout(() => console.log(`PROBE aifort1 ${fr()} res ${JSON.stringify(AIK.bank.state)} t ${Math.round(performance.now() / 1000)}`), 20000);
  setTimeout(() => console.log(`PROBE aifort2 ${fr()} res ${JSON.stringify(AIK.bank.state)} t ${Math.round(performance.now() / 1000)}`), 90000);
}, 15000);
// |hallfall (chạy thử): nhà chính bị phá -> 5 s sau có nền nhà chính mới (xây lại), dân số chỉ 30; nhà chính có bắn tên
if (location.hash.includes("hallfall")) setTimeout(() => {
  const h0 = build.hall;
  console.log(`PROBE hall hp ${h0.maxHp} atk ${h0.atkSpec?.dmg}/${h0.atkSpec?.range} pop ${build.popMax()}`);
  combat.kill(h0, null);
  setTimeout(() => console.log(`PROBE hallfall new ${build.hall !== h0} site ${build.hall.site} hp ${Math.round(build.hall.hp)}/${build.hall.maxHp} pop ${build.popMax()} foot ${build.hall.foot ?? "-"}`), 7000);
}, 12000);
// |seal (chạy thử): đường từ làng ra 8 hướng ngoài vòng trụ đá - phải đi qua 2 cổng (chỗ cắt vòng 130-200 m nằm ở khe bắc / nam)
if (location.hash.includes("seal")) setTimeout(() => {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, to = new THREE.Vector3(Math.cos(a) * 240, 0, Math.sin(a) * 240), p = nav.findPath(new THREE.Vector3(0, 0, 20), to, 1);
    const pts = []; if (p) [new THREE.Vector3(0, 0, 20), ...p].forEach((q, i, A) => { if (!i) return; for (let t = 0; t < 1; t += 0.02) pts.push(A[i - 1].clone().lerp(q, t)); });
    const cross = pts.filter((q) => { const r = Math.hypot(q.x, q.z); return r > 135 && r < 190; }).map((q) => Math.atan2(q.z, q.x));
    const leak = cross.filter((c) => Math.min(Math.abs(Math.atan2(Math.sin(c - Math.PI / 2), Math.cos(c - Math.PI / 2))), Math.abs(Math.atan2(Math.sin(c + Math.PI / 2), Math.cos(c + Math.PI / 2)))) > 0.45);
    out.push(`${k}:${p ? p.length : "null"}${leak.length ? " LEAK " + leak.map((c) => c.toFixed(2)).join(",") : ""}`);
  }
  console.log(`PROBE seal ${out.join(" | ")}`);
}, 15000);
// |wall (chạy thử, theo thời gian trong game): nâng nhà chính -> nâng tường cấp 2 -> 6 lính đứng gần, leo lên giữa nửa tường bắc;
// log độ cao so với đất + chụp ảnh khi đang trên tường, rồi cho xuống đi về sân
let wallShot = !location.hash.includes("wall");
if (location.hash.includes("wall")) {
  const sol = army.list.filter((u) => u.role === "soldier"), sec = rampart.sections[0];
  const [mx, mz] = [(sec.a[0] + sec.b[0]) / 2, (sec.a[1] + sec.b[1]) / 2];
  const log = (tag) => console.log(`PROBE wall ${tag} ${sol.map((u) => `${u.wall?.stage ?? "-"}:${u.root.position.x.toFixed(0)},${u.root.position.z.toFixed(0)} y${(u.ground - land.heightAt(u.root.position.x, u.root.position.z)).toFixed(1)}`).join(" | ")}`);
  let step = 0, T = 0, T1 = 0;
  stage.onFrame((dt) => {
    T += dt;
    if (step === 0 && T > 3) { step = 1; bank.refund({ food: 1000, wood: 1000, stone: 1000, gold: 500 }); build.upgrade(build.hall); }
    else if (step === 1 && build.hallLevel >= 2) { step = 2; build.upgrade(build.list.find((u) => u.bkey === "wall")); console.log(`PROBE wall hall lv 2 at ${T.toFixed(0)}s`); }
    else if (step === 2 && rampart.walkable(sec) && !stairsDirty) {
      step = 3; T1 = T;
      console.log(`PROBE wall walkable at ${T.toFixed(0)}s stairs ${rampart.stairs.length} H ${rampart.stairsH()}`);
      sol.forEach((u, k) => { const x = mx - sec.nx * 14 + k * 1.5, z = mz - sec.nz * 14; u.root.position.set(x, land.heightAt(x, z) + u.lift, z); u.ground = land.heightAt(x, z); });
      rightClick({ sel: sol, unit: sec.segs[Math.floor(sec.segs.length / 2)], obj: null, point: new THREE.Vector3(mx, 0, mz) });
    } else if (step === 3 && T - T1 > 30) {
      step = 4; T1 = T; log("up"); wallShot = true;
      const u = sol[0], P = u.root.position, w = u.wall, f = (p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      console.log(`PROBE wall dbg pos ${f(P)} path ${u.path.map(f).join(" ")} free ${u.lane?.free(P.x, P.z)} free0 ${u.path[0] ? u.lane?.free(u.path[0].x, u.path[0].z) : "-"} st ${f(w.st.u.root.position)} rot ${w.st.u.root.rotation.y.toFixed(2)} sec n ${sec.nx.toFixed(2)},${sec.nz.toFixed(2)} task ${JSON.stringify(u.task)} v ${u.v.toFixed(2)}`);
    }
    else if (step === 4 && T - T1 > 8) { step = 5; T1 = T; go(sol, new THREE.Vector3(0, 0, 40)); }
    else if (step === 5 && T - T1 > 40) {
      step = 6; log("down");
      sol.filter((u) => u.wall).forEach((u) => { const P = u.root.position, f = (p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`; console.log(`PROBE wall stuck ${f(P)} path ${u.path.map(f).join(" ")} free ${u.lane?.free(P.x, P.z)} v ${u.v.toFixed(2)} rot ${u.root.rotation.y.toFixed(2)} stun ${u.stunT} stuck ${u.stuck.toFixed(2)}`); });
    }
  });
}
// |mapimg (chạy thử): ảnh cả map 2,6 km nhìn từ trên (nước, núi, độ cao, đường, ô bị chặn trên lưới đường đi tô đỏ nhạt) -> log
if (location.hash.includes("mapimg")) setTimeout(() => {
  const S = 520, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), im = g.createImageData(S, S);
  for (let k = 0; k < S; k++) for (let i = 0; i < S; i++) {
    const x = ((i + 0.5) / S - 0.5) * WORLD, z = ((k + 0.5) / S - 0.5) * WORLD, h = land.heightAt(x, z), l = Math.max(0.4, Math.min(1.6, 1 + h / 120));
    let col = land.isWater(x, z) ? [50, 90, 140] : land.slopeAt(x, z) > 0.6 ? [120 * l, 115 * l, 105 * l] : [80 * l, 130 * l, 60 * l];
    if (nav.isBlocked(x, z)) col = [col[0] * 0.6 + 100, col[1] * 0.6, col[2] * 0.6];
    im.data.set([col[0], col[1], col[2], 255], (k * S + i) * 4);
  }
  g.putImageData(im, 0, 0);
  g.strokeStyle = "#e0c080"; g.lineWidth = 2;
  region.paths.forEach((pts) => { g.beginPath(); pts.forEach(([x, z], j) => { const px = (x / WORLD + 0.5) * S, py = (z / WORLD + 0.5) * S; j ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); });
  console.log("PROBE shot " + c.toDataURL("image/jpeg", 0.85));
}, 8000);
// |shot: chụp khung hình (đợi dựng xong) + đo FPS
if (location.hash.includes("shot")) {
  let n = 0, tA = 0;
  stage.onFrame(() => {
    if (queue.left || !wallShot || (location.hash.includes("build") && performance.now() - t0 < 78000)) return;
    n++;
    if (n === 90) {
      const r = stage.renderer; r.render(stage.scene, stage.camera);
      console.log("PROBE shot " + r.domElement.toDataURL("image/jpeg", 0.8));
      tA = performance.now();
    }
    if (n === 390) { const i = stage.renderer.info.render; console.log(`PROBE fps ${(300000 / (performance.now() - tA)).toFixed(1)} calls ${i.calls} tris ${i.triangles}`); }
  });
}
