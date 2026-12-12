// Đám đông NÔNG DÂN (Mixamo Peasant Man / Peasant Girl, tools/peasant_glb.py) - vẽ hàng loạt kiểu lính Paladin (paladin_crowd.js):
//   động tác nướng sẵn thành ảnh xương (mỗi giới 1 bộ xương riêng: nam 43, nữ 69 xương), card đồ hoạ tự cử động
//   1 lệnh vẽ cho mỗi (giới × mức chi tiết × bộ áo): gần ~4,7-5,4k / xa 1,5k / rất xa 500 tam giác · áo "kingdom" (gốc) / "ai" (tím - phe máy)
//   DỤNG CỤ + BÓ ĐỒ nằm sẵn trong lưới (rìu, cuốc chim, búa, cuốc ruộng, cung · bó gỗ, vàng, đá, lúa, thịt, linh thảo, linh thạch),
//   gắn vào 2 "xương ảo": TAY (theo bàn tay phải) và ÔM (giữa 2 bàn tay, theo ngực) -> mỗi người bật 1 dụng cụ + 1 bó đồ (thuộc tính aShow)
// Dùng:
//   await loadPeasants({ scene }) · mỗi khung: crowd.update(dt, camera)
//   makePeasant({ gender: "m" | "f", kit: "kingdom" | "ai" }) -> Group có userData giống người (setPose, update, weapon, onHit, onDie...)
//     + ud.work(kind) mỗi khung đang làm (tree / gold / stone / spirit / carcass / field / herb / build) -> động tác + dụng cụ
//     + ud.setCarry(res | null) -> ôm bó đồ (wood gold stone food meat herb spirit), đi bằng động tác vác
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const LOD_NEAR = 14, LOD_FAR = 34;
const FPS = 30;
const ONCE = new Set(["Hit", "Death"]);
const FACE_X = new THREE.Matrix4().makeRotationY(Math.PI / 2), faceM = new THREE.Matrix4();   // +Z (mô hình) -> +X (hướng đi của quân)
const GENDERS = ["m", "f"], KITS = ["kingdom", "ai"];
// tốc độ bước gốc (m/s) đo từ động tác Mixamo: quãng hông trôi / thời lượng (tools/peasant_glb.py bỏ trôi)
const STEP = { m: { walkV: 1.37, runV: 5.1 }, f: { walkV: 1.8, runV: 5.1 } };
// dụng cụ (aShow.x) · bó đồ (aShow.y)
export const TOOL = { none: 0, axe: 1, pick: 2, hammer: 3, hoe: 4, bow: 5, bottle: 6, fan: 7 };
export const CARRY = { wood: 1, gold: 2, stone: 3, food: 4, meat: 5, herb: 6, spirit: 7, tray: 8, bolt: 9, jar: 10, basket: 11, gourd: 12 };
// mũ (aShow.w, xương ảo ĐẦU - 2026-11-26 thương nhân chợ): nón lá, khăn vấn, khăn trùm thợ rèn, búi tóc cài trâm (đạo sĩ)
export const HAT = { none: 0, cone: 1, band: 2, cap: 3, crown: 4 };
const WORK = {                                                // việc -> [động tác, dụng cụ, tốc độ động tác]
  tree: ["Strike", TOOL.axe, 1.15], carcass: ["Strike", TOOL.axe, 1.3], gold: ["Strike", TOOL.pick, 1], stone: ["Strike", TOOL.pick, 1],
  spirit: ["Strike", TOOL.pick, 0.9], build: ["Strike", TOOL.hammer, 1.35], field: ["Pick", TOOL.hoe, 1.25], herb: ["Pick", TOOL.none, 1.1],
};
let CROWD = null;
export const peasants = () => CROWD;

