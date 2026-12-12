// Xây nhà / tường / tháp + nâng cấp cho map chiến thuật. Nhà là quân loại "building" (units.js): chọn được, có máu, bị phá được.
//   const build = createBuild({ scene, units, nav, heightAt, isWater, bank, gather, fow, lod, bounds, onChange });
//   build.add(key, obj, { level, done, keep }) -> nhà có sẵn (vd nhà chính của làng) · keep: giữ nguyên hình (không thay bằng hình của tộc)
//   onModel(u, "add" | "swap"): mỗi khi đặt nhà mới / thay hình nhà (lên cấp) - vd dọn cỏ chỗ đặt, vẽ bóng cho hình mới
//   build.beginPlace(key, workers)  -> bóng mờ đi theo chuột (xanh: đặt được, đỏ: vướng) · chuột trái: đặt · chuột phải / Esc: thôi
//                                       R: xoay 90° · giữ Shift: đặt tiếp nhà cùng loại
//   build.beginWall(workers)        -> bấm điểm đầu, bấm điểm cuối: tường đi thẳng từ đầu tới cuối (mỗi đoạn 6 m)
//   build.pointer(e, point) / build.hover(point) / build.key(e)   (rts_input.js gọi; trả true nếu đã dùng)
//   build.assign(workers, site)     -> nông dân tới xây tiếp / sửa nhà
//   build.upgradeInfo(u) / build.upgrade(u)   -> nâng cấp (tường / cổng: cả tường cùng cấp nâng một lượt)
//   build.hallLevel · build.popMax() · build.list · build.update(dt, t) · build.info(u)
//   Mỗi nhà: u.bkey, u.level, u.site (đang xây), u.progress 0..1, u.upgrading { t, dur }
//   Nhiều phe: createBuild({ ..., owner: "ai1", tribe }) -> nhà của tộc máy (tên, màu cờ / mái theo bộ tộc - tribes.js)
//   build.placeAt(key, x, z, rot, workers) -> đặt nhà ngay không cần chuột (tộc máy) · build.hall -> nhà chính
//   build.menuKeys -> các loại nhà phe này xây được · build.viOf(key) -> tên nhà theo bộ tộc
//   BUILDINGS[key].snap(x, z) -> { x, z, rot, ok }: nhà tự hút vào chỗ riêng lúc đặt (vd bậc thang sát tường thành - rampart.js), bỏ qua fits
//   BUILDINGS[key].snap(x, z) -> { x, z, rot, ok }: nhà tự hút vào chỗ riêng lúc đặt (vd bậc thang sát tường thành - rampart.js), bỏ qua fits
//   Nhà tu tiên: Luyện Đan Phòng (alchemy), Luyện Khí Các (forge), ruộng linh thảo (herbfield) - cultivation.js lo luyện đan / rèn pháp bảo
import { THREE } from "../../lib3d/core.js";
import { hut } from "./village.js";
import { field, storehouse } from "./resources.js";
import { barracks, archeryRange, stable, beastPen, smithy, garage, tower, wallPiece, gate, hallDecor, scaffold } from "./fort.js";
import { alchemyHall, artifactPavilion, herbField } from "./xianxia.js";
import { apothecary } from "../../lib3d/kientruc.js";

