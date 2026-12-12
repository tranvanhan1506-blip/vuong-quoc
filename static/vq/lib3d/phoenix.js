// PHƯỢNG HOÀNG (mô hình Sketchfab "phoenix bird" - NORBERTO-3D, CC-BY: xem CREDITS.md; chuyển bằng tools/phoenix_glb.py)
//   import { loadPhoenix } from "./lib3d/phoenix.js";
//   const PX = await loadPhoenix();                       // 1 lần (static/models/fauna/phoenix_lod*.glb + phx_*.png)
//   const ph = PX.create({ span: 9 });                    // sải cánh (m) · scene.add(ph.group) · đặt ph.group.position / rotation.y (đầu chim hướng +Z)
//   ph.pose("glide")                                      // đổi dáng (chuyển mượt ~0,4 s): fly · glide · dive · takeoff · perch · exhausted
//   ph.hit()                                              // giật mình khi trúng đòn (chồng lên dáng đang có)
//   ph.bank = -0.4                                        // nghiêng cánh khi lượn vòng (radian, + = nghiêng phải)
//   mỗi khung: ph.update(dt, camera.position)
//   ph.dispose()
// 3 mức theo khoảng cách (feedback: gần / xa / rất xa): gần (< near m) lưới ~4k tam giác, động tác + uốn xương mỗi khung
//   · xa (< far m) ~1.500 tam giác, cập nhật cách 2 khung · rất xa ~500 tam giác, cập nhật cách 4 khung, không uốn lông nhỏ
// Dáng: động tác gốc chỉ có "bay vỗ cánh" -> các dáng khác = giữ / tua động tác gốc + XOAY XƯƠNG theo trục của thân chim
//   (trục: F = hướng đầu, U = lên, L = sang trái chim; cánh phải tự lấy đối xứng của cánh trái)
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

let PX = null;
export const phoenix = () => PX;

// ---------- dáng: { flap: tốc độ vỗ (0 = giữ cánh dang), t: giữ ở thời điểm nào của động tác gốc ("glide" = lúc cánh ngang nhất), rot: [[xương, trục, góc], ...] } ----------
// xương ghi tên bên TRÁI ("Left") -> bên phải tự đối xứng; trục "F" / "U" / "L" theo thân chim; góc độ (°)
// lift: nâng thân lên bao nhiêu (× sải cánh) để chân chạm đất khi đặt group ở mặt đất (dáng đậu / kiệt sức)
// Hướng xoay (cánh trái): U + = quét cánh ra sau · F - = cụp cánh xuống · L - = ngẩng (đầu lên, đuôi xuống) · L + = chúc đầu
export const POSES = {
  fly: { flap: 1, rot: [] },
  takeoff: { flap: 1.6, rot: [["b_Root", "L", -38], ["B_Left_Thigh", "L", -45], ["B_Tail_0", "L", 15], ["b_Neck_0", "L", 15]] },
  glide: { flap: 0, t: "glide", rot: [["B_Left_Wing_1", "F", 10], ["B_Left_Wing_6", "F", -4], ["B_Tail_1", "L", -4]] },
  // cánh khép: LĂN cánh trước (F) rồi mới QUÉT ra sau (U) -> lông cánh nằm áp lưng, không dựng như quạt
  dive: { flap: 0, t: "glide", rot: [["b_Root", "L", 38], ["B_Left_Wing_1", "F", -60], ["B_Left_Wing_1", "U", 62], ["B_Left_Wing_6", "U", 15], ["b_Neck_0", "L", -18], ["B_Tail_1", "L", -10]] },
  perch: { flap: 0, t: "glide", lift: 0.13, rot: [["b_Root", "L", -22], ["B_Left_Wing_1", "F", -70], ["B_Left_Wing_1", "U", 80], ["B_Left_Wing_6", "F", -8],
    ["B_Left_Thigh", "L", -42], ["B_Left_Calf", "L", 20], ["b_Left_Foot", "L", -10], ["B_Tail_0", "L", 18], ["b_Neck_0", "L", -12], ["b_Head", "L", 10]] },
  exhausted: { flap: 0, t: "glide", lift: 0.045, rot: [["b_Root", "L", 8], ["B_Left_Wing_1", "F", -30], ["B_Left_Wing_1", "U", 22], ["B_Left_Wing_6", "F", -14], ["B_Left_Wing_7", "F", -8],
    ["b_Neck_0", "L", 30], ["b_Neck_1", "L", 22], ["b_Head", "L", 18], ["b_Neck_0", "U", 25], ["B_Tail_0", "L", -14]] },
};

