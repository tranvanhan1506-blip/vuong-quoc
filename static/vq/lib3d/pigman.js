// NGƯỜI HEO (mô hình Sketchfab "PigMan" - Grigorii Ischenko, CC-BY: xem CREDITS.md; chuyển bằng tools/pigman_glb.py)
//   import { loadPigman } from "./lib3d/pigman.js";
//   const PM = await loadPigman();                        // 1 lần (static/models/pigman/pigman_lod*.glb + pig_*.jpg/png)
//   const p = PM.create({ kind: "warrior" });             // kind: villager (dân, không rìu, nhỏ) · warrior (chiến binh) · chief (tù trưởng, to, da sẫm)
//                                                         // hoặc tự chọn: { height: 2.1, tint: 0xffffff, axe: true }
//   scene.add(p.group) · đặt p.group.position (chân = mặt đất) / rotation.y (mặt hướng +Z)
//   p.play("walk")                                        // động tác nền (chuyển mượt ~0,25 s): idle · idle_still · walk · run
//   p.attack("chop", { onStrike })                        // đánh: chop (bổ dọc từ trên đầu) · swing (chém ngang) -> trả số giây; onStrike() lúc lưỡi rìu trúng
//   p.hit()                                               // giật người khi trúng đòn (chồng lên mọi động tác)
//   p.die()                                               // ngã ngửa ra sau rồi nằm yên (p.alive = false)
//   mỗi khung: p.update(dt, camera.position)
//   p.dispose()
// 3 mức theo khoảng cách (feedback: gần / xa / rất xa): gần (< near m) ~9k tam giác + lông · xa (< far m) ~2.500, cập nhật cách 2 khung
//   · rất xa ~1.200, không lông, cập nhật cách 4 khung
// Mô hình chỉ có 4 động tác gốc -> đánh / trúng đòn / chết = động tác nền + XOAY XƯƠNG theo trục của thân người heo
//   (trục: F = hướng mặt, U = lên, L = sang trái người heo). Góc độ (°), xoay theo quy tắc tay phải:
//   L - : tay buông -> giơ ra trước -> lên trời · L + : cúi người tới trước · U + : xoay người sang trái · F - : tay phải dang ra ngoài
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

let PM = null;
export const pigman = () => PM;
export const CLIPS = ["idle", "idle_still", "walk", "run"];
const AXE = "Axe_073", HAND = "handR_031";                       // xương rìu (lưới rìu gắn 100% vào đây) - con của GỐC khung xương, không phải của tay:
                                                                 // động tác gốc ghi sẵn rìu theo tay từng khung -> uốn tay thêm thì phải đặt lại rìu theo tay (applyOffsets)

// ---------- biến thể ----------
export const KINDS = {
  villager: { vi: "Dân heo", height: 1.85, tint: 0xffe6e0, axe: false },
  warrior: { vi: "Chiến binh heo", height: 2.1, tint: 0xffffff, axe: true },
  chief: { vi: "Tù trưởng heo", height: 2.55, tint: 0xc89a8a, axe: true },
};

