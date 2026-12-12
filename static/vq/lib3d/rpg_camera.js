// MÁY QUAY NHẬP VAI (góc sau lưng nhân vật, kiểu game nhập vai hành động) - dùng chung trang nào có stage (world.js createStage + mapControls).
//   const cam = createRpgCamera(stage, { heightAt, solidAt });
//   cam.enter(() => điểm bám (Vector3 chân nhân vật, thế giới), { yaw })   -> bật: giữ máy quay, tạm dừng mapControls (c.rpg) · cam.exit() -> trả về góc RTS cũ
//   mỗi khung (tự đăng ký stage.onFrame): bám điểm bám, giữ trên mặt đất, không xuyên tường
//   cam.yaw      -> hướng máy quay nhìn (rad, quy ước +Z: hướng = (sin yaw, 0, cos yaw)) - dùng tính hướng đi WASD
//   cam.forward / cam.right -> Vector3 ngang (đã chuẩn hoá)
//   Chuột: GIỮ CHUỘT PHẢI + kéo -> xoay 360° quanh / ngẩng cúi · lăn chuột -> gần / xa (2,5 .. 6 m) · cam.distTo: cự ly gốc người chơi chọn
//   cam.air = độ cao tướng đang ở trên không (hero_unit đặt mỗi khung) -> lên cao máy quay lùi ra + nâng theo (thấy rõ mình đang bay cao)
//   bám đồng thời: lệch tối đa lagXZ (ngang) / lagY (dọc) so với tướng - lướt nhanh / nhảy cao máy quay đi cùng lúc, không tụt lại
//   cam.setFocus(fn) -> đổi điểm bám (đổi tướng) · cam.shake(power) -> rung nhẹ (chém trúng / bị đánh) · cam.dragging: đang giữ chuột phải xoay
//   cam.riding = true -> cưỡi rồng / phượng hoàng: cự ly = distTo (14 m...), không lệch vai, không tự xoay theo địch
//
// 2026-11-28 (bản thiết kế máy quay của người dùng) - 4 TRẠNG THÁI, chuyển qua lại có độ trễ + nội suy (không giật):
//   explore  Khám phá: 5 m (người chơi lăn chuột 2,5 .. 6 m), góc rộng, theo mượt, tự do xoay
//   combat   Chiến đấu: có địch đang giao chiến trong 15 m -> kéo gần 3,5 .. 4,5 m; địch lọt ra ngoài khung (> 50° so với hướng nhìn) thì máy quay xoay nhẹ cho thấy cả 2;
//            hết địch 3 s mới lùi ra lại
//   lock     Khoá mục tiêu: cam.lockOn() / cam.lockNext(±1) / cam.unlock() - máy quay tự xoay về mục tiêu (tối đa 210°/s), nhìn vào giữa tướng - địch,
//            cự ly giãn theo khoảng cách 2 bên (4 .. 7,5 m), vòng đỏ dưới chân mục tiêu; mục tiêu chết / xa > 28 m tự bỏ khoá
//   boss     Đánh trùm: có trùm trong 25 m -> lùi ra 5 .. 7 m theo cỡ trùm, FOV rộng thêm 8°, giữ cả con trùm trong khung (nhìn cao lên theo trùm)
//   Mỗi khung trang gọi cam.setFoes(list) - list: địch đang giao chiến quanh tướng [{ root, r, h, boss, dead }] (hero_unit.js / trang thử tự lọc)
//   cam.lockList = () => [địch có thể khoá] (trong 25 m) · cam.mode -> trạng thái đang chạy (đọc để hiện chữ / thử)
//   Thông số gốc (cam.P): cự ly 5 / chiến đấu 4 / gần nhất 2,5 / xa nhất 6 m, nhìn vào ngực 1,5 m, cúi 10°, lệch vai phải tự tính (0,3 .. 1,1 m) để nhân vật ở P.screenX = 43% chiều ngang,
//   FOV 60° (đổi ở ⚙ Cài đặt -> globalThis.GFX.fov), độ mượt 10
//   Chống xuyên tường: solidAt(x, z, y) -> true nếu điểm đó trong vật cứng (nhà, tường, vách) - dò từ ngực ra máy quay, gặp vật thì kéo máy quay vào trước vật
import { THREE } from "../../lib3d/core.js";