export async function loadPhoenix({ base = "static/models/fauna/" } = {}) {
  if (PX) return PX;
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const [g0, g1, g2, ta, tb, tae, tbe] = await Promise.all([
    ...[0, 1, 2].map((i) => ld.loadAsync(base + `phoenix_lod${i}.glb`)),
    ...["phx_a", "phx_b", "phx_a_e", "phx_b_e"].map((n) => tl.loadAsync(base + n + ".png")),
  ]);
  for (const t of [ta, tb, tae, tbe]) { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; }
  // vật liệu: lông cắt theo alpha, 2 mặt (cánh mỏng), mép lông phát sáng lửa
  const mats = {
    phx_a: new THREE.MeshStandardMaterial({ map: ta, emissiveMap: tae, emissive: 0xffffff, emissiveIntensity: 1.6, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 }),
    phx_b: new THREE.MeshStandardMaterial({ map: tb, emissiveMap: tbe, emissive: 0xffffff, emissiveIntensity: 1.6, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, metalness: 0 }),
  };
  const lods = [g0, g1, g2].map((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => mats[m.name] || mats.phx_a); if (o.material.length === 1) o.material = o.material[0]; } });
    return g.scene;
  });
  const clip = g0.animations[0];
  PX = { lods, clip, mats, info: measure(lods[0], clip), create: (o) => create(o) };
  return PX;
}

// ---------- đo 1 lần: hướng đầu, tâm thân, sải cánh, lúc cánh dang ngang nhất ----------
function measure(scene, clip) {
  const root = cloneSkinned(scene), mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip).play();
  const B = (n) => root.getObjectByName(n), v = new THREE.Vector3(), w = new THREE.Vector3();
  const at = (t) => { act.time = t; mixer.update(0); root.updateMatrixWorld(true); };
  at(0);
  const tail = B("B_Tail_3").getWorldPosition(new THREE.Vector3()), head = B("b_Head").getWorldPosition(new THREE.Vector3());
  const yaw0 = Math.atan2(head.x - tail.x, head.z - tail.z);
  let glide = 0, best = Infinity, span = 0;
  for (let i = 0; i < 120; i++) {                            // lượn: 2 đầu cánh xa nhau nhất theo chiều ngang, ngang thân
    const t = (i / 120) * clip.duration; at(t);
    const a = B("B_Left_Wing_8").getWorldPosition(v), b = B("B_Right_Wing_8").getWorldPosition(w), r = B("b_Root").getWorldPosition(new THREE.Vector3());
    const dy = Math.abs(a.y - r.y) + Math.abs(b.y - r.y), d = a.distanceTo(b), h = Math.hypot(a.x - b.x, a.z - b.z);
    if (dy * 2 - h < best) { best = dy * 2 - h; glide = t; }
    span = Math.max(span, d);
  }
  at(glide);
  const c = B("b_Root").getWorldPosition(new THREE.Vector3());
  mixer.stopAllAction();
  return { yaw0, glide, span: span * 1.25, c };              // sải lông = sải xương đầu cánh + lông chính (~25%)
}

// ---------- 1 con phượng hoàng ----------
const AX = { F: new THREE.Vector3(0, 0, 1), U: new THREE.Vector3(0, 1, 0), L: new THREE.Vector3(1, 0, 0) };   // trong khung "thân" (đã xoay đầu về +Z)
const mirrorName = (n) => n.replace("Left", "Right");
function compilePose(p) {
  const rot = [];
  for (const [bone, ax, deg] of p.rot) {
    rot.push([bone, ax, deg]);
    if (bone.includes("Left")) rot.push([mirrorName(bone), ax, ax === "L" ? deg : -deg]);   // đối xứng qua mặt phẳng giữa thân
  }
  return { ...p, rot };
}