const WALL_SEG = 6;
// hp / atk theo cấp: mảng [_, cấp 1, cấp 2, ...]
export const BUILDINGS = {
  hall:     { vi: "Nhà chính", icon: "🏛️", size: [18, 12], hp: [0, 5200, 6600, 8400, 10000, 12000], drop: true, maxLevel: 5, time: 60,   // 2026-11-21: máu x3,5 (bị phá quá dễ)
              atk: [null, { dmg: 10, range: 26 }, { dmg: 13, range: 27 }, { dmg: 16, range: 28 }, { dmg: 20, range: 30 }, { dmg: 25, range: 32 }],   // lính trong nhà chính bắn tên ra
              levels: [null, null, { cost: { food: 200, wood: 200 }, time: 30 }, { cost: { food: 300, wood: 300, stone: 150 }, time: 40 },
                { cost: { food: 400, wood: 400, stone: 300, gold: 200 }, time: 50 }, { cost: { food: 600, wood: 500, stone: 400, gold: 400 }, time: 60 }],
              names: ["", "Làng", "Xóm", "Thị trấn", "Thành", "Thành phố"] },
  house:    { vi: "Chòi", icon: "🏡", make: (lv, s) => hut({ seed: s }), size: [7, 7], cost: { wood: 30 }, time: 12, hp: 250, pop: 5, req: 1, tip: "+5 chỗ ở cho quân" },
  field:    { vi: "Ruộng", icon: "🌾", make: (lv, s) => field({ seed: s }), size: [14, 10], cost: { wood: 60 }, time: 10, hp: 150, req: 1, walk: true, tip: "Nông dân gieo, chăm, gặt lúa" },
  store:    { vi: "Kho", icon: "📦", make: () => storehouse(), size: [8, 6], cost: { wood: 100 }, time: 20, hp: 450, drop: true, req: 1, tip: "Nơi nông dân nộp đồ (xây gần mỏ, rừng, ruộng)" },
  barracks: { vi: "Doanh trại", icon: "⚔️", make: barracks, size: [15, 10], cost: { wood: 150, stone: 30 }, time: 30, hp: 900, req: 1, tip: "Lính giáo, lính khiên kiếm" },
  range:    { vi: "Trường bắn", icon: "🎯", make: archeryRange, size: [13, 9], cost: { wood: 140 }, time: 30, hp: 700, req: 2, tip: "Cung thủ, kiểm lâm" },
  pen:      { vi: "Chuồng thú", icon: "🐾", make: beastPen, size: [14, 14], cost: { wood: 150, stone: 50 }, time: 30, hp: 700, req: 2, tip: "Nuôi sói, sư tử, tê giác, voi" },
  smithy:   { vi: "Lò rèn", icon: "⚒️", make: smithy, size: [10, 8], cost: { wood: 120, stone: 80 }, time: 30, hp: 800, req: 2, tip: "Rèn vũ khí, rèn giáp cho lính" },
  stable:   { vi: "Chuồng ngựa", icon: "🐎", make: stable, size: [14, 13], cost: { wood: 160, gold: 60 }, time: 35, hp: 800, req: 3, tip: "Kỵ binh" },
  tower:    { vi: "Tháp", icon: "🗼", make: (lv) => tower(lv), size: [4, 4], cost: { wood: 80, stone: 40 }, time: 25, hp: [0, 500, 900, 1300], req: 1, maxLevel: 3,
              levels: [null, null, { cost: { stone: 100 }, time: 20, req: 3 }, { cost: { stone: 120, gold: 60 }, time: 25, req: 4 }],
              atk: [null, { dmg: 12, range: 24, cd: 1.2 }, { dmg: 16, range: 28, cd: 1.1 }, { dmg: 30, range: 34, cd: 1.6 }], tip: "Tự bắn thú dữ / địch tới gần" },
  wall:     { vi: "Tường", icon: "🧱", make: (lv, s, len) => wallPiece(lv, len, s), cost: { wood: 6 }, time: 6, hp: [0, 300, 900, 1600], req: 1, maxLevel: 3, wall: true,
              levels: [null, null, { cost: { stone: 8 }, time: 15, req: 3 }, { cost: { stone: 12 }, time: 20, req: 4 }], thick: [0, 0.9, 1.4, 2.2], tip: "Bấm điểm đầu rồi điểm cuối · mỗi đoạn 6 m" },
  gate:     { vi: "Cổng", icon: "🚪", make: (lv) => gate(lv, 10), size: [12, 2.5], cost: { wood: 20 }, time: 10, hp: [0, 500, 1300, 2200], req: 1, maxLevel: 3, walk: true,
              levels: [null, null, { cost: { stone: 40 }, time: 15, req: 3 }, { cost: { stone: 60 }, time: 20, req: 4 }], tip: "Quân mình đi qua được" },
  garage:   { vi: "Bãi xe", icon: "🅿️", make: garage, size: [6, 4], cost: { wood: 100, stone: 100 }, time: 30, hp: 800, req: 5, tip: "Mua xe jeep, xe tải, xe buýt" },
  herbfield: { vi: "Ruộng linh thảo", icon: "🌿", make: (lv, s) => herbField({ seed: s }), size: [11, 9], cost: { wood: 80, gold: 40 }, time: 15, hp: 150, req: 2, walk: true, tip: "Trồng linh thảo để luyện đan (mọc chậm)" },
  alchemy:  { vi: "Luyện Đan Phòng", icon: "⚗️", make: alchemyHall, size: [11, 13], cost: { wood: 180, stone: 120, gold: 60 }, time: 40, hp: 900, req: 2, tip: "Luyện đan: Trúc Cơ Đan, Kết Kim Đan... để anh hùng đột phá" },
  forge:    { vi: "Luyện Khí Các", icon: "🗡️", make: artifactPavilion, size: [9, 9], cost: { wood: 150, stone: 200, gold: 120 }, time: 45, hp: 1000, req: 3, tip: "Rèn pháp bảo cho anh hùng: phi kiếm, hồ lô lửa, khiên linh quang, chuông" },
};
BUILDINGS.shop = { vi: "Dược Phường", icon: "🏮", make: (lv, s) => apothecary(s), size: [10, 9], cost: { wood: 120, stone: 40 }, time: 25, hp: 700, req: 1,
  tip: "Tiệm thuốc: mua bình máu, bình linh lực bằng vàng cho tướng (uống: phím 5 / 6 khi nhập vai)" };
export const BUILD_MENU = ["house", "field", "store", "shop", "barracks", "range", "pen", "smithy", "stable", "tower", "wall", "gate", "garage", "herbfield", "alchemy", "forge"];
const FIELDS = { field: {}, herbfield: { res: "herb", grow: 90, crop: 12 } };
const hpOf = (T, lv) => (Array.isArray(T.hp) ? T.hp[lv] : T.hp);
const rotFor = (dx, dz) => -Math.atan2(dz, dx);                  // xoay để trục x của vật chạy theo hướng (dx, dz)