// ---------- lưới dụng cụ / bó đồ (toạ độ riêng của xương ảo: dụng cụ - cán dọc +Y, lưỡi hướng +X; bó đồ - +Y lên, +Z ra trước) ----------
const C = (hex) => new THREE.Color(hex);
function toolParts() {
  const W = C(0x7a5230), S = C(0x9aa3ab), D = C(0x55595e);
  const cyl = (r, y0, y1, col) => [new THREE.CylinderGeometry(r, r, y1 - y0, 6).translate(0, (y0 + y1) / 2, 0), col];
  const box = (w, h, d, x, y, z, col) => [new THREE.BoxGeometry(w, h, d).translate(x, y, z), col];
  return {
    [TOOL.axe]: [cyl(0.018, -0.1, 0.52, W), box(0.17, 0.1, 0.022, 0.07, 0.45, 0, S)],
    [TOOL.pick]: [cyl(0.018, -0.1, 0.55, W), box(0.46, 0.04, 0.035, 0.02, 0.5, 0, S)],
    [TOOL.hammer]: [cyl(0.016, -0.08, 0.32, W), box(0.15, 0.07, 0.07, 0.02, 0.31, 0, D)],
    [TOOL.hoe]: [cyl(0.016, -0.45, 0.85, W), box(0.17, 0.035, 0.14, 0.09, 0.83, 0, S)],
    [TOOL.bow]: [[new THREE.TorusGeometry(0.5, 0.014, 4, 12, Math.PI * 0.7).rotateZ(-Math.PI * 0.35).translate(-0.42, 0, 0), W]],
    [TOOL.bottle]: [[new THREE.SphereGeometry(0.075, 8, 6).translate(0, 0.08, 0), C(0x3fb8c8)], cyl(0.025, 0.14, 0.22, C(0x2a8a96)), cyl(0.03, 0.22, 0.25, C(0xb3261e))],   // lọ thuốc ngọc + nút đỏ
    [TOOL.fan]: [cyl(0.012, -0.05, 0.12, W), [new THREE.CircleGeometry(0.2, 10, 0, Math.PI * 0.9).rotateZ(Math.PI * 0.05).translate(0, 0.1, 0), C(0xf0e4c8)]],   // quạt giấy
  };
}
function carryParts() {
  const logs = [-0.07, 0.07, 0].map((x, i) => [new THREE.CylinderGeometry(0.055, 0.055, 0.62, 6).rotateZ(Math.PI / 2).translate(0, i === 2 ? 0.1 : 0, x), C(0x8b5a2b)]);
  return {
    [CARRY.wood]: logs,
    [CARRY.gold]: [[new THREE.BoxGeometry(0.3, 0.18, 0.24), C(0x6b4a2b)], [new THREE.DodecahedronGeometry(0.11).translate(0, 0.1, 0), C(0xe0b53a)]],
    [CARRY.stone]: [[new THREE.DodecahedronGeometry(0.17), C(0x8d8f91)]],
    [CARRY.food]: [[new THREE.SphereGeometry(0.2, 7, 5).scale(1.2, 0.85, 0.9), C(0xd8c38a)]],
    [CARRY.meat]: [[new THREE.SphereGeometry(0.17, 7, 5).scale(1.3, 0.75, 0.85), C(0x9b3b2f)]],
    [CARRY.herb]: [[new THREE.CylinderGeometry(0.09, 0.05, 0.3, 6).rotateZ(Math.PI / 2), C(0x5fae4f)]],
    [CARRY.spirit]: [[new THREE.OctahedronGeometry(0.13), C(0x7de0ff)]],
    // đồ bày bán ôm trước ngực (thương nhân)
    [CARRY.tray]: [[new THREE.CylinderGeometry(0.24, 0.22, 0.04, 12), C(0x6a4628)], ...[[-0.1, 0], [0.1, 0], [0, 0.1], [0, -0.1], [0, 0]].map(([x, z], i) => [new THREE.SphereGeometry(0.06, 7, 5).scale(1, 0.75, 1).translate(x, 0.05 + (i === 4 ? 0.04 : 0), z), C(0xf4ecd8)])],   // khay bánh bao
    [CARRY.bolt]: [[new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8).rotateZ(Math.PI / 2), C(0xc83a62)], [new THREE.CylinderGeometry(0.083, 0.083, 0.08, 8).rotateZ(Math.PI / 2), C(0xd8b04a)]],   // súc lụa + dải vàng
    [CARRY.jar]: [[new THREE.SphereGeometry(0.15, 9, 7).scale(1, 1.1, 1), C(0x6e4a2c)], [new THREE.CylinderGeometry(0.07, 0.09, 0.08, 9).translate(0, 0.17, 0), C(0x5a3a22)]],   // chum nhỏ
    [CARRY.basket]: [[new THREE.CylinderGeometry(0.2, 0.15, 0.14, 10, 1, true), C(0x9a7440)], [new THREE.CylinderGeometry(0.15, 0.15, 0.02, 10).translate(0, -0.06, 0), C(0x8a6430)], ...[[-0.08, 0.03, 0xe8784a], [0.07, 0.04, 0xf0a0a0], [0, -0.07, 0xd04a2a], [0.02, 0.03, 0x7ab03a]].map(([x, z, c]) => [new THREE.SphereGeometry(0.065, 7, 5).translate(x, 0.07, z), C(c)])],   // giỏ đào
    [CARRY.gourd]: [[new THREE.SphereGeometry(0.12, 9, 7), C(0xc9a24a)], [new THREE.SphereGeometry(0.08, 9, 7).translate(0, 0.17, 0), C(0xc9a24a)], [new THREE.CylinderGeometry(0.02, 0.025, 0.06, 6).translate(0, 0.27, 0), C(0x6a3a1a)], [new THREE.TorusGeometry(0.09, 0.012, 4, 10).rotateX(Math.PI / 2).translate(0, 0.1, 0), C(0xb3261e)]],   // hồ lô + dây đỏ
  };
}
// mũ (toạ độ xương ảo ĐẦU: gốc ở đỉnh đầu, +Y lên, +Z ra trước mặt)
function hatParts() {
  return {
    [HAT.cone]: [[new THREE.ConeGeometry(0.3, 0.2, 14, 1, true).translate(0, 0.07, 0), C(0xd8c088)], [new THREE.CircleGeometry(0.3, 14).rotateX(Math.PI / 2).translate(0, -0.03, 0), C(0xc0a870)]],   // nón lá
    [HAT.band]: [[new THREE.TorusGeometry(0.095, 0.03, 5, 14).rotateX(Math.PI / 2).translate(0, -0.06, -0.005), C(0x2f8aa8)], [new THREE.SphereGeometry(0.035, 6, 4).translate(0, -0.05, -0.1), C(0x2f8aa8)]],   // khăn vấn
    [HAT.cap]: [[new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1.1).translate(0, -0.06, -0.01), C(0x4a3a2e)], [new THREE.TorusGeometry(0.105, 0.018, 4, 14).rotateX(Math.PI / 2).translate(0, -0.06, -0.005), C(0x8a2a1e)]],   // khăn trùm thợ rèn
    [HAT.crown]: [[new THREE.SphereGeometry(0.05, 8, 6).translate(0, 0.0, -0.02), C(0x1a1410)], [new THREE.CylinderGeometry(0.045, 0.06, 0.05, 8).translate(0, 0.02, -0.02), C(0xc9a24a)], [new THREE.CylinderGeometry(0.006, 0.006, 0.2, 4).rotateZ(Math.PI / 2).translate(0, 0.03, -0.02), C(0xe8e0cc)]],   // búi tóc + quan vàng + trâm
  };
}

