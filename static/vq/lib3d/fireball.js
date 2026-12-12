// CẦU LỬA bay theo đường cong rồi nổ (phượng hoàng phun - phoenix_hunt.js / phoenix_mount.js; dùng được cho pháp sư, tháp lửa...)
//   const FB = createFireballs({ scene, groundAt });  mỗi khung FB.update(dt)
//   FB.shoot(from, to, { speed: 26, size: 0.6, radius: 3, arc: 2, onBoom(point, radius) {} })   -> bay từ from tới to (Vector3), chạm thì nổ
//   FB.boom(point, radius)   -> chỉ nổ (vòng lửa loang + chớp sáng) · FB.count: số cầu đang bay
// Vẽ: lõi vàng + quầng cam cộng sáng, vệt đuôi = các đốm nhỏ tắt dần (dùng lại 1 hình cầu, không đèn -> nhẹ).
import { THREE } from "../../lib3d/core.js";

export function createFireballs({ scene, groundAt = () => 0, maxPuffs = 160 }) {
  const ball = new THREE.SphereGeometry(1, 14, 10), ringG = new THREE.RingGeometry(0.55, 1, 40).rotateX(-Math.PI / 2);
  const mat = (hex, o) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const list = [], puffs = [], booms = [];
  const tmp = new THREE.Vector3();
  function shoot(from, to, { speed = 26, size = 0.6, radius = 3, arc = 2, onBoom = null } = {}) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(ball, mat(0xffe08a, 1)), halo = new THREE.Mesh(ball, mat(0xff5a14, 0.55));
    core.scale.setScalar(size * 0.55); halo.scale.setScalar(size);
    g.add(core, halo); g.position.copy(from); scene.add(g);
    const dur = Math.max(0.25, from.distanceTo(to) / speed);
    list.push({ g, halo, p0: from.clone(), p1: to.clone(), dur, t: 0, size, radius, arc, onBoom, puffT: 0 });
  }
  function boom(p, radius = 3) {
    const ring = new THREE.Mesh(ringG, mat(0xff7a1a, 0.9)), flash = new THREE.Mesh(ball, mat(0xffc040, 0.8));
    ring.position.set(p.x, groundAt(p.x, p.z) + 0.15, p.z); flash.position.copy(p);
    scene.add(ring, flash);
    booms.push({ ring, flash, t: 0, radius });
  }
  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i]; f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.g.position.lerpVectors(f.p0, f.p1, k); f.g.position.y += Math.sin(k * Math.PI) * f.arc;
      f.halo.scale.setScalar(f.size * (1 + Math.sin(f.t * 30) * 0.12));
      if ((f.puffT -= dt) < 0 && puffs.length < maxPuffs) {             // vệt đuôi
        f.puffT = 0.025;
        const m = new THREE.Mesh(ball, mat(0xff7020, 0.6)); m.position.copy(f.g.position); m.scale.setScalar(f.size * 0.7); scene.add(m);
        puffs.push({ m, t: 0, life: 0.45 });
      }
      if (k >= 1) {
        tmp.copy(f.p1); boom(tmp, f.radius); f.onBoom?.(tmp.clone(), f.radius);
        f.g.removeFromParent(); f.g.children.forEach((c) => c.material.dispose()); list.splice(i, 1);
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i]; q.t += dt; const k = q.t / q.life;
      q.m.material.opacity = 0.6 * (1 - k); q.m.scale.multiplyScalar(1 - dt * 1.5); q.m.position.y += dt * 0.8;
      if (k >= 1) { q.m.removeFromParent(); q.m.material.dispose(); puffs.splice(i, 1); }
    }
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i]; b.t += dt; const k = b.t / 0.6;
      b.ring.scale.setScalar(0.3 + b.radius * Math.min(1, k * 1.4)); b.ring.material.opacity = 0.9 * (1 - k);
      b.flash.scale.setScalar(b.radius * 0.5 * (0.6 + k)); b.flash.material.opacity = 0.8 * (1 - k) ** 2;
      if (k >= 1) { b.ring.removeFromParent(); b.flash.removeFromParent(); b.ring.material.dispose(); b.flash.material.dispose(); booms.splice(i, 1); }
    }
  }
  return { shoot, boom, update, get count() { return list.length; } };
}
