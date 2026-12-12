// LÍNH CUNG THỦ = Erika Archer (Mixamo, tools/erika_crowd_glb.py) vẽ hàng loạt - dùng chung bộ đám đông của nông dân (peasant_crowd.js makeCrowd)
//   3 mức: gần ~5k / xa ~1,5k / rất xa ~500 tam giác, 1 ảnh tổng · áo "kingdom" (gốc) / "ai" (tím - phe máy)
//   động tác: Idle, Run (đi = chạy chậm lại), Shoot (bắn cung, khớp lúc buông dây), Hit, Death
// Dùng: await loadArchers({ scene }) · mỗi khung archers().update(dt, camera) · makeArcher({ kit }) -> Group có userData giống người
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadRig, makeCrowd } from "./peasant_crowd.js";
import { SHOOT_RELEASE } from "./hero_erika.js";

const RUN_V = 3.63;                                           // m/s bước gốc của động tác chạy
let CROWD = null;
export const archers = () => CROWD;

export async function loadArchers({ scene = null, base = "static/models/archer/", max = 256, shadows = true } = {}) {
  if (CROWD) { if (scene && !CROWD.group.parent) scene.add(CROWD.group); return CROWD; }
  const rig = await loadRig("a", base, new GLTFLoader(), new THREE.TextureLoader(), { file: "archer", props: false });
  CROWD = makeCrowd({ a: rig }, { scene, max, shadows, name: "archer-crowd" });
  return CROWD;
}

export function makeArcher({ kit = "kingdom" } = {}) {
  if (!CROWD) throw new Error("makeArcher: gọi await loadArchers() trước");
  const root = new THREE.Group(); root.name = "archer";
  const h = CROWD.add({ gender: "a", kit, root });
  const last = new THREE.Vector3(), now = new THREE.Vector3();
  let first = true, lock = 0, dead = false, v = 0;
  const ud = root.userData;
  Object.assign(ud, {
    archer: h, kind: "archer", legLen: 0.95, poseName: "stand", arms: null,
    setPose(p) { ud.poseName = p; },
    weapon: { kind: "bow", hand: 1, mesh: { visible: true }, ready() {} },
    onShoot() { if (dead) return; h.play("Shoot", { fade: 0.08, speed: 1.6, restart: true }); h.cur.t = Math.max(0, SHOOT_RELEASE - 0.1 * 1.6); lock = 0.7; },
    onHit() { if (dead || lock > 0) return; h.play("Hit", { fade: 0.06, restart: true }); lock = 0.45; },
    onDie() { dead = true; h.play("Death", { fade: 0.15, restart: true }); },
    update(dt) {
      root.getWorldPosition(now);
      if (first) { last.copy(now); first = false; }
      const d = Math.hypot(now.x - last.x, now.z - last.z); last.copy(now);
      v += ((dt > 0 ? d / dt : 0) - v) * Math.min(1, dt * 8);
      if (dead || (lock -= dt) > 0) return;
      const p = ud.poseName;
      if (p === "walk" || p === "run" || v > 0.3) h.play("Run", { speed: Math.max(0.45, Math.min(1.6, v / RUN_V)) });
      else h.play("Idle");
    },
  });
  return root;
}
