// BẢN GẦN / XA / RẤT XA cho nhân vật có xương (Arissa, Jenifer... - file bản xa do tools/skin_lod.py làm).
// Lưới bản xa gắn vào CÙNG BỘ XƯƠNG của bản gần (theo tên xương) + mượn vật liệu bản gần (theo tên lưới) -> 1 bộ động tác cho cả 3 bản.
//   const L = await addSkinLods(model, ["static/models/arissa_thu/arissa_lod1.glb", ".../arissa_lod2.glb"]);
//   mỗi khung (hoặc thưa hơn): L.update(camera.position, worldPos, [near, far])   -> 0 gần (< near) · 1 xa (< far) · 2 rất xa
//   L.level · L.set(k) · L.tris -> số tam giác từng bản. Lưới không gắn xương (kiếm...) giữ nguyên ở mọi bản.
import { THREE } from "../../lib3d/core.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const base = (n) => n.replace(/[_.]\d+$/, "").replace(/\s/g, "_");

export async function addSkinLods(model, urls, { onLoad = null } = {}) {
  const bones = new Map(); model.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  const near = []; model.traverse((o) => { if (o.isSkinnedMesh) near.push(o); });
  const byName = new Map(near.map((m) => [base(m.name), m]));
  const ld = new GLTFLoader();
  const levels = [near];
  for (const url of urls) {
    const g = await ld.loadAsync(url), list = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const ref = byName.get(base(o.name)) ?? near[0];
      const sk = o.skeleton, bs = sk.bones.map((b) => bones.get(b.name));
      if (bs.some((b) => !b)) { console.warn("skinlod: thiếu xương", url, o.name); return; }
      const m = new THREE.SkinnedMesh(o.geometry, Array.isArray(ref.material) ? ref.material[0] : ref.material);
      m.name = o.name + "_far"; m.castShadow = ref.castShadow; m.receiveShadow = ref.receiveShadow; m.frustumCulled = false;
      ref.parent.add(m);                                     // cùng chỗ với lưới bản gần (dưới nút bộ xương)
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      m.bind(new THREE.Skeleton(bs, sk.boneInverses.map((x) => x.clone())), o.bindMatrix.clone());
      m.visible = false; list.push(m);
    });
    levels.push(list);
  }
  let level = 0;
  const api = {
    levels, get level() { return level; },
    tris: levels.map((L) => L.reduce((s, m) => s + tris(m.geometry), 0)),
    set(k) { k = Math.min(k, levels.length - 1); if (k === level) return; levels.forEach((L, i) => L.forEach((m) => (m.visible = i === k))); level = k; },
    update(camPos, pos, [n = 25, f = 70] = []) { const d = camPos.distanceTo(pos); api.set(d < n ? 0 : d < f ? 1 : 2); },
  };
  onLoad?.(api);
  return api;
}
