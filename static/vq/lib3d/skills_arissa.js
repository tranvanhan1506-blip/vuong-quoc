// Thư viện CHIÊU TƯỚNG ARISSA (nữ hắc kỵ sĩ + rồng Nyx) - thiết kế: docs/thiet_ke_nu_hac_ky_si.md.
//   const S = createArissaSkills({ hero: A, scene, vfx, mist, marks, targets, power, onHit, say, ride });
//     ride: createDragonRide (dragon_ride.js) - có thể gán sau: S.ride = ride (rồng dựng lâu)
//     hero: loadArissa(...) · vfx: createDarkVfx · mist: createDarkMist · marks: createDaAn · targets: như hero_arissa
//     power: sức đánh gốc (100 = 100% -> số sát thương) · onHit(tg, { skill, dmg, crit, detonate, dir, point }) báo trang / game
//     onImpact(p, power) -> chiêu chạm đất mạnh (rung máy quay) · fx: createSkillPolish (skillpolish.js) - vệt kiếm, chớp, đá văng, tiếng (bỏ trống = như cũ)
//   S.cast("Q")   -> dùng chiêu (false nếu đang hồi / đang bận đánh) · mỗi khung S.update(dt)
//   S.list        -> [{ key, name, cd, left, energy }] cho thanh chiêu · S.energy (Long Hồn 0-100) · S.gain(n) cộng Long Hồn (đòn thường trúng +5)
// Đã có: Q Nguyệt Ảnh Trảm (dưới đất) · E Ám Viêm Long Tức (dưới đất: Nyx sà sau lưng phun nón 7 m · cưỡi rồng: phun dải dọc đường bay)
//        · F Giáng Thế (dưới đất) / Thăng Long (cưỡi rồng: vọt lên, miễn sát thương 0,5 s - S.invulnerable). Sắp tới: tuyệt chiêu.
// Ám Viêm Long Tức: 180% chia 5 nhịp lửa; để lại VŨNG BÓNG 3 s - địch trong vũng chậm 30% + giảm 20% giáp (S.status(obj) -> { slow, armor }; đòn trúng +20%).
// Giáng Thế: rãnh nứt đỏ chỉ loé 0,5 s, rồi SƯƠNG ĐỘC đen bốc lên từ các rãnh 5 s - địch trong vùng trúng độc 10% mỗi 0,5 s (onHit với poison: true).
// Mục tiêu bị hất tung: tự nâng obj.position.y theo đường parabol 1 giây (dùng được cho hình nộm, lính...).
// Long Hồn: chiêu thường trúng địch thì NẠP thêm (số trong bảng thiết kế), tuyệt chiêu TIÊU Long Hồn.
import { THREE } from "../../lib3d/core.js";
import { createCrescentWaves } from "../../lib3d/crescent.js";
// 2026-11-24 thêm (cho ngang Quỷ Cơ): E DẠ ẢNH LIÊN HOÀN lăn xuyên địch, để lại 3 bóng sương nổ chậm
//   1 / R LONG HỒN TRẢM: lộn nhào, chém ra trăng rồng sương tím bay 18 m xuyên địch
//   2 HẮC VŨ TOÀN PHONG: xoay chém 3 vòng, lốc sương hút địch quanh 5 m, cuối nổ
//   3 VẠN KIẾM DẠ ẤN: gồng sức, 12 kiếm sương rơi lên địch quanh 10 m (mỗi kiếm in Dạ Ấn -> đủ 3 dấu tự kích nổ)
//   4 THIÊN LONG GIÁNG: bật lên cao 6 m, bóng rồng gầm, bổ nhào xuống địch -> nổ vùng 6 m, lửa tím cháy 3 s, hất tung
//   tuyệt chiêu tốn 50 Long Hồn · S.lift: độ cao nâng người (hero_unit.js đặt U.air) lúc bay của chiêu 4