// 1 bộ xương + 3 mức lưới + ảnh áo phe máy: <base><file>_lod0/1/2.glb, <file>_ai.jpg · props: gắn dụng cụ + bó đồ (nông dân)
export async function loadRig(gender, base, ld, tl, { file = "peasant_" + gender, props: withProps = true } = {}) {
  const pre = base + file;
  const [g0, g1, g2, aiMap] = await Promise.all([ld.loadAsync(pre + "_lod0.glb"), ld.loadAsync(pre + "_lod1.glb"), ld.loadAsync(pre + "_lod2.glb"), tl.loadAsync(pre + "_ai.jpg")]);
  aiMap.flipY = false; aiMap.colorSpace = THREE.SRGBColorSpace;
  const skinOf = (g) => { let s = null; g.scene.traverse((o) => { if (!s && o.isSkinnedMesh) s = o; }); return s; };
  const S0 = skinOf(g0), bones = S0.skeleton.bones, NB = bones.length, boneIdx = new Map(bones.map((b, i) => [b.name, i]));
  const NBT = NB + 3, BT = NB, BC = NB + 1, BH = NB + 2;       // xương ảo: TAY (dụng cụ), ÔM (bó đồ), ĐẦU (mũ)
  const bn = (s) => bones.find((b) => b.name.endsWith(s));
  const RH = bn("RightHand"), RF = bn("RightForeArm"), LH = bn("LeftHand"), SP = bn("Spine2") ?? bn("Spine1") ?? bn("Spine"), HD = bn("Head") ?? SP;
  const root = g0.scene; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
  const rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const toRest = () => bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); });

  // ---- khung cầm dụng cụ (tính ở tư thế chữ T, gắn cứng vào bàn tay phải - bỏ tỉ lệ cm của xương) ----
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const rigid = (b, out = new THREE.Matrix4()) => { b.matrixWorld.decompose(p, q, s); return out.compose(p, q, ONE); };
  toRest(); root.updateMatrixWorld(true);
  const hp = new THREE.Vector3().setFromMatrixPosition(RH.matrixWorld), fp = new THREE.Vector3().setFromMatrixPosition(RF.matrixWorld);
  const fing = hp.clone().sub(fp).normalize(), palm = new THREE.Vector3(0, -1, 0);
  const grip = new THREE.Vector3().crossVectors(fing, palm).normalize();          // cán: qua nắm tay, phía ngón cái lên
  const fx = fing.clone().addScaledVector(grip, -fing.dot(grip)).normalize(), fz = new THREE.Vector3().crossVectors(fx, grip);
  const gripW = new THREE.Matrix4().makeBasis(fx, grip, fz).setPosition(hp.clone().addScaledVector(fing, 0.08).addScaledVector(palm, 0.025));
  const G = rigid(RH).invert().multiply(gripW);
  const spRest = new THREE.Quaternion(); SP.matrixWorld.decompose(p, spRest, s);
  const spInv = spRest.clone().invert();
  // ĐẦU: gốc = đỉnh đầu (đo khung bao cả người ở tư thế nghỉ), xoay theo xương đầu (tư thế nghỉ: trục mũ = trục thế giới)
  const hdRest = new THREE.Quaternion(), hdPos = new THREE.Vector3(); HD.matrixWorld.decompose(hdPos, hdRest, s);
  const hdInv = hdRest.clone().invert(), topY = new THREE.Box3().setFromObject(S0).max.y;
  const hatOff = new THREE.Vector3(0, Math.max(0.08, Math.min(0.3, topY - hdPos.y)), 0.01), ho = new THREE.Vector3();

  // xoay xương `b` (theo thế giới) cho đoạn b -> con `c` chỉ hướng `dir` (giữ phần xoay quanh trục còn lại)
  const wa = new THREE.Vector3(), wb = new THREE.Vector3(), qd = new THREE.Quaternion(), qw = new THREE.Quaternion(), qp = new THREE.Quaternion();
  const aimBone = (b, c, dir) => {
    root.updateMatrixWorld(true);
    b.getWorldPosition(wa); c.getWorldPosition(wb);
    qd.setFromUnitVectors(wb.sub(wa).normalize(), dir.clone().normalize());
    b.getWorldQuaternion(qw); b.parent.getWorldQuaternion(qp);
    b.quaternion.copy(qp.invert().multiply(qd.multiply(qw)));
  };
  const side = (() => { toRest(); root.updateMatrixWorld(true); return Math.sign(new THREE.Vector3().setFromMatrixPosition(RF.matrixWorld).x - new THREE.Vector3().setFromMatrixPosition(SP.matrixWorld).x) || -1; })();
  function waveArm(u) {                                         // u = 0..1 trong vòng động tác
    const RAb = bn("RightArm"), a = Math.sin(u * Math.PI * 4) * 0.5;
    aimBone(RAb, RF, new THREE.Vector3(side * 0.75, 0.55, 0.35));            // cánh tay giơ ngang vai, hơi ra trước
    aimBone(RF, RH, new THREE.Vector3(side * Math.sin(a + 0.1), Math.cos(a + 0.1), 0.3));   // cẳng tay dựng lên, lắc qua lại
  }
  const clips = {}; let rows = 0;
  const anims = new Map(g0.animations.map((c) => [c.name, c]));
  const list = [...g0.animations.map((c) => ({ name: c.name, dur: c.duration }))];
  // CarryWalk: chân + hông đi bộ (Walk), thân trên ôm đồ (Carry đứng tại chỗ)
  if (anims.has("Walk") && anims.has("Carry")) list.push({ name: "CarryWalk", dur: anims.get("Walk").duration, mix: true });
  // Wave: VẪY TAY tự dựng (Mixamo không có) - tư thế Idle, cánh tay phải giơ lên, cẳng tay lắc qua lại 2 lần / 2 giây (thương nhân chào khách)
  const RA = bn("RightArm");
  if (RA && anims.has("Idle")) list.push({ name: "Wave", dur: 2, wave: true });
  for (const c of list) { const n = Math.max(2, Math.ceil(c.dur * FPS) + 1); clips[c.name] = { name: c.name, start: rows, n, dur: c.dur, loop: !ONCE.has(c.name) }; rows += n; }
  const data = new Float32Array(NBT * 16 * rows), m = new THREE.Matrix4(), rootInv = new THREE.Matrix4(), tmp = new THREE.Matrix4();
  const LOW = bones.map((b) => /Hips$|UpLeg$|Leg$|Foot$|ToeBase$|Toe_End$/.test(b.name));
  const mA = new THREE.AnimationMixer(root), mB = new THREE.AnimationMixer(root);
  const lowSave = bones.map(() => [new THREE.Vector3(), new THREE.Quaternion()]);
  const mid = new THREE.Vector3(), lp = new THREE.Vector3();
  for (const c of list) {
    const Cc = clips[c.name];
    mA.stopAllAction(); mB.stopAllAction(); toRest();
    const actA = mA.clipAction(anims.get(c.mix ? "Carry" : c.wave ? "Idle" : c.name)); actA.play();
    let actB = null; if (c.mix) { actB = mB.clipAction(anims.get("Walk")); actB.play(); }
    for (let f = 0; f < Cc.n; f++) {
      const t = f / FPS;
      if (actB) {                                                // chân theo Walk, rồi thân trên theo Carry
        toRest(); mB.setTime(Math.min(c.dur, t));
        bones.forEach((b, i) => { if (LOW[i]) { lowSave[i][0].copy(b.position); lowSave[i][1].copy(b.quaternion); } });
        toRest(); mA.setTime(t % anims.get("Carry").duration);
        bones.forEach((b, i) => { if (LOW[i]) { b.position.copy(lowSave[i][0]); b.quaternion.copy(lowSave[i][1]); } });
      } else if (c.wave) { mA.setTime(t % anims.get("Idle").duration); waveArm(t / c.dur); }
      else mA.setTime(Math.min(c.dur, t));
      root.updateMatrixWorld(true);
      rootInv.copy(root.matrixWorld).invert();
      for (let b = 0; b < NB; b++) {
        m.multiplyMatrices(rootInv, bones[b].matrixWorld).multiply(S0.skeleton.boneInverses[b]).multiply(S0.bindMatrix);
        m.toArray(data, ((Cc.start + f) * NBT + b) * 16);
      }
      m.copy(rootInv).multiply(rigid(RH, tmp)).multiply(G).toArray(data, ((Cc.start + f) * NBT + BT) * 16);
      // ÔM: giữa 2 bàn tay, xoay theo ngực (ở tư thế chữ T: trục bó đồ = trục thế giới)
      mid.setFromMatrixPosition(RH.matrixWorld).add(lp.setFromMatrixPosition(LH.matrixWorld)).multiplyScalar(0.5);
      SP.matrixWorld.decompose(p, q, s); q.multiply(spInv);
      m.compose(mid, q, ONE).premultiply(rootInv).toArray(data, ((Cc.start + f) * NBT + BC) * 16);
      HD.matrixWorld.decompose(p, q, s); q.multiply(hdInv);
      m.compose(ho.copy(hatOff).applyQuaternion(q).add(p), q, ONE).premultiply(rootInv).toArray(data, ((Cc.start + f) * NBT + BH) * 16);
    }
  }
  mA.stopAllAction(); mB.stopAllAction();
  const boneTex = new THREE.DataTexture(data, NBT * 4, rows, THREE.RGBAFormat, THREE.FloatType);
  boneTex.needsUpdate = true;

  // ---- lưới: thân (đổi chỉ số xương bản nhẹ) + dụng cụ + bó đồ, gộp 1 ----
  const KEEP = ["position", "normal", "uv", "skinIndex", "skinWeight"];
  const fixGeo = (S) => {
    const g = S.geometry.clone(), names = S.skeleton.bones.map((b) => b.name), si = g.attributes.skinIndex;
    for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
    if (S !== S0) {
      for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) si.setComponent(i, k, boneIdx.get(names[si.getComponent(i, k)]) ?? 0);
      S.updateWorldMatrix(true, false); S0.updateWorldMatrix(true, false);
      g.applyMatrix4(S0.matrixWorld.clone().invert().multiply(S.matrixWorld));
    }
    const n = g.attributes.position.count;
    g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute("aCol", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g.index ? g : g.setIndex([...Array(n).keys()]);
  };
  const SI0 = S0.geometry.attributes.skinIndex, SW0 = S0.geometry.attributes.skinWeight;
  const one = SW0.normalized ? (SW0.array instanceof Uint8Array ? 255 : 65535) : 1;
  const extra = (geo, bone, part, col) => {
    const g = (geo.index ? geo.toNonIndexed() : geo);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    const n = g.attributes.position.count, si = new SI0.array.constructor(n * 4), sw = new SW0.array.constructor(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = one; }
    g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4, SI0.normalized)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, SW0.normalized));
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    const cc = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(cc, i * 3);
    g.setAttribute("aCol", new THREE.BufferAttribute(cc, 3));
    return g.setIndex([...Array(n).keys()]);
  };
  const props = [];
  if (withProps) for (const [id, parts] of Object.entries(toolParts())) for (const [geo, col] of parts) props.push(extra(geo, BT, 10 + +id, col));
  if (withProps) for (const [id, parts] of Object.entries(carryParts())) for (const [geo, col] of parts) props.push(extra(geo, BC, 20 + +id, col));
  if (withProps) for (const [id, parts] of Object.entries(hatParts())) for (const [geo, col] of parts) props.push(extra(geo, BH, 40 + +id, col));
  const lodGeo = (S, withProps = true) => { const geo = mergeGeometries([fixGeo(S), ...(withProps ? props.map((x) => x.clone()) : [])]); geo.computeBoundingSphere(); return { geo, mat: S0.material, tris: geo.index.count / 3 }; };
  const LODS = [lodGeo(S0), lodGeo(skinOf(g1)), lodGeo(skinOf(g2), false)];   // rất xa: khỏi dụng cụ / bó đồ (đỡ ~540 tam giác mỗi người)
  return { gender, clips, boneTex, NBT, NB, rows, LODS, aiMap, check: { S0, root, g0, data, bones } };
}

