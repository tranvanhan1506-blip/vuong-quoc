// BỘ CHIÊU JENIFER - "HUYẾT ẢNH" (trạng thái chiến binh, kiếm Huyết Nguyệt; dùng chiêu khi đang quyến rũ thì tự biến thân).
//   const S = createJeniferSkills({ hero: J, scene, vfx, mist, targets, power, onHit, onImpact, say });  mỗi khung S.update(dt) · S.cast("Q")
//   S.list -> [{ key, name, cd, left }] cho thanh chiêu · S.blood (Huyết Khí 0-100: đòn trúng nạp, tuyệt chiêu R tiêu 100)
//   onHit(tg, { skill, dmg, crit, bleed, dir, point }) - game trừ máu (bleed: nhịp chảy máu sau)
// Q HUYẾT ẢNH BỘ   : lao 7 m (đòn LaoChem kéo dài), để lại 4 bóng đỏ dọc đường; địch trên đường lao 150% + CHẢY MÁU 3 nhịp x 20%
// E HỒNG LIÊN TRẢM : xoay chém ngang (ChemNgang) 360° bán kính 4 m - 3 vệt trăng đỏ toả vòng tròn, 180%, đẩy lùi nhẹ
// F HUYẾT NGUYỆT GIÁNG: nhảy tới địch gần nhất trong 9 m (GiangThe), đáp xuống nứt đỏ + sóng chấn 4,5 m: 230% + choáng 1,2 s
// 1 / R HUYẾT NGUYỆT THỰC (tuyệt chiêu): gồng sức (GongSuc) rồi bung vòng trăng máu 7 m: 320% + hút 15% sát thương thành máu
// 2026-11-24 thêm (cho ngang Quỷ Cơ) - tuyệt chiêu 1-4 đều tốn 50 Huyết Khí:
// 2 HUYẾT LIÊN VŨ   : lộn nhào, 8 cánh sen máu xoay quanh người 4 s (đi lại được), nhịp 0,25 s cắt địch quanh 3,2 m + chảy máu
// 3 THIÊN HUYẾT CHÂM: 3 nhát chém nhanh, mỗi nhát bắn 1 quạt 7 kim máu bay 14 m (trúng địch đầu tiên + chảy máu)
// 4 HUYẾT ẢNH PHÂN THÂN: gồng sức, gọi 2 bóng Jenifer đỏ (bản sao có xương, tự chém) lao tới địch gần, đánh cùng 7 s
import { THREE } from "../../lib3d/core.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

export const JENIFER_SKILLS = {
  Q: { name: "Huyết Ảnh Bộ", cd: 6, line: "Theo kịp ta không?" },
  E: { name: "Hồng Liên Trảm", cd: 9, line: "Nở đi, hoa máu." },
  F: { name: "Huyết Nguyệt Giáng", cd: 12, line: "Quỳ xuống!" },
  1: { name: "Huyết Nguyệt Thực", cd: 26, blood: 50, ult: true, line: "Trăng máu đã lên." },
  2: { name: "Huyết Liên Vũ", cd: 24, blood: 50, ult: true, line: "Sen máu, nở rộ." },
  3: { name: "Thiên Huyết Châm", cd: 22, blood: 50, ult: true, line: "Ngàn kim, xuyên tim." },
  4: { name: "Huyết Ảnh Phân Thân", cd: 30, blood: 50, ult: true, line: "Chúng ta là một." },
};
const PETAL_N = 8, PETAL_R = 3.3, PETAL_T = 4, PETAL_TICK = 0.25;     // 2: sen máu
const NEEDLE_N = 7, NEEDLE_RANGE = 14, NEEDLE_SPEED = 32, NEEDLE_FAN = 0.9;   // 3: quạt kim (nửa góc 0,45 rad)
const CLONE_T = 7, CLONE_HIT = 0.6;                                    // 4: phân thân 7 s, mỗi 0,6 s 1 nhát
const RED = 0xff2240;

