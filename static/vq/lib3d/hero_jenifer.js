// TƯỚNG JENIFER (Mixamo Ch47 - static/models/jenifer/, tools/jenifer_glb.py).
// 2026-11-18: dùng ẢNH GỐC Mixamo (body_orig.jpg, đồ bó đỏ đen như lúc tải về), luôn cầm ĐAO PHA LÊ (crystal_sword.glb, CC-BY WizOfFab - CREDITS.md);
//   bỏ dáng quyến rũ + mắt đỏ phát sáng (form luôn = "battle", setForm còn để code cũ gọi không lỗi).
// File Jenifer chỉ có 1 động tác (CatwalkIdle) -> MƯỢN ĐỘNG TÁC KIẾM CỦA ARISSA (cùng bộ xương Mixamo): đổi tên xương, hông nhân theo tỉ lệ chiều cao;
// kiếm Arissa gắn vào xương tay phải Jenifer (đo chỗ cầm trên tay Arissa) -> dùng lại nguyên bộ máy hero_arissa.js (combo, đường kiếm trúng đòn, đòn tự di chuyển).
//   const J = await loadJenifer({ root, targets, onHit, mist });   J giống A của hero_arissa (setBase, attack, comboPress, update, speed, state...)
//   J.form luôn "battle" (giữ cho skills_jenifer.js) · J.sword: khung kiếm trên tay phải (đao pha lê bên trong)
//   J.lods: bản xa / rất xa (jenifer_lod1/2.glb - tools/skin_lod.py) · J.updateLod(camPos)
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createArissa, ARISSA_URL, ARISSA_EXTRA, extraClips } from "./hero_arissa.js";
import { addSkinLods } from "./skinlod.js";

const D = "static/models/jenifer/";
export const JENIFER_COMBO = ["Chem2", "ChemNgang", "LaoChem"];
const key = (n) => n.replace(/^mixamorig\d*/, "");