const DEG = Math.PI / 180;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createRpgCamera(stage, { heightAt = () => 0, solidAt = null, dist = 5, minDist = 2.5, maxDist = 6, pitch = 10 * DEG, lookUp = 1.5 } = {}) {
  const c = stage.controls, camera = stage.camera, el = stage.renderer.domElement;
  const P = {
    explore: 5, combat: 4, combatMin: 3.5, bossMin: 5, bossMax: 7, lockMin: 4, lockMax: 7.5,
    shoulder: 0.5, screenX: 0.43, smooth: 10, autoTurn: 210 * DEG, fov: 60, bossFov: 8, combatHold: 3, combatCone: 50 * DEG, lockRange: 25, lockLose: 28,
  };
  const api = {
    active: false, yaw: 0, pitch, dist, distTo: dist, minDist, maxDist, lookUp, air: 0, lagXZ: 0.9, lagY: 0.3, riding: false, P,
    forward: new THREE.Vector3(0, 0, 1), right: new THREE.Vector3(-1, 0, 0),
    mode: "explore", lock: null, lockList: () => [], solidAt,
  };
  let focusFn = null, saved = null, drag = null, shakeT = 0, shakeP = 0;
  let foes = [], combatT = 0, dragT = 9, boss = null;
  let curDist = dist, curShoulder = P.shoulder, curFov = P.fov, curLookY = 0, colD = 99, lockMid = new THREE.Vector3();
  const focus = new THREE.Vector3(), want = new THREE.Vector3(), smooth = new THREE.Vector3(), look = new THREE.Vector3(), offS = new THREE.Vector3(), offT = new THREE.Vector3();

  // vòng đỏ dưới chân mục tiêu đang khoá
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40, 1), new THREE.MeshBasicMaterial({ color: 0xff3b2e, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.visible = false; stage.scene.add(ring);
  const tick = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), new THREE.MeshBasicMaterial({ color: 0xff5040 }));
  tick.rotation.x = Math.PI; tick.visible = false; stage.scene.add(tick);   // mũi tên nhỏ trên đầu mục tiêu

  api.enter = (fn, { yaw = api.yaw } = {}) => {
    if (api.active) return;
    focusFn = fn; api.yaw = yaw; api.active = true;
    saved = { t: c.target.clone(), p: camera.position.clone(), min: c.minDistance, max: c.maxDistance, minP: c.minPolarAngle, maxP: c.maxPolarAngle, en: c.enabled, near: camera.near, fov: camera.fov };
    c.rpg = true; c.enabled = false; c.minDistance = 0.01; c.maxDistance = 1e5; c.minPolarAngle = 0; c.maxPolarAngle = Math.PI;
    camera.near = 0.2; curFov = camera.fov; camera.updateProjectionMatrix();
    smooth.copy(focusFn()); offS.set(0, 0, 0); curDist = api.dist; colD = 99;
  };
  api.exit = () => {
    if (!api.active) return;
    api.active = false; api.unlock();
    const f = focusFn(); focusFn = null;
    // góc RTS: nhìn xuống chỗ nhân vật đang đứng, giữ hướng cũ của máy quay RTS
    const off = saved.p.clone().sub(saved.t);
    c.target.set(f.x, heightAt(f.x, f.z), f.z); camera.position.copy(c.target).add(off);
    Object.assign(c, { minDistance: saved.min, maxDistance: saved.max, minPolarAngle: saved.minP, maxPolarAngle: saved.maxP, enabled: saved.en });
    camera.near = saved.near; camera.fov = saved.fov; camera.updateProjectionMatrix();
    c.rpg = false; camera.lookAt(c.target);
  };
  api.setFocus = (fn) => { focusFn = fn; };                            // đổi người được bám (đổi tướng): máy quay lướt mượt sang
  Object.defineProperty(api, "dragging", { get: () => !!drag });      // đang giữ chuột phải xoay
  api.shake = (p = 0.3) => { p = Math.min(0.22, p * 0.6); shakeT = Math.max(shakeT, 0.22); shakeP = Math.max(shakeP, p); };   // rung NHẸ (rung mạnh / liên tục gây khó chịu)
  api.setFoes = (list) => { foes = list || []; };
  api.nudge = () => { dragT = 0; };                                    // người chơi vừa tự xoay (vuốt cảm ứng): tạm ngưng tự xoay theo địch

  // ---------- KHOÁ MỤC TIÊU ----------
  const alive = (o) => o && !o.dead && (o.hp == null || o.hp > 0) && o.root?.parent;
  const posOf = (o) => o.root.position;
  function candidates() {
    const f = focusFn?.(); if (!f) return [];
    return (api.lockList() || []).filter((o) => alive(o) && Math.hypot(posOf(o).x - f.x, posOf(o).z - f.z) < P.lockRange);
  }
  api.lockOn = (o = null) => {                                         // không đưa mục tiêu: chọn con gần giữa màn hình nhất (góc lệch + cự ly)
    if (!o) {
      const f = focusFn?.(); if (!f) return null;
      let best = null, bs = 1e9;
      for (const q of candidates()) {
        const p = posOf(q), d = Math.hypot(p.x - f.x, p.z - f.z), a = Math.abs(angDiff(Math.atan2(p.x - f.x, p.z - f.z), api.yaw));
        const s = a * 12 + d + (q.boss ? -4 : 0);
        if (s < bs) { bs = s; best = q; }
      }
      o = best;
    }
    api.lock = o || null; ring.visible = tick.visible = !!api.lock;
    return api.lock;
  };
  api.lockNext = (dir = 1) => {                                        // đổi mục tiêu: con kế tiếp theo chiều kim đồng hồ (dir 1) / ngược (-1) nhìn từ máy quay
    if (!api.lock) return api.lockOn();
    const f = focusFn(), L = candidates(); if (L.length < 2) return api.lock;
    const ang = (q) => angDiff(Math.atan2(posOf(q).x - f.x, posOf(q).z - f.z), api.yaw);
    const a0 = ang(api.lock);
    const sorted = L.filter((q) => q !== api.lock).map((q) => [q, ang(q) - a0]).map(([q, d]) => [q, ((-d * dir) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)]).sort((a, b) => a[1] - b[1]);
    return api.lockOn(sorted[0][0]);
  };
  api.unlock = () => { api.lock = null; ring.visible = tick.visible = false; };
  api.toggleLock = () => (api.lock ? api.unlock() : api.lockOn());

  // chuột: giữ phải + kéo xoay, lăn chuột gần / xa (chỉ khi đang bật) · chuột giữa: khoá / bỏ khoá · lăn chuột lúc đang khoá: đổi mục tiêu
  el.addEventListener("contextmenu", (e) => { if (api.active) e.preventDefault(); });
  window.addEventListener("pointerdown", (e) => {
    if (!api.active || e.target !== el) return;
    if (e.button === 2) { drag = [e.clientX, e.clientY]; e.preventDefault(); }
    if (e.button === 1) { api.toggleLock(); e.preventDefault(); }
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (!api.active || !drag) return;
    if (!api.lock) api.yaw -= (e.clientX - drag[0]) * 0.006;           // đang khoá: hướng do mục tiêu quyết, chỉ ngẩng / cúi được
    api.pitch = THREE.MathUtils.clamp(api.pitch + (e.clientY - drag[1]) * 0.004, -1.0, 1.25);   // < -0.1: ngẩng nhìn trời (máy quay không hạ thêm, chỉ xoay hướng nhìn)
    drag = [e.clientX, e.clientY]; dragT = 0;
  }, true);
  window.addEventListener("pointerup", (e) => { if (e.button === 2) drag = null; }, true);
  window.addEventListener("blur", () => { drag = null; });
  el.addEventListener("wheel", (e) => {
    if (!api.active) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (api.lock) { api.lockNext(e.deltaY > 0 ? 1 : -1); return; }
    const [lo, hi] = api.riding ? [6, 18] : [api.minDist, api.maxDist];
    api.distTo = THREE.MathUtils.clamp(api.distTo * (e.deltaY > 0 ? 1.12 : 0.89), lo, hi);
  }, { capture: true, passive: false });

  let upLook = 0, airD = 0;
  const upd0 = c.update.bind(c);                                       // ngẩng nhìn trời: xoay hướng nhìn SAU controls.update (update luôn nhìn thẳng vào điểm bám)
  c.update = (...a) => { const r = upd0(...a); if (api.active && upLook > 1e-4) camera.rotateX(upLook); return r; };
  const turnTo = (yaw, maxRate, dt) => { const d = angDiff(yaw, api.yaw); api.yaw += THREE.MathUtils.clamp(d * Math.min(1, dt * 6), -maxRate * dt, maxRate * dt); };

  stage.onFrame((dt) => {
    if (!api.active) return;
    dt = Math.min(dt, 0.1);
    const feet = focusFn();
    focus.copy(feet); focus.y += api.lookUp;
    const a = 1 - Math.exp(-dt * P.smooth * 1.4);
    smooth.lerp(focus, a);                                             // bám mượt (khỏi giật khi lên dốc / bậc)
    { const dx = focus.x - smooth.x, dz = focus.z - smooth.z, L = Math.hypot(dx, dz);   // 2026-11-26 "camera phải đồng thời lướt theo": không để tụt quá lag m
      if (L > api.lagXZ) { smooth.x = focus.x - (dx / L) * api.lagXZ; smooth.z = focus.z - (dz / L) * api.lagXZ; }
      const dy = focus.y - smooth.y, LY = api.air > 0.2 ? api.lagY : api.lagY * 2;     // trên không bám dọc chặt hơn
      if (Math.abs(dy) > LY) smooth.y = focus.y - Math.sign(dy) * LY; }
    dragT += dt;

    // ---------- chọn trạng thái ----------
    if (api.lock && (!alive(api.lock) || Math.hypot(posOf(api.lock).x - feet.x, posOf(api.lock).z - feet.z) > P.lockLose)) api.unlock();
    const live = foes.filter(alive);
    boss = null;
    for (const o of live) if (o.boss && Math.hypot(posOf(o).x - feet.x, posOf(o).z - feet.z) < 25 && (!boss || (o.h ?? 2) > (boss.h ?? 2))) boss = o;
    if (api.lock?.boss) boss = api.lock;
    if (live.length) combatT = P.combatHold; else combatT = Math.max(0, combatT - dt);
    api.mode = api.riding ? "ride" : api.lock ? "lock" : boss ? "boss" : combatT > 0 ? "combat" : "explore";

    // ---------- thông số đích theo trạng thái ----------
    let wantDist, wantShoulder = P.shoulder, wantFov = globalThis.GFX?.fov ?? P.fov, wantLookY = 0;
    const base = THREE.MathUtils.clamp(api.distTo, api.minDist, api.maxDist);   // cự ly người chơi chọn (lăn chuột)
    look.copy(smooth);
    if (api.mode === "ride") { wantDist = api.distTo; wantShoulder = 0; }
    else if (api.mode === "lock") {
      const q = posOf(api.lock), sep = Math.hypot(q.x - feet.x, q.z - feet.z);
      wantDist = THREE.MathUtils.clamp(3.6 + sep * 0.32 + (api.lock.boss ? (api.lock.h ?? 2) * 0.5 : 0), P.lockMin, P.lockMax + (api.lock.boss ? 1.5 : 0));
      lockMid.set(q.x, smooth.y + ((api.lock.h ?? 1.8) - 1.8) * 0.25, q.z);
      look.lerp(lockMid, Math.min(0.42, 0.12 + sep * 0.02));          // nhìn vào khoảng giữa tướng - địch (gần tướng hơn)
      if (!drag) turnTo(Math.atan2(q.x - feet.x, q.z - feet.z), P.autoTurn, dt);
    } else if (api.mode === "boss") {
      const h = boss.h ?? 3;
      wantDist = THREE.MathUtils.clamp(4 + h * 0.6, P.bossMin, P.bossMax);
      wantFov += P.bossFov; wantLookY = Math.min(1.2, Math.max(0, (h - 2) * 0.25));   // trùm cao: nhìn cao lên, giữ cả con trong khung
      const q = posOf(boss), ya = Math.atan2(q.x - feet.x, q.z - feet.z);
      if (dragT > 1.5 && Math.abs(angDiff(ya, api.yaw)) > P.combatCone * 0.8) turnTo(ya + Math.sign(angDiff(api.yaw, ya)) * P.combatCone * 0.8, P.autoTurn * 0.5, dt);
    } else if (api.mode === "combat") {
      wantDist = THREE.MathUtils.clamp(Math.min(base, P.combat), P.combatMin, 4.5);
      let near = null, nd = 1e9;                                       // địch gần nhất lọt khỏi khung: xoay nhẹ cho vào lại (không xoay khi người chơi vừa tự xoay)
      for (const o of live) { const d = Math.hypot(posOf(o).x - feet.x, posOf(o).z - feet.z); if (d < nd) { nd = d; near = o; } }
      if (near && dragT > 1.5) {
        const ya = Math.atan2(posOf(near).x - feet.x, posOf(near).z - feet.z), off = angDiff(ya, api.yaw);
        if (Math.abs(off) > P.combatCone) turnTo(ya - Math.sign(off) * P.combatCone, P.autoTurn * 0.45, dt);
      }
    } else wantDist = base;

    // lệch vai: tính theo cự ly / FOV / tỉ lệ màn hình để nhân vật đứng ở ~43% chiều ngang (màn ngang rộng của điện thoại cần lệch nhiều hơn 0,5 m)
    if (wantShoulder) wantShoulder = THREE.MathUtils.clamp((0.5 - P.screenX) * 2 * wantDist * Math.tan(curFov * DEG / 2) * camera.aspect, 0.3, 1.1);
    // nội suy mượt sang thông số mới (không đổi đột ngột)
    const k = 1 - Math.exp(-dt * 3);
    curDist += (wantDist - curDist) * k; curShoulder += (wantShoulder - curShoulder) * k; curLookY += (wantLookY - curLookY) * k;
    curFov += (wantFov - curFov) * k;
    if (Math.abs(camera.fov - curFov) > 0.05) { camera.fov = curFov; camera.updateProjectionMatrix(); }
    api.dist = curDist;
    offT.copy(look).sub(smooth); offT.y += curLookY;                  // phần lệch điểm nhìn (khoá: về phía địch · trùm: nhìn cao) nội suy riêng - phần bám tướng vẫn chặt như cũ
    offS.lerp(offT, 1 - Math.exp(-dt * 6));

    const airW = Math.min(3, Math.max(0, (api.air ?? 0) - 0.6) * 0.7);   // lên cao: lùi ra tối đa 3 m (lên chậm, về nhanh vừa)
    airD += (airW - airD) * Math.min(1, dt * (airW > airD ? 5 : 3));
    const pp = Math.max(api.pitch, -0.1), lookX = api.pitch < -0.1 ? (-0.1 - api.pitch) * 1.15 : 0;   // ngẩng lên: giữ máy quay ngang vai (khỏi chui vào cỏ), xoay hướng nhìn lên
    upLook = lookX;
    const cy = Math.cos(pp);
    api.forward.set(Math.sin(api.yaw), 0, Math.cos(api.yaw));
    api.right.set(-Math.cos(api.yaw), 0, Math.sin(api.yaw));
    // điểm nhìn lệch sang vai phải: cả máy quay lẫn điểm nhìn dời sang phải -> nhân vật đứng lệch trái màn hình (~43%)
    const sx = api.right.x * curShoulder, sz = api.right.z * curShoulder;
    const lx = smooth.x + offS.x + sx, ly = smooth.y + offS.y, lz = smooth.z + offS.z + sz;
    let D = curDist + airD;

    // ---------- chống xuyên tường: dò từ ngực nhân vật ra phía máy quay, gặp vật cứng thì kéo máy quay vào trước vật ----------
    if (api.solidAt && !api.riding) {
      const ox = smooth.x + sx * 0.5, oz = smooth.z + sz * 0.5, oy = smooth.y;
      const dx = -api.forward.x * cy, dz = -api.forward.z * cy, dy = Math.sin(pp);
      let hit = 99;
      let run = 0;                                                     // 2 điểm dò liền nhau (>= 0,5 m) mới tính là vật chắn - bỏ cọc / thân cây mảnh
      for (let t = 0.6; t <= D + 0.3; t += 0.25) { if (api.solidAt(ox + dx * t, oz + dz * t, oy + dy * t)) { if (++run >= 2) { hit = Math.max(1.1, t - 0.6); break; } } else run = 0; }
      colD = hit < colD ? hit : colD + (hit - colD) * Math.min(1, dt * 2.5);   // vào nhanh, ra chậm
      if (colD < D) D = colD;
    }

    want.set(lx - api.forward.x * cy * D, ly + Math.sin(pp) * D, lz - api.forward.z * cy * D);
    // không chui xuống đất: dò vài điểm giữa nhân vật -> máy quay, có đất cao hơn thì kéo máy quay lên
    for (let q = 0.5; q <= 1.001; q += 0.25) {
      const x = lx + (want.x - lx) * q, z = lz + (want.z - lz) * q, g = heightAt(x, z) + 1.0;   // máy quay cao hơn đất >= 1 m (thấp hơn là lẫn trong cỏ)
      const y = ly + (want.y - ly) * q;
      if (y < g) want.y += (g - y) / q;
    }
    camera.position.copy(want);
    if (shakeT > 0) { shakeT -= dt; const s = shakeP * Math.max(0, shakeT / 0.22); camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; if (shakeT <= 0) shakeP = 0; }
    look.set(lx, ly, lz);
    c.target.copy(look);                                               // controls.update() của stage giữ nguyên (đã nới giới hạn) + bóng nắng bám theo
    camera.lookAt(look);

    if (api.lock) {                                                    // vòng đỏ + mũi tên trên đầu mục tiêu
      const q = posOf(api.lock), r = (api.lock.r ?? 0.6) * 1.25 + 0.3;
      ring.position.set(q.x, heightAt(q.x, q.z) + 0.06, q.z); ring.scale.setScalar(r); ring.rotation.z += dt * 1.2;
      tick.position.set(q.x, q.y + (api.lock.h ?? 1.8) + 0.45 + Math.sin(performance.now() * 0.006) * 0.08, q.z);
    }
  });
  return api;
}
