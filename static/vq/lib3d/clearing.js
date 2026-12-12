// Dọn cây cỏ vẽ hàng loạt (InstancedMesh: bụi, dương xỉ, cỏ cao, hoa...) trong 1 ô chữ nhật: bụi nằm trong ô bị thu về 0 (không vẽ nữa).
// Dùng khi đặt nhà / ruộng lên đồng cỏ.
//   import { clearInstances } from "./lib3d/clearing.js";
//   clearInstances([greens.group, steppeGrass.group], x, z, w, d, rotY, pad)   -> số bụi đã dọn
// rotY: xoay như rotation.y của nhà (w theo trục x của nhà, d theo trục z) · pad: nới rộng thêm mỗi bên (m)
import { THREE } from "../../lib3d/core.js";

const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), sph = new THREE.Sphere();

export function clearInstances(roots, x, z, w, d, rot = 0, pad = 1) {
  const c = Math.cos(rot), s = Math.sin(rot), hw = w / 2 + pad, hd = d / 2 + pad, reach = Math.hypot(hw, hd);
  let n = 0;
  for (const root of roots) root?.traverse((im) => {
    if (!im.isInstancedMesh) return;
    im.updateMatrixWorld(true);
    if (!im.boundingSphere) im.computeBoundingSphere();
    sph.copy(im.boundingSphere).applyMatrix4(im.matrixWorld);
    if (Math.hypot(sph.center.x - x, sph.center.z - z) > sph.radius + reach) return;   // khối xa: bỏ qua cả khối
    let hit = false;
    for (let i = 0; i < im.instanceMatrix.count; i++) {
      im.getMatrixAt(i, m4);
      p.setFromMatrixPosition(m4).applyMatrix4(im.matrixWorld);
      const dx = p.x - x, dz = p.z - z, lx = dx * c - dz * s, lz = dx * s + dz * c;   // về toạ độ của nhà
      if (Math.abs(lx) > hw || Math.abs(lz) > hd) continue;
      im.setMatrixAt(i, ZERO); hit = true; n++;
    }
    if (hit) im.instanceMatrix.needsUpdate = true;
  });
  return n;
}
