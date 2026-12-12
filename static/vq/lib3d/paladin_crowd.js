// Đám đông LÍNH PALADIN (mô hình Mixamo, tools/paladin_glb.py) - vẽ hàng loạt, động tác nướng sẵn thành ảnh xương:
//   lúc tải: mỗi động tác lấy mẫu 30 khung/giây -> ma trận từng xương ghi vào 1 ảnh số (rộng = số xương × 4, cao = tổng số khung)
//   mỗi khung hình: máy tính chỉ ghi vị trí + số khung đang chạy cho từng lính; card đồ hoạ tự đọc ảnh xương để cử động (không tính xương bằng JS)
//   1 lệnh vẽ cho mỗi (mức chi tiết × bộ màu): gần 15k / xa 3k / rất xa 900 tam giác · màu "kingdom" (Vương quốc) / "dark" (hắc kỵ sĩ)
// Dùng:
//   const crowd = await loadPaladins({ scene });            // 1 lần (tải 3 GLB + ảnh màu, nướng động tác)
//   const h = crowd.add({ kit: "kingdom" }); scene.add(h.root); h.root.position.set(x, y, z);
//   h.play("Walk", { fade: 0.25, speed: 1 })                 // Idle Walk Run Slash Block Impact Death Stab Lunge Bayonet (đánh / trúng đòn / chết chạy 1 lần)
//   mỗi khung: crowd.update(dt, camera)                       // chọn mức chi tiết theo khoảng cách, bỏ lính ngoài khung nhìn
//   crowd.add({ kit, weapon: "spear" })                       // vũ khí: "sword" (kiếm) | "spear" (giáo) · makePaladin({ kit, weapon, shield })
//   h.setShield(0x3d2f5c)                                     // màu sơn mặt khiên (null = thép trơn) · shieldColorOf(owner) cho từng phe
//   crowd.remove(h) · crowd.stats
// Thay lính người cũ (characters.js) trong game: makePaladin({ kit }) -> Group có userData giống người (setPose, update, weapon...)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { outdoorEnv } from "./envsky.js";

export const LOD_NEAR = 14, LOD_FAR = 34;                    // xa hơn: bản 3k · xa hơn nữa: bản 900 tam giác
const FPS = 30;
export const SHIELD_KINGDOM = 0x2a5db0;
// màu khiên cho các phe (tối, không đỏ - hắc kỵ sĩ không dùng đỏ): shieldColorOf(owner) -> phe mình xanh Vương quốc, phe khác theo tên
export const SHIELD_COLORS = [0x3d2f5c, 0x2f4d3a, 0x24505a, 0x5a4a22, 0x3a3f47, 0x4a2f4f];
export const shieldColorOf = (owner) => { if (owner === "player") return SHIELD_KINGDOM; let s = 0; for (const ch of String(owner)) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return SHIELD_COLORS[s % SHIELD_COLORS.length]; };
const ONCE = new Set(["Slash", "Impact", "Death", "Stab", "Lunge", "Bayonet"]);
const FACE_X = new THREE.Matrix4().makeRotationY(Math.PI / 2), faceM = new THREE.Matrix4();   // +Z (mô hình) -> +X (hướng đi của quân)
// kiếm (paladin_lod*.glb) · giáo + khiên (paladin_spear_lod*.glb) · thương 2 tay, không khiên (paladin_pike_lod*.glb)
export const WEAPONS = ["sword", "spear", "pike"];
let CROWD = null;                                             // đám đông dùng chung (makePaladin)
export const paladins = () => CROWD;