export function createBuild({ scene, units, nav, heightAt, isWater = () => false, bank, gather, fow = null, lod = null, bounds = 1500, onChange = null, onComplete = null, onModel = null, owner = "player", tribe = null, rebuildHall = owner === "player" }) {
  const list = [];
  let hall = null, seed = owner === "player" ? 1 : 900 + owner.charCodeAt(2) * 300;
  const changed = () => onChange && onChange();
  const viOf = (key) => tribe?.names?.[key] ?? BUILDINGS[key].vi;
  const iconOf = (key) => tribe?.icons?.[key] ?? BUILDINGS[key].icon;
  const menuKeys = BUILD_MENU.filter((k) => !tribe || tribe.buildMenu.includes(k));
  const own = (key) => tribe?.models?.[key];                    // tộc có hình nhà riêng (vd Vương quốc: nhà cổ trang)
  const makeObj = (key, lv, s, len) => { const m = own(key); if (m) return m(lv, s, len); const o = BUILDINGS[key].make(lv, s, len); tribe?.dress?.(o); return o; };

  // ---------- Chiếm chỗ trên bản đồ đường đi ----------
  function footprint(u) {
    const T = BUILDINGS[u.bkey];
    if (T.wall) return [u.len + 0.2, T.thick[u.level]];
    return u.foot ?? T.size;                                   // u.foot: nhà chính riêng của tộc to dần theo cấp
  }
  function blockNav(u, on) {
    if (!nav) return;
    const T = BUILDINGS[u.bkey], [w, d] = footprint(u), P = u.root.position, rot = u.root.rotation.y;
    const f = on ? nav.block : nav.unblock;
    if (u.bkey === "gate") {                                   // cổng: chỉ chặn 2 trụ 2 bên, giữa đi qua được
      [-1, 1].forEach((s) => { const ox = Math.cos(-rot) * s * (w / 2 - 0.6), oz = Math.sin(-rot) * s * (w / 2 - 0.6); f(P.x + ox, P.z + oz, 1.4, d, rot); });
      return;
    }
    if (T.walk) return;
    f(P.x, P.z, w * 0.92, d * 0.92, rot);
  }

  // ---------- Thêm nhà (có sẵn hoặc vừa đặt) ----------
  function add(key, obj, { level = 1, done = true, len = 0, keep = false, foot = null } = {}) {
    const T = BUILDINGS[key];
    if (!obj.parent) scene.add(obj);
    fow && fow.apply(obj);
    const [w, d] = T.wall ? [len, T.thick[level]] : T.size;
    const u = units.add(obj, { kind: "building", owner, hp: hpOf(T, level), radius: Math.max(w, d) / 2, name: viOf(key), icon: iconOf(key), sight: key === "tower" ? 40 : 25 });
    Object.assign(u, { bkey: key, level, len, site: !done, progress: done ? 1 : 0, w, d });
    if (foot) { u.foot = foot; [u.w, u.d] = foot; }                  // chỗ chiếm riêng (nhà chính dựng lại: hình tộc to theo cấp)
    u.onDeath = () => destroy(u);
    list.push(u);
    if (key === "hall") {
      hall = u; u.name = `${T.vi} · ${T.names[level]}`;
      if (keep) {}                                             // nhà chính của làng đã đúng hình tộc (vd kingdomvillage.js)
      else if (own("hall")) swapModel(u, level);               // thay nhà chính dựng sẵn của làng bằng hình riêng của tộc
      else { setHallDecor(u); tribe?.dress?.(obj); }
    }
    onModel && onModel(u, "add");
    blockNav(u, true);
    if (done) finish(u, true);
    else {
      u.hp = Math.max(1, u.maxHp * 0.1);
      obj.scale.y = 0.08;
      const sc = scaffold(w + 0.6, d + 0.6, Math.min(8, Math.max(3, (T.wall ? 3.5 : 5))));
      sc.position.copy(obj.position); sc.rotation.y = obj.rotation.y;
      scene.add(sc);
      fow && fow.apply(sc);
      u.scaffold = sc;
    }
    return u;
  }
  // nhà chính tự bắn tên (như tháp nhỏ): mũi tên bay ra từ trên mái
  function armHall(u) {
    const A = BUILDINGS.hall.atk[u.level] ?? BUILDINGS.hall.atk[1];
    u.atkSpec = { style: "shoot", vi: "Lính trong nhà bắn tên", icon: "🏹", range: A.range, dmg: A.dmg, cd: 1.15, shot: "arrow", speed: 17 }; u.atk = undefined;
    if (!u.root.userData.muzzle) { const m = new THREE.Object3D(); m.position.y = 7; u.root.add(m); u.root.userData.muzzle = m; }
  }
  function towerAtk(lv) {
    const A = BUILDINGS.tower.atk[lv];
    return { style: "shoot", vi: lv === 3 ? "Bắn nỏ lớn" : "Bắn tên", icon: "🏹", range: A.range, dmg: A.dmg, cd: A.cd, shot: "arrow", speed: lv === 3 ? 22 : 17 };
  }
  // Xây xong (hoặc có sẵn): bật tác dụng của nhà
  function finish(u, quiet = false) {
    const T = BUILDINGS[u.bkey];
    u.site = false; u.progress = 1;
    u.root.scale.y = 1;
    if (u.scaffold) { u.scaffold.removeFromParent(); u.scaffold = null; }
    if (T.drop) gather.addDropoff(u.root, Math.max(...T.size) / 2, owner);
    if (FIELDS[u.bkey]) u.node = gather.addNode("field", u.root, { owner, ...FIELDS[u.bkey] });
    if (u.bkey === "tower") { u.atkSpec = towerAtk(u.level); u.atk = undefined; }
    if (u.bkey === "hall") armHall(u);
    lod && lod.add(u.root);
    if (!quiet) bank.notify(u.bkey === "hall" && u.rebuilt ? "🏛️ Nhà chính đã dựng lại xong - sinh nông dân, tăng dân số lại được" : `✅ Đã xây xong ${viOf(u.bkey)}`);
    bank.refresh();
    onComplete && onComplete(u);
    changed();
  }
  function destroy(u) {
    const i = list.indexOf(u);
    if (i >= 0) list.splice(i, 1);
    blockNav(u, false);
    gather.removeDropoff(u.root);
    if (u.node) gather.removeNode(u.node);
    if (u.scaffold) u.scaffold.removeFromParent();
    lod && lod.remove(u.root);
    bank.notify(`💥 ${viOf(u.bkey)} bị phá!`, "warn");
    if (u === hall && rebuildHall) {                                // làng người chơi chưa thua: 5 s sau hiện nền nhà chính mới, nông dân xây lại (miễn phí)
      const P = u.root.position.clone(), rot = u.root.rotation.y;
      setTimeout(() => {
        if (hall !== u) return;
        const obj = makeObj("hall", 1, seed++);
        obj.position.set(P.x, heightAt(P.x, P.z) - 0.05, P.z); obj.rotation.y = rot;
        const h = add("hall", obj, { level: 1, done: false, keep: true, foot: obj.userData.foot ?? null });
        h.rebuilt = true;
        bank.notify("🏚️ Nhà chính đổ nát! Chọn nông dân, chuột phải vào nền nhà để dựng lại (miễn phí). Chưa xong thì không sinh nông dân, không tăng dân số", "warn");
      }, 5000);
    }
    bank.refresh();
    changed();
  }

  // ---------- Nhà chính: đồ trang trí theo cấp ----------
  function setHallDecor(u) {
    if (u.decor) u.decor.removeFromParent();
    u.decor = hallDecor(u.level);
    u.root.add(u.decor);
    fow && fow.apply(u.decor);
  }
  const hallLevel = () => hall?.level ?? 1;

  // ---------- Dân số ----------
  const hallUp = () => hall && !hall.dead && !hall.site;
  let popBonus = null, onUpgraded = null;                          // gắn từ ngoài (game.js): popBonus() -> thêm chỗ quân (cảnh giới tướng) · onUpgraded(u, cấp) -> nâng cấp xong (thưởng tu vi)
  const popMax = () => (hallUp() ? Math.min(100, 30 + 5 * list.filter((u) => u.bkey === "house" && !u.site).length) : 30) + (popBonus?.() ?? 0);   // mất nhà chính: chòi không tính

  // ---------- Kiểm tra chỗ đặt ----------
  const ghostOk = new THREE.MeshBasicMaterial({ color: 0x5cff7a, transparent: true, opacity: 0.45, depthWrite: false });
  const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.45, depthWrite: false });
  function fits(key, x, z, rot, len = 0) {
    const T = BUILDINGS[key];
    const [w, d] = T.wall ? [len, T.thick[1] + 0.4] : T.size;
    if (Math.abs(x) > bounds || Math.abs(z) > bounds) return false;
    const c = Math.cos(rot), s = Math.sin(rot);
    const h0 = heightAt(x, z);
    for (let a = -0.5; a <= 0.5; a += 0.25) for (let b = -0.5; b <= 0.5; b += 0.25) {
      const lx = a * w, lz = b * d, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      if (isWater(px, pz) || Math.abs(heightAt(px, pz) - h0) > (T.wall ? 2.5 : 1.6)) return false;
      if (!T.walk && nav && nav.isBlocked(px, pz)) return false;
    }
    // không chồng lên nhà khác (kể cả ruộng, cổng - không chặn đường đi)
    for (const o of list) {
      const [ow, od] = footprint(o), dx = o.root.position.x - x, dz = o.root.position.z - z;
      if (Math.hypot(dx, dz) < (Math.hypot(w, d) + Math.hypot(ow, od)) / 2 * 0.72) return false;
    }
    return true;
  }

  // ---------- Chế độ đặt nhà ----------
  let mode = null;                                             // { key, workers, ghost, rot, ok, x, z } | { wall: true, a, ghosts }
  function makeGhost(key, len) {
    const g = makeObj(key, 1, 0, len ?? WALL_SEG);
    g.traverse((m) => { if (m.isMesh) { m.material = ghostOk; m.castShadow = false; m.receiveShadow = false; } });
    scene.add(g);
    return g;
  }
  function setGhost(g, ok) { g.traverse((m) => { if (m.isMesh) m.material = ok ? ghostOk : ghostBad; }); }
  function cancel() {
    if (!mode) return;
    if (mode.ghost) mode.ghost.removeFromParent();
    (mode.ghosts || []).forEach((g) => g.removeFromParent());
    mode = null;
    document.body.classList.remove("placing");
    changed();
  }
  function beginPlace(key, workers) {
    cancel();
    const T = BUILDINGS[key];
    if (hallLevel() < (T.req ?? 1)) { bank.notify(`🔒 Cần nhà chính cấp ${T.req}`, "warn"); return; }
    if (T.wall) return beginWall(workers);
    if (!bank.can(T.cost)) { bank.pay(T.cost); return; }    // báo thiếu gì
    mode = { key, workers: workers.filter((u) => u.role === "farmer"), ghost: makeGhost(key), rot: 0, ok: false };
    mode.ghost.visible = false;
    document.body.classList.add("placing");
    bank.notify(`${iconOf(key)} Chọn chỗ đặt ${viOf(key)} (R: xoay 45°, chuột phải: thôi)`);
    changed();
  }
  function beginWall(workers) {
    cancel();
    if (!bank.can(BUILDINGS.wall.cost)) { bank.pay(BUILDINGS.wall.cost); return; }
    mode = { wall: true, workers: workers.filter((u) => u.role === "farmer"), a: null, ghosts: [], ghost: makeGhost("wall", WALL_SEG), rot: 0 };
    mode.ghost.visible = false;                                    // 1 đoạn tường mờ theo chuột trước khi bấm điểm đầu (R: xoay)
    document.body.classList.add("placing");
    bank.notify("🧱 Bấm điểm đầu rồi điểm cuối để kéo tường · bấm 2 lần cùng chỗ: đặt 1 đoạn · R: xoay đoạn tường · giữ Shift: tường thẳng góc 45° · chuột phải: thôi");
    changed();
  }
  const snap = (v) => Math.round(v);
  let shift = false;                                              // giữ Shift lúc kéo tường: hướng tròn về 0°, 45°, 90°...
  window.addEventListener("keydown", (e) => { if (e.key === "Shift") shift = true; });
  window.addEventListener("keyup", (e) => { if (e.key === "Shift") shift = false; });
  window.addEventListener("blur", () => { shift = false; });
  // các đoạn tường từ a tới b
  function wallPieces(a, b) {
    let dx = b.x - a.x, dz = b.z - a.z;
    const L = Math.hypot(dx, dz);
    if (L < 2) return [];
    if (shift) { const q = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4); dx = Math.cos(q) * L; dz = Math.sin(q) * L; }
    const n = Math.max(1, Math.round(L / WALL_SEG)), len = L / n, rot = rotFor(dx, dz), out = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = a.x + dx * t, z = a.z + dz * t;
      out.push({ x, z, rot, len: len + 0.25, ok: fits("wall", x, z, rot, len) });
    }
    return out;
  }
  function hover(p) {
    if (!mode || !p) return;
    if (mode.wall) {
      if (!mode.a) {
        mode.x = snap(p.x); mode.z = snap(p.z);
        mode.ghost.visible = true;
        mode.ghost.position.set(mode.x, heightAt(mode.x, mode.z), mode.z);
        mode.ghost.rotation.y = mode.rot;
        setGhost(mode.ghost, fits("wall", mode.x, mode.z, mode.rot, WALL_SEG));
        return;
      }
      mode.ghost.visible = false;
      mode.ghosts.forEach((g) => g.removeFromParent());
      mode.pieces = wallPieces(mode.a, p).slice(0, 40);
      mode.ghosts = mode.pieces.map((s) => { const g = makeGhost("wall", s.len); g.position.set(s.x, heightAt(s.x, s.z), s.z); g.rotation.y = s.rot; setGhost(g, s.ok); return g; });
      return;
    }
    const S = BUILDINGS[mode.key].snap?.(p.x, p.z);
    if (S) { mode.x = S.x; mode.z = S.z; mode.rot = S.rot; mode.ok = S.ok; }
    else { mode.x = snap(p.x); mode.z = snap(p.z); mode.ok = fits(mode.key, mode.x, mode.z, mode.rot); }
    mode.ghost.visible = true;
    mode.ghost.position.set(mode.x, heightAt(mode.x, mode.z), mode.z);
    mode.ghost.rotation.y = mode.rot;
    setGhost(mode.ghost, mode.ok);
  }
  function pointer(e, p) {
    if (!mode) return false;
    if (e.button === 2) { cancel(); return true; }
    if (e.button !== 0 || !p) return true;
    if (mode.wall) {
      if (!mode.a) { mode.a = { x: snap(p.x), z: snap(p.z) }; return true; }
      let ok;
      if (Math.hypot(p.x - mode.a.x, p.z - mode.a.z) < 2) {          // bấm lại cùng chỗ: đặt 1 đoạn theo hướng đã xoay
        const { x, z } = mode.a;
        if (!fits("wall", x, z, mode.rot, WALL_SEG)) { bank.notify("Chỗ này không đặt được", "warn"); mode.a = null; return true; }
        ok = [{ x, z, rot: mode.rot, len: WALL_SEG + 0.25 }];
      } else {
        hover(p);
        ok = (mode.pieces || []).filter((s) => s.ok);
      }
      const C = BUILDINGS.wall.cost, sites = [];
      for (const s of ok) {
        if (!bank.can(C)) { bank.notify("Hết gỗ: chỉ xây được một phần tường", "warn"); break; }
        bank.pay(C);
        const obj = makeObj("wall", 1, seed++, s.len);
        obj.position.set(s.x, heightAt(s.x, s.z) - 0.1, s.z); obj.rotation.y = s.rot;
        sites.push(add("wall", obj, { done: false, len: s.len }));
      }
      const w = mode.workers;
      cancel();
      if (sites.length) assign(w, sites[0], sites);
      return true;
    }
    hover(p);
    if (!mode.ok) { bank.notify("Chỗ này không đặt được", "warn"); return true; }
    const T = BUILDINGS[mode.key];
    if (!bank.pay(T.cost)) { cancel(); return true; }
    const obj = makeObj(mode.key, 1, seed++);
    obj.position.set(mode.x, heightAt(mode.x, mode.z) - 0.05, mode.z);
    obj.rotation.y = mode.rot;
    const site = add(mode.key, obj, { done: false });
    const { workers, key } = mode;
    if (e.shiftKey && bank.can(T.cost)) { assign(workers, site, null, true); return true; }   // Shift: đặt tiếp
    cancel();
    assign(workers, site);
    void key;
    return true;
  }
  // Đặt nhà ngay (tộc máy dùng - không có bóng mờ): đủ cấp, đủ tiền, chỗ trống -> công trường + giao thợ
  function placeAt(key, x, z, rot = 0, workers = []) {
    const T = BUILDINGS[key];
    if (T.wall || hallLevel() < (T.req ?? 1) || !bank.can(T.cost) || !fits(key, x, z, rot)) return null;
    bank.pay(T.cost);
    const obj = makeObj(key, 1, seed++);
    obj.position.set(x, heightAt(x, z) - 0.05, z);
    obj.rotation.y = rot;
    const site = add(key, obj, { done: false });
    if (workers.length) assign(workers, site);
    return site;
  }
  function key(e) {
    if (!mode) return false;
    if (e.key === "Escape") { cancel(); return true; }
    if (e.key === "r" || e.key === "R") {                          // xoay 45° (Shift + R: xoay ngược)
      if (mode.wall && mode.a) return true;
      mode.rot += (e.shiftKey ? -1 : 1) * Math.PI / 4;
      if (mode.ghost) { mode.ghost.rotation.y = mode.rot; hover({ x: mode.x ?? 0, z: mode.z ?? 0 }); }
      return true;
    }
    return false;
  }

  // ---------- Nông dân xây ----------
  // queue: các công trình làm lần lượt (đoạn tường); append: thêm vào hàng việc (Shift)
  function assign(workers, site, queue = null, append = false) {
    let n = 0;
    workers.forEach((u, k) => {
      if (u.role !== "farmer" || u.dead || u.inside) return;
      gather.stop(u);
      if (append && u.task?.build) { u.bq.push(site); return; }
      u.task = { build: site };
      u.target = null;
      u.bq = queue ? queue.slice(1) : [];
      u.bphase = "go";
      u.bat = standPoint(site, u, k);
      units.goTo(u, u.bat);
      n++;
    });
    changed();
    return n;
  }
  // Chỗ đứng xây: ngoài mép nhà, phía người thợ đang tới; chỗ đó bị chặn (sát nhà khác, tường...) thì xoay dần sang chỗ trống
  function standPoint(site, u, k = 0) {
    const P = u.root.position, S = site.root.position, rot = site.root.rotation.y;
    const a0 = Math.atan2(P.z - S.z, P.x - S.x) + k * 0.4, w = site.w ?? 4, d = site.d ?? 4;
    const at = (a, extra) => {
      const la = a + rot, cx = Math.cos(la), cz = Math.sin(la), t = Math.min(Math.abs(w / 2 / (cx || 1e-6)), Math.abs(d / 2 / (cz || 1e-6))) + u.r + extra;
      return new THREE.Vector3(S.x + Math.cos(a) * t, 0, S.z + Math.sin(a) * t);
    };
    for (const extra of [2.2, 3.7]) for (let j = 0; j < 16; j++) {
      const p = at(a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.4, extra);
      if (!nav || !nav.isBlocked(p.x, p.z)) return p;
    }
    return at(a0, 2.2);
  }
  const needsWork = (s) => s && !s.dead && (s.site || s.hp < s.maxHp);
  function nextJob(u) {
    while (u.bq && u.bq.length) {
      const s = u.bq.shift();
      if (needsWork(s)) { u.task = { build: s }; u.bphase = "go"; u.bat = standPoint(s, u); units.goTo(u, u.bat); return true; }
    }
    return false;
  }

  // ---------- Nâng cấp ----------
  function family(u) {                                         // tường / cổng: nâng cấp cả loại cùng cấp một lượt
    const T = BUILDINGS[u.bkey];
    if (!T.wall && u.bkey !== "gate") return [u];
    return list.filter((o) => o.bkey === u.bkey && o.level === u.level && !o.site && !o.upgrading);
  }
  function upgradeInfo(u) {
    const T = BUILDINGS[u.bkey];
    if (!T.levels || u.site) return null;
    const next = u.level + 1;
    if (next > (T.maxLevel ?? 1)) return { max: true };
    const L = T.levels[next], fam = family(u), cost = {};
    for (const k in L.cost) cost[k] = L.cost[k] * fam.length;
    const req = u.bkey === "hall" ? 0 : L.req ?? 1;
    const label = u.bkey === "hall" ? `Lên ${T.names[next]}` : `Nâng lên ${T.make ? (T.wall ? ["", "rào gỗ", "tường đá", "tường đá dày"] : u.bkey === "gate" ? ["", "cổng gỗ", "cổng đá", "cổng thành"] : ["", "tháp gỗ", "tháp đá", "tháp nỏ lớn"])[next] : ""}`;
    return { next, cost, time: L.time, req, lock: req > hallLevel() ? `Cần nhà chính cấp ${req}` : u.upgrading ? "Đang nâng cấp" : null, count: fam.length, label };
  }
  function upgrade(u) {
    const I = upgradeInfo(u);
    if (!I || I.max || I.lock) return false;
    if (!bank.pay(I.cost)) return false;
    family(u).forEach((o) => { o.upgrading = { t: 0, dur: I.time, to: I.next }; });
    bank.notify(`⏫ Đang nâng cấp ${I.count > 1 ? `${I.count} đoạn ${BUILDINGS[u.bkey].vi.toLowerCase()}` : BUILDINGS[u.bkey].vi}…`);
    changed();
    return true;
  }
  // Thay hình nhà theo cấp (giữ chỗ, hướng); nhà chính riêng của tộc: ô đất to theo hình mới
  function swapModel(u, lv) {
    const old = u.root, obj = makeObj(u.bkey, lv, seed++, u.len);
    obj.position.copy(old.position); obj.rotation.copy(old.rotation); obj.scale.y = old.scale.y;
    old.parent.add(obj); old.removeFromParent();
    lod && lod.remove(old);
    fow && fow.apply(obj);
    obj.userData.unit = u;
    u.obj = u.root = obj;
    u.h = undefined;
    if (u.bkey === "hall" && obj.userData.foot) { u.foot = obj.userData.foot; [u.w, u.d] = u.foot; }
    onModel && onModel(u, "swap");
  }
  function applyLevel(u, lv, quiet = false) {
    const T = BUILDINGS[u.bkey], f = u.hp / u.maxHp;
    blockNav(u, false);
    u.level = lv;
    if (u.bkey === "hall") {
      if (own("hall")) { swapModel(u, lv); lod && lod.add(u.root); } else setHallDecor(u);
      armHall(u);
      u.name = `${T.vi} · ${T.names[lv]}`;
      if (!quiet) bank.notify(`🎉 Nhà chính lên cấp ${lv}: ${T.names[lv]}!`);
    } else {
      swapModel(u, lv);
      if (u.bkey === "wall") { u.d = T.thick[lv]; }
      if (u.bkey === "tower") { u.atkSpec = towerAtk(lv); u.atk = undefined; }
      u.name = T.vi + " " + ["", "gỗ", "đá", u.bkey === "tower" ? "nỏ lớn" : u.bkey === "gate" ? "thành" : "đá dày"][lv];
      lod && lod.add(u.root);
    }
    u.maxHp = hpOf(T, lv);
    u.hp = Math.max(1, f * u.maxHp);
    blockNav(u, true);
    changed();
  }

  // ---------- Mỗi khung hình ----------
  function update(dt, t) {
    for (const u of units.list) {
      if (!u.task?.build || u.owner !== owner) continue;
      const s = u.task.build;
      if (u.dead || u.inside) continue;
      if (u.target || u.act) continue;                           // đánh trả xong làm tiếp
      if (!needsWork(s)) { if (!nextJob(u)) { u.task = null; u.obj.userData.setPose?.("stand"); if (FIELDS[s.bkey] && s.node && !s.dead) gather.assign([u], s.node); } continue; }
      const P = u.root.position;
      if (u.bphase === "go") {
        const near = Math.hypot(u.bat.x - P.x, u.bat.z - P.z) < 1.2 || (!u.path.length && Math.hypot(s.root.position.x - P.x, s.root.position.z - P.z) < Math.hypot(s.w, s.d) / 2 + 4);
        if (near) { u.bphase = "work"; u.path = []; }
        else if (!u.path.length) units.goTo(u, u.bat);
        continue;
      }
      // búa: tay phải giơ lên đập xuống
      u.root.rotation.y = Math.atan2(-(s.root.position.z - P.z), s.root.position.x - P.x);
      const A = u.obj.userData.arms, k = Math.sin((t + u.r * 5) * 9), gm = !u.gender ? 1 : u.gender === "m" ? 1.25 : 0.6;   // nam xây nhanh +25%, nữ -40%
      u.obj.userData.work?.("build");                               // nông dân Mixamo: bổ búa
      if (A) { A[1].sh.rotation.z = 1.7 + k * 0.8; A[1].el.rotation.z = 0.4 - k * 0.3; A[0].sh.rotation.z = 0.6; }
      if (u.obj.userData.weapon) u.obj.userData.weapon.mesh.visible = false;
      const T = BUILDINGS[s.bkey];
      if (s.site) {
        s.progress = Math.min(1, s.progress + (dt * gm) / T.time);
        s.hp = Math.min(s.maxHp, s.hp + (s.maxHp * 0.9 * dt * gm) / T.time);
        s.root.scale.y = 0.08 + 0.92 * s.progress;
        if (s.progress >= 1) { finish(s); if (u.obj.userData.weapon) u.obj.userData.weapon.mesh.visible = true; }
      } else {
        s.hp = Math.min(s.maxHp, s.hp + (s.maxHp * dt * gm) / (T.time * 2));   // sửa nhà: nhanh bằng nửa tốc độ xây
        if (s.hp >= s.maxHp && u.obj.userData.weapon) u.obj.userData.weapon.mesh.visible = true;
      }
    }
    for (const u of list) {
      if (!u.site) u.root.userData.update?.(t);                     // lò đan đỏ lửa, kiếm xoay trên Luyện Khí Các
      if (!u.upgrading) continue;
      u.upgrading.t += dt;
      if (u.upgrading.t >= u.upgrading.dur) { const to = u.upgrading.to; u.upgrading = null; applyLevel(u, to); onUpgraded?.(u, to); }
    }
  }

  // ---------- Lưu / nạp ván chơi (rts_save.js) ----------
  // bỏ 1 nhà khỏi bản đồ (không báo "bị phá") - dùng khi nạp ván đã lưu
  function remove(u) {
    const i = list.indexOf(u);
    if (i >= 0) list.splice(i, 1);
    blockNav(u, false);
    gather.removeDropoff(u.root);
    if (u.node) gather.removeNode(u.node);
    if (u.scaffold) u.scaffold.removeFromParent();
    lod && lod.remove(u.root);
    units.remove(u);
  }
  function serialize() {
    return list.filter((u) => !u.dead).map((u) => {
      const P = u.root.position, n = u.node;
      return {
        k: u.bkey, x: +P.x.toFixed(2), z: +P.z.toFixed(2), rot: +u.root.rotation.y.toFixed(4), lv: u.level, len: u.len, hp: Math.round(u.hp),
        site: u.site || undefined, prog: u.site ? +u.progress.toFixed(3) : undefined, up: u.upgrading || undefined,
        q: u.queue?.length ? u.queue : undefined, rally: u.rally ? { x: u.rally.x, z: u.rally.z } : undefined,
        field: n ? { s: n.state, t: +n.t.toFixed(1), a: +n.amount.toFixed(1) } : undefined,
      };
    });
  }
  function restore(r) {
    const T = BUILDINGS[r.k];
    let u;
    if (r.k === "hall") { u = hall; if (r.lv !== u.level) applyLevel(u, r.lv, true); }
    else {
      const obj = makeObj(r.k, r.lv, seed++, r.len);
      obj.position.set(r.x, heightAt(r.x, r.z) - (T.wall ? 0.1 : 0.05), r.z);
      obj.rotation.y = r.rot;
      u = add(r.k, obj, { level: r.lv, done: !r.site, len: r.len });
      if (r.lv > 1 && T.maxLevel) u.name = T.vi + " " + ["", "gỗ", "đá", r.k === "tower" ? "nỏ lớn" : r.k === "gate" ? "thành" : "đá dày"][r.lv];
      if (r.site) { u.progress = r.prog ?? 0; obj.scale.y = 0.08 + 0.92 * u.progress; }
    }
    u.hp = Math.max(1, Math.min(u.maxHp, r.hp));
    if (r.up) u.upgrading = r.up;
    if (r.q) u.queue = r.q;
    if (r.rally) u.rally = { ...r.rally, node: null };
    if (r.field && u.node) {
      Object.assign(u.node, { state: r.field.s, t: r.field.t, amount: r.field.a });
      const ripe = r.field.s === "ripe";
      u.root.userData.setCrop(r.field.s === "bare" ? 0 : ripe ? 1 : Math.min(1, r.field.t / u.node.grow), ripe, ripe ? r.field.a / u.node.max : 1);
    }
    return u;
  }

  function info(u) {
    if (u.kind !== "building") {
      if (!u.task?.build) return null;
      const s = u.task.build;
      return s.site ? `🔨 Đang xây ${viOf(s.bkey)} (${Math.round(s.progress * 100)}%)` : `🔧 Đang sửa ${viOf(s.bkey)}`;
    }
    const T = BUILDINGS[u.bkey], parts = [];
    if (T.maxLevel) parts.push(`⭐ Cấp ${u.level}/${T.maxLevel}`);
    if (u.site) parts.push(`🔨 Đang xây ${Math.round(u.progress * 100)}% · chọn nông dân rồi chuột phải vào đây để xây tiếp`);
    if (u.upgrading) parts.push(`⏫ Đang nâng cấp ${Math.round((u.upgrading.t / u.upgrading.dur) * 100)}%`);
    if (u.bkey === "house" && !u.site) parts.push("👥 +5 chỗ ở");
    if (T.drop && !u.site) parts.push("📥 Nông dân nộp đồ ở đây");
    if (u.node) parts.push(gather.fieldInfo(u.node));
    return parts.join(" · ");
  }

  return {
    BUILDINGS, list, add, remove, serialize, restore, beginPlace,
    setLevel: (u, lv) => applyLevel(u, lv, true),                // nạp ván: nhà có sẵn (tường, cổng dựng lúc vào ván) lên đúng cấp, không đợi nâng
    beginWall, cancel, pointer, hover, key, assign, upgradeInfo, upgrade, update, info, popMax,
    owner, tribe, menuKeys, viOf, iconOf, fits, makeObj, placeAt,
    get hallLevel() { return hallLevel(); }, get hall() { return hall; }, get placing() { return !!mode; },
    needsWork,
    set popBonus(f) { popBonus = f; }, set onUpgraded(f) { onUpgraded = f; },
  };
}