// ---------- đánh / chết: các mốc thời gian (giây) -> dáng tại mốc [[xương, trục, độ], ...]; giữa 2 mốc chuyển mượt ----------
// base: động tác nền trong lúc làm · strike: lúc lưỡi rìu trúng (gọi onStrike)
export const ACTIONS = {
  chop: { base: "idle_still", strike: 0.52, keys: [
    [0, []],
    [0.38, [["armR_029", "L", -172], ["forearmR_030", "L", -60], ["spine_03", "L", -12], ["chest_04", "L", -8], ["chest_04", "U", 12], ["armL_012", "L", -30], ["head_06", "L", -10]]],   // giơ rìu qua đầu, ngả ra sau
    [0.52, [["armR_029", "L", -72], ["forearmR_030", "L", -8], ["spine_03", "L", 22], ["chest_04", "L", 14], ["chest_04", "U", -6], ["armL_012", "L", -10], ["head_06", "L", 8]]],         // bổ xuống, cúi tới
    [0.7, [["armR_029", "L", -48], ["forearmR_030", "L", -5], ["spine_03", "L", 18], ["chest_04", "L", 10]]],
    [1.05, []],
  ] },
  swing: { base: "idle_still", strike: 0.48, keys: [
    [0, []],
    [0.34, [["chest_04", "U", -35], ["spine_03", "U", -15], ["armR_029", "L", -75], ["armR_029", "F", -55], ["forearmR_030", "L", -25], ["armL_012", "F", 20]]],     // vặn người sang phải, rìu vung ra sau
    [0.48, [["chest_04", "U", 30], ["spine_03", "U", 12], ["armR_029", "L", -85], ["armR_029", "F", 10], ["forearmR_030", "L", -10], ["armL_012", "F", -10]]],      // quét ngang qua trước mặt
    [0.66, [["chest_04", "U", 38], ["spine_03", "U", 14], ["armR_029", "L", -60], ["armR_029", "F", 25]]],
    [1.0, []],
  ] },
};
const HIT = [["chest_04", "L", -14], ["spine_03", "L", -8], ["head_06", "L", -18], ["armL_012", "L", -20]];   // giật ngửa ra sau
// chết: gục gối (0,3 s) rồi ngã ngửa (tới 1,1 s) -> nằm; thân ngả bằng khung "body" quanh gót chân, tay chân buông
const DIE = { base: "idle_still", dur: 1.1, fall: [[0, 0], [0.3, 6], [1.1, 86]], drop: [[0, 0], [0.3, 0.12], [1.1, 0.06]],
  keys: [[0, []], [0.3, [["spine_03", "L", 20], ["head_06", "L", 15], ["leg1L_048", "L", -25], ["leg1R_052", "L", -25], ["leg2L_049", "L", 30], ["leg2R_053", "L", 30]]],
    [1.1, [["spine_03", "L", -10], ["head_06", "L", -20], ["armR_029", "F", -60], ["armL_012", "F", 60], ["armR_029", "L", -40], ["armL_012", "L", -40], ["leg1L_048", "L", -20], ["leg1R_052", "L", -12]]]] };

export async function loadPigman({ base = "static/models/pigman/" } = {}) {
  if (PM) return PM;
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const [g0, g1, g2, col, nrm, mr, fur] = await Promise.all([
    ...[0, 1, 2].map((i) => ld.loadAsync(base + `pigman_lod${i}.glb`)),
    ...["pig_col.jpg", "pig_nrm.jpg", "pig_mr.jpg", "pig_fur.png"].map((n) => tl.loadAsync(base + n)),
  ]);
  for (const t of [col, nrm, mr, fur]) { t.flipY = false; t.anisotropy = 4; }
  col.colorSpace = fur.colorSpace = THREE.SRGBColorSpace;
  const mats = {
    pig: new THREE.MeshStandardMaterial({ map: col, normalMap: nrm, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1 }),
    pig_fur: new THREE.MeshStandardMaterial({ map: fur, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }),
  };
  const lods = [g0, g1, g2].map((g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const arr = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => mats[m.name] || mats.pig);
      o.material = arr.length === 1 ? arr[0] : arr;
    });
    return g.scene;
  });
  const clips = Object.fromEntries(g0.animations.map((c) => [c.name, c]));
  PM = { lods, clips, mats, info: measure(lods[0], clips), create: (o) => create(o) };
  return PM;
}

// vật liệu nhuộm màu: dùng chung theo màu (mỗi màu 1 bộ -> không tăng lệnh vẽ theo số con)
const tinted = new Map();
function matsFor(tint) {
  if (tint === 0xffffff) return PM.mats;
  if (!tinted.has(tint)) tinted.set(tint, Object.fromEntries(Object.entries(PM.mats).map(([k, m]) => { const c = m.clone(); c.color.setHex(tint); return [k, c]; })));
  return tinted.get(tint);
}

