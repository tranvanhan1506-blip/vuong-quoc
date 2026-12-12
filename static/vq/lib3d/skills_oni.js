// BỘ CHIÊU QUỶ CƠ trong game (chép từ trang xem static/vq/_oni.html - cùng thư viện hiệu ứng lib3d/).
//   const S = createOniSkills({ hero: O, scene, camera, vfx, fx, query, standAt, power, onHit, onImpact, say });   S.update(dt) · S.cast("Q" | "E" | "F" | "R" | "1".."4")
//   query(R) -> [{ unit, obj, radius, h1 }] địch trong R m · onHit(tg, { skill, dmg, stun, dir, point }) - game trừ máu
//   S.list -> [{ key, name, cd, left, energy? }] · S.energy (Quỷ Hoả 0-100: đòn trúng nạp, tuyệt chiêu tốn 50) · S.busy · S.invulnerable · S.gain(n)
//   S.normalHit(tg, info) -> hiệu ứng trúng đòn thường (máu + khói) · S.onSwing(name, t) -> đòn thường Chém liên hoàn bắn trăng khói
// Đòn thường: combo Chém -> Chém liên hoàn (mỗi nhát bắn 1 TRĂNG KHÓI bay 30 m, vỡ thành bướm cắn) -> Chém ngang
// Q NGUYỆT ẢNH TRẢM (Lao chém): lướt 6 m xuyên địch, bóng khói dọc đường · E GIÁNG THẾ: đao bổ đất -> hàng gai 10 m
// F ĐIỆP ẢNH TRẢM (Nhảy chém): tung đàn bướm đen về trước cắn địch
// 1 / R QUỶ DIỆN NGUYỆT VŨ: bay lên, mặt quỷ khói sau lưng, mỗi nhát chém trên không mưa 6 trăng xuống địch quanh 16 m
// 2 VẠN ĐIỆP TÁNG: lốc bướm 8 m hút địch, nhịp 0,5 s, cuối nổ
// 3 NGUYỆT THỰC THIỂM TRẢM: chớp xuyên tối đa 5 địch trong 14 m, nhát cuối chớp về chỗ cũ nở vòng khói 12 m
// 4 ĐỊA NGỤC GAI TRẬN: đao cắm đất -> 3 vòng gai tới 12 m, trúng: choáng 2,4 s
import { THREE } from "../../lib3d/core.js";
import { createAfterimage } from "../../lib3d/afterimage.js";
import { createCrescentWaves } from "../../lib3d/crescent.js";
import { createButterflySwarm } from "../../lib3d/bfswarm.js";
import { createGroundSpikes } from "../../lib3d/groundspikes.js";
import { createSmokeMask } from "../../lib3d/smokemask.js";
import { createButterflyVortex } from "../../lib3d/bfvortex.js";
import { createMoonRing } from "../../lib3d/moonring.js";
import { createSmokePuffs } from "../../lib3d/smokepuffs.js";
import { createHitFx } from "../../lib3d/hitfx.js";

export const ONI_SKILLS = {
  Q: { name: "Nguyệt Ảnh Trảm", clip: "LaoChem", cd: 6 },
  E: { name: "Giáng Thế", clip: "GiangThe", cd: 9 },
  F: { name: "Điệp Ảnh Trảm", clip: "NhayChem", cd: 8 },
  1: { name: "Quỷ Diện Nguyệt Vũ", clip: "QuyDien", cd: 24, energy: 50, ult: true },
  2: { name: "Vạn Điệp Táng", clip: "VanDiep", cd: 24, energy: 50, ult: true },
  3: { name: "Nguyệt Thực Thiểm Trảm", clip: "NguyetThuc", cd: 24, energy: 50, ult: true },
  4: { name: "Địa Ngục Gai Trận", clip: "GaiTran", cd: 24, energy: 50, ult: true },
};
const BLUE = 0x3a7cff;