export const ARISSA_SKILLS = {
  Q: { name: "Nguyệt Ảnh Trảm", cd: 7, energy: 20, line: "Quá chậm." },
  // E Ám Viêm Long Tức (gọi rồng Nyx) đã bỏ 2026-11-18 - code updateE còn giữ, không phím nào gọi tới
  E: { name: "Dạ Ảnh Liên Hoàn", cd: 8, energy: 15, line: "Bóng tối nuốt lấy ngươi." },
  F: { name: "Giáng Thế", nameRide: "Thăng Long", cd: 12, energy: 0, line: "Ta giáng xuống đây!", lineRide: "Lên nào, Nyx!" },
  1: { name: "Long Hồn Trảm", cd: 24, energy: 50, ult: true, line: "Long hồn, xé toạc!" },
  2: { name: "Hắc Vũ Toàn Phong", cd: 24, energy: 50, ult: true, line: "Lốc đen, cuốn hết!" },
  3: { name: "Vạn Kiếm Dạ Ấn", cd: 24, energy: 50, ult: true, line: "Vạn kiếm, rơi!" },
  4: { name: "Thiên Long Giáng", cd: 28, energy: 50, ult: true, line: "Rồng giáng thế!" },
};
const VIO = 0xa040ff, ULT_COL = "#c070ff";
const ROLL_D = 7, ROLL_W = 1.3, BOMB_DELAY = 0.7, BOMB_R = 2.4;         // E: lăn 7 m, dải trúng 1,3 m, 3 bóng nổ sau 0,7 s bán kính 2,4 m
const LH_RANGE = 18;                                                      // 1: trăng rồng bay 18 m
const TP_R = 5, TP_T = 2.4, TP_TICK = 0.3;                               // 2: lốc 5 m, 2,4 s, nhịp 0,3 s
const VK_R = 10, VK_N = 12;                                              // 3: 12 kiếm, địch trong 10 m
const TL_H = 6, TL_R = 6, TL_REACH = 10;                                 // 4: bay cao 6 m, nổ 6 m, bổ tới địch trong 10 m
const DASH = 6;                                                          // Nguyệt Ảnh Trảm: lao 6 m
const HIT_W = 1.1;                                                       // bề ngang vệt chém hai bên đường lao (m)
const LEAP = 8, CRACK_R = 4, AIR_T = 1, AIR_H = 1.3;                     // Giáng Thế: tầm nhảy tới mục tiêu, bán kính nứt, hất tung 1 s cao 1,3 m
const CONE_L = 7.5, CONE_A = 0.56, BREATH_T = 2, BURN_TICK = 0.4, BURN_PCT = 0.36;   // nón lửa 7,5 m nửa góc 32°, 5 nhịp x 36% = 180%
const POOL_T = 3, SLOW = 0.3, ARMOR = 0.2, STRIP_R = 2;                  // vũng bóng 3 s · dải lửa lúc cưỡi rộng 2 m mỗi bên
const POISON_T = 5, POISON_TICK = 0.5, POISON_PCT = 0.1, POISON_RATE = 60; // sương độc: 5 s, mỗi 0,5 s 10% sức đánh, 60 làn khói / giây