// ---------- đo 1 lần (dáng idle, khung 0): hướng mặt, chiều cao, chân; độ trôi của hông trong đi / chạy ----------
function measure(scene, clips) {
  const root = cloneSkinned(scene), mixer = new THREE.AnimationMixer(root);
  const B = (n) => root.getObjectByName(n), wp = (n) => B(n).getWorldPosition(new THREE.Vector3());
  const at = (c, t) => { mixer.stopAllAction(); const a = mixer.clipAction(c).play(); a.time = t; mixer.update(0); root.updateMatrixWorld(true); };
  at(clips.idle, 0);
  const head = wp("head_06"), tail = wp("tail1_058");
  const yaw0 = Math.atan2(head.x - tail.x, head.z - tail.z);     // mặt hướng về đâu (từ đuôi -> đầu)
  B(AXE).scale.setScalar(1e-4); root.updateMatrixWorld(true);  // đo chiều cao thân, không tính rìu giơ trên vai
  const box = new THREE.Box3().setFromObject(root, true);
  const drift = {};
  for (const n of ["walk", "run"]) { at(clips[n], 0); const a = wp("hip_02"); at(clips[n], clips[n].duration - 1e-3); drift[n] = +a.distanceTo(wp("hip_02")).toFixed(3); }
  mixer.stopAllAction();
  return { yaw0, minY: box.min.y, h: box.max.y - box.min.y, c: box.getCenter(new THREE.Vector3()), drift };
}

// nội suy dáng theo mốc: trả Map "xương|trục" -> độ
const ease = (x) => x * x * (3 - 2 * x);
function sampleKeys(keys, t, out, w = 1) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, A] = keys[i], [tb, Bk] = keys[Math.min(i + 1, keys.length - 1)];
  const u = tb > ta ? ease(Math.max(0, Math.min(1, (t - ta) / (tb - ta)))) : 1;
  const m = new Map();
  for (const [b, ax, d] of A) m.set(b + "|" + ax, [(m.get(b + "|" + ax)?.[0] ?? 0) + d * (1 - u), 0]);
  for (const [b, ax, d] of Bk) { const k = b + "|" + ax, o = m.get(k) ?? [0, 0]; o[0] += d * u; m.set(k, o); }
  for (const [k, [d]] of m) out.set(k, (out.get(k) ?? 0) + d * w);
  return out;
}
const sampleCurve = (pts, t) => { let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++; const [a, va] = pts[i], [b, vb] = pts[i + 1]; return va + (vb - va) * ease(Math.max(0, Math.min(1, (t - a) / (b - a)))); };