export async function loadPaladins({ scene = null, base = "static/models/paladin/", max = 1024, shadows = true } = {}) {
  if (CROWD) { if (scene && !CROWD.group.parent) scene.add(CROWD.group); return CROWD; }
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const [g0, g1, g2, s0, s1, s2, darkMap] = await Promise.all([
    ld.loadAsync(base + "paladin_lod0.glb"), ld.loadAsync(base + "paladin_lod1.glb"), ld.loadAsync(base + "paladin_lod2.glb"),
    ld.loadAsync(base + "paladin_spear_lod0.glb"), ld.loadAsync(base + "paladin_spear_lod1.glb"), ld.loadAsync(base + "paladin_spear_lod2.glb"),
    tl.loadAsync(base + "pal_dark.jpg"),
  ]);
  const [k0, k1, k2] = await Promise.all([0, 1, 2].map((i) => ld.loadAsync(base + `paladin_pike_lod${i}.glb`)));
  darkMap.flipY = false; darkMap.colorSpace = THREE.SRGBColorSpace;
  const skinOf = (g) => { let s = null; g.scene.traverse((o) => { if (!s && o.isSkinnedMesh) s = o; }); return s; };
  const S0 = skinOf(g0), bones = S0.skeleton.bones, NB = bones.length, boneIdx = new Map(bones.map((b, i) => [b.name, i]));
  const NBT = NB + 1, PIKE = NB;                              // thêm 1 "xương thương" ảo: gốc ở lòng nắm tay phải, trục Y chĩa qua lòng nắm tay trái
  const bn = (s) => bones.find((b) => b.name.endsWith(s));
  const B_RG = bn("Sword_joint"), B_RH = bn("RightHand"), B_LH = bn("LeftHand");

  // ---- nướng động tác: ma trận (gốc mô hình <- điểm lưới gốc) cho từng xương, từng khung ----
  const root = g0.scene; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
  const clips = {}; let rows = 0;
  for (const c of g0.animations) { const n = Math.max(2, Math.ceil(c.duration * FPS) + 1); clips[c.name] = { name: c.name, start: rows, n, dur: c.duration, loop: !ONCE.has(c.name) }; rows += n; }
  const data = new Float32Array(NBT * 16 * rows), mixer = new THREE.AnimationMixer(root), m = new THREE.Matrix4(), rootInv = new THREE.Matrix4();
  const rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);   // tư thế gốc: xương không có trong 1 động tác giữ đúng chỗ
  const toRest = () => bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); });

  // ---- THƯƠNG 2 tay: điểm nắm 2 tay ----
  // tay phải: xương Sword_joint (đúng lòng nắm tay). Tay trái: lấy đối xứng điểm đó qua người ở tư thế chữ T (đối xứng trục X),
  // gắn vào xương LeftHand -> cán thương lọt đúng lòng nắm tay trái (không xuyên mu bàn tay)
  toRest(); root.updateMatrixWorld(true);
  const LOFF = new THREE.Vector3().setFromMatrixPosition(B_RG.matrixWorld);
  LOFF.x = -LOFF.x; LOFF.applyMatrix4(B_LH.matrixWorld.clone().invert());
  const B_LA = bn("LeftArm"), B_LF = bn("LeftForeArm");
  const pikeLog = [];                                         // soi lỗi: vectơ tay phải -> tay trái từng khung (CROWD.pikeLog)
  const pr = new THREE.Vector3(), pl = new THREE.Vector3(), tv = new THREE.Vector3(), ay = new THREE.Vector3(0, 0, 1), ax = new THREE.Vector3(), az = new THREE.Vector3();
  const gripL = (v) => v.copy(LOFF).applyMatrix4(B_LH.matrixWorld);
  // đi / chạy kiểu súng trường ôm ngang ngực -> thương 3 m nằm ngang sang bên: nghiêng về trước, tay trái vươn theo nắm cán (IK 2 khớp)
  const PIKE_BIAS = { PikeWalk: new THREE.Vector3(0, 0.1, 1.3), PikeRun: new THREE.Vector3(0, 0.1, 1.3) };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qp = new THREE.Quaternion(), vS = new THREE.Vector3(), vE = new THREE.Vector3(), vG = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), vT = new THREE.Vector3();
  const rotWorld = (b, q) => {                                 // xoay xương b 1 góc q (không gian thế giới) quanh khớp của nó
    b.getWorldQuaternion(qa); b.parent.getWorldQuaternion(qp);
    b.quaternion.copy(qp.invert().multiply(q).multiply(qa)); b.updateMatrixWorld(true);
  };
  // LƯU Ý: bộ trộn động tác three.js chỉ ghi lại xương khi giá trị đổi so với lần nó ghi trước -> chỉnh tay xong phải trả lại (ikUndo),
  // không thì khung sau có xương bị bỏ qua (giữ tư thế IK cũ / tư thế chữ T) -> thương giật
  const ikSave = [new THREE.Quaternion(), new THREE.Quaternion()]; let ikDone = false;
  const ikUndo = () => { if (!ikDone) return; B_LA.quaternion.copy(ikSave[0]); B_LF.quaternion.copy(ikSave[1]); B_LA.updateMatrixWorld(true); ikDone = false; };
  const ikLeft = (T) => {                                     // đưa điểm nắm tay trái tới T: gập khuỷu cho đúng khoảng cách, rồi xoay vai hướng về T
    ikSave[0].copy(B_LA.quaternion); ikSave[1].copy(B_LF.quaternion); ikDone = true;
    B_LA.getWorldPosition(vS); B_LF.getWorldPosition(vE); gripL(vG);
    const a = vE.distanceTo(vS), b = vG.distanceTo(vE), d = THREE.MathUtils.clamp(T.distanceTo(vS), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    v1.subVectors(vE, vS); v2.subVectors(vG, vE);
    const n = new THREE.Vector3().crossVectors(v1, v2); if (n.lengthSq() < 1e-10) n.set(0, 1, 0); n.normalize();
    const cur = Math.PI - v1.angleTo(v2), want = Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    rotWorld(B_LF, qb.setFromAxisAngle(n, cur - want));
    gripL(vG);
    rotWorld(B_LA, qb.setFromUnitVectors(v1.subVectors(vG, vS).normalize(), v2.subVectors(T, vS).normalize()));
  };
  let bias = null;
  const pikePose = () => {                                     // hướng thương khung này (+ chỉnh tay trái nếu nghiêng)
    pr.setFromMatrixPosition(B_RG.matrixWorld);
    gripL(pl); tv.subVectors(pl, pr); pikeLog.push([+tv.x.toFixed(2), +tv.y.toFixed(2), +tv.z.toFixed(2)]);
    const reach = tv.length();
    if (reach > 0.08) ay.copy(tv).normalize();                // 2 tay quá gần: giữ hướng khung trước
    if (bias) { ay.add(bias).normalize(); ikLeft(vT.copy(pr).addScaledVector(ay, Math.max(0.25, reach))); }
  };
  const pikeMat = () => {                                     // xương thương: gốc lòng bàn tay phải, trục Y = hướng thương (không gian gốc mô hình)
    ax.setFromMatrixColumn(B_RH.matrixWorld, 0);
    ax.addScaledVector(ay, -ax.dot(ay)); if (ax.lengthSq() < 1e-6) ax.set(ay.y, -ay.x, 0); ax.normalize();
    az.crossVectors(ax, ay);
    return m.makeBasis(ax, ay, az).setPosition(pr).premultiply(rootInv);
  };
  for (const c of g0.animations) {
    const C = clips[c.name], act = mixer.clipAction(c); mixer.stopAllAction();
    toRest();
    bias = PIKE_BIAS[c.name] ?? null;
    act.play();
    for (let f = 0; f < C.n; f++) {
      mixer.setTime(Math.min(c.duration, f / FPS)); root.updateMatrixWorld(true);
      rootInv.copy(root.matrixWorld).invert();
      pikePose();                                              // có thể chỉnh tay trái -> tính trước khi ghi xương
      for (let b = 0; b < NB; b++) {
        m.multiplyMatrices(rootInv, bones[b].matrixWorld).multiply(S0.skeleton.boneInverses[b]).multiply(S0.bindMatrix);
        m.toArray(data, ((C.start + f) * NBT + b) * 16);
      }
      pikeMat().toArray(data, ((C.start + f) * NBT + PIKE) * 16);
      gripL(pl); tv.subVectors(pl, pr); const off = tv.clone().addScaledVector(ay, -tv.dot(ay)).length();   // soi lỗi: nắm tay trái cách trục thương bao xa
      pikeLog[pikeLog.length - 1].push(+off.toFixed(3), +ay.x.toFixed(2), +ay.y.toFixed(2), +ay.z.toFixed(2));
      ikUndo();
    }
  }
  mixer.stopAllAction();
  const boneTex = new THREE.DataTexture(data, NBT * 4, rows, THREE.RGBAFormat, THREE.FloatType);
  boneTex.needsUpdate = true;

  // ---- lưới 3 mức: đổi chỉ số xương của bản nhẹ về thứ tự xương bản gốc, đưa về cùng không gian gắn xương với bản gốc ----
  const fixGeo = (S) => {
    const g = S.geometry.clone(), names = S.skeleton.bones.map((b) => b.name), si = g.attributes.skinIndex;
    if (S !== S0) {
      for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) si.setComponent(i, k, boneIdx.get(names[si.getComponent(i, k)]) ?? 0);
      S.updateWorldMatrix(true, false); S0.updateWorldMatrix(true, false);              // GLB khác có thể khác tỉ lệ nút (cm / m) -> quy về không gian lưới gốc
      g.applyMatrix4(S0.matrixWorld.clone().invert().multiply(S.matrixWorld));
    }
    return g;
  };
  const geoOf = (S, mat = S.material) => {
    const g = fixGeo(S); g.computeBoundingSphere();
    return { geo: g, mat, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 };
  };
  const skinsOf = (g) => { const a = []; g.scene.traverse((o) => { if (o.isSkinnedMesh) a.push(o); }); return a; };
  const KEEP = ["position", "normal", "uv", "skinIndex", "skinWeight"];
  const trim = (x) => { for (const k of Object.keys(x.attributes)) if (!KEEP.includes(k)) x.deleteAttribute(k); return x; };
  const merged = (g, mat) => {                                // GLB giáo / thương: thân + vũ khí là 2 lưới -> gộp 1 (1 lệnh vẽ)
    const parts = skinsOf(g).map((S) => trim(fixGeo(S)));
    const SI = parts[0].attributes.skinIndex, SWt = parts[0].attributes.skinWeight;
    g.scene.traverse((o) => {                                  // lưới thường (thương): toạ độ riêng của thương -> gắn 100% vào xương thương ảo
      if (!o.isMesh || o.isSkinnedMesh) return;
      const x = trim(o.geometry.clone()); o.updateWorldMatrix(true, false); x.applyMatrix4(o.matrixWorld);
      const n = x.attributes.position.count, si = new SI.array.constructor(n * 4), sw = new SWt.array.constructor(n * 4);
      const one = SWt.normalized ? (SWt.array instanceof Uint8Array ? 255 : 65535) : 1;
      for (let i = 0; i < n; i++) { si[i * 4] = PIKE; sw[i * 4] = one; }
      x.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4, SI.normalized)); x.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, SWt.normalized));
      parts.push(x);
    });
    const geo = parts.length > 1 ? mergeGeometries(parts.map((x) => (x.index ? x : x.setIndex([...Array(x.attributes.position.count).keys()])))) : parts[0];
    geo.computeBoundingSphere();
    return { geo, mat, tris: geo.index.count / 3 };
  };
  const SW = [geoOf(S0), geoOf(skinOf(g1)), geoOf(skinOf(g2))];
  const LODS = { sword: SW, spear: [merged(s0, SW[0].mat), merged(s1, SW[1].mat), merged(s2, SW[2].mat)], pike: [merged(k0, SW[0].mat), merged(k1, SW[1].mat), merged(k2, SW[2].mat)] };

  // ---- vật liệu: thêm phần đọc ảnh xương vào shader chuẩn ----
  const uni = { boneTex: { value: boneTex } };
  const patch = (mat, key, bones4 = true) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.boneTex = uni.boneTex;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 aAnim;   // khung A, khung B, tỉ lệ trộn A->B, (trống)
