// Thư viện TƯỚNG ARISSA (nhân vật Mixamo cầm Huyết Nguyệt Kiếm - glb do tools/mixamo_nhan_vat.py + mixamo_xuat_glb.py dựng).
//   const A = await loadArissa({ root, targets, onHit, mist });   root: Group của trang / game (dời, quay nhân vật bằng root)
//   mỗi khung: A.update(dt)                       -> chạy động tác, dời root theo đòn tự di chuyển, tính đòn trúng
//   A.setBase("Dung" | "Di" | "Chay" | "Cuoi")    -> động tác nền (trộn mượt); A.speed() = tốc độ tiến m/s đúng nhịp chân nền (0 khi đang đánh)
//   A.seatHips                                     -> vị trí khớp hông lúc ngồi Cuoi (khung root) - cưỡi rồng: dragon_ride.js
//   A.attack("Chem" | "Chem2" | "NhayChem" | "LaoChem" | "RutKiem" | "GongSuc")   -> đánh 1 đòn lẻ
//   A.attack(n, { rmScale, noHit })               -> chiêu dùng lại đòn: rmScale nhân quãng tự di chuyển (Nguyệt Ảnh Trảm lao 6 m), noHit: không tính trúng theo kiếm (chiêu tự tính)
//   A.tracks[n] = { hips: [], tip: [] }           -> độ cao khớp hông / mũi kiếm mỗi khung (30 khung/s) của đòn n, đo lúc nạp (chiêu tìm lúc tiếp đất...)
//   A.comboPress()                                -> combo bấm liên tiếp ARISSA_COMBO: bấm trong lúc đòn đang chém -> nối đòn sau ngay khi nhát cuối xong
//   KIẾM TRÊN LƯNG / TRONG TAY: A.armed (false lúc đầu = kiếm đeo chéo sau lưng, nền dùng clip ThuongDung / ThuongDi / ThuongChay)
//     đánh / combo khi chưa rút -> tự rút kiếm (RutKiem) rồi đánh; đứng yên ARISSA_SHEATH_AFTER giây không đánh -> tự cất (RutKiem chạy ngược)
//     A.draw() / A.sheath() / A.setArmed(v) (đổi ngay, không động tác); A.autoSheath = false để tắt tự cất
//   targets: [{ obj, radius, h0, h1 }]  - mục tiêu hình trụ đứng (vd hình nộm dummy.js: { obj: d, ...d.userData.target })
//   onHit(target, { move, swing, point, dir, combo }) - mỗi nhát chém trúng 1 mục tiêu gọi 1 lần (dir: hướng lưỡi đang lướt, thế giới)
// Đòn trúng tính theo ĐƯỜNG KIẾM THẬT: lúc nạp, chạy thử mọi đòn để tìm các nhát chém (đoạn mũi kiếm lướt > 5 m/s) -> A.swings;
// trong nhát chém, lưỡi kiếm (đoạn chuôi -> mũi) chạm trụ mục tiêu mới tính trúng.
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const ARISSA_URL = "static/models/arissa_thu/arissa_lod0.glb";
export const ARISSA_MOVES = [["Chem", "Chém kiếm lớn"], ["Chem2", "Chém liên hoàn"], ["NhayChem", "Nhảy chém"], ["LaoChem", "Lao tới chém"], ["RutKiem", "Rút / cất kiếm"], ["GongSuc", "Gồng sức"],
  ["ChemNgang", "Chém ngang"], ["GiangThe", "Nhảy đáp (Giáng Thế)"], ["RaLenh", "Ra lệnh"]];
export const ARISSA_COMBO = ["Chem", "Chem2", "LaoChem"];
export const ARISSA_BASE_SPEED = { Chay: 4.5, Di: 1.48, Dung: 0 };          // Di: 1,33 m / 27 khung
const TIP = new THREE.Vector3(0, 0.84, 0), HILT = new THREE.Vector3(0, 0.12, 0);   // mũi / gốc lưỡi trong khung kiếm
const SWING_SPEED = 5, FPS = 30;
export const ARISSA_SHEATH_AFTER = 6;                                       // giây đứng yên không đánh -> tự cất kiếm
const THUONG = { Dung: "ThuongDung", Di: "ThuongDi", Chay: "ThuongChay" };  // nền lúc kiếm trên lưng
const DRAW_CUT = 0.55;                                                     // rút kiếm: kiếm về tay (khung 12) + chút -> nối đòn đánh từ đây
// CẢM GIÁC ĐÒN (2026-11-24, học từ Huyết Nguyệt): đòn thường (combo) chạy nhanh COMBO_SPEED lần, rút kiếm để đánh nhanh DRAW_SPEED lần,
// mỗi nhát trúng KHỰNG HÌNH HITSTOP giây (tướng gần như đứng hình -> cảm giác chém vào thịt), nối đòn sau ngay khi nhát cuối vừa xong.
// A.canMove -> true khi đòn thường đã qua nhát chém cuối: hero_unit.js cho bấm hướng huỷ đòn chạy đi luôn (không phải đợi hết động tác thu kiếm)
export const COMBO_SPEED = 1.35, DRAW_SPEED = 1.8, HITSTOP = 0.06;