function create({ span = 9, near = 120, far = 450 } = {}) {
  const I = PX.info, group = new THREE.Group(), body = new THREE.Group();   // body: khung thân (đầu +Z), nghiêng / chúc theo dáng
  group.add(body);
  const k = span / I.span;
  const lv = PX.lods.map((src, i) => {
    const pivot = new THREE.Group(), root = cloneSkinned(src);
    root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = i === 0; } });
    pivot.rotation.y = -I.yaw0; pivot.scale.setScalar(k);
    pivot.position.copy(I.c).applyAxisAngle(AX.U, -I.yaw0).multiplyScalar(-k);
    pivot.add(root); body.add(pivot); pivot.visible = i === 0;
    const mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(PX.clip).play();
    const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    return { pivot, root, mixer, act, bones, acc: 0 };
  });
  // trọng số các dáng (chuyển mượt) + giật mình
  const W = Object.fromEntries(Object.keys(POSES).map((n) => [n, n === "fly" ? 1 : 0]));
  const CP = Object.fromEntries(Object.entries(POSES).map(([n, p]) => [n, compilePose(p)]));
  let cur = "fly", hitW = 0, frame = 0, level = 0, tt = Math.random() * PX.clip.duration;
  const qa = new THREE.Quaternion(), _v = new THREE.Vector3();
  const off = new Map();                                     // xương -> quaternion tổng (khung thân)
  const addRot = (name, ax, rad) => { const q = off.get(name) || new THREE.Quaternion(); qa.setFromAxisAngle(AX[ax], rad); q.premultiply(qa); off.set(name, q); };
  const HIT = compilePose({ rot: [["b_Neck_0", "L", -25], ["b_Head", "L", -20], ["B_Left_Wing_1", "F", 25], ["B_Left_Wing_6", "U", -15], ["B_Tail_1", "L", 15]] }).rot;

  const self = {
    group, body, span, bank: 0, levels: lv,
    get current() { return cur; },
    pose(name) { if (POSES[name]) cur = name; },
    hit() { hitW = 1; },
    update(dt, cam) {
      frame++;
      const d = cam ? group.getWorldPosition(_v).distanceTo(cam) : 0;
      const nl = d < near ? 0 : d < far ? 1 : 2;
      if (nl !== level) { lv[level].pivot.visible = false; lv[nl].pivot.visible = true; level = nl; }
      // trọng số dáng
      const sp = Math.min(1, dt * 2.5);
      for (const n in W) W[n] += ((n === cur ? 1 : 0) - W[n]) * sp;
      hitW = Math.max(0, hitW - dt * 2.2);
      // thời điểm động tác gốc: tua theo tốc độ vỗ pha trộn; dáng giữ cánh kéo về lúc cánh dang
      let flap = 0, hold = 0;
      for (const n in W) { const p = CP[n]; if (p.flap) flap += W[n] * p.flap; else hold += W[n]; }
      tt = (tt + dt * flap) % PX.clip.duration;
      const D = PX.clip.duration, hd = ((I.glide - tt + D * 1.5) % D) - D / 2;
      const t = tt + hd * Math.min(1, hold);                 // hold = 1: đứng ở lúc cánh dang
      const L = lv[level];
      L.acc += dt;
      if (level === 0 || frame % (level === 1 ? 2 : 4) === 0) {
        L.act.time = (t + D) % D; L.mixer.update(0); L.acc = 0;
        // xoay xương theo dáng (khung thân)
        off.clear();
        for (const n in W) if (W[n] > 0.01) for (const [b, ax, deg] of CP[n].rot) addRot(b, ax, W[n] * deg * Math.PI / 180);
        if (hitW > 0.01) for (const [b, ax, deg] of HIT) addRot(b, ax, Math.sin(hitW * Math.PI) * deg * Math.PI / 180);
        applyOffsets(L, [...off].sort((a, b) => depth(L, a[0]) - depth(L, b[0])), level === 2);
      }
      // nghiêng thân khi lượn vòng + nâng thân theo dáng (chân chạm đất)
      body.quaternion.setFromAxisAngle(AX.F, self.bank);
      let lift = 0; for (const n in W) lift += W[n] * (CP[n].lift || 0);
      body.position.y = lift * span;
    },
    dispose() { for (const l of lv) l.mixer.stopAllAction(); group.removeFromParent(); },
  };
  return self;
}