// vùng ÁO trên ảnh da của từng mẫu (toạ độ ảnh: x phải, y xuống) - nhuộm theo màu da / tóc thì tóc bạc, râu, khăn đầu cũng bị nhuộm (2026-11-26: mặt tím, tóc xanh)
//   nam: áo sọc + gilê (cột trái), quần (trên giữa), vạt áo dưới · nữ: váy + khăn choàng (nửa dưới), tay áo len (góc trên trái), yếm (dưới phải)
const CLOTH = {
  m: "(vMapUv.x < 0.31 || (vMapUv.x < 0.6 && vMapUv.y < 0.36) || (vMapUv.x < 0.6 && vMapUv.y > 0.73))",
  f: "((vMapUv.y > 0.41 && vMapUv.x < 0.76) || (vMapUv.x < 0.21 && vMapUv.y < 0.31) || (vMapUv.x > 0.8 && vMapUv.y > 0.52))",
};
function patch(mat, rig, key, bones4) {
  const uni = { boneTex: { value: rig.boneTex } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.boneTex = uni.boneTex;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 aAnim;   // khung A, khung B, tỉ lệ trộn A->B
attribute vec4 aAnim2;  // động tác cũ đang mờ dần: khung A, khung B, tỉ lệ, trọng số
attribute vec4 aShow;   // dụng cụ đang cầm, bó đồ đang ôm
attribute float aPart;  // 0 thân · 10+k dụng cụ k · 20+k bó đồ k
attribute vec3 aCol;
varying float vPart;
varying vec3 vCol;
varying float vTint;
uniform highp sampler2D boneTex;
mat4 bAt(int i, float row) { int x = clamp(i, 0, ${rig.NBT - 1}) * 4, y = int(row + 0.5); return mat4(texelFetch(boneTex, ivec2(x, y), 0), texelFetch(boneTex, ivec2(x + 1, y), 0), texelFetch(boneTex, ivec2(x + 2, y), 0), texelFetch(boneTex, ivec2(x + 3, y), 0)); }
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
  return m;` : `return m * (1.0 / max(0.001, skinWeight.x + skinWeight.y));`}
}`)
      .replace("void main() {", `void main() {
  mat4 bM = bSkin();
  vPart = aPart; vCol = aCol; vTint = aShow.z;
  bool hideP = aPart > 0.5 && abs(aPart - (aPart < 19.5 ? aShow.x + 10.0 : aPart < 39.5 ? aShow.y + 20.0 : aShow.w + 40.0)) > 0.1;`);
    if (sh.vertexShader.includes("#include <beginnormal_vertex>"))
      sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n  objectNormal = normalize(mat3(bM) * objectNormal);");
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed = hideP ? vec3(0.0) : (bM * vec4(transformed, 1.0)).xyz;");
    if (sh.fragmentShader.includes("#include <map_fragment>"))
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vPart;\nvarying vec3 vCol;\nvarying float vTint;")
        .replace("#include <map_fragment>", `#include <map_fragment>
  if (vPart > 0.5) diffuseColor.rgb = vCol;
  else if (vTint > 0.5 && ${CLOTH[rig.gender] ?? "true"}) {   // ÁO NHUỘM theo nghề (thương nhân chợ - aShow.z = màu 0xRRGGBB + 1): chỉ vùng ÁO trên ảnh (CLOTH), trong đó vẫn giữ da
    vec3 c = diffuseColor.rgb; float t = vTint - 1.0;
    vec3 tc = vec3(floor(t / 65536.0), mod(floor(t / 256.0), 256.0), mod(t, 256.0)) / 255.0;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    bool skin = c.r > 0.33 && c.r > c.g * 1.08 && c.g > c.b && (c.r - c.b) > 0.1 && l > 0.26;
    if (!skin && l > 0.045) diffuseColor.rgb = tc * clamp(l * 2.4, 0.25, 1.15);
  }`);
  };
  mat.customProgramCacheKey = () => "peasant-" + rig.gender + key + (bones4 ? 4 : 2);
  return mat;
}