// ---------- 1 người heo ----------
const AX = { F: new THREE.Vector3(0, 0, 1), U: new THREE.Vector3(0, 1, 0), L: new THREE.Vector3(1, 0, 0) };
function create({ kind = "warrior", height, tint, axe, near = 40, far = 140, clip = "idle" } = {}) {
  const K = KINDS[kind] ?? KINDS.warrior;
  height ??= K.height; tint ??= K.tint; axe ??= K.axe;
  const I = PM.info, group = new THREE.Group(), body = new THREE.Group(), k = height / I.h, M = matsFor(tint);
  group.add(body);                                               // body: khung thân (ngã khi chết)
  const lv = PM.lods.map((src, i) => {
    const pivot = new THREE.Group(), root = cloneSkinned(src);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = i < 2;
      if (M !== PM.mats) o.material = Array.isArray(o.material) ? o.material.map((m) => M[m.name] ?? m) : M[o.material.name] ?? o.material;
    });
    pivot.rotation.y = -I.yaw0; pivot.scale.setScalar(k);
    pivot.position.set(-I.c.x, -I.minY, -I.c.z).applyAxisAngle(AX.U, -I.yaw0).multiplyScalar(k);
    pivot.add(root); body.add(pivot); pivot.visible = i === 0;
    const mixer = new THREE.AnimationMixer(root);
    const acts = Object.fromEntries(Object.entries(PM.clips).map(([n, c]) => [n, mixer.clipAction(c)]));
    const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    return { pivot, root, mixer, acts, bones, acc: 0, saved: new Map() };
  });
  let cur = null, want = clip, frame = 0, level = 0, hitW = 0, act = null, dead = false;
  const _v = new THREE.Vector3(), t0 = Math.random() * 2, off = new Map(), qa = new THREE.Quaternion();
  const setBase = (name, fade = 0.25) => {
    if (!PM.clips[name] || name === cur) return;
    for (const L of lv) {
      const a = L.acts[name]; a.reset().play();
      if (cur) L.acts[cur].crossFadeTo(a, fade, false); else a.time = t0 % a.getClip().duration;
    }
    cur = name;
  };
  const self = {
    group, body, kind, height, levels: lv,
    get current() { return act ? act.name : cur; },
    get level() { return level; },
    get alive() { return !dead; },
    get busy() { return !!act; },
    play(name, fade) { want = name; if (!act && !dead) setBase(name, fade); },
    attack(name = "chop", { onStrike } = {}) {
      const A = ACTIONS[name]; if (!A || dead) return 0;
      act = { name, A, t: 0, onStrike, struck: false, dur: A.keys[A.keys.length - 1][0] };
      setBase(A.base, 0.15);
      return act.dur;
    },
    hit() { if (!dead) hitW = 1; },
    die() { if (dead) return; dead = true; act = { name: "die", A: DIE, t: 0, dur: DIE.dur, die: true }; setBase(DIE.base, 0.2); },
    // xem thử: đứng hình ở giây t của 1 hành động (trang _pigman.html)
    freeze(name, t) { const A = name === "die" ? DIE : ACTIONS[name]; act = { name, A, t, dur: Infinity, frozen: true, die: name === "die" }; setBase(A.base, 0); },
    update(dt, cam) {
      frame++;
      const d = cam ? group.getWorldPosition(_v).distanceTo(cam) : 0;
      const nl = d < near ? 0 : d < far ? 1 : 2;
      if (nl !== level) { lv[level].pivot.visible = false; lv[nl].pivot.visible = true; level = nl; }
      // hành động: tiến thời gian, gọi onStrike, xong thì về động tác nền
      if (act && !act.frozen) {
        act.t += dt;
        if (act.A.strike && !act.struck && act.t >= act.A.strike) { act.struck = true; act.onStrike?.(); }
        if (act.t >= act.dur && !act.die) { act = null; setBase(want, 0.3); }
      }
      hitW = Math.max(0, hitW - dt * 3.2);
      // dáng xoay xương
      off.clear();
      if (act) sampleKeys(act.A.keys, Math.min(act.t, act.dur), off);
      if (hitW > 0) for (const [b, ax, deg] of HIT) off.set(b + "|" + ax, (off.get(b + "|" + ax) ?? 0) + deg * Math.sin(hitW * Math.PI));
      // chết: cả thân ngả ngửa quanh gót (trục L), hạ / nâng nhẹ cho lưng chạm đất
      if (act?.die) {
        const t = Math.min(act.t, DIE.dur);
        body.rotation.x = -sampleCurve(DIE.fall, t) * Math.PI / 180;
        body.position.y = sampleCurve(DIE.drop, t) * height;
        if (!act.frozen && act.t > DIE.dur + 0.5) for (const L of lv) L.mixer.timeScale = 0;   // nằm yên: dừng động tác nền
      }
      for (let i = 0; i < lv.length; i++) {
        const L = lv[i]; L.acc += dt;
        // mức đang hiện: cập nhật theo nhịp của mức; mức ẩn vẫn tua thời gian (để đổi mức không giật)
        if (i === level && (level === 0 || frame % (level === 1 ? 2 : 4) === 0)) { step(L); applyOffsets(L, off, body); }
        else if (i !== level && L.acc > 1) step(L);
      }
    },
    dispose() { for (const l of lv) l.mixer.stopAllAction(); group.removeFromParent(); },
  };
  // 1 bước động tác: trả các xương đã xoay thêm về giá trị gốc trước (bộ trộn chỉ ghi khi giá trị đổi -> không trả thì góc cộng dồn)
  function step(L) {
    for (const [b, q] of L.saved) b.quaternion.copy(q);
    if (L.savedPos) { L.bones[AXE].position.copy(L.savedPos); L.savedPos = null; }
    L.mixer.update(L.acc); L.acc = 0;
    if (!axe) L.bones[AXE].scale.setScalar(1e-4);
  }
  setBase(clip);
  return self;
}