export function createArissaSkills({ hero: A, scene, vfx, mist = null, marks = null, targets = [], power = 100, onHit = null, onImpact = null, say = null, ride = null, fx = null }) {
  const CRIMSON = 0xd0204a;
  const trail = fx && A.blade ? fx.trail(A.blade, new THREE.Vector3(0, 0.84, 0), new THREE.Vector3(0, 0.12, 0), { color: CRIMSON }) : null;   // vệt kiếm mọi đòn
  const left = {}; for (const k in ARISSA_SKILLS) left[k] = 0;
  let energy = 50, act = null, invul = 0; const air = [], zones = [], pools = [], status = new Map();   // air: bị hất tung · zones: sương độc · pools: vũng bóng · status: chậm / giảm giáp
  // Giáng Thế: lúc chạm đất = mũi kiếm thấp nhất trong 1 s sau khi hông lên cao nhất
  const impactT = (() => { const tr = A.tracks.GiangThe; if (!tr?.hips.length) return 1.4;
    const pk = tr.hips.indexOf(Math.max(...tr.hips)); let best = pk;
    for (let i = pk; i < Math.min(tr.tip.length, pk + 30); i++) if (tr.tip[i] < tr.tip[best]) best = i;
    return best / 30; })();
  const shade = vfx.shadowForm(A.model);
  const gain = (n) => (energy = Math.min(100, energy + n));
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Vector3();

  const armorMul = (obj) => (status.get(obj)?.t > 0 ? 1 + ARMOR : 1);
  function hit(tg, skill, pct, dir) {
    const m = marks?.add(tg.obj) ?? { detonate: false };
    const dmg = power * pct * (0.92 + Math.random() * 0.16) * (m.detonate ? 1.6 : 1) * armorMul(tg.obj);
    const p = tg.obj.getWorldPosition(new THREE.Vector3()); p.y += tg.h1 + 0.25;
    vfx.number(p, dmg, { crit: m.detonate });
    fx?.hit(p.clone().setY(p.y - 0.6), m.detonate ? 0xff9a30 : 0xff2a50, skill === "F" || m.detonate);
    mist?.burst(p.clone().setY((tg.h0 + tg.h1) / 2), { power: 0.7, radius: 0.5, n: 26 });
    gain(5);
    onHit?.(tg, { skill, dmg, crit: m.detonate, detonate: m.detonate, dir, point: p });
  }

  function burn(tg, skill, pct, dir) {                                  // nhịp lửa sau: không in thêm Dạ Ấn, số nhỏ đỏ tím
    const dmg = power * pct * (0.9 + Math.random() * 0.2) * armorMul(tg.obj);
    const p = tg.obj.getWorldPosition(new THREE.Vector3()); p.y += tg.h1 + 0.1;
    vfx.number(p, dmg, { color: "#ff4fa8", small: true }); gain(1);
    onHit?.(tg, { skill, dmg, burn: true, dir, point: p });
  }
  // ---- hiệu ứng tuyệt chiêu ----
  const live = new Set();                                               // mục tiêu đã trúng trăng rồng lần này (xuyên địch)
  const LH = createCrescentWaves(scene, { range: LH_RANGE, speed: 26, size: 3.2, grow: 1.5, max: 4, core: 0x0a0010, rim: VIO, orient: "facing", smear: 8, groundY: -1e5,
    onMove: (W) => {                                                    // xuyên: không vỡ, trúng mỗi địch 1 lần · thân rồng sương uốn lượn quanh đường bay
      const side = new THREE.Vector3(W.dir.z, 0, -W.dir.x), w = Math.sin(W.dist * 0.9) * 1.1;
      mist?.burst(W.pos.clone().addScaledVector(side, w).setY(W.pos.y + Math.cos(W.dist * 0.9) * 0.5), { power: 0.6, radius: 0.5, n: 8 });
      for (const tg of targets) { if (live.has(tg)) continue; const q = tg.obj.getWorldPosition(_t);
        if (Math.hypot(q.x - W.pos.x, q.z - W.pos.z) < W.radius * 0.6 + tg.radius) { live.add(tg); hit(tg, "1", 4.4, W.dir.clone()); fx?.hit(q.clone().setY(q.y + 1), VIO, true); } }
      return false;
    },
    onEnd: (W) => { mist?.burst(W.pos.clone(), { power: 1.2, radius: 1.4, n: 60 }); fx?.flash(W.pos.clone(), VIO, 5, 0.3); } });
  const swordGeo = new THREE.BoxGeometry(0.1, 1.7, 0.03).translate(0, 0.85, 0), guardGeo = new THREE.BoxGeometry(0.42, 0.06, 0.08).translate(0, 0.02, 0);
  const swordMat = new THREE.MeshBasicMaterial({ color: 0xd8a0ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const swords = [];                                                    // kiếm sương đang rơi: { m, p, t, delay, tg }
  function dropSword(p, tg, delay) {
    const m = new THREE.Group(); m.add(new THREE.Mesh(swordGeo, swordMat), new THREE.Mesh(guardGeo, swordMat));
    m.rotation.x = Math.PI; m.visible = false; scene.add(m);            // mũi chĩa xuống
    swords.push({ m, p: p.clone(), t: -delay, tg });
  }
  function updateSwords(dt) {
    for (let i = swords.length - 1; i >= 0; i--) {
      const s = swords[i]; s.t += dt; if (s.t < 0) continue;
      const k = Math.min(1, s.t / 0.22); s.m.visible = true;
      s.m.position.set(s.p.x, s.p.y + 1.7 + 9 * (1 - k * k), s.p.z);
      if (s.t < 0.24 && Math.random() < 0.7) mist?.burst(s.m.position.clone(), { power: 0.25, radius: 0.2, n: 3 });
      if (k >= 1 && !s.hit) {
        s.hit = true; fx?.flash(s.p.clone().setY(s.p.y + 0.3), VIO, 2.4, 0.2); mist?.burst(s.p.clone().setY(s.p.y + 0.2), { power: 0.8, radius: 0.8, n: 22 });
        fx?.sound("slash", s.p, 0.6);
        if (s.tg) hit(s.tg, "3", 1.7, new THREE.Vector3(0, -1, 0));
        else for (const tg of targets) { const q = tg.obj.getWorldPosition(_t); if (Math.hypot(q.x - s.p.x, q.z - s.p.z) < 1.2 + tg.radius) hit(tg, "3", 1.7, new THREE.Vector3(0, -1, 0)); }
      }
      if (s.t > 1.1) { scene.remove(s.m); swords.splice(i, 1); }
      else if (s.t > 0.6) s.m.scale.setScalar(Math.max(0.01, 1 - (s.t - 0.6) / 0.5));
    }
  }
  const bombs = [];                                                     // E: bóng sương nổ chậm { p, t }
  function knock(tg) { const e = air.find((x) => x.obj === tg.obj); if (e) e.t = 0; else air.push({ obj: tg.obj, y0: tg.obj.position.y, t: 0 }); }
  const fwdOf = () => new THREE.Vector3(0, 0, 1).applyQuaternion(A.root.quaternion).setY(0).normalize();
  function faceNearest(R) { const n = nearestTarget(R); if (n) { n.tgt.obj.getWorldPosition(_t); A.root.rotation.y = Math.atan2(_t.x - A.root.position.x, _t.z - A.root.position.z); } A.root.updateMatrixWorld(true); return n; }
  const say2 = (line) => { if (!line) return; say?.(line); const p = A.root.getWorldPosition(new THREE.Vector3()); p.y += 2.3; vfx.text(p, line); };
  const nearestTarget = (maxD) => { let tgt = null, bd = maxD;
    for (const t of targets) { const d = t.obj.getWorldPosition(_t).setY(0).distanceTo(_c.copy(A.root.position).setY(0)); if (d < bd) { bd = d; tgt = t; } }
    return tgt && { tgt, d: bd }; };

  function cast(key) {
    key = String(key) === "R" ? "1" : String(key); const sk = ARISSA_SKILLS[key]; if (!sk || left[key] > 0 || act) return false;
    if (api.ride?.state === "riding") return castRiding(key, sk);
    if (api.ride?.controlsHero) return false;                           // đang lên / xuống rồng
    if (A.state) return false;                                          // đang đánh / rút / cất kiếm
    if (key === "E") return castE(sk);
    if (sk.ult) return castUlt(key, sk);
    if (key === "Q") {
      const rmTotal = A.rootMotion.LaoChem?.quang.at(-1) ?? 2.3;
      if (!A.attack("LaoChem", { rmScale: DASH / rmTotal, noHit: true })) return false;
      act = { key, t: 0, started: false, hits: new Set(), prev: A.root.position.clone(), cres: false, any: false };
      fx?.sound("dash", A.root.position); trail?.on(1.2);
    }
    if (key === "F") {
      let tgt = null, bd = LEAP;                                           // nhảy tới mục tiêu gần nhất trong 8 m (không có: nhảy thẳng như động tác gốc)
      for (const t of targets) { const d = t.obj.getWorldPosition(_t).setY(0).distanceTo(_c.copy(A.root.position).setY(0)); if (d < bd) { bd = d; tgt = t; } }
      const rmTotal = A.rootMotion.GiangThe?.quang.at(-1) ?? 2.17; let sc = 1;
      if (tgt) { tgt.obj.getWorldPosition(_t); A.root.rotation.y = Math.atan2(_t.x - A.root.position.x, _t.z - A.root.position.z); sc = THREE.MathUtils.clamp((bd - 0.7) / rmTotal, 0.2, LEAP / rmTotal); }
      if (!A.attack("GiangThe", { rmScale: sc, noHit: true })) return false;
      act = { key, done: false };
      fx?.sound("wind", A.root.position, 0.7); trail?.on(2.4);
    }
    left[key] = sk.cd * (api.cdMul ?? 1) * (api.cdK?.[key] ?? 1); say2(sk.line);
    return true;
  }
  function startCd(key, sk) { left[key] = sk.cd * (api.cdMul ?? 1) * (api.cdK?.[key] ?? 1); say2(sk.line); }
  function castE(sk) {                                                  // Dạ Ảnh Liên Hoàn: lăn xuyên địch 7 m
    if (!A.has?.("Lan")) return false;
    faceNearest(9);
    A.play("Lan", { from: 0.3, to: 1.1, speed: 1.4, fade: 0.06 });
    act = { key: "E", t: 0, T: 0.8 / 1.4, q: 0, dir: fwdOf(), from: A.root.position.clone(), hits: new Set(), drop: 0, any: false };
    invul = 0.45; shade.set(0.6); fx?.sound("dash", A.root.position, 1); trail?.on(0.6);
    startCd("E", sk); return true;
  }
  function castUlt(key, sk) {
    if (energy < sk.energy) { say?.(`Thiếu Long Hồn (${Math.round(energy)} / ${sk.energy})`); return false; }
    faceNearest(key === "4" ? TL_REACH : 14);
    if (key === "1") { if (!A.has?.("LonNhao")) return false; A.play("LonNhao", { from: 0.5, to: 1.45, speed: 1.25, fade: 0.06 }); act = { key, t: 0, fired: false }; live.clear(); }
    if (key === "2") { if (!A.attack("ChemNgang", { force: true, noHit: true, speed: 1.4 })) return false; act = { key, t: 0, spins: 1, tick: 0, c: A.root.position.clone(), hits: new Set() }; }
    if (key === "3") { if (!A.attack("GongSuc", { force: true, noHit: true })) return false; act = { key, t: 0, fired: false }; }
    if (key === "4") {
      if (!A.has?.("Nhay")) return false;
      const n = nearestTarget(TL_REACH), to = n ? n.tgt.obj.getWorldPosition(new THREE.Vector3()) : A.root.position.clone().addScaledVector(fwdOf(), 6);
      A.play("Nhay", { from: 0.72, to: 1.28, speed: 1.0, fade: 0.06 });
      act = { key, t: 0, from: A.root.position.clone(), to: to.setY(A.root.position.y), phase: "up", roar: false }; invul = 2.2;
    }
    energy -= sk.energy;
    fx?.title?.(sk.name, ULT_COL); fx?.darken?.(3, 0.5, "16,4,28"); fx?.sound("ultimate", A.root.position, 1.1);
    startCd(key, sk); return true;
  }
  function updateE(dt) {                                                // lăn: dời thẳng, trúng dải 1,3 m, rải 3 bóng sương
    act.t += dt; const k = Math.min(1, act.t / act.T), q = ROLL_D * (1 - (1 - k) * (1 - k));
    A.root.position.addScaledVector(act.dir, q - act.q); act.q = q;
    if (Math.random() < 0.9) mist?.burst(A.root.position.clone().setY(A.root.position.y + 0.4 + Math.random() * 0.5), { power: 0.4, radius: 0.35, n: 6 });
    for (const tg of targets) { if (act.hits.has(tg)) continue; const p = tg.obj.getWorldPosition(_t); if (Math.hypot(p.x - A.root.position.x, p.z - A.root.position.z) < ROLL_W + tg.radius) { act.hits.add(tg); act.any = true; hit(tg, "E", 1.2, act.dir.clone()); } }
    while (act.drop < 3 && q >= ROLL_D * (act.drop + 0.5) / 3) { const b = act.from.clone().addScaledVector(act.dir, ROLL_D * (act.drop + 0.5) / 3); bombs.push({ p: b, t: 0 }); vfx.pool(b, 0.9, { life: BOMB_DELAY + 0.3 }); act.drop++; }
    shade.set(k < 0.85 ? 0.6 : (1 - k) / 0.15 * 0.6);
    if (k >= 1) { shade.set(0); if (act.any) gain(ARISSA_SKILLS.E.energy); act = null; }
  }
  function updateBombs(dt) {
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i]; b.t += dt; if (b.t < BOMB_DELAY) continue;
      vfx.shock(b.p, BOMB_R, { color: VIO, life: 0.45 }); mist?.burst(b.p.clone().setY(b.p.y + 0.4), { power: 1, radius: 1, n: 40 }); fx?.sound("slam", b.p, 0.6);
      for (const tg of targets) { const q = tg.obj.getWorldPosition(_t); if (Math.hypot(q.x - b.p.x, q.z - b.p.z) < BOMB_R + tg.radius) hit(tg, "E", 0.9, q.clone().sub(b.p).setY(0).normalize()); }
      bombs.splice(i, 1);
    }
  }
  function updateUlt(dt) {
    act.t += dt; const s = A.state;
    if (act.key === "1") {                                              // lộn nhào -> giữa vòng lộn chém ra trăng rồng
      if (!act.fired && act.t > 0.32) { act.fired = true; const f = fwdOf(), o = A.root.position.clone().addScaledVector(f, 0.8); o.y += 1.4;
        LH.fire(o, f, new THREE.Vector3(0, 1, 0)); fx?.sound("slashHeavy", o, 1.2); fx?.flash(o, VIO, 5, 0.3); mist?.burst(o, { power: 1, radius: 1, n: 40 }); onImpact?.(o, 0.5); }
      if (act.fired && !s) act = null;
    } else if (act.key === "2") {                                       // 3 vòng xoay chém + lốc hút
      const c = act.c;
      for (let i = 0; i < 6; i++) { const a = act.t * 7 + i * 1.047, r = TP_R * (0.35 + 0.6 * ((act.t * 1.3 + i * 0.17) % 1));
        if (Math.random() < 0.5) mist?.burst(new THREE.Vector3(c.x + Math.cos(a) * r, c.y + 0.3 + Math.random() * 2.2, c.z + Math.sin(a) * r), { power: 0.35, radius: 0.3, n: 3 }); }
      for (const tg of targets) {                                       // hút dần vào giữa
        const o = tg.obj.position, dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
        if (d < TP_R + 1.5 && d > 1.2) { const m = Math.min(d - 1.2, dt * 4.5); o.x += dx / d * m; o.z += dz / d * m; }
      }
      act.tick -= dt;
      if (act.tick <= 0) { act.tick = TP_TICK; for (const tg of targets) { const q = tg.obj.getWorldPosition(_t); if (Math.hypot(q.x - c.x, q.z - c.z) < TP_R + tg.radius) burn(tg, "2", 0.55, q.clone().sub(c).setY(0).normalize()); } }
      if ((!s || s.t >= s.dur - 0.2) && act.spins < 3) { act.spins++; A.attack(act.spins === 2 ? "Chem2" : "ChemNgang", { force: true, noHit: true, speed: 1.5 }); fx?.sound("wind", c, 0.9); }
      if (act.t >= TP_T && act.spins >= 3 && !act.boom) {               // cuối: nổ bung
        act.boom = true; vfx.shock(c, TP_R + 1, { color: VIO, life: 0.6 }); fx?.impact(c, { r: TP_R, power: 1, color: VIO }); mist?.burst(c.clone().setY(c.y + 0.5), { power: 1.6, radius: 2.5, n: 120 }); onImpact?.(c, 0.9);
        for (const tg of targets) { const q = tg.obj.getWorldPosition(_t); if (Math.hypot(q.x - c.x, q.z - c.z) < TP_R + 1 + tg.radius) { hit(tg, "2", 2.8, q.clone().sub(c).setY(0).normalize()); knock(tg); } }
      }
      if (act.boom && (!s || s.name !== "ChemNgang" || s.t > s.dur - 0.2)) act = null;
    } else if (act.key === "3") {                                       // gồng sức -> 12 kiếm sương rơi
      if (!act.fired && act.t > 0.75) {
        act.fired = true; const o = A.root.position, foes = [];
        for (const tg of targets) { const q = tg.obj.getWorldPosition(new THREE.Vector3()); if (Math.hypot(q.x - o.x, q.z - o.z) < VK_R) foes.push({ tg, q }); }
        foes.sort((a, b) => a.q.distanceToSquared(o) - b.q.distanceToSquared(o));
        for (let i = 0; i < VK_N; i++) {
          const f = foes.length ? foes[i % Math.min(4, foes.length)] : null;   // dồn tối đa 4 địch gần nhất -> mỗi con 3 kiếm = kích nổ Dạ Ấn
          const p = f ? f.q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)) : o.clone().add(new THREE.Vector3((Math.random() - 0.5) * VK_R * 1.4, 0, (Math.random() - 0.5) * VK_R * 1.4));
          dropSword(p, f?.tg ?? null, i * 0.09);
        }
        fx?.flash(o.clone().setY(o.y + 2.5), VIO, 6, 0.4); fx?.sparks(o.clone().setY(o.y + 2), VIO, 40, { speed: 7, up: 1 });
      }
      if (act.fired && act.t > 2.2) act = null;
    } else if (act.key === "4") {                                       // bay lên -> bóng rồng gầm -> bổ nhào -> nổ
      const f = act.to.clone().sub(act.from).setY(0);
      if (act.phase === "up") {
        const k = Math.min(1, act.t / 0.5); api.lift = TL_H * (1 - (1 - k) * (1 - k));
        if (k >= 1) { act.phase = "hover"; act.t = 0; }
      } else if (act.phase === "hover") {                               // bóng rồng: xoắn sương tím lớn quanh người + gầm
        api.lift = TL_H + Math.sin(act.t * 8) * 0.1;
        const c = A.root.position;
        for (let i = 0; i < 4; i++) { const a = act.t * 9 + i * 1.57, r = 2.2 + Math.sin(act.t * 5 + i) * 0.6;
          mist?.burst(new THREE.Vector3(c.x + Math.cos(a) * r, c.y + 1 + Math.sin(a * 0.7) * 1.2, c.z + Math.sin(a) * r), { power: 0.6, radius: 0.5, n: 6 }); }
        if (!act.roar) { act.roar = true; fx?.sound("fire", c, 1.2); vfx.text(c.clone().setY(c.y + 3), "吼", { color: ULT_COL, size: 0.6, life: 0.8 }); }
        if (act.t > 0.4) { act.phase = "dive"; act.t = 0; act.p0 = A.root.position.clone(); A.attack("NhayChem", { force: true, from: 0.85, speed: 1.5, rmScale: 0, noHit: true }); }
      } else if (act.phase === "dive") {
        const k = Math.min(1, act.t / 0.25); api.lift = TL_H * (1 - k * k);
        A.root.position.x = act.p0.x + (act.to.x - act.p0.x) * k; A.root.position.z = act.p0.z + (act.to.z - act.p0.z) * k;
        if (Math.random() < 0.9) mist?.burst(A.root.position.clone().setY(A.root.position.y + api.lift + 1), { power: 0.6, radius: 0.5, n: 8 });
        if (k >= 1) {
          act.phase = "land"; act.t = 0; api.lift = 0;
          const p = A.root.position.clone();
          const cr = vfx.cracks(p, TL_R); vfx.shock(p, TL_R + 1, { color: VIO, life: 0.7 }); fx?.impact(p, { r: TL_R, power: 1.5, color: VIO });
          mist?.burst(p.clone().setY(p.y + 0.3), { power: 2, radius: 3, n: 160 }); onImpact?.(p, 1.5);
          zones.push({ p: p.clone(), r: TL_R, pts: cr.userData.points, t: 0, tick: 0, carry: 0, burn: true });
          [[0, 2.2], [2.5, 1.6], [-2.5, 1.6]].forEach(([o, r]) => addPool(p.clone().add(new THREE.Vector3(o, 0, o * 0.5)), r, 3.5));
          for (const tg of targets) { const q = tg.obj.getWorldPosition(_t); if (Math.hypot(q.x - p.x, q.z - p.z) < TL_R + tg.radius) { hit(tg, "4", 5.2, q.clone().sub(p).setY(0).normalize()); knock(tg); } }
        }
      } else if (act.t > 0.8) { act = null; api.lift = null; }
    }
  }
  function castRiding(key, sk) {
    const R = api.ride;
    if (key === "E") { if (!R.breathRiding({ dur: 2.2 })) return false; fx?.sound("fire", A.root.getWorldPosition(new THREE.Vector3())); act = { key, mode: "ride", t: 0, tick: 0, last: new Map(), poolT: 0, any: false }; }
    else if (key === "F") {                                               // Thăng Long
      if (!R.surge()) return false; invul = 0.5;
      const g = R.mouthGround(new THREE.Vector3()), h = A.root.getWorldPosition(new THREE.Vector3()).setY(g.y);
      vfx.shock(g.lerp(h, 0.8), 3, { color: 0x8a2be2, life: 0.6 });
      fx?.sound("wind", h, 1); fx?.flash(A.root.getWorldPosition(new THREE.Vector3()), 0xa040ff, 6, 0.35); fx?.sparks(A.root.getWorldPosition(new THREE.Vector3()), 0xb060ff, 30, { speed: 8, up: 0.2 });
      left[key] = sk.cd * (api.cdMul ?? 1) * (api.cdK?.[key] ?? 1); say2(sk.lineRide); return true;
    } else return false;                                                  // Q lúc cưỡi rồng: chưa làm (Nyx bổ nhào chém)
    left[key] = sk.cd * (api.cdMul ?? 1) * (api.cdK?.[key] ?? 1); say2(sk.line);
    return true;
  }

  function updateQ(dt) {
    const s = A.state;
    if (s && s.kind === "draw") { act.prev.copy(A.root.position); return; }   // chưa rút kiếm xong: chờ
    if (!s || s.name !== "LaoChem") {                                      // đòn xong: hiện hình lại
      shade.set(shade.k - dt * 5); if (shade.k <= 0) { shade.set(0); if (act.any) gain(ARISSA_SKILLS.Q.energy); act = null; }
      return;
    }
    act.started = true;
    const moved = s.moved ?? 0;
    shade.set(moved < 0.15 ? moved / 0.15 : moved > DASH - 0.4 ? (DASH - moved) / 0.4 + 0.15 : 1);   // hoá bóng lúc lao, hiện dần khi gần tới
    // vệt khói bóng dọc đường lao
    if (moved > 0.15 && moved < DASH - 0.2) mist?.burst(A.root.position.clone().setY(0.6 + Math.random() * 0.6), { power: 0.35, radius: 0.35, n: 6 });
    // trăng khuyết: đúng lúc nhát chém đầu của đòn
    const sw = A.swings.LaoChem?.[0];
    if (!act.cres && s.t >= (sw ? sw.t0 : s.dur * 0.35)) {
      act.cres = true; const f = new THREE.Vector3(0, 0, 1).applyQuaternion(A.root.quaternion);
      vfx.crescent(A.root.position.clone().addScaledVector(f, 0.6).setY(1.05), f, { width: 3.4, tilt: -0.3 });
      fx?.sound("slash", A.root.position); fx?.flash(A.root.position.clone().addScaledVector(f, 1).setY(1.05), CRIMSON, 3, 0.2);
    }
    // trúng: mục tiêu nằm trong dải rộng HIT_W hai bên đoạn đường vừa lao
    _a.copy(act.prev); _b.copy(A.root.position);
    const seg = _b.clone().sub(_a), L2 = seg.lengthSq(), dir = seg.lengthSq() > 1e-8 ? seg.clone().normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(A.root.quaternion);
    for (const tg of targets) {
      if (act.hits.has(tg)) continue;
      tg.obj.getWorldPosition(_t); _t.y = 0; _a.y = _b.y = 0;
      const u = L2 > 1e-8 ? THREE.MathUtils.clamp(_t.clone().sub(_a).dot(seg) / L2, 0, 1) : 0;
      _c.copy(_a).addScaledVector(seg, u);
      if (_c.distanceTo(_t) < HIT_W + tg.radius) { act.hits.add(tg); act.any = true; hit(tg, "Q", 1.5, dir); }
    }
    act.prev.copy(A.root.position);
  }

  function updateF() {
    const s = A.state;
    if (s && s.kind === "draw") return;
    if (!s || s.name !== "GiangThe") { act = null; return; }
    if (act.done || s.t < impactT) return;
    act.done = true;                                                       // CHẠM ĐẤT: nứt đỏ + sóng chấn + khói + hất tung
    A.root.updateMatrixWorld(true);
    const p = A.blade ? A.blade.localToWorld(new THREE.Vector3(0, 0.84, 0)).setY(0) : A.root.position.clone();
    p.lerp(_c.copy(A.root.position).setY(0), 0.4);
    const cr = vfx.cracks(p, CRACK_R); vfx.shock(p, CRACK_R + 0.5);
    zones.push({ p: p.clone(), r: CRACK_R, pts: cr.userData.points, t: 0, tick: 0, carry: 0 });
    mist?.burst(p.clone().setY(0.1), { power: 1.4, radius: 1.6, n: 110 });
    fx?.impact(p, { r: CRACK_R, power: 1.1, color: 0xff3018 });
    onImpact?.(p, 1);
    let any = false;
    for (const tg of targets) {
      const q = tg.obj.getWorldPosition(_t).setY(0), d = q.distanceTo(p); if (d > CRACK_R + tg.radius) continue;
      any = true; hit(tg, "F", 1.2, q.clone().sub(p).normalize());
      const e = air.find((x) => x.obj === tg.obj); if (e) e.t = 0; else air.push({ obj: tg.obj, y0: tg.obj.position.y, t: 0 });
    }
    if (any) gain(ARISSA_SKILLS.F.energy);
  }
  // ---- Ám Viêm Long Tức ----
  function inCone(q) {                                                   // q: vị trí (y = 0)
    const v = q.clone().sub(act.apex), L = v.length(); if (L > CONE_L) return false; if (L < 0.01) return true;
    return v.dot(act.dir) / L > Math.cos(CONE_A);
  }
  function addPool(p, r, life = POOL_T) {
    vfx.pool(p, r, { life }); pools.push({ p: p.clone().setY(0), r, t: 0, life, carry: 0 });
  }
  function updateBreath(dt) {                                         // (E cũ gọi Nyx - không dùng)
    const R = api.ride;
    if (act.mode === "ground") {
      const as = R?.assist;
      if (!as) { if (act.any) gain(ARISSA_SKILLS.E.energy); act = null; return; }   // Nyx đã bay đi
      if (as.phase !== "breath" || as.t < 0.8 || act.n >= 5) return;
      if (!act.pooled) fx?.sound("fire", act.apex, 1);
      if (!act.pooled) {                                                  // lửa vừa chạm đất: vũng bóng loang theo nón (còn 3 s sau khi tắt lửa)
        act.pooled = true; const life = BREATH_T + 1.1 - 0.8 + POOL_T;
        [[2, 1.3], [3.8, 1.8], [5.8, 2.3]].forEach(([d, r]) => addPool(act.apex.clone().addScaledVector(act.dir, d), r, life));
      }
      act.tick -= dt; if (act.tick > 0) return;
      act.tick = BURN_TICK; act.n++;
      for (const tg of targets) {
        const q = tg.obj.getWorldPosition(_t).setY(0); if (!inCone(q)) continue;
        act.any = true; const d = q.clone().sub(act.apex).normalize();
        if (!act.hit.has(tg)) { act.hit.add(tg); hit(tg, "E", BURN_PCT, d); } else burn(tg, "E", BURN_PCT, d);
      }
    } else {                                                              // cưỡi rồng: dải lửa dưới mõm rồng dọc đường bay
      act.t += dt;
      if (act.t > 3.4) { if (act.any) gain(ARISSA_SKILLS.E.energy); act = null; return; }
      if (act.t < 0.9 || act.t > 3.0) return;
      const g = R.mouthGround(new THREE.Vector3());
      if ((act.poolT -= dt) <= 0) { act.poolT = 0.35; addPool(g, 1.7); }
      act.tick -= dt; if (act.tick > 0) return; act.tick = 0.2;
      for (const tg of targets) {
        const q = tg.obj.getWorldPosition(_t).setY(0); if (q.distanceTo(g) > STRIP_R + tg.radius) continue;
        if (act.t - (act.last.get(tg) ?? -9) < 0.6) continue;              // mỗi mục tiêu tối đa 1 nhịp / 0,6 s
        const first = !act.last.has(tg); act.last.set(tg, act.t); act.any = true;
        const d = q.clone().sub(g).normalize(); if (first) hit(tg, "E", 0.9, d); else burn(tg, "E", 0.9, d);
      }
    }
  }
  function updatePools(dt) {                                               // vũng bóng: khói tím đen lững lờ + chậm / giảm giáp
    for (const [obj, st] of status) { st.t -= dt; if (st.t <= 0) status.delete(obj); }
    for (let i = pools.length - 1; i >= 0; i--) {
      const P = pools[i]; P.t += dt;
      P.carry += dt * 10 * P.r * (P.t < P.life - 0.8 ? 1 : 0.3);
      while (P.carry >= 1) { P.carry--; const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * P.r * 0.8;
        mist?.rise(new THREE.Vector3(P.p.x + Math.cos(a) * r, P.p.y + 0.05, P.p.z + Math.sin(a) * r), { power: 0.5, n: 1, up: 0.45 }); }
      for (const tg of targets) {
        const q = tg.obj.getWorldPosition(_t).setY(0); if (q.distanceTo(P.p) > P.r + tg.radius) continue;
        const st = status.get(tg.obj);
        if (!st) { status.set(tg.obj, { t: 0.5, slow: SLOW, armor: ARMOR }); const h = q.clone(); h.y = tg.h1 + 0.6; vfx.text(h, "Chậm · Giáp −20%", { color: "#c9a0ff", size: 0.2, life: 1 }); }
        else st.t = 0.5;                                                    // còn đứng trong vũng: giữ hiệu ứng (ra khỏi vũng còn 0,5 s)
      }
      if (P.t >= P.life) pools.splice(i, 1);
    }
  }

  function updateZones(dt) {                                               // sương độc bốc lên từ rãnh + trúng độc theo nhịp
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i]; z.t += dt;
      const fade = z.t < 0.4 ? z.t / 0.4 : z.t > POISON_T - 1 ? Math.max(0, POISON_T - z.t) : 1;   // dày dần sau lúc nứt, thưa dần giây cuối
      z.carry += dt * POISON_RATE * fade;
      while (z.carry >= 1 && z.pts.length) { z.carry--; mist?.rise(z.pts[(Math.random() * z.pts.length) | 0], { power: 0.6 + 0.4 * fade, n: 1, up: 0.9 }); }
      z.tick += dt;
      if (z.tick >= POISON_TICK && z.t <= POISON_T) {
        z.tick -= POISON_TICK;
        for (const tg of targets) {
          const q = tg.obj.getWorldPosition(_t); if (q.setY(0).distanceTo(z.p) > z.r + tg.radius) continue;
          const dmg = power * POISON_PCT * (z.burn ? 2.5 : 1) * (0.9 + Math.random() * 0.2), hp = q.clone();   // z.burn: lửa tím Thiên Long Giáng (mạnh hơn sương độc) hp.y = tg.h1 + 0.1;
          vfx.number(hp, dmg, { color: "#b07aff", small: true });
          onHit?.(tg, { skill: z.burn ? "4" : "F", dmg, poison: true, dir: q.clone().sub(z.p).normalize(), point: hp });
        }
      }
      if (z.t >= POISON_T) zones.splice(i, 1);
    }
  }
  function updateAir(dt) {                                                 // hất tung: parabol lên AIR_H rồi rơi về, chạm đất nảy nhẹ
    for (let i = air.length - 1; i >= 0; i--) {
      const e = air[i]; e.t += dt; const k = e.t / AIR_T;
      e.obj.position.y = e.y0 + (k < 1 ? 4 * AIR_H * k * (1 - k) : k < 1.25 ? 0.12 * Math.sin((k - 1) / 0.25 * Math.PI) : 0);
      if (k >= 1.25) { e.obj.position.y = e.y0; air.splice(i, 1); }
    }
  }

  function update(dt) {
    for (const k in left) left[k] = Math.max(0, left[k] - dt);
    invul = Math.max(0, invul - dt);
    const st = A.state; if (trail && st && st.kind !== "draw" && st.name !== "RaLenh" && st.name !== "GongSuc") trail.on(0.06, act ? 1.8 : st.step >= 0 ? 1 + st.step * 0.4 : 1.3);   // đòn thường cũng có vệt
    if (act?.key === "Q") updateQ(dt);
    else if (act?.key === "E") updateE(dt);
    else if (act && /^[1-4]$/.test(act.key)) updateUlt(dt);
    else if (act?.key === "F") updateF();
    updateAir(dt); updateZones(dt); updatePools(dt); updateBombs(dt); updateSwords(dt); LH.update(dt);
  }

  const api = {
    ready(k) { k = String(k) === "R" ? "1" : String(k); if (k in left) left[k] = 0; },
    ride,
    cast, update, gain,
    status: (obj) => status.get(obj) ?? null,
    get invulnerable() { return invul > 0; },
    get energy() { return energy; },
    get busy() { return !!act; },
    get airborne() { return air.map((e) => e.obj); },
    impactT,
    get list() { const r = api.ride?.state === "riding"; return Object.entries(ARISSA_SKILLS).map(([key, s]) => ({ key, name: r && s.nameRide ? s.nameRide : s.name, cd: s.cd * (api.cdMul ?? 1), left: left[key], energy: s.ult ? s.energy : 0 })); },   // energy: chỉ tuyệt chiêu TỐN (chiêu thường là lượng NẠP)
    lift: null,                                                          // chiêu 4 đang nâng người (m) -> hero_unit.js đặt U.air
    reset() { for (const k in left) left[k] = 0; },
  };
  return api;
}