// xoay xương quanh trục khung thân: local' = Wp⁻¹ · Q · Wp · local (Wp: hướng của xương cha trong khung thân)
const _w = new THREE.Quaternion(), _wi = new THREE.Quaternion(), _q = new THREE.Quaternion(), _pi = new THREE.Quaternion();
const _depth = new Map();
function depth(L, n) { let d = _depth.get(n); if (d === undefined) { d = 0; for (let b = L.bones[n]; b && b.isBone; b = b.parent) d++; _depth.set(n, d); } return d; }
function applyOffsets(L, off, coarse) {
  if (!off.length) return;
  L.pivot.updateMatrixWorld(true);
  L.pivot.getWorldQuaternion(_pi).invert();
  // off đã xếp cha -> con: mỗi xương lấy hướng cha mới nhất
  for (const [name, q] of off) {
    if (coarse && name.startsWith("B_Hair")) continue;
    const b = L.bones[name]; if (!b) continue;
    b.parent.updateWorldMatrix(true, false);
    b.parent.getWorldQuaternion(_w).premultiply(_pi);        // cha trong khung pivot
    // khung pivot -> khung thân: pivot chỉ xoay quanh U (yaw0), trục thân = pivot xoay ngược
    _q.copy(q);
    const yaw = L.pivot.rotation.y; _wi.setFromAxisAngle(AX.U, -yaw); _q.premultiply(_wi); _wi.invert(); _q.multiply(_wi);   // Q trong khung pivot
    _wi.copy(_w).invert();
    b.quaternion.premultiply(_w).premultiply(_q).premultiply(_wi);
  }
}

// ---------- Tổ phượng hoàng: vòng cành cháy đan chéo (đầu cành còn than đỏ), lót tro + lông vũ, 3 trứng lửa phát sáng nhịp thở ----------
//   const N = phoenixNest({ r: 3.2 }); N.group.position.set(x, y, z); scene.add(N.group); mỗi khung N.update(dt)
//   N.perch: [x, y, z] chỗ chim đậu (trong toạ độ tổ)
export function phoenixNest({ r = 3.2, eggs = 3, seed = 5 } = {}) {
  let s = seed * 9301 + 49297;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = new THREE.Group(), parts = [], col = new THREE.Color();
  const stick = (len, rad, hex, ember) => {
    const geo = new THREE.CylinderGeometry(rad * 0.7, rad, len, 5, 2).toNonIndexed(), n = geo.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = geo.attributes.position.getY(i) / len + 0.5; col.set(hex).multiplyScalar(0.8 + R() * 0.3); if (ember && y > 0.85) col.lerp(new THREE.Color(0xff5a10), 0.85); c.set([col.r, col.g, col.b], i * 3); }
    geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); geo.deleteAttribute("uv");
    return geo;
  };
  for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 26; i++) {           // 4 vòng cành chồng, mỗi vòng xoắn lệch
    const a = (i / 26) * Math.PI * 2 + ring * 0.4, rr = r * (0.75 + ring * 0.1), len = 1.6 + R() * 1.4;
    const geo = stick(len, 0.07 + R() * 0.05, R() < 0.5 ? 0x2a1f18 : 0x3d2c1f, R() < 0.25);
    geo.rotateZ(Math.PI / 2 + (R() - 0.5) * 0.5); geo.rotateY(-a + (R() - 0.5) * 0.9 + Math.PI / 2);
    geo.translate(Math.cos(a) * rr, 0.25 + ring * 0.28 + R() * 0.15, Math.sin(a) * rr);
    parts.push(geo);
  }
  const bowl = new THREE.SphereGeometry(r * 0.85, 14, 6, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38).toNonIndexed();   // lòng tổ: tro xám lẫn đốm cam
  { const n = bowl.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col.set(R() < 0.12 ? 0x8a3a12 : 0x3a3330).multiplyScalar(0.8 + R() * 0.4); c.set([col.r, col.g, col.b], i * 3); } bowl.setAttribute("color", new THREE.BufferAttribute(c, 3)); bowl.deleteAttribute("uv"); bowl.scale(1, 0.55, 1); bowl.translate(0, r * 0.62, 0); bowl.scale(-1, 1, 1); }
  parts.push(bowl);
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: 0x000000 }));
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  const eggMat = new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0xff5a10, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.1 });
  const eggList = [];
  for (let i = 0; i < eggs; i++) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), eggMat);
    e.scale.set(1, 1.3, 1);
    const a = (i / eggs) * Math.PI * 2 + 0.3;
    e.position.set(Math.cos(a) * 0.55, 0.62, Math.sin(a) * 0.55); e.rotation.z = (R() - 0.5) * 0.5;
    g.add(e); eggList.push(e);
  }
  let t = 0;
  return { group: g, eggs: eggList, perch: [0, 0.9, 0], update(dt) { t += dt; const k = 0.75 + 0.25 * Math.sin(t * 1.6); eggMat.emissiveIntensity = 0.8 + 0.8 * k; } };
}