// xoay xương quanh trục khung thân: local' = Wp⁻¹ · Q · Wp · local (Wp: hướng của xương cha trong khung thân); xếp cha trước con
const _w = new THREE.Quaternion(), _wi = new THREE.Quaternion(), _q = new THREE.Quaternion(), _f = new THREE.Quaternion();
const _depth = new Map();
function depth(L, n) { let d = _depth.get(n); if (d === undefined) { d = 0; for (let b = L.bones[n]; b && b.isBone; b = b.parent) d++; _depth.set(n, d); } return d; }
function applyOffsets(L, off, frame) {
  L.saved.clear(); L.savedPos = null;
  if (!off.size) return;
  const by = new Map();                                          // xương -> quaternion tổng (khung thân)
  for (const [key, deg] of off) {
    if (Math.abs(deg) < 0.05) continue;
    const [name, ax] = key.split("|"); if (!L.bones[name]) continue;
    const q = by.get(name) ?? new THREE.Quaternion();
    _q.setFromAxisAngle(AX[ax], deg * Math.PI / 180); q.premultiply(_q); by.set(name, q);
  }
  frame.updateMatrixWorld(true);
  frame.getWorldQuaternion(_f).invert();
  const hand = L.bones[HAND], axe = L.bones[AXE];
  _rel.copy(hand.matrixWorld).invert().multiply(axe.matrixWorld);   // rìu so với bàn tay (trước khi uốn)
  for (const [name, q] of [...by].sort((a, b) => depth(L, a[0]) - depth(L, b[0]))) {
    const b = L.bones[name];
    L.saved.set(b, b.quaternion.clone());
    b.parent.updateWorldMatrix(true, false);
    b.parent.getWorldQuaternion(_w).premultiply(_f);             // hướng cha trong khung thân
    _wi.copy(_w).invert();
    b.quaternion.premultiply(_w).premultiply(q).premultiply(_wi);
  }
  // rìu theo bàn tay mới
  L.saved.set(axe, axe.quaternion.clone()); L.savedPos = axe.position.clone();
  hand.updateWorldMatrix(true, false); axe.parent.updateWorldMatrix(true, false);
  _mm.copy(axe.parent.matrixWorld).invert().multiply(hand.matrixWorld).multiply(_rel);
  _mm.decompose(axe.position, axe.quaternion, _sc);
}
const _rel = new THREE.Matrix4(), _mm = new THREE.Matrix4(), _sc = new THREE.Vector3();

// ---------- Người heo làm quân (units.js / combat.js) ----------
//   const root = pigUnit({ kind: "warrior", camera, scale })  -> units.add(root, { kind: "person", ... }); userData: setPose, update, onAttack, onHit, onDie, onSkill
//   (tự chọn idle / walk / run theo vận tốc gốc đi được, như Paladin)
export function pigUnit({ kind = "warrior", camera, scale = 1 } = {}) {
  const p = create({ kind, ...(scale !== 1 ? { height: KINDS[kind].height * scale } : {}) });
  const root = new THREE.Group(); root.name = "pigman"; root.add(p.group);
  p.group.rotation.y = Math.PI / 2;                                // mô hình nhìn +Z -> quân units.js nhìn +X (trước đây heo đi ngang như cua)
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let first = true, v = 0, lock = 0, dead = false, cur = "";
  const play = (c) => { if (c !== cur) { cur = c; p.play(c); } };
  const ud = root.userData;
  Object.assign(ud, {
    pig: p, kind: "pigman", legLen: 0.9, poseName: "stand", arms: null,
    weapon: { kind: "axe", hand: 1, vi: "Rìu", icon: "🪓", ready() {} },
    setPose(s) { ud.poseName = s; },
    onAttack() { if (dead || !KINDS[kind].axe) return; lock = p.attack(Math.random() < 0.6 ? "chop" : "swing") * 0.9; },
    onHit() { if (!dead) p.hit(); },
    onDie() { dead = true; p.die(); },
    onSkill() { if (!dead) lock = p.attack("chop") * 0.9; },
    update(dt) {
      root.getWorldPosition(now);
      if (first) { last.copy(now); first = false; }
      const d = Math.hypot(now.x - last.x, now.z - last.z); last.copy(now);
      v += ((dt > 0 ? d / dt : 0) - v) * Math.min(1, dt * 8);
      if (!dead && (lock -= dt) <= 0) play(v > 3.2 ? "run" : v > 0.3 || ud.poseName === "walk" ? "walk" : "idle");
      p.update(dt, camera.position);
    },
  });
  return root;
}