export async function loadPeasants({ scene = null, base = "static/models/peasant/", max = 512, shadows = true } = {}) {
  if (CROWD) { if (scene && !CROWD.group.parent) scene.add(CROWD.group); return CROWD; }
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const rigs = {};
  for (const g of GENDERS) rigs[g] = await loadRig(g, base, ld, tl);
  CROWD = makeCrowd(rigs, { scene, max, shadows, name: "peasant-crowd" });
  return CROWD;
}

// ĐÁM ĐÔNG từ các bộ xương đã nướng (loadRig): mỗi (bộ xương × mức chi tiết × bộ áo) 1 InstancedMesh - dùng cho nông dân, lính cung thủ (archer_crowd.js)
//   crowd.add({ gender: <khoá bộ xương>, kit: "kingdom" | "ai", root }) -> h (h.play, h.tool, h.carry) · crowd.update(dt, camera) · crowd.force = 0|1|2 (ép mức)
export function makeCrowd(rigs, { scene = null, max = 512, shadows = true, name = "crowd", lodNear = LOD_NEAR, lodFar = LOD_FAR } = {}) {
  const KEYS = Object.keys(rigs);
  const group = new THREE.Group(); group.name = name;
  const batches = [];
  const self = {};
  for (const g of KEYS) {
    const R = rigs[g], depthMat = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), R, "depth", false);
    for (let l = 0; l < 3; l++) for (const kit of KITS) {
      const L = R.LODS[l], geo = L.geo.clone();
      const a1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), a2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), a3 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      [a1, a2, a3].forEach((a) => a.setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute("aAnim", a1); geo.setAttribute("aAnim2", a2); geo.setAttribute("aShow", a3);
      const mat = L.mat.clone(); if (kit === "ai") mat.map = R.aiMap;
      mat.metalness = 0; mat.roughness = Math.max(0.75, mat.roughness ?? 1);
      const mesh = new THREE.InstancedMesh(geo, patch(mat, R, kit, l === 0), max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = shadows && l === 0; mesh.receiveShadow = true;
      mesh.customDepthMaterial = depthMat;
      group.add(mesh);
      batches.push({ g, l, kit, mesh, a1, a2, a3, tris: L.tris, n: 0 });
    }
  }
  const batchOf = (g, l, kit) => batches[(KEYS.indexOf(g) * 3 + l) * 2 + (kit === "ai" ? 1 : 0)];
  if (scene) scene.add(group);

  const ALL = new Set();
  const rowOf = (Cc, t) => {
    let f = t * FPS;
    if (Cc.loop) f = ((f % (Cc.n - 1)) + (Cc.n - 1)) % (Cc.n - 1); else f = Math.min(f, Cc.n - 1.001);
    const i = Math.floor(f);
    return [Cc.start + i, Cc.start + Math.min(i + 1, Cc.n - 1), f - i];
  };
  function add({ gender = "m", kit = "kingdom", root = new THREE.Group(), clip = "Idle", phase = Math.random() * 5, tint = null } = {}) {   // tint: màu áo 0xRRGGBB (thương nhân)
    if (!rigs[gender]) gender = KEYS[0];
    const clips = rigs[gender].clips;
    const h = {
      root, gender, kit, tint: tint == null ? 0 : tint + 1, tool: 0, carry: 0, hat: 0, orphan: 0, cur: { C: clips[clip] ?? clips.Idle, t: phase, speed: 1 }, prev: null, fadeT: 0, fade: 0, vis: false, dist: 0,
      play(name, { fade = 0.22, speed = 1, restart = false } = {}) {
        const Cc = clips[name]; if (!Cc) return h;
        if (Cc === h.cur.C && !restart) { h.cur.speed = speed; return h; }
        h.prev = h.cur; h.fade = h.fadeT = fade; h.cur = { C: Cc, t: 0, speed };
        return h;
      },
      get clip() { return h.cur.C.name; },
      get done() { return !h.cur.C.loop && h.cur.t >= h.cur.C.dur; },
      clips,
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
      h.cur.t += dt * h.cur.speed;
      if (h.prev) { h.prev.t += dt * h.prev.speed; if ((h.fadeT -= dt) <= 0) h.prev = null; }
      if (!shown(h.root)) { h.vis = false; if (!h.root.parent && ++h.orphan > 600) ALL.delete(h); continue; }
      h.orphan = 0;
      h.root.updateWorldMatrix(true, false);
      sp.center.set(0, 1, 0).applyMatrix4(h.root.matrixWorld); sp.radius = 1.6;
      if (!(h.vis = fr.intersectsSphere(sp))) continue;
      const d = (h.dist = sp.center.distanceTo(camP)), l = self.force ?? (d > lodFar ? 2 : d > lodNear ? 1 : 0);
      const b = batchOf(h.gender, l, h.kit); if (b.n >= max) continue;
      const i = b.n++;
      b.mesh.setMatrixAt(i, faceM.multiplyMatrices(h.root.matrixWorld, FACE_X));
      const [ra, rb, k] = rowOf(h.cur.C, h.cur.t);
      b.a1.setXYZW(i, ra, rb, k, 0);
      b.a3.setXYZW(i, h.tool, h.carry, h.tint, h.hat);
      if (h.prev) { const [pa, pb, pk] = rowOf(h.prev.C, h.prev.t); b.a2.setXYZW(i, pa, pb, pk, Math.max(0, h.fadeT / h.fade)); }
      else b.a2.setXYZW(i, 0, 0, 0, 0);
      stats.drawn++; stats.lod[l]++;
    }
    stats.calls = stats.tris = 0;
    for (const b of batches) {
      b.mesh.count = b.n; b.mesh.visible = b.n > 0;
      if (!b.n) continue;
      b.mesh.instanceMatrix.needsUpdate = true; b.a1.needsUpdate = true; b.a2.needsUpdate = true; b.a3.needsUpdate = true;
      stats.calls++; stats.tris += b.tris * b.n;
    }
    stats.total = ALL.size;
  }
  return Object.assign(self, { group, rigs, add, remove, update, stats, batches });
}