export async function loadJenifer({ root = new THREE.Group(), targets = [], onHit = null, mist = null, lods = true } = {}) {
  const ld = new GLTFLoader(), tl = new THREE.TextureLoader();
  const tex = (f) => tl.loadAsync(D + f).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t; });
  const [gj, ga, origMap, gs, more] = await Promise.all([ld.loadAsync(D + "jenifer_lod0.glb"), ld.loadAsync(ARISSA_URL), tex("body_orig.jpg"), ld.loadAsync(D + "crystal_sword.glb"), extraClips(ARISSA_EXTRA)]);
  ga.animations.push(...more);                                          // né / nhảy / lộn nhào của Arissa -> đổi tên xương sang Jenifer như các clip khác
  const J = gj.scene, A0 = ga.scene;
  const jb = new Map(), ab = new Map();
  J.traverse((o) => { if (o.isBone) jb.set(key(o.name), o); });
  A0.traverse((o) => { if (o.isBone) ab.set(key(o.name), o); });
  // ---- động tác: đổi tên xương Arissa -> Jenifer, hông nhân tỉ lệ chiều cao (đo ở tư thế gốc), bỏ kênh của kiếm / xương không có ----
  const k = jb.get("Hips").position.length() / Math.max(1e-6, ab.get("Hips").position.length());
  const clips = ga.animations.map((c) => {
    const tr = [];
    for (const t of c.tracks) {
      const i = t.name.lastIndexOf("."), node = t.name.slice(0, i), prop = t.name.slice(i + 1), kk = key(node), b = jb.get(kk);
      if (!b || !ab.has(kk) || prop === "scale") continue;
      if (prop === "position" && kk !== "Hips") continue;                // giữ độ dài xương của Jenifer
      const n = t.clone(); n.name = b.name + "." + prop;
      if (prop === "position") for (let v = 0; v < n.values.length; v++) n.values[v] *= k;
      tr.push(n);
    }
    return new THREE.AnimationClip(c.name, c.duration, tr);
  });
  // ---- kiếm: đo chỗ cầm trên tay phải Arissa (giữa nhát chém Chem), gắn y như vậy vào tay phải Jenifer ----
  let blade = null; A0.traverse((o) => { if (!blade && /huyet_nguyet_kiem/i.test(o.name)) blade = o; });
  const mA = new THREE.AnimationMixer(A0), chem = ga.animations.find((c) => c.name === "Chem");
  mA.clipAction(chem).play(); mA.setTime(chem.duration * 0.35); A0.updateMatrixWorld(true);
  const handA = ab.get("RightHand"), handJ = jb.get("RightHand");
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  handA.matrixWorld.decompose(p, q, s);
  const rel = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)).invert().multiply(blade.matrixWorld);   // chỗ kiếm so với tay (đơn vị mét, không tỉ lệ)
  J.updateMatrixWorld(true); handJ.matrixWorld.decompose(p, q, s);
  const sword = blade.clone(true);
  new THREE.Matrix4().makeScale(1 / s.x, 1 / s.y, 1 / s.z).multiply(rel).decompose(sword.position, sword.quaternion, sword.scale);
  handJ.add(sword);
  // ---- đao pha lê thay lưỡi kiếm Arissa: trục dài -> +Y khung kiếm, chuôi ở gốc tay, mũi ~1,05 m ----
  sword.traverse((o) => { if (o.isMesh) o.visible = false; });
  const crys = gs.scene; crys.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(crys), sz = bb.getSize(new THREE.Vector3());
  const ax = sz.x >= sz.y && sz.x >= sz.z ? "x" : sz.y >= sz.z ? "y" : "z";
  const holder = new THREE.Group(), inner = new THREE.Group(); holder.add(inner); inner.add(crys);
  if (ax === "x") inner.rotation.z = Math.PI / 2; else if (ax === "z") inner.rotation.x = -Math.PI / 2;
  holder.updateMatrixWorld(true); let b2 = new THREE.Box3().setFromObject(holder);
  const c2 = b2.getCenter(new THREE.Vector3());                          // đầu nào là chuôi: đầu gần tâm khối (lưỡi dài hơn chuôi)
  let mass = 0, mY = 0;
  crys.traverse((o) => { if (o.isMesh) { const bx = new THREE.Box3().setFromObject(o), v = bx.getSize(new THREE.Vector3()), w = v.x * v.y * v.z + 1e-9; mY += bx.getCenter(new THREE.Vector3()).y * w; mass += w; } });
  if (mY / mass < c2.y) inner.rotation.z += Math.PI;                    // mảnh vỡ dồn về phía mũi -> chuôi (ít mảnh) ở gốc tay, mũi về +Y (đã xem ảnh)
  holder.updateMatrixWorld(true); b2 = new THREE.Box3().setFromObject(holder);
  const L = b2.max.y - b2.min.y, LEN = 1.15, k2 = LEN / L;
  holder.scale.setScalar(k2); holder.position.set(-(b2.min.x + b2.max.x) / 2 * k2, -b2.min.y * k2 - 0.18, -(b2.min.z + b2.max.z) / 2 * k2);   // tay nắm cách đầu chuôi 18 cm
  crys.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material?.transparent) { o.material.depthWrite = false; o.renderOrder = 3; } } });
  sword.add(holder);
  // đòn tự di chuyển (root motion) đo trên Arissa: dùng chung
  let rm = null; A0.traverse((o) => { if (!rm && o.userData?.root_motion) rm = o.userData.root_motion; });
  if (rm) J.userData.root_motion = rm;
  const H = createArissa({ scene: J, animations: clips }, { root, targets, onHit, mist, combo: JENIFER_COMBO });
  H.autoSheath = false;

  // ---- ảnh gốc Mixamo, không phát sáng; luôn cầm đao ----
  J.traverse((o) => { if (o.isMesh && o.material?.name === "Ch47_Body") { const m = o.material; m.map = origMap; m.emissiveMap = null; m.emissive.set(0); m.emissiveIntensity = 0; m.needsUpdate = true; } });
  sword.visible = true; H.setArmed(true);
  const form0 = "battle", setForm = () => {};
  const J2 = Object.assign(H, {
    sword, setForm,
    lods: null, updateLod(camPos, near = 25, far = 70) { J2.lods?.update(camPos, root.getWorldPosition(p), [near, far]); },
  });
  Object.defineProperty(J2, "form", { get: () => form0 });              // getter thật (Object.assign chỉ chép giá trị 1 lần)
  if (lods) addSkinLods(J, [D + "jenifer_lod1.glb", D + "jenifer_lod2.glb"]).then((L) => (J2.lods = L)).catch((e) => console.warn("Jenifer: không có bản xa", e));
  return J2;
}
