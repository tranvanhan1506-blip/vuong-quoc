// TƯỚNG CUNG THỦ Erika Archer (Mixamo, tools/erika_glb.py) - thay hình người dựng code của Thần xạ (heroes.js "marksman")
//   3 mức chi tiết dùng chung 1 bộ xương: gần ~21k / xa ~3k / rất xa ~900 tam giác (đổi theo khoảng cách tới máy quay)
//   động tác: Idle, Run (đi chậm = Run chạy chậm lại), Shoot (bắn cung - cung + tên gắn sẵn vào tay), Hit, Death
// Dùng:
//   await loadErika({ camera })            // 1 lần ở trang game (tải 3 GLB)
//   const g = makeErika()                  // Group có userData giống người: setPose, update(dt), weapon, onShoot, onHit, onDie, legLen
//   erikaReady() -> đã tải chưa (heroes.js: chưa tải thì dùng người dựng code)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

const BASE = "static/models/erika/";
export const ERIKA_LOD = [16, 40];                            // m: xa hơn -> bản 3k, xa hơn nữa -> bản 900
const RUN_V = 3.63;                                           // m/s: hông trôi 3,15 m / 26 khung (động tác gốc)
const FACE_X = Math.PI / 2;                                   // mô hình nhìn +Z, quân (units.js) đi theo +X
// lúc buông dây trong động tác bắn (giây) - đo ở _erika.html (khoảng cách 2 bàn tay giảm vọt)
export let SHOOT_RELEASE = 1.17;                              // 2 tay xa nhất 1,13 s rồi chụm lại từ 1,2 s
let G = null, CAM = null;
export const erikaReady = () => !!G;
export const setErikaCamera = (c) => { CAM = c; };

export async function loadErika({ camera = null, base = BASE } = {}) {
  if (camera) CAM = camera;
  if (G) return G;
  const ld = new GLTFLoader();
  const [g0, g1, g2] = await Promise.all([0, 1, 2].map((i) => ld.loadAsync(base + `erika_lod${i}.glb`)));
  const skinsOf = (g) => { const a = []; g.scene.traverse((o) => { if (o.isSkinnedMesh) a.push(o); }); return a; };
  // bản xa: đổi chỉ số xương về thứ tự xương bản gốc, gắn vật liệu bản gốc (theo tên vật liệu)
  const S0 = skinsOf(g0), bones0 = S0[0].skeleton.bones.map((b) => b.name), mats = new Map();
  S0.forEach((s) => (Array.isArray(s.material) ? s.material : [s.material]).forEach((m) => mats.set(m.name, m)));
  for (const m of mats.values()) { m.metalness = 0; m.roughness = Math.max(0.6, m.roughness); }
  const lite = (g) => skinsOf(g).map((s) => {
    const geo = s.geometry.clone(), names = s.skeleton.bones.map((b) => b.name), si = geo.attributes.skinIndex;
    for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) si.setComponent(i, k, Math.max(0, bones0.indexOf(names[si.getComponent(i, k)])));
    const m = Array.isArray(s.material) ? s.material.map((x) => mats.get(x.name) ?? x) : mats.get(s.material.name) ?? s.material;
    s.updateWorldMatrix(true, false); S0[0].updateWorldMatrix(true, false);
    geo.applyMatrix4(S0[0].matrixWorld.clone().invert().multiply(s.matrixWorld));
    return { geo, mat: m };
  });
  G = { g0, lods: [null, lite(g1), lite(g2)], clips: Object.fromEntries(g0.animations.map((c) => [c.name, c])) };
  return G;
}

export function makeErika() {
  if (!G) throw new Error("makeErika: gọi await loadErika() trước");
  const root = new THREE.Group(); root.name = "erika";
  const body = SkeletonUtils.clone(G.g0.scene); body.rotation.y = FACE_X; root.add(body);
  const near = [];
  body.traverse((o) => { if (o.isSkinnedMesh) { near.push(o); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  const S = near[0], skel = S.skeleton;
  // bản xa / rất xa: lưới riêng gắn cùng bộ xương (cùng cha với lưới gốc)
  const lods = [near, ...[1, 2].map((l) => G.lods[l].map(({ geo, mat }) => {
    const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.visible = false;
    S.parent.add(m); m.bind(skel, S.bindMatrix); return m;
  }))];
  let lv = 0;
  const setLod = (l) => { if (l === lv) return; lods.forEach((L, i) => L.forEach((m) => { m.visible = i === l; })); lv = l; };

  const mixer = new THREE.AnimationMixer(body), A = {};
  for (const [k, c] of Object.entries(G.clips)) {
    A[k] = mixer.clipAction(c);
    if (k === "Death" || k === "Hit" || k === "Shoot") { A[k].setLoop(THREE.LoopOnce, 1); A[k].clampWhenFinished = true; }
  }
  let cur = null;
  const play = (k, { fade = 0.2, speed = 1, restart = false, at = 0 } = {}) => {
    const a = A[k]; if (!a) return;
    a.timeScale = speed;
    if (a === cur && !restart) return;
    a.reset(); a.time = at; a.play();
    if (cur) cur.crossFadeTo(a, fade, false); else a.fadeIn(fade);
    cur = a;
  };
  play("Idle", { fade: 0 });

  const last = new THREE.Vector3(), now = new THREE.Vector3(), cp = new THREE.Vector3();
  let first = true, lock = 0, dead = false, v = 0;
  const ud = root.userData;
  Object.assign(ud, {
    erika: true, kind: "erika", legLen: 0.95, poseName: "stand", arms: null,
    setPose(p) { ud.poseName = p; },
    weapon: { kind: "bow", hand: 1, mesh: { visible: true }, ready() {} },
    // bắn: động tác bắn cung, bắt đầu sao cho lúc buông dây trùng lúc mũi tên bay ra
    onShoot() { if (dead) return; play("Shoot", { fade: 0.08, speed: 1.6, restart: true, at: Math.max(0, SHOOT_RELEASE - 0.1 * 1.6) }); lock = 0.7; },   // mũi tên bay ra ngay lúc bấm -> buông dây sau ~0,1 s
    onHit() { if (dead || lock > 0) return; play("Hit", { fade: 0.06, restart: true }); lock = 0.45; },
    onDie() { dead = true; play("Death", { fade: 0.15, restart: true }); },
    update(dt) {
      root.getWorldPosition(now);
      if (first) { last.copy(now); first = false; }
      const d = Math.hypot(now.x - last.x, now.z - last.z); last.copy(now);
      v += ((dt > 0 ? d / dt : 0) - v) * Math.min(1, dt * 8);
      if (CAM) { CAM.getWorldPosition(cp); const dc = cp.distanceTo(now); setLod(dc > ERIKA_LOD[1] ? 2 : dc > ERIKA_LOD[0] ? 1 : 0); }
      if (!dead && (lock -= dt) <= 0) {
        const p = ud.poseName;
        if (p === "walk" || p === "run" || v > 0.3) play("Run", { speed: Math.max(0.45, Math.min(1.6, v / RUN_V)) });
        else if (p === "aim") { if (cur !== A.Shoot) play("Idle"); }
        else play("Idle");
      }
      if (root.visible) mixer.update(dt);
    },
  });
  return root;
}