//   fx: createSkillPolish (skillpolish.js) - vệt kiếm, chớp, đá văng, chữ tuyệt chiêu, trời tối, tiếng (bỏ trống = như cũ)
export function createJeniferSkills({ hero: J, scene, vfx, mist = null, targets = [], power = 100, onHit = null, onImpact = null, say = null, fx = null }) {
  const blade = J.sword ?? J.blade;
  const trail = fx && blade ? fx.trail(blade, new THREE.Vector3(0, 0.95, 0), new THREE.Vector3(0, 0.15, 0), { color: 0xff3a78 }) : null;
  const left = {}; for (const k in JENIFER_SKILLS) left[k] = 0;
  let blood = 50, act = null; const bleeds = [];
  const _t = new THREE.Vector3(), _c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const pos = () => J.root.getWorldPosition(_c).clone();
  const fwd = () => new THREE.Vector3(0, 0, 1).applyQuaternion(J.root.quaternion).setY(0).normalize();
  const tpos = (tg) => tg.obj.getWorldPosition(_t).clone();
  const gain = (n) => (blood = Math.min(100, blood + n));
  function hit(tg, skill, pct, dir, extra = {}) {
    const dmg = power * pct * (0.92 + Math.random() * 0.16);
    const p = tpos(tg); p.y += tg.h1 + 0.25;
    vfx.number(p, dmg, { crit: extra.crit, color: extra.crit ? undefined : "#ff4060" });
    fx?.hit(p.clone().setY(p.y - 0.6), RED, skill === "F" || skill === "R");
    if (skill === "Q" || skill === "R") fx?.sound("blood", p, 0.6);
    mist?.burst(p.clone().setY(p.y - tg.h1 * 0.5), { power: 0.6, radius: 0.45, n: 20 });
    gain(6);
    onHit?.(tg, { skill, dmg, dir, point: p, ...extra });
    return dmg;
  }
  const say2 = (line) => { if (!line) return; say?.(line); const p = pos(); p.y += 2.2; vfx.text(p, line, { color: "#ff8fa8" }); };
  const nearest = (maxD) => { let tgt = null, bd = maxD; const c = pos().setY(0); for (const t of targets) { const d = tpos(t).setY(0).distanceTo(c); if (d < bd) { bd = d; tgt = t; } } return tgt && { tgt, d: bd }; };
  const face = (p) => { const c = pos(); J.root.rotation.y = Math.atan2(p.x - c.x, p.z - c.z); };

  // ---- 2 sen máu ----
  const petalMat = new THREE.MeshBasicMaterial({ color: 0xff2a48, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const petalGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.32, 0.45, 0, 1.0); s.quadraticCurveTo(-0.32, 0.45, 0, 0); return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2); })();
  let petals = null;                                                    // { g, t, tick }
  function startPetals() {
    if (petals) { petals.t = 0; return; }
    const g = new THREE.Group(); for (let i = 0; i < PETAL_N; i++) { const m = new THREE.Mesh(petalGeo, petalMat); m.scale.setScalar(0.9); g.add(m); }
    scene.add(g); petals = { g, t: 0, tick: 0 };
  }
  function updatePetals(dt) {
    if (!petals) return; const P = petals; P.t += dt; const c = pos();
    const k = P.t < 0.3 ? P.t / 0.3 : P.t > PETAL_T - 0.4 ? Math.max(0, (PETAL_T - P.t) / 0.4) : 1;
    P.g.position.set(c.x, c.y + 1.0, c.z);
    P.g.children.forEach((m, i) => { const a = P.t * 5 + (i / PETAL_N) * Math.PI * 2, r = PETAL_R * k;
      m.position.set(Math.cos(a) * r, Math.sin(P.t * 6 + i) * 0.25, Math.sin(a) * r); m.rotation.y = -a; m.scale.setScalar(0.9 * k + 0.01); });
    if (Math.random() < 0.5) { const m = P.g.children[(Math.random() * PETAL_N) | 0]; mist?.burst(m.getWorldPosition(new THREE.Vector3()), { power: 0.25, radius: 0.2, n: 3 }); }
    P.tick -= dt;
    if (P.tick <= 0 && k > 0.5) { P.tick = PETAL_TICK;
      for (const tg of targets) { const d = tpos(tg).sub(c).setY(0); if (d.length() < PETAL_R + 0.8 + tg.radius) { hit(tg, "2", 0.42, d.normalize()); if (Math.random() < 0.25) bleeds.push({ tg, n: 2, t: 0.8, sk: "2" }); } } }
    if (P.t >= PETAL_T) { scene.remove(P.g); petals = null; }
  }
  // ---- 3 kim máu ----
  const needleGeo = new THREE.CylinderGeometry(0.025, 0.006, 0.9, 5).rotateX(Math.PI / 2);
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff3050, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const needles = [];
  function fireFan() {
    const c = pos(), f = fwd(), base = Math.atan2(f.x, f.z);
    for (let i = 0; i < NEEDLE_N; i++) {
      const a = base + (i / (NEEDLE_N - 1) - 0.5) * NEEDLE_FAN, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const m = new THREE.Mesh(needleGeo, needleMat); m.position.set(c.x, c.y + 1.15, c.z).addScaledVector(d, 0.6); m.lookAt(m.position.clone().add(d)); scene.add(m);
      needles.push({ m, d, dist: 0 });
    }
    fx?.sound("slash", c, 0.8); fx?.flash(c.clone().setY(c.y + 1.1).addScaledVector(f, 0.8), RED, 3, 0.15);
  }
  function updateNeedles(dt) {
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i], s = NEEDLE_SPEED * dt; n.m.position.addScaledVector(n.d, s); n.dist += s;
      let hitT = null; for (const tg of targets) { const q = tpos(tg); if (Math.hypot(q.x - n.m.position.x, q.z - n.m.position.z) < tg.radius + 0.3) { hitT = tg; break; } }
      if (hitT) { hit(hitT, "3", 0.65, n.d.clone()); bleeds.push({ tg: hitT, n: 2, t: 0.8, sk: "3" }); }
      if (hitT || n.dist > NEEDLE_RANGE) { mist?.burst(n.m.position.clone(), { power: 0.3, radius: 0.25, n: 5 }); scene.remove(n.m); needles.splice(i, 1); }
    }
  }
  // ---- 4 phân thân: bản sao có xương, động tác riêng, đỏ trong mờ ----
  const cloneMat = new THREE.MeshBasicMaterial({ color: 0xff2040, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const clones = [];
  const clipOf = (n) => J.acts?.[n]?.getClip();
  function spawnClone(side) {
    const m = SkeletonUtils.clone(J.model); m.traverse((o) => { if (o.isMesh) { o.material = cloneMat; o.castShadow = false; o.frustumCulled = false; } });
    const g = new THREE.Group(); g.add(m); m.position.copy(J.model.position);
    const c = pos(), f = fwd(), sd = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(side * 1.8);
    g.position.copy(c).add(sd); g.rotation.y = J.root.rotation.y; scene.add(g);
    const mx = new THREE.AnimationMixer(m), run = clipOf("Chay") && mx.clipAction(clipOf("Chay"));
    run?.play();
    const C = { g, m, mx, run, t: 0, swing: Math.random() * CLONE_HIT, side, cur: run };
    mist?.burst(g.position.clone().setY(c.y + 1), { power: 1, radius: 0.8, n: 40 });
    clones.push(C);
  }
  function playClone(C, name, loop = false) {
    const cl = clipOf(name); if (!cl) return; const a = C.mx.clipAction(cl);
    if (C.cur === a && loop) return;
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = true; a.timeScale = loop ? 1 : 1.5; a.play();
    if (C.cur && C.cur !== a) a.crossFadeFrom(C.cur, 0.12, false); C.cur = a;
  }
  function updateClones(dt) {
    const home = pos();
    for (let i = clones.length - 1; i >= 0; i--) {
      const C = clones[i]; C.t += dt; C.mx.update(dt);
      const P = C.g.position; let best = null, bd = 12;                 // địch gần bản sao nhất (trong 12 m quanh Jenifer)
      for (const tg of targets) { const q = tpos(tg); if (q.distanceTo(home) > 14) continue; const d = Math.hypot(q.x - P.x, q.z - P.z) - tg.radius; if (d < bd) { bd = d; best = { tg, q }; } }
      if (best) {
        C.g.rotation.y = Math.atan2(best.q.x - P.x, best.q.z - P.z);
        if (bd > 1.3) { const s = Math.min(bd - 1.2, 7 * dt); P.x += Math.sin(C.g.rotation.y) * s; P.z += Math.cos(C.g.rotation.y) * s; playClone(C, "Chay", true); }
        else if ((C.swing -= dt) <= 0) { C.swing = CLONE_HIT; playClone(C, Math.random() < 0.5 ? "Chem2" : "ChemNgang"); hit(best.tg, "4", 0.75, best.q.clone().sub(P).setY(0).normalize()); }
      } else {                                                          // không có địch: theo sau lưng Jenifer
        const f = fwd(), tx = home.x - f.x * 1.5 + f.z * C.side * 1.8, tz = home.z - f.z * 1.5 - f.x * C.side * 1.8, d = Math.hypot(tx - P.x, tz - P.z);
        if (d > 0.6) { C.g.rotation.y = Math.atan2(tx - P.x, tz - P.z); const s = Math.min(d, 6 * dt); P.x += (tx - P.x) / d * s; P.z += (tz - P.z) / d * s; playClone(C, "Chay", true); }
      }
      P.y = home.y;
      if (Math.random() < 0.3) mist?.burst(P.clone().setY(P.y + 0.3 + Math.random() * 1.4), { power: 0.25, radius: 0.25, n: 3 });
      const fade = C.t > CLONE_T - 0.5 ? Math.max(0, (CLONE_T - C.t) / 0.5) : Math.min(1, C.t / 0.3);
      cloneMat.opacity = 0.45 * fade;
      if (C.t >= CLONE_T) { mist?.burst(P.clone().setY(P.y + 1), { power: 1, radius: 0.8, n: 40 }); scene.remove(C.g); C.mx.stopAllAction(); clones.splice(i, 1); }
    }
  }

  function cast(key) {
    key = String(key) === "R" ? "1" : String(key);
    const sk = JENIFER_SKILLS[key]; if (!sk || left[key] > 0 || act || J.state) return false;
    if (sk.blood && blood < sk.blood) { say2(`Huyết Khí ${Math.round(blood)}/${sk.blood}`); return false; }
    if (J.form !== "battle") J.setForm("battle");
    const n = nearest(key === "F" ? 9 : 10); if (n) face(tpos(n.tgt));
    J.root.updateMatrixWorld(true);
    if (key === "Q") {
      const total = J.rootMotion.LaoChem?.quang.at(-1) ?? 2.3;
      if (!J.attack("LaoChem", { rmScale: 7 / total, noHit: true })) return false;
      act = { key, t: 0, from: pos(), dir: fwd(), hits: new Set(), ghosts: 0 };
      fx?.sound("dash", pos()); trail?.on(1.1);
    } else if (key === "E") {
      if (!J.attack("ChemNgang", { noHit: true })) return false;
      act = { key, t: 0, done: false }; trail?.on(1.1); fx?.sound("wind", pos(), 0.6);
    } else if (key === "F") {
      const total = J.rootMotion.GiangThe?.quang.at(-1) ?? 2.17, sc = n ? THREE.MathUtils.clamp((n.d - 0.8) / total, 0.2, 9 / total) : 1;
      if (!J.attack("GiangThe", { rmScale: sc, noHit: true })) return false;
      fx?.sound("wind", pos(), 0.7); trail?.on(2.4);
      act = { key, t: 0, done: false, at: (() => { const tr = J.tracks.GiangThe; if (!tr?.hips.length) return 1.4; const pk = tr.hips.indexOf(Math.max(...tr.hips)); let b = pk; for (let i = pk; i < Math.min(tr.tip.length, pk + 30); i++) if (tr.tip[i] < tr.tip[b]) b = i; return b / 30; })() };
    } else if (key === "1") {
      if (!J.attack("GongSuc", { noHit: true })) return false;
      act = { key, t: 0, done: false, spark: 0 };
    } else if (key === "2") {
      if (!J.has?.("LonNhao") || !J.play("LonNhao", { from: 0.5, to: 1.45, speed: 1.3, fade: 0.06 })) return false;
      const c0 = pos(), go = n ? Math.min(6, Math.max(0, n.d - 1.5)) : 0;   // lộn nhào lao tới địch gần (tối đa 6 m)
      act = { key, t: 0, from: c0, dir: fwd(), go, q: 0 }; startPetals(); fx?.sound("wind", pos(), 1);
    } else if (key === "3") {
      if (!J.attack("Chem2", { noHit: true, speed: 1.6 })) return false;
      act = { key, t: 0, n: 0, nextAt: 0.18, clips: ["Chem2", "ChemNgang", "Chem"] }; trail?.on(2);
    } else if (key === "4") {
      if (!J.attack("GongSuc", { noHit: true, speed: 1.4 })) return false;
      act = { key, t: 0, spawned: false };
    }
    if (sk.ult) { blood -= sk.blood; fx?.darken(2.6, 0.6); fx?.title(sk.name, "#ff2a4a"); fx?.sound(key === "1" ? "charge" : "ultimate", pos(), 1); }
    left[key] = sk.cd * api.cdMul * (api.cdK?.[key] ?? 1); say2(sk.line);
    return true;
  }

  function update(dt) {
    for (const k in left) left[k] = Math.max(0, left[k] - dt);
    const st = J.state; if (trail && st && st.kind !== "draw" && st.name !== "GongSuc") trail.on(0.06, act ? 1.8 : st.step >= 0 ? 1 + st.step * 0.4 : 1.3);   // đòn thường cũng có vệt
    if (act) {
      act.t += dt;
      const c = pos();
      if (act.key === "Q") {
        // bóng đỏ dọc đường lao + trúng địch trong hành lang 1,2 m
        if (act.ghosts < 4 && act.t > 0.12 + act.ghosts * 0.12) { act.ghosts++; vfx.crescent(c.clone().setY(c.y + 1), act.dir, { width: 1.6, life: 0.4, speed: 2, tilt: 1.2, color: RED }); mist?.burst(c.clone().setY(c.y + 0.6), { power: 0.4, radius: 0.4, n: 14 }); }
        for (const tg of targets) {
          if (act.hits.has(tg)) continue;
          const tp = tpos(tg), ap = act.from, v = c.clone().sub(ap).setY(0), L = v.length(); if (L < 0.2) continue;
          const w = tp.clone().sub(ap).setY(0), along = THREE.MathUtils.clamp(w.dot(v) / L, 0, L), side = w.clone().sub(v.clone().multiplyScalar(along / L)).length();
          if (side < 1.2 + tg.radius) { act.hits.add(tg); hit(tg, "Q", 1.5, act.dir, { bleed: false }); bleeds.push({ tg, n: 3, t: 0.8 }); }
        }
        if (!J.state) act = null;
      } else if (act.key === "E") {
        if (!act.done && act.t > 0.55) {
          act.done = true;
          fx?.sound("slashHeavy", c, 1); fx?.flash(c.clone().setY(c.y + 1), RED, 7, 0.3);
          for (let i = 0; i < 12; i++) { const a = i * 0.5236; fx?.sparks(c.clone().add(new THREE.Vector3(Math.sin(a) * 1.5, 1, Math.cos(a) * 1.5)), RED, 3, { speed: 8, up: 0.15 }); }
          for (let i = 0; i < 3; i++) { const a = J.root.rotation.y + i * 2.094; vfx.crescent(c.clone().setY(c.y + 1), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), { width: 3.6, life: 0.5, speed: 7, tilt: 0.1, color: RED }); }
          vfx.shock(c.clone().setY(c.y + 0.05), 4, { color: RED, life: 0.45 });
          for (const tg of targets) { const tp = tpos(tg), d = tp.clone().sub(c).setY(0); if (d.length() < 4 + tg.radius) { hit(tg, "E", 1.8, d.normalize()); tg.obj.position.addScaledVector(d, 0.6); } }
          onImpact?.(c, 0.6);
        }
        if (!J.state) act = null;
      } else if (act.key === "F") {
        if (!act.done && act.t >= act.at) {
          act.done = true; const g = c.clone().setY(c.y + 0.05);
          vfx.cracks(g, 4.5, { life: 0.6 }); vfx.shock(g, 4.5, { color: RED, life: 0.6 }); mist?.burst(g, { power: 1, radius: 1.2, n: 70 });
          fx?.impact(g, { r: 4.5, power: 1.1, color: RED });
          for (const tg of targets) { const d = tpos(tg).sub(c).setY(0); if (d.length() < 4.5 + tg.radius) hit(tg, "F", 2.3, d.normalize(), { stun: 1.2 }); }
          onImpact?.(g, 1);
        }
        if (!J.state) act = null;
      } else if (act.key === "2") {
        const k = Math.min(1, act.t / 0.55), q = act.go * (1 - (1 - k) * (1 - k)); J.root.position.addScaledVector(act.dir, q - act.q); act.q = q;
        if (act.t > 0.75) act = null;                                   // sen máu tự xoay tiếp (đi lại được)
      } else if (act.key === "3") {                                     // 3 nhát chém, mỗi nhát 1 quạt kim
        if (act.n < 3 && act.t >= act.nextAt) { act.n++; fireFan(); if (act.n < 3) { J.attack(act.clips[act.n], { force: true, noHit: true, speed: 1.6 }); act.nextAt = act.t + 0.38; } }
        if (act.n >= 3 && (!J.state || act.t > act.nextAt + 0.6)) act = null;
      } else if (act.key === "4") {
        if (!act.spawned && act.t > 0.7) { act.spawned = true; spawnClone(1); spawnClone(-1); fx?.flash(c.clone().setY(c.y + 1.2), RED, 8, 0.4); fx?.sound("blood", c, 1); }
        if (act.spawned && act.t > 1.1) act = null;
      } else if (act.key === "1") {
        if (!act.done && (act.spark -= dt) <= 0) { act.spark = 0.08; fx?.sparks(c.clone().setY(c.y + 1.1), RED, 7, { implode: true, speed: 4, life: 0.45 }); }   // gồng: tia máu hút vào người
        if (!act.done && act.t > 1.2) {
          fx?.impact(c.clone(), { r: 7, power: 1.8, color: 0xff0a30 }); fx?.sound("ultimate", c, 1.3); fx?.flash(c.clone().setY(c.y + 1.5), 0xff2040, 16, 0.5);
          act.done = true; const g = c.clone().setY(c.y + 0.05);
          vfx.shock(g, 7, { color: 0xff0a30, life: 0.9 }); vfx.cracks(g, 6, { life: 0.9 });
          for (let i = 0; i < 6; i++) { const a = i * 1.047; vfx.crescent(c.clone().setY(c.y + 1.3), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), { width: 4.5, life: 0.7, speed: 9, tilt: 0.05, color: RED }); }
          mist?.burst(g, { power: 1.4, radius: 2, n: 120 });
          let sum = 0; for (const tg of targets) { const d = tpos(tg).sub(c).setY(0); if (d.length() < 7 + tg.radius) sum += hit(tg, "1", 3.2, d.normalize(), { crit: true }); }
          if (sum) onHit?.(null, { skill: "1", heal: sum * 0.15 });
          onImpact?.(g, 1.4);
        }
        if (!J.state) act = null;
      }
    }
    for (let i = bleeds.length - 1; i >= 0; i--) {                       // chảy máu: 3 nhịp mỗi 0,8 s
      const b = bleeds[i]; b.t -= dt; if (b.t > 0) continue;
      b.t = 0.8; b.n--; const dmg = power * 0.2, p = tpos(b.tg); p.y += b.tg.h1;
      vfx.number(p, dmg, { color: "#c0102a", small: true }); onHit?.(b.tg, { skill: b.sk ?? "Q", dmg, bleed: true, point: p });
      if (b.n <= 0) bleeds.splice(i, 1);
    }
    updatePetals(dt); updateNeedles(dt); updateClones(dt);
    void up;
  }

  const api = {
    ready(k) { k = String(k) === "R" ? "1" : String(k); if (k in left) left[k] = 0; },
    cast, update, gain, cdMul: 1,                    // cdMul: hồi chiêu theo cảnh giới (rpg.js)
    get blood() { return blood; }, get busy() { return !!act; },
    get list() { return Object.entries(JENIFER_SKILLS).map(([key, s]) => ({ key, name: s.name, cd: s.cd * api.cdMul, left: left[key], blood: s.blood ?? 0, energy: s.blood ?? 0 })); },
    get energy() { return blood; },
    reset() { for (const k in left) left[k] = 0; },
  };
  return api;
}