attribute vec4 aAnim2;  // động tác cũ đang mờ dần: khung A, khung B, tỉ lệ, trọng số
attribute vec4 aTeam;   // màu sơn khiên (tuyến tính) + độ đậm (0 = để nguyên)
varying vec4 vTeam;
uniform highp sampler2D boneTex;
mat4 bAt(int i, float row) { int x = clamp(i, 0, ${NBT - 1}) * 4, y = int(row + 0.5); return mat4(texelFetch(boneTex, ivec2(x, y), 0), texelFetch(boneTex, ivec2(x + 1, y), 0), texelFetch(boneTex, ivec2(x + 2, y), 0), texelFetch(boneTex, ivec2(x + 3, y), 0)); }
mat4 bPose(int i) {
  mat4 m = aAnim.z > 0.001 ? bAt(i, aAnim.x) * (1.0 - aAnim.z) + bAt(i, aAnim.y) * aAnim.z : bAt(i, aAnim.x);
  if (aAnim2.w > 0.001) m = m * (1.0 - aAnim2.w) + (bAt(i, aAnim2.x) * (1.0 - aAnim2.z) + bAt(i, aAnim2.y) * aAnim2.z) * aAnim2.w;
  return m;
}
mat4 bSkin() {
  mat4 m = mat4(0.0);
  if (skinWeight.x > 0.001) m += bPose(int(skinIndex.x + 0.5)) * skinWeight.x;
  if (skinWeight.y > 0.001) m += bPose(int(skinIndex.y + 0.5)) * skinWeight.y;
  ${bones4 ? `if (skinWeight.z > 0.001) m += bPose(int(skinIndex.z + 0.5)) * skinWeight.z;
  if (skinWeight.w > 0.001) m += bPose(int(skinIndex.w + 0.5)) * skinWeight.w;
  return m;` : `return m * (1.0 / max(0.001, skinWeight.x + skinWeight.y));   // bản nhẹ: 2 xương chính`}
}`)
        .replace("void main() {", "void main() {\n  mat4 bM = bSkin();\n  vTeam = aTeam;");
      if (sh.vertexShader.includes("#include <beginnormal_vertex>"))
        sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n  objectNormal = normalize(mat3(bM) * objectNormal);");
      sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed = (bM * vec4(transformed, 1.0)).xyz;");
      if (sh.fragmentShader.includes("#include <metalnessmap_fragment>")) {        // sơn màu phe lên mặt khiên: vùng đánh dấu ở kênh R ảnh ORM
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec4 vTeam;")
          .replace("#include <map_fragment>", `#include <map_fragment>
  #ifdef USE_METALNESSMAP
  float shP = texture2D(metalnessMap, vMetalnessMapUv).r * vTeam.a;
  #else
  float shP = 0.0;
  #endif
  float shL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, vTeam.rgb * clamp(shL / 0.3, 0.55, 1.35), shP);`)
          .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, 0.1, shP);\n  roughnessFactor = mix(roughnessFactor, 0.55, shP);");
      }
    };
    mat.customProgramCacheKey = () => "paladin-" + key + (bones4 ? 4 : 2);
    return mat;
  };
  const kitMat = (src, kit, l) => { const m = src.clone(); if (kit === "dark") m.map = darkMap; m.envMapIntensity = kit === "dark" ? 2.2 : 1.5; return patch(m, kit, l === 0); };
  const depthMat = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), "depth", false);

  // ---- khối vẽ: (mức chi tiết × bộ màu), mỗi khối 1 InstancedMesh ----
  const group = new THREE.Group(); group.name = "paladin-crowd";
  const KITS = ["kingdom", "dark"], batches = [];
  let env;                                                    // ảnh trời cho thép phản chiếu: dựng ở lần vẽ đầu (cần renderer)
  const envHook = (r) => { if (env !== undefined) return; env = null; queueMicrotask(() => { env = outdoorEnv(r); batches.forEach((b) => { b.mesh.material.envMap = env; b.mesh.material.needsUpdate = true; }); }); };
  for (const weapon of WEAPONS) for (let l = 0; l < 3; l++) for (const kit of KITS) {
    const L = LODS[weapon][l], geo = L.geo.clone();
    const a1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), a2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    const a3 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    a1.setUsage(THREE.DynamicDrawUsage); a2.setUsage(THREE.DynamicDrawUsage); a3.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aAnim", a1); geo.setAttribute("aAnim2", a2); geo.setAttribute("aTeam", a3);
    const mesh = new THREE.InstancedMesh(geo, kitMat(L.mat, kit, l), max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = shadows && l === 0; mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMat; mesh.onBeforeRender = envHook;
    group.add(mesh);
    batches.push({ l, kit, weapon, mesh, a1, a2, a3, tris: L.tris, n: 0 });
  }
  const batchOf = (l, kit, weapon) => batches[(WEAPONS.indexOf(weapon) * 3 + l) * 2 + (kit === "dark" ? 1 : 0)];
  if (scene) scene.add(group);

  // ---- từng lính ----
  const ALL = new Set();
  const rowOf = (C, t) => {                                    // thời gian -> (khung A, khung B, tỉ lệ)
    let f = t * FPS;
    if (C.loop) f = ((f % (C.n - 1)) + (C.n - 1)) % (C.n - 1); else f = Math.min(f, C.n - 1.001);
    const i = Math.floor(f);
    return [C.start + i, C.start + Math.min(i + 1, C.n - 1), CROWD.noLerp ? 0 : f - i];
  };
  // shield: màu sơn mặt khiên (số hex / chuỗi màu; null = để nguyên). Mặc định: Vương quốc xanh, hắc kỵ sĩ để thép đen
  const teamOf = (c) => { if (c == null || c === false) return [0, 0, 0, 0]; const k = new THREE.Color(c); return [k.r, k.g, k.b, 1]; };
  function add({ kit = "kingdom", weapon = "sword", root = new THREE.Group(), clip = "Idle", phase = Math.random() * 5, shield = kit === "kingdom" ? SHIELD_KINGDOM : null } = {}) {
    if (!WEAPONS.includes(weapon)) weapon = "sword";
    const h = {
      root, kit, weapon, team: teamOf(shield),
      setShield(c) { h.team = teamOf(c); return h; }, orphan: 0, cur: { C: clips[clip] ?? clips.Idle, t: phase, speed: 1 }, prev: null, fadeT: 0, fade: 0, vis: false, dist: 0,
      play(name, { fade = 0.22, speed = 1, restart = false } = {}) {
        const C = clips[name]; if (!C) return h;
        if (C === h.cur.C && !restart) { h.cur.speed = speed; return h; }
        h.prev = h.cur; h.fade = h.fadeT = fade; h.cur = { C, t: 0, speed };
        return h;
      },
      get clip() { return h.cur.C.name; },
      get done() { return !h.cur.C.loop && h.cur.t >= h.cur.C.dur; },      // động tác 1 lần đã chạy xong
    };
    ALL.add(h);
    return h;
  }
  const remove = (h) => { ALL.delete(h); h.root.removeFromParent(); };

  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), camP = new THREE.Vector3();
  const shown = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
  const stats = { total: 0, drawn: 0, calls: 0, tris: 0, lod: [0, 0, 0] };
  function update(dt, camera) {
    camera.updateMatrixWorld();
    fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    camP.setFromMatrixPosition(camera.matrixWorld);
    for (const b of batches) b.n = 0;
    stats.drawn = 0; stats.lod = [0, 0, 0];
    for (const h of ALL) {
      h.cur.t += dt * h.cur.speed;                                         // động tác chạy cả khi khuất (để khỏi giật khi hiện lại)
      if (h.prev) { h.prev.t += dt * h.prev.speed; if ((h.fadeT -= dt) <= 0) h.prev = null; }
      if (!shown(h.root)) { h.vis = false; if (!h.root.parent && ++h.orphan > 600) ALL.delete(h); continue; }   // đã gỡ khỏi cảnh lâu (quân chết bị xoá): bỏ hẳn
      h.orphan = 0;
      h.root.updateWorldMatrix(true, false);
      sp.center.set(0, 1, 0).applyMatrix4(h.root.matrixWorld); sp.radius = 1.6;
      if (!(h.vis = fr.intersectsSphere(sp))) continue;
      const d = (h.dist = sp.center.distanceTo(camP)), l = CROWD.force ?? (d > LOD_FAR ? 2 : d > LOD_NEAR ? 1 : 0);   // force: ép 1 mức (soi lỗi)
      const b = batchOf(l, h.kit, h.weapon); if (b.n >= max) continue;
      const i = b.n++;
      b.mesh.setMatrixAt(i, faceM.multiplyMatrices(h.root.matrixWorld, FACE_X));   // mô hình Mixamo nhìn +Z, quân (units.js) đi theo +X: xoay 90° cho mặt + chân cùng hướng đi
      const [ra, rb, k] = rowOf(h.cur.C, h.cur.t);
      b.a1.setXYZW(i, ra, rb, k, 0);
      b.a3.setXYZW(i, h.team[0], h.team[1], h.team[2], h.team[3]);
      if (h.prev) { const [pa, pb, pk] = rowOf(h.prev.C, h.prev.t); b.a2.setXYZW(i, pa, pb, pk, Math.max(0, h.fadeT / h.fade)); }
      else b.a2.setXYZW(i, 0, 0, 0, 0);
      stats.drawn++; stats.lod[l]++;
    }
    stats.calls = stats.tris = 0;
    for (const b of batches) {
      b.mesh.count = b.n; b.mesh.visible = b.n > 0;
      if (!b.n) continue;
      b.mesh.instanceMatrix.needsUpdate = true; b.a1.needsUpdate = true; b.a2.needsUpdate = true; b.a3.needsUpdate = true;
      b.a1.updateRange && (b.a1.updateRange.count = b.n * 4); b.a2.updateRange && (b.a2.updateRange.count = b.n * 4); b.a3.updateRange && (b.a3.updateRange.count = b.n * 4);
      stats.calls++; stats.tris += b.tris * b.n;
    }
    stats.total = ALL.size;
  }
  // soi lỗi: so điểm lưới do ảnh xương tính với three.js tự tính (SkinnedMesh) ở 1 khung
  function check(name = "Idle", f = 0) {
    const C = clips[name], c = g0.animations.find((x) => x.name === name), mx = new THREE.AnimationMixer(root);
    mx.clipAction(c).play(); mx.setTime(f / FPS); root.updateMatrixWorld(true); S0.skeleton.update();
    const P = S0.geometry.attributes.position, SI = S0.geometry.attributes.skinIndex, SW = S0.geometry.attributes.skinWeight;
    const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(), rinv = root.matrixWorld.clone().invert();
    const bad = [];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); S0.getVertexPosition(i, a); a.applyMatrix4(S0.matrixWorld).applyMatrix4(rinv);
      b.set(0, 0, 0); let ws = 0;
      for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (!w) continue; ws += w; T.fromArray(data, ((C.start + f) * NBT + SI.getComponent(i, k)) * 16); b.add(v.clone().applyMatrix4(T).multiplyScalar(w)); }
      const d = a.distanceTo(b); if (d > 0.05) bad.push({ i, d: +d.toFixed(2), ws: +ws.toFixed(3), idx: [0, 1, 2, 3].map((k) => SI.getComponent(i, k)), w: [0, 1, 2, 3].map((k) => +SW.getComponent(i, k).toFixed(3)) });
    }
    mx.stopAllAction();
    return { n: P.count, bad: bad.length, sample: bad.slice(0, 6), names: [...new Set(bad.flatMap((x) => x.idx.filter((_, k) => x.w[k] > 0)))].map((j) => bones[j].name) };
  }
  CROWD = { group, clips, add, remove, update, stats, batches, NB, NBT, rows, check, pikeLog };
  return CROWD;
}

// ---------- Lính Paladin thay người cũ (characters.js) cho units.js / combat.js ----------
// Group có userData: setPose("stand" | "walk" | "run" | "aim"), poseName, update(dt), weapon { ready, hand, kind }, onAttack(), onHit(), onDie(), legLen
// Tốc độ bước chân tự lấy theo quãng đường gốc đi được (ARMS: walkV / runV đo từ động tác gốc). Vũ khí: makePaladin({ weapon: "sword" | "spear" | "pike" }).
// mỗi vũ khí: động tác đứng / đi / chạy (+ tốc độ bước gốc m/s), các đòn đánh [tên, tốc độ, tỉ lệ chọn]
const SWORD_MOVE = { idle: "Idle", walk: "Walk", run: "Run", walkV: 1.4, runV: 3.9 };
const ARMS = {
  sword: { kind: "sword", vi: "Kiếm", icon: "⚔️", ...SWORD_MOVE, atk: [["Slash", 1.35, 1]] },
  spear: { kind: "spear", vi: "Giáo", icon: "🔱", ...SWORD_MOVE, atk: [["Stab", 1.5, 0.75], ["Lunge", 1.6, 0.25]] },   // đâm thẳng, thỉnh thoảng lao tới đâm mạnh
  pike: { kind: "pike", vi: "Thương", icon: "⚜️", idle: "PikeIdle", walk: "PikeWalk", run: "PikeRun", walkV: 1.12, runV: 4.05, atk: [["Bayonet", 1.8, 1]] },   // cầm 2 tay kiểu súng trường, đâm kiểu lưỡi lê
};
export function makePaladin({ kit = "kingdom", weapon = "sword", shield } = {}) {
  if (!CROWD) throw new Error("makePaladin: gọi await loadPaladins() trước");
  const root = new THREE.Group(); root.name = "paladin";
  const A = ARMS[weapon] ?? ARMS.sword;
  const h = CROWD.add(shield === undefined ? { kit, weapon: A.kind, root, clip: A.idle } : { kit, weapon: A.kind, root, clip: A.idle, shield });
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let first = true, lock = 0, dead = false, v = 0;
  const ud = root.userData;
  Object.assign(ud, {
    paladin: h, kind: "paladin", legLen: 0.95, poseName: "stand",
    setPose(p) { ud.poseName = p; },
    weapon: { kind: A.kind, hand: 1, vi: A.vi, icon: A.icon, ready() {} },
    arms: null,
    onAttack() {
      if (dead) return;
      let r = Math.random(), [clip, speed] = A.atk[0];
      for (const a of A.atk) { if ((r -= a[2]) <= 0) { [clip, speed] = a; break; } }
      h.play(clip, { fade: 0.1, speed, restart: true }); lock = CROWD.clips[clip].dur / speed - 0.15;
    },
    onHit() { if (dead || lock > 0) return; h.play("Impact", { fade: 0.08, restart: true }); lock = CROWD.clips.Impact.dur * 0.8; },
    onDie() { dead = true; h.play("Death", { fade: 0.15, restart: true }); },
    update(dt) {
      root.getWorldPosition(now);
      if (first) { last.copy(now); first = false; }
      const d = Math.hypot(now.x - last.x, now.z - last.z); last.copy(now);
      v += ((dt > 0 ? d / dt : 0) - v) * Math.min(1, dt * 8);              // vận tốc làm mượt
      if (dead || (lock -= dt) > 0) return;
      const p = ud.poseName;
      if (p === "walk" || p === "run" || v > 0.3) {
        if (v > 3.3 || p === "run") h.play(A.run, { speed: Math.max(0.6, v / A.runV) });
        else h.play(A.walk, { speed: Math.max(0.5, Math.min(2.1, v / A.walkV)) });
      } else h.play(A.idle);
    },
  });
  return root;
}
export const disposePaladin = (root) => { const h = root.userData.paladin; if (h && CROWD) CROWD.remove(h); };