export async function createOniSkills({ hero: O, scene, camera, vfx, fx = null, query = () => [], standAt = () => 0, power = 100, onHit = null, onImpact = null, say = null }) {
  const left = {}; for (const k in ONI_SKILLS) left[k] = 0;
  let energy = 50, act = null, invuln = 0;
  const model = O.model, root = O.root;
  // ---- hiệu ứng (dùng chung với trang xem) ----
  const AI = createAfterimage(scene, { color: 0x0b0b12, opacity: 0.3, smoke: true, count: 8, every: 0.03 });   // 2026-11-26 bớt đậm
  AI.watch(model, O.bladeBone, { minSpeed: 5, tipLocal: O.daoTip });
  // 12/12: vệt sáng theo lưỡi đao khopesh (đánh / chiêu đều cầm đao) - vàng đồng, đòn combo sau mạnh dần (skillpolish.js FX.trail)
  const trail = fx?.trail ? fx.trail(O.bladeBone, O.daoTip.clone(), O.daoTip.clone().multiplyScalar(0.12), { color: 0xffa83a }) : null;
  const HF = createHitFx(scene, { groundY: -1e5 });                    // đất thật không phẳng: giọt máu không đọng (vết loang chỉ ở trang xem)
  const MK = createSmokeMask(scene, { size: 8 });
  const BSP = createSmokePuffs(scene, { count: 1500, core: 0x05070c, rim: BLUE, alpha: 0.6 });
  // mục tiêu cho thư viện hiệu ứng: { pos (tâm thân), radius, alive, tg } - pos bị lốc hút -> dời lại gốc quái
  const wraps = new WeakMap(); let live = [];
  const wrap = (tg) => { let w = wraps.get(tg.unit); if (!w) { w = { pos: new THREE.Vector3(), prev: new THREE.Vector3(), radius: 0.5, tg }; Object.defineProperty(w, "alive", { get: () => !tg.unit.dead }); wraps.set(tg.unit, w); } w.tg = tg; return w; };
  const refresh = (R = 40) => {
    live = query(R).map(wrap);
    for (const w of live) { const p = w.tg.obj.position; w.radius = w.tg.radius; w.pos.set(p.x, p.y + (w.tg.h1 ?? 1.6) * 0.5, p.z); w.prev.copy(w.pos); }
  };
  const pullBack = () => { for (const w of live) { const o = w.tg.obj.position; o.x += w.pos.x - w.prev.x; o.z += w.pos.z - w.prev.z; } };
  const gain = (n) => (energy = Math.min(100, energy + n));
  const lastHit = new WeakMap();
  function hit(w, skill, pct, extra = {}) {
    const tg = w.tg ?? w; if (!tg.unit || tg.unit.dead) return;
    const now = performance.now(); if (extra.gap && now - (lastHit.get(tg.unit) ?? 0) < extra.gap * 1000) return; lastHit.set(tg.unit, now);
    const dmg = power * pct * (0.92 + Math.random() * 0.16);
    const p = tg.obj.position.clone(); p.y += (tg.h1 ?? 1.6) * 0.6;
    vfx?.number?.(p.clone().setY(p.y + 0.8), dmg, { color: "#9cc0ff" });
    HF.hit(p, extra.dir ?? p.clone().sub(root.position).setY(0.15), { kinds: ["slash", "blood", "smoke"], power: Math.min(1.4, 0.5 + pct * 0.35) });
    gain(3);
    onHit?.(tg, { skill, dmg, point: p, ...extra });
  }
  const CW = createCrescentWaves(scene, { range: 30, speed: 40, orient: "along", groundY: -1e5,
    onMove: (W) => { for (const w of live) if (w.alive && Math.hypot(w.pos.x - W.pos.x, w.pos.z - W.pos.z) < w.radius + W.radius * 0.5 && Math.abs(w.pos.y - W.pos.y) < 1.2 + W.radius * 0.5) { hit(w, "moon", 0.4); return true; } },
    onEnd: (W) => SW.burst(W.pos, W.dir, 6) });
  const SW = await createButterflySwarm(scene, { onHit: (w) => hit(w, "bf", 0.12, { gap: 0.15 }) });
  const CR = createCrescentWaves(scene, { range: 40, speed: 30, size: 1.5, grow: 1.35, max: 16, orient: "along", smear: 5, groundY: -1e5,
    onMove: (W) => { if (W.pos.y <= standAt(W.pos.x, W.pos.z) + 0.35) return true; for (const w of live) if (w.alive && Math.hypot(w.pos.x - W.pos.x, w.pos.z - W.pos.z) < w.radius + W.radius * 0.5 && Math.abs(w.pos.y - W.pos.y) < 1.2 + W.radius * 0.5) { hit(w, "1", 0.6); return true; } },
    onEnd: (W) => { SW.burst(W.pos.clone(), W.dir.clone().setY(0.3), 4); fx?.dust?.(W.pos.clone(), 1.2); } });
  const spikeHit = (p, r, skill, pct, set, stun = 0) => { for (const w of live) if (w.alive && !set.has(w) && Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < w.radius + r) { set.add(w); hit(w, skill, pct, { stun }); } };
  let gsHit = new Set(), gtHit = new Set();
  const GS = createGroundSpikes(scene, { onHit: (p, r) => spikeHit(p, r, "E", 1.9, gsHit) });
  const GS2 = createGroundSpikes(scene, { max: 1400, perCluster: 2, speed: 14, hMin: 1.2, hMax: 2.4, width: 0.4, onHit: (p, r) => spikeHit(p, r, "4", 4.2, gtHit, 2.4) });
  const VX = await createButterflyVortex(scene, { radius: 8, onTick: (w) => hit(w, "2", 0.35), onBlast: (w) => hit(w, "2", 2.4) });
  const MR = createMoonRing(scene, { maxR: 12, onHit: (w) => hit(w, "3", 2.0) });
  const vp = () => { for (const x of [CW, CR, SW, GS, GS2, VX, MR, BSP, HF]) x.setViewport(innerHeight); }; vp(); addEventListener("resize", vp);

  const fwd = new THREE.Vector3(), sw = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const getFwd = () => { root.updateMatrixWorld(true); return fwd.set(0, 0, 1).applyQuaternion(root.quaternion).setY(0).normalize(); };
  const tip = () => O.bladeBone.localToWorld(O.daoTip.clone());
  const groundY = (p) => standAt(p.x, p.z);
  function fireMoon(m, clip = "Chem2") {                                  // trăng khói theo hướng vung
    getFwd(); const org = root.position.clone().addScaledVector(fwd, 0.9); org.y += 1.1;
    sw.copy(m.v).transformDirection(model.matrixWorld);
    CW.fire(org, fwd.clone(), sw.clone());
  }
  function fireRain(m) {                                                // Quỷ Diện: 6 trăng cắm xuống địch phía trước
    getFwd(); const side = new THREE.Vector3(fwd.z, 0, -fwd.x), o = root.position, t = tip();
    sw.copy(m.v).transformDirection(model.matrixWorld);
    const aims = live.filter((w) => { _a.copy(w.pos).sub(o); _a.y = 0; return w.alive && _a.length() < 16 && _a.dot(fwd) > 1; }).map((w) => w.pos.clone());
    for (let i = 0; i < 6; i++) {
      const p = aims.length ? aims[(m.n * 6 + i) % aims.length].clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2))
        : o.clone().addScaledVector(fwd, 4 + Math.random() * 10).addScaledVector(side, (Math.random() - 0.5) * 12).setY(o.y);
      const org = t.clone().addScaledVector(side, (i - 2.5) * 0.4);
      CR.fire(org, _b.copy(p).sub(org).normalize().clone(), sw.clone());
    }
    fx?.sound?.("slashHeavy", t, 0.9);
  }
  function blinkTo(to, faceDir) {                                       // Nguyệt Thực: chớp, để lại bóng + vệt khói
    AI.on(model, 0.01); AI.update(1e-4);
    const from = root.position.clone();
    for (let k = 0; k <= 24; k++) { const p = from.clone().lerp(to, k / 24); p.y += 0.4 + Math.random() * 1.4;
      BSP.emit(p, (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 1.2, 0.7 + Math.random() * 0.6, 0.5 + Math.random() * 0.4); }
    root.position.set(to.x, standAt(to.x, to.z), to.z); root.rotation.y = Math.atan2(faceDir.x, faceDir.z);
    fx?.sound?.("dash", to, 0.9);
  }
  // ---- tung chiêu ----
  function cast(key) {
    key = String(key); const K = ONI_SKILLS[key === "R" ? "1" : key]; if (key === "R") key = "1";
    if (!K || act || O.state || left[key] > 0) return false;
    if (K.energy && energy < K.energy) { say?.(`Thiếu Quỷ Hoả (${Math.round(energy)} / ${K.energy})`); return false; }
    refresh(40);
    const near = live.filter((w) => w.alive).sort((a, b) => a.pos.distanceToSquared(root.position) - b.pos.distanceToSquared(root.position))[0];
    if (near && near.pos.distanceTo(root.position) < 16) root.rotation.y = Math.atan2(near.pos.x - root.position.x, near.pos.z - root.position.z);
    if (!O.attack(K.clip, { noHit: !!K.ult })) return false;
    if (K.energy) energy -= K.energy;
    left[key] = K.cd * (api.cdMul ?? 1) * (api.cdK?.[key] ?? 1);
    act = { key, K, clip: K.clip, t: 0, peaks: (O.peaks[K.clip] ?? []).slice(), spike: O.spikeAt[K.clip], done: false, home: root.position.clone(), face: root.rotation.y, chain: [], n: 0, lastT: -9, vd: false };
    if (K.ult) { fx?.title?.(K.name, "#3a7cff"); fx?.darken?.(K.clip === "QuyDien" ? 4 : 3.5, 0.5, "4,8,24"); fx?.sound?.("ultimate", root.position, 1.1); say?.(K.name); }
    if (K.clip === "QuyDien") act.mask = 0.35;
    if (K.clip === "NguyetThuc") {                                      // chuỗi địch gần nhất, tối đa 5, trong 14 m
      const pool = live.filter((w) => w.alive && w.pos.distanceTo(act.home) < 14), at = act.home.clone();
      while (pool.length && act.chain.length < 5) { pool.sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at)); const w = pool.shift(); act.chain.push(w); at.copy(w.pos); }
    }
    if (K.clip === "GaiTran") { gtHit = new Set(); }
    if (K.clip === "GiangThe") { gsHit = new Set(); }
    if (K.clip === "LaoChem") { invuln = 0.4; act.dash = 6; }
    return true;
  }
  function onPeak(m) {
    const c = act.clip;
    if (c === "Chem2") fireMoon(m);
    else if (c === "QuyDien") { if (m.t > 0.6 && m.t < act.dur - 0.7) fireRain(m); }
    else if (c === "VanDiep") { if (!act.vd) { act.vd = true; VX.start(root.position.clone(), { dur: Math.max(1.5, act.dur - m.t - 0.55) }); fx?.sound?.("wind", root.position, 1.2); } }
    else if (c === "NguyetThuc") {
      if (m.t > act.dur - 1.4) { if (act.done) return; act.done = true;
        blinkTo(act.home, _a.set(Math.sin(act.face), 0, Math.cos(act.face)).clone()); MR.fire(act.home.clone(), { y: 1.0 }); fx?.sound?.("slashHeavy", act.home, 1.3); return; }
      if (act.n >= 5 || m.t - act.lastT < 0.28) return; act.lastT = m.t;
      const w = act.chain.length ? act.chain[act.n % act.chain.length] : null; act.n++;
      const aim = w ? w.pos.clone().setY(root.position.y) : act.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 0, 4 + Math.random() * 8));
      _b.copy(aim).sub(root.position).setY(0); if (_b.lengthSq() < 1e-4) _b.set(0, 0, 1); _b.normalize();
      blinkTo(aim.clone().addScaledVector(_b, 1.8), _b.clone());
      if (w) { hit(w, "3", 2.2); fx?.hit?.(w.pos.clone(), BLUE, true); }
    }
    else if (c === "NhayChem") { getFwd(); SW.burst(tip(), fwd.clone().setY(0.25), 26); }
  }
  // đòn thường: Chém liên hoàn bắn trăng (hero_unit gọi qua S.update theo trạng thái A)
  let normal = null;
  function update(dt) {
    invuln = Math.max(0, invuln - dt);
    for (const k in left) left[k] = Math.max(0, left[k] - dt);
    const st = O.state;
    refresh(act?.K.ult ? 40 : 32);
    if (trail && st && (st.kind === "atk" || act) && st.kind !== "draw" && st.kind !== "move") trail.on(0.06, act ? (act.K.ult ? 2.2 : 1.8) : st.step >= 0 ? 1 + st.step * 0.4 : 1.3);
    // đòn thường Chém liên hoàn: bắn trăng ở mỗi đỉnh nhát chém
    if (!act && st && st.kind === "atk" && st.name === "Chem2") {
      if (!normal || normal.name !== st.name || st.t < normal.t) normal = { name: st.name, t: st.t, peaks: (O.peaks.Chem2 ?? []).slice() };
      normal.t = st.t; while (normal.peaks.length && normal.peaks[0].t <= st.t) fireMoon(normal.peaks.shift());
    } else if (!act) normal = null;
    if (act) {
      act.dur = O.acts[act.clip]?.getClip().duration ?? 2;
      const t = st && st.name === act.clip ? st.t : act.dur;
      while (act.peaks.length && act.peaks[0].t <= t) onPeak(act.peaks.shift());
      if (act.spike != null && t >= act.spike) { act.spike = null; spikeFire(); }
      if (act.dash > 0 && t < 0.55) {                                  // Q: lướt về trước, xuyên địch
        const s = Math.min(act.dash, 14 * dt); getFwd(); root.position.addScaledVector(fwd, s); root.position.y = groundY(root.position); act.dash -= s;
        if (Math.random() < 0.8) BSP.emit(root.position.clone().setY(root.position.y + 0.5 + Math.random()), 0, 0.4, 0, 0.8, 0.5);
        for (const w of live) if (w.alive && w.pos.distanceTo(root.position) < w.radius + 1.4) hit(w, "Q", 1.5, { gap: 1 });
      }
      if (act.mask != null && t >= act.mask) { act.mask = null; MK.show(maskPos(), act.dur - 0.85); } else if (act.clip === "QuyDien") MK.follow(maskPos());
      if (!st || st.name !== act.clip) { if (act.clip === "QuyDien") MK.hide(); act = null; }
    }
    const d = dt;
    CW.update(d); CR.update(d); SW.update(d, live); GS.update(d); GS2.update(d); MR.update(d, live); BSP.update(d); HF.update(d); MK.update(d); AI.update(d);
    VX.update(d, live); pullBack();
  }
  const _m = new THREE.Vector3();
  function maskPos() { getFwd(); return O.hips.getWorldPosition(_m).addScaledVector(fwd, -2.6).add(new THREE.Vector3(0, 3, 0)).clone(); }
  function spikeFire() {
    getFwd(); const c = root.position.clone(); c.y = groundY(c);
    if (act.clip === "GaiTran") {
      GS2.ring(c, { r0: 1.8, r1: 5, delay: 0, hold: 4 }); GS2.ring(c, { r0: 5.6, r1: 8.6, delay: 0.35, hold: 4 }); GS2.ring(c, { r0: 9.2, r1: 12, delay: 0.7, hold: 4 });
      fx?.dust?.(c, 2.5, 0x1c1c22, 18); fx?.flash?.(c.clone().setY(c.y + 0.5), BLUE, 3); fx?.sound?.("slam", c, 1.4); onImpact?.(c, 1.2);
    } else {
      const t = tip(); t.y = groundY(t); GS.fire(t, fwd.clone(), { length: 10 }); fx?.sound?.("slam", t, 1); onImpact?.(t, 0.7);
    }
  }
  const api = {
    ready(k) { k = String(k) === "R" ? "1" : String(k); if (k in left) left[k] = 0; },   // Đạo Điểm: hết hồi ngay (nhánh tự dùng lại)
    get list() { return Object.entries(ONI_SKILLS).map(([key, K]) => ({ key, name: K.name, cd: K.cd, left: left[key], energy: K.energy })); },
    get energy() { return energy; }, get busy() { return !!act; }, get invulnerable() { return invuln > 0; },
    cast, update, gain,
    normalHit(tg, info) { HF.hit(info.point, info.dir, { kinds: ["slash", "blood", "smoke"], power: 1 }); gain(4); },
    dodgeFx(from, to) { AI.on(model, 0.01); AI.update(1e-4);
      for (let k = 0; k <= 16; k++) { const p = from.clone().lerp(to, k / 16); p.y += 0.3 + Math.random() * 1.4; BSP.emit(p, (Math.random() - 0.5), 0.4 + Math.random() * 0.4, (Math.random() - 0.5), 0.6 + Math.random() * 0.5, 0.45 + Math.random() * 0.3); } },
    smoke: BSP,
  };
  return api;
}