export async function loadArissa(opts = {}) {
  const [g, more] = await Promise.all([new GLTFLoader().loadAsync(opts.url ?? ARISSA_URL), opts.url ? [] : extraClips(ARISSA_EXTRA)]);
  g.animations.push(...more);
  return createArissa(g, opts);
}
// động tác thêm (né lăn, né lùi, né ngang, nhảy, rơi, lộn nhào - Mixamo, tools/dong_tac_them.py): file chỉ có xương + clip, gộp vào clip của tướng
//   Lan · NeLui · NeTrai · Nhay · Roi (lặp) · LonNhao   (clip tên bắt đầu "_" là clip kiểm tra -> bỏ) · không có file thì thôi (tướng vẫn chạy như cũ)
export const ARISSA_EXTRA = "static/models/arissa_thu/arissa_them.glb";
export async function extraClips(url) {
  try { const g = await new GLTFLoader().loadAsync(url); return g.animations.filter((c) => !c.name.startsWith("_")); }
  catch (e) { console.warn("Không có động tác thêm", url, e?.message ?? e); return []; }
}

// đoạn thẳng a0-a1 với b0-b1: khoảng cách gần nhất + điểm trên a
function segSeg(a0, a1, b0, b1, out) {
  const d1 = a1.clone().sub(a0), d2 = b1.clone().sub(b0), r = a0.clone().sub(b0);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-9 ? THREE.MathUtils.clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = THREE.MathUtils.clamp((b - c) / a, 0, 1); }
  out.copy(a0).addScaledVector(d1, s);
  return out.distanceTo(b0.clone().addScaledVector(d2, t));
}