// ---------- Nông dân thay người cũ (characters.js) cho units.js / combat.js / gather.js / build.js ----------
export function makePeasant({ gender = "m", kit = "kingdom", tint = null } = {}) {
  if (!CROWD) throw new Error("makePeasant: gọi await loadPeasants() trước");
  const root = new THREE.Group(); root.name = "peasant";
  const h = CROWD.add({ gender, kit, root, tint });
  const V = STEP[gender] ?? STEP.m;
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let first = true, lock = 0, dead = false, v = 0, workT = 0, workKind = null, aim = false, carry = 0, held = 0, waveT = 0;
  const ud = root.userData;
  const mesh = { visible: true };                             // gather.js / build.js cất "vũ khí" khi làm: ở đây chỉ là cờ
  Object.assign(ud, {
    peasant: h, kind: "peasant", gender, legLen: 0.95, poseName: "stand",
    setPose(p) { ud.poseName = p; },
    weapon: { kind: "bow", hand: 1, mesh, ready(on) { aim = on; } },
    arms: null,
    work(kind) { workKind = kind; workT = 0.3; },
    setCarry(res) { carry = res ? CARRY[res] ?? CARRY.food : 0; },
    hold(tool) { held = TOOL[tool] ?? 0; },                     // cầm sẵn trong tay lúc rảnh (thương nhân: lọ thuốc, búa, quạt)
    setHat(k) { h.hat = HAT[k] ?? 0; },
    wave(sec = 2) { if (h.clips.Wave) waveT = sec; },            // vẫy tay chào (thương nhân) - cất đồ ôm trong lúc vẫy
    onHit() { if (dead || lock > 0) return; h.play("Hit", { fade: 0.08, restart: true }); lock = h.clips.Hit.dur * 0.6; },
    onDie() { dead = true; h.tool = 0; h.carry = 0; h.play("Death", { fade: 0.15, restart: true }); },
    update(dt) {
      root.getWorldPosition(now);
      if (first) { last.copy(now); first = false; }
      const d = Math.hypot(now.x - last.x, now.z - last.z); last.copy(now);
      v += ((dt > 0 ? d / dt : 0) - v) * Math.min(1, dt * 8);
      if (dead) return;
      workT -= dt;
      const working = workT > 0 && v < 0.4 && workKind;
      if ((waveT -= dt) > 0 && !working && v < 0.3 && lock <= 0) { h.tool = 0; h.carry = 0; h.play("Wave", { fade: 0.25 }); return; }
      const W = working ? WORK[workKind] ?? WORK.tree : null;
      h.tool = W ? W[1] : aim && ud.poseName === "aim" ? TOOL.bow : carry ? 0 : held;
      h.carry = working ? 0 : carry;
      if ((lock -= dt) > 0) return;
      const p = ud.poseName;
      if (W) h.play(W[0], { speed: W[2] });
      else if (p === "walk" || p === "run" || v > 0.3) {
        if (carry) h.play("CarryWalk", { speed: Math.max(0.5, Math.min(2, v / V.walkV)) });
        else if (v > 3.3 || p === "run") h.play("Run", { speed: Math.max(0.6, v / V.runV) });
        else h.play("Walk", { speed: Math.max(0.5, Math.min(2.1, v / V.walkV)) });
      } else h.play(carry ? "Carry" : "Idle");
    },
  });
  return root;
}
export const disposePeasant = (root) => { const h = root.userData.peasant; if (h && CROWD) CROWD.remove(h); };