const _hp = new THREE.Vector3();
export function createArissa(g, { root = new THREE.Group(), targets = [], onHit = null, mist = null, combo = ARISSA_COMBO, comboSpeed = COMBO_SPEED } = {}) {
  const model = g.scene; root.add(model);
  let blade = null, rm = {};
  model.traverse((o) => {
    if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (!/kiem/i.test(o.name)) o.material.side = THREE.DoubleSide; }
    if (!blade && /huyet_nguyet_kiem/i.test(o.name)) blade = o;
    if (o.userData?.root_motion) { try { rm = JSON.parse(o.userData.root_motion); } catch { /* glb cũ */ } }
  });
  const mixer = new THREE.AnimationMixer(model), acts = {};
  g.animations.forEach((c) => (acts[c.name] = mixer.clipAction(c)));

  // ---- tìm nhát chém của từng đòn: chạy thử, đo tốc độ mũi kiếm ----
  const swings = {}, cancelAt = {}, tracks = {};
  const hipsB = (() => { let b = null; model.traverse((o) => { if (!b && o.isBone && o.name.endsWith("Hips")) b = o; }); return b; })();
  for (const [name] of ARISSA_MOVES) {
    const a = acts[name]; if (!a || !blade) continue;
    mixer.stopAllAction(); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
    const dur = a.getClip().duration, list = [], tr = (tracks[name] = { hips: [], tip: [] }); let prev = null, cur = null;
    for (let t = 0; t <= dur + 1e-6; t += 1 / FPS) {
      mixer.setTime(t); model.updateMatrixWorld(true);
      const tip = blade.localToWorld(TIP.clone()), sp = prev ? tip.distanceTo(prev) * FPS : 0; prev = tip;
      tr.tip.push(+tip.y.toFixed(3)); if (hipsB) tr.hips.push(+hipsB.getWorldPosition(_hp).y.toFixed(3));
      // 1 nhát = đoạn mũi kiếm nhanh > 5 m/s; chậm xuống dưới 35% đỉnh của nhát đang chém là hết nhát (chém liên hoàn tách được từng nhát)
      if (cur && (sp < Math.max(SWING_SPEED, cur.peak * 0.35))) cur = null;
      if (sp > SWING_SPEED) { if (cur) { cur.t1 = t; cur.peak = Math.max(cur.peak, sp); } else list.push((cur = { t0: t, t1: t, peak: sp })); }
    }
    swings[name] = list.filter((s) => s.t1 - s.t0 >= 0.05 && s.peak >= 8)   // bỏ lúc vung lấy đà (chậm)
      .map((s) => ({ t0: +(s.t0 - 1 / FPS).toFixed(3), t1: +s.t1.toFixed(3), peak: +s.peak.toFixed(1) }));
    const last = swings[name].at(-1);
    cancelAt[name] = last ? Math.min(dur - 0.2, last.t1 + 0.04) : dur * 0.6;     // nối đòn sau từ lúc này (nhát cuối vừa xong)
    a.stop();
  }
  // ---- tư thế ngồi cưỡi (Cuoi): vị trí khớp hông trong khung model -> dragon_ride.js đặt người lên yên ----
  let seatHips = null;
  const hipsBone = (() => { let b = null; model.traverse((o) => { if (!b && o.isBone && o.name.endsWith("Hips")) b = o; }); return b; })();
  if (acts.Cuoi && hipsBone) {
    mixer.stopAllAction(); acts.Cuoi.reset().play(); mixer.setTime(0); model.updateMatrixWorld(true);
    seatHips = model.worldToLocal(hipsBone.getWorldPosition(new THREE.Vector3())); acts.Cuoi.stop();
  }
  mixer.stopAllAction(); mixer.setTime(0);

  let base = "Dung", atk = null, yawTo = null, armed = false, idle = 0, autoSheath = true, freeze = 0, spdMul = 1;
  // kiếm đeo lưng: khói đen xoắn ốc chạy dọc lưỡi (chuôi -> mũi); rút ra thì tắt
  const backSmoke = blade && mist?.wrapBlade ? mist.wrapBlade(blade, new THREE.Vector3(0, 0.02, 0), TIP, { r: 0.06, rate: 90, turns: 3.2, color: [0.03, 0.0, 0.05], glow: [0.55, 0.04, 0.3], size: 1.3 }) : null;
  const clipOf = (b, arm = armed) => (!arm && acts[THUONG[b]] ? THUONG[b] : b);   // tên clip thật của nền b
  acts[clipOf(base)]?.play(); mixer.update(0); root.updateMatrixWorld(true);
  model.position.y = -new THREE.Box3().setFromObject(model, true).min.y;     // đáy giày chạm y = 0 (đo trên lưới đã uốn xương)
  if (seatHips) seatHips.add(model.position);                            // -> khung root

  function setBase(name, fade = 0.25) {
    if (name === base || !acts[name]) return;
    const old = acts[clipOf(base)]; base = name;
    if (atk) return;                                                    // đang đánh: đánh xong trộn về nền mới
    const a = acts[clipOf(name)]; a.reset(); a.enabled = true; a.play(); if (old) a.crossFadeFrom(old, fade, false);
  }
  const _p = new THREE.Vector3();
  function nearest(maxD) {
    let best = null, bd = maxD;
    for (const t of targets) { const d = t.obj.getWorldPosition(_p).distanceTo(root.position); if (d < bd) { bd = d; best = t; } }
    return best && best.obj.getWorldPosition(new THREE.Vector3());
  }
  // kind: "atk" đòn đánh | "draw" rút kiếm (then = đòn nối sau khi rút) | "sheath" cất kiếm (RutKiem chạy ngược)
  function start(name, fade = 0.1, step = -1, kind = "atk", then = null, opts = {}) {
    const a = acts[name]; if (!a) return false;
    const from = atk ? acts[atk.name] : acts[clipOf(base)];
    const rev = kind === "sheath", dur = a.getClip().duration;
    const ts = kind === "move" || opts.speed != null ? opts.speed ?? 1 : kind === "atk" && step >= 0 ? comboSpeed * spdMul : kind === "draw" && then ? DRAW_SPEED : 1;   // đòn thường / rút kiếm để đánh: nhanh hơn
    a.reset(); a.setLoop(opts.loop ? THREE.LoopRepeat : THREE.LoopOnce, opts.loop ? Infinity : 1); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveTimeScale(rev ? -1 : ts); a.setEffectiveWeight(1);
    if (opts.from != null) a.time = opts.from;                          // bắt đầu giữa clip (bỏ đoạn lấy đà; chém trên không bắt đầu từ lúc vung)
    if (rev) a.time = dur;
    a.play();
    if (from && from !== a) a.crossFadeFrom(from, fade, false);
    atk = { name, kind, then, opts, t: opts.from ?? 0, ts, dur: kind === "move" ? (opts.loop ? Infinity : opts.to ?? dur) : dur, rm: kind === "atk" ? rm[name] : null, rs: opts.rmScale ?? 1, q: 0, first: true, step, queued: false, hits: new Set(), sw: kind === "atk" ? swings[name] ?? [] : [] };
    if (kind === "draw" || name === "RutKiem") armed = kind !== "sheath";  // từ lúc rút: nền sau đó là nền cầm kiếm
    if (kind !== "sheath" && kind !== "move") { idle = 0; const p = nearest(7); if (p) yawTo = Math.atan2(p.x - root.position.x, p.z - root.position.z); }   // quay mặt về mục tiêu gần nhất
    return true;
  }
  function attack(n, opts = {}) {
    if (atk && !opts.force) return false;                                // force: cắt ngang động tác đang chạy (chém trên không cắt tư thế rơi)
    if (opts.force && !armed) setArmed(true);
    if (!armed && n !== "RutKiem" && acts.RutKiem) return start("RutKiem", 0.12, -1, "draw", { name: n, step: -1, opts });
    if (n === "RutKiem") return armed ? sheath() : draw();               // RutKiem = rút / cất (bật tắt)
    return start(n, 0.1, -1, "atk", null, opts);
  }
  function comboPress() {
    if (!atk) return armed || !acts.RutKiem ? start(combo[0], 0.1, 0) : start("RutKiem", 0.12, -1, "draw", { name: combo[0], step: 0 });
    if (atk.kind === "draw" && atk.then) { if (atk.then.step === 0) atk.then.queued = true; return true; }   // đang rút để đánh: nhớ lệnh nối
    if (atk.step >= 0 && atk.step < combo.length - 1) atk.queued = true;    // nhớ lệnh, nối khi tới lúc
    return true;
  }
  const draw = () => !atk && !armed && start("RutKiem", 0.15, -1, "draw");
  // động tác thân (né, nhảy, lộn nhào - clip thêm từ <tuong>_them.glb): không tính chém trúng, không rút kiếm, huỷ đòn đang chém
  //   opts: speed (nhân tốc), from / to (giây: chỉ chạy đoạn này), loop (lặp tới khi gọi cancel / play khác), fade
  function play(name, opts = {}) {
    if (!acts[name]) return false;
    return start(name, opts.fade ?? 0.08, -1, "move", null, { ...opts, noHit: true });
  }
  const sheath = () => !atk && armed && !!acts.RutKiem && start("RutKiem", 0.2, -1, "sheath");
  function setArmed(v) {                                                // đổi ngay (không động tác)
    v = !!v; if (v === armed) return; const old = acts[clipOf(base)]; armed = v; idle = 0;
    if (atk) return; const a = acts[clipOf(base)]; if (a === old) return;
    a.reset(); a.enabled = true; a.play(); old?.stop();
  }
  const tipPrev = new THREE.Vector3(), tip = new THREE.Vector3(), hilt = new THREE.Vector3(), b0 = new THREE.Vector3(), b1 = new THREE.Vector3(), hitP = new THREE.Vector3(), dirV = new THREE.Vector3();
  function moveRoot(q) {                                                // đòn tự di chuyển: dời root tới quãng q (m) theo hướng đã lưu, quay theo root
    const { huong } = atk.rm; q *= atk.rs; root.position.addScaledVector(dirV.set(...huong).applyQuaternion(root.quaternion), q - atk.q); atk.q = q;
  }
  function update(dt) {
    if (freeze > 0) { freeze -= dt; dt *= 0.06; }                          // khựng hình khi trúng
    mixer.update(dt);
    if (backSmoke) backSmoke.on = !armed;
    if (yawTo != null) {
      const d = Math.atan2(Math.sin(yawTo - root.rotation.y), Math.cos(yawTo - root.rotation.y));
      root.rotation.y += d * Math.min(1, dt * 14); if (Math.abs(d) < 0.01) yawTo = null;
    }
    if (!atk) {                                                         // tự cất kiếm khi đứng yên lâu
      idle = base === "Cuoi" ? 0 : idle + dt;
      if (autoSheath && armed && base === "Dung" && idle > ARISSA_SHEATH_AFTER) sheath();
      return;
    }
    atk.t += dt * atk.ts;
    if (atk.rm) { const { fps, quang } = atk.rm, x = Math.min(atk.t * fps, quang.length - 1), k = Math.floor(x);
      moveRoot(quang[k] + (quang[Math.min(k + 1, quang.length - 1)] - quang[k]) * (x - k)); }
    if (blade) {
      root.updateMatrixWorld(true);
      blade.localToWorld(tip.copy(TIP)); blade.localToWorld(hilt.copy(HILT));
      const sp = atk.first ? 0 : tip.distanceTo(tipPrev) / Math.max(dt, 1e-3);
      if (sp > 2.5 && mist && atk.kind === "atk") mist.slash(hilt, tip, { power: Math.min(1, sp / 10), n: 9 });
      const si = atk.sw.findIndex((s) => atk.t >= s.t0 - 0.03 && atk.t <= s.t1 + 0.03);
      if (si >= 0 && !atk.first && !atk.opts.noHit) for (const tg of targets) {
        const key = targets.indexOf(tg) + ":" + si; if (atk.hits.has(key)) continue;
        tg.obj.getWorldPosition(b0); b1.copy(b0); b0.y += tg.h0; b1.y += tg.h1;
        if (segSeg(hilt, tip, b0, b1, hitP) < tg.radius) {
          atk.hits.add(key);
          if (atk.step >= 0 && freeze <= 0) freeze = HITSTOP;              // đòn thường trúng: khựng
          onHit?.(tg, { move: atk.name, swing: si, point: hitP.clone(), dir: tip.clone().sub(tipPrev).normalize(), combo: atk.step });
        }
      }
      tipPrev.copy(tip); atk.first = false;
    }
    if (atk.kind === "draw" && atk.then && atk.t >= Math.min(DRAW_CUT, atk.dur - 0.2)) { const n = atk.then; start(n.name, 0.15, n.step, "atk", null, n.opts); atk.queued = !!n.queued; return; }
    if (atk.queued && atk.t >= cancelAt[atk.name]) { start(combo[atk.step + 1], 0.12, atk.step + 1); return; }
    if (atk.t >= atk.dur - 0.15) {                                      // 0,15 s cuối: trộn về nền
      if (atk.rm) moveRoot(atk.rm.quang.at(-1));
      const from = acts[atk.name], c = acts[clipOf(base)]; atk = null; idle = 0;
      c.reset(); c.enabled = true; c.setEffectiveTimeScale(1); c.play(); c.crossFadeFrom(from, 0.15, false);
    }
  }
  function cancel(fade = 0.08) {                                       // huỷ đòn đang đánh (nhảy né): trộn nhanh về nền
    if (!atk) return; const from = acts[atk.name], c = acts[clipOf(base)]; atk = null; idle = 0;
    c.reset(); c.enabled = true; c.setEffectiveTimeScale(1); c.play(); if (from && from !== c) c.crossFadeFrom(from, fade, false);
  }
  return {
    root, model, mixer, acts, blade, swings, tracks, cancelAt, rootMotion: rm, targets, seatHips,
    setBase, attack, comboPress, update, draw, sheath, setArmed, cancel, play,
    has: (n) => !!acts[n],
    hitstop: (s = HITSTOP) => { freeze = Math.max(freeze, s); },
    get canMove() { return !!atk && atk.kind === "atk" && atk.step >= 0 && atk.t >= cancelAt[atk.name]; },
    get comboSpeed() { return spdMul; }, set comboSpeed(v) { spdMul = v; },   // Thân Pháp (Đạo Điểm) nhân thêm tốc đòn thường
    speed: () => (atk ? 0 : ARISSA_BASE_SPEED[base] ?? 0),
    get base() { return base; },
    get armed() { return armed; },
    get autoSheath() { return autoSheath; }, set autoSheath(v) { autoSheath = !!v; },
    get state() { return atk && { name: atk.name, kind: atk.kind, t: atk.t, dur: atk.dur, step: atk.step, queued: atk.queued, moved: atk.q }; },
    bone: (n) => { let b = null; model.traverse((o) => { if (!b && o.isBone && o.name.endsWith(n)) b = o; }); return b; },
  };
}
