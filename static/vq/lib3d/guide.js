// DẪN ĐƯỜNG tới nhiệm vụ / chỗ cần tìm (12/12 người dùng: "khi làm nhiệm vụ rất khó để tìm tới chỗ nhiệm vụ hay tìm thuốc, khi click nên hiện mũi tên nhỏ để người chơi chạy theo")
//   import { createGuide } from "./guide.js";
//   const G = createGuide({ stage, nav, heightAt, hero: () => party.cur, notify });
//   G.set({ x, z, name, icon }) -> bật dẫn đường · G.set(null) tắt · G.target · G.update(dt) mỗi khung (tự gắn stage.onFrame)
//   - MŨI TÊN vàng nhỏ dưới chân tướng (cách 1,7 m) quay theo ĐƯỜNG ĐI ĐƯỢC (nav.findPath: vòng qua nhà, tường, chỉ qua cổng)
//   - VỆT CHẤM sáng chạy trên mặt đất dọc đường ~36 m phía trước
//   - CỘT SÁNG ở đích khi còn < 220 m · tới nơi (< 7 m) tự tắt + báo
//   - G.screen(camera, w, h) -> { x, y, off, ang, d } vị trí đích trên màn hình (touch.js vẽ dấu chỉ hướng ở mép màn hình)
import { THREE } from "../../lib3d/core.js";

const DOTS = 18, GAP = 2;                                              // 18 chấm cách 2 m = 36 m

export function createGuide({ stage, nav = null, heightAt = () => 0, hero = () => null, notify = () => {} } = {}) {
  const group = new THREE.Group(); group.name = "guide"; group.visible = false;
  stage.scene.add(group);
  // mũi tên: tam giác dẹt + viền, vẽ đè lên mọi thứ (không bị cỏ che)
  const sh = new THREE.Shape(); sh.moveTo(0, 0.75); sh.lineTo(0.55, -0.2); sh.lineTo(0.18, -0.08); sh.lineTo(0.18, -0.55); sh.lineTo(-0.18, -0.55); sh.lineTo(-0.18, -0.08); sh.lineTo(-0.55, -0.2); sh.closePath();
  const ag = new THREE.ShapeGeometry(sh); ag.rotateX(-Math.PI / 2); ag.rotateY(Math.PI);   // mũi chỉ về +z cục bộ
  const top = { depthTest: false, depthWrite: false, transparent: true, fog: false };
  const arrow = new THREE.Group();
  const glow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0x3a2200, opacity: 0.55, ...top })); glow.scale.setScalar(1.25); glow.position.y = -0.01;
  const body = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffd25a, opacity: 0.95, ...top }));
  arrow.add(glow, body); arrow.renderOrder = 999; glow.renderOrder = 998; body.renderOrder = 999;
  group.add(arrow);
  // vệt chấm
  const dotGeo = new THREE.CircleGeometry(0.22, 12); dotGeo.rotateX(-Math.PI / 2);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, opacity: 0.85, ...top });
  const dots = new THREE.InstancedMesh(dotGeo, dotMat, DOTS); dots.renderOrder = 997; dots.frustumCulled = false;
  group.add(dots);
  // cột sáng ở đích
  const beamGeo = new THREE.CylinderGeometry(1.1, 1.6, 60, 20, 1, true); beamGeo.translate(0, 30, 0);
  const bc = document.createElement("canvas"); bc.width = 4; bc.height = 64;
  { const g = bc.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,220,120,0)"); gr.addColorStop(0.7, "rgba(255,210,100,.35)"); gr.addColorStop(1, "rgba(255,240,170,.8)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); }
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  const ringGeo = new THREE.RingGeometry(2.2, 2.7, 36); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd25a, opacity: 0.8, ...top })); ring.renderOrder = 996;
  const goal = new THREE.Group(); goal.add(beam, ring); goal.visible = false; stage.scene.add(goal);

  let target = null, path = [], pathT = 0, flow = 0, lastFrom = null;
  const M = new THREE.Matrix4(), V = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);

  function set(t) {
    target = t && Number.isFinite(t.x) && Number.isFinite(t.z) ? { ...t } : null;
    path = []; pathT = 0; lastFrom = null;
    group.visible = goal.visible = false;
    if (target) goal.position.set(target.x, heightAt(target.x, target.z), target.z);
  }
  function replan(p) {
    path = null;
    if (nav) { try { const r = nav.findPath(new THREE.Vector3(p.x, 0, p.z), new THREE.Vector3(target.x, 0, target.z), 1); if (r?.length) path = r.map((v) => [v.x, v.z]); } catch { path = null; } }
    if (!path) path = [[target.x, target.z]];                         // không tìm được: chỉ thẳng
    lastFrom = [p.x, p.z]; pathT = 1.5;
  }
  // điểm trên đường cách tướng s mét (đi dọc các đoạn)
  function along(p, s) {
    let ax = p.x, az = p.z;
    for (const [bx, bz] of path) {
      const L = Math.hypot(bx - ax, bz - az);
      if (s <= L && L > 0) return [ax + (bx - ax) * s / L, az + (bz - az) * s / L];
      s -= L; ax = bx; az = bz;
    }
    return null;
  }
  function update(dt) {
    const h = hero();
    if (!target || !h || h.dead) { group.visible = goal.visible = false; return; }
    const p = h.root.position, d = Math.hypot(target.x - p.x, target.z - p.z);
    if (d < 7) { const n = target.name; set(null); notify(`📍 Đã tới: ${n}`); return; }
    // đi lệch xa đường cũ / qua điểm ngoặt -> tìm lại
    if ((pathT -= dt) <= 0 || !lastFrom || Math.hypot(p.x - lastFrom[0], p.z - lastFrom[1]) > 14) replan(p);
    while (path.length > 1 && Math.hypot(path[0][0] - p.x, path[0][1] - p.z) < 3) path.shift();
    group.visible = true;
    const a = along(p, 2.5) ?? path[0], yaw = Math.atan2(a[0] - p.x, a[1] - p.z);
    const ay = heightAt(p.x, p.z) + 0.25, k = 1 + Math.sin(performance.now() / 180) * 0.08;
    arrow.position.set(p.x + Math.sin(yaw) * 1.4, ay, p.z + Math.cos(yaw) * 1.4); arrow.rotation.y = yaw; arrow.scale.setScalar(k * 0.45);
    flow = (flow + dt * 5) % GAP;                                       // chấm chạy về phía đích
    for (let i = 0; i < DOTS; i++) {
      const s = 3.5 + i * GAP + flow, q = along(p, s);
      if (!q || s > d) { M.makeScale(0, 0, 0); dots.setMatrixAt(i, M); continue; }
      const fade = 1 - i / DOTS;
      P.set(q[0], heightAt(q[0], q[1]) + 0.12, q[1]); V.copy(S1).multiplyScalar(0.55 + fade * 0.6);
      M.compose(P, Q, V); dots.setMatrixAt(i, M);
    }
    dots.instanceMatrix.needsUpdate = true;
    goal.visible = d < 220;
    if (goal.visible) { const t = performance.now() / 1000; ring.scale.setScalar(1 + (t % 1.2) * 0.5); ring.material.opacity = 0.85 - (t % 1.2) * 0.6; }
  }
  stage.onFrame(update);
  // đích trên màn hình: off = nằm ngoài khung nhìn / sau lưng · ang = góc từ tâm màn hình (cho dấu ở mép)
  const W = new THREE.Vector3();
  function screen(camera, w, h) {
    if (!target) return null;
    const hh = hero(), p = hh?.root.position;
    W.set(target.x, heightAt(target.x, target.z) + 3, target.z).project(camera);
    const behind = W.z > 1, x = (W.x * 0.5 + 0.5) * w, y = (-W.y * 0.5 + 0.5) * h;
    const off = behind || x < 30 || x > w - 30 || y < 30 || y > h - 30;
    let ang = Math.atan2(y - h / 2, x - w / 2); if (behind) ang += Math.PI;
    return { x, y, off, ang, d: p ? Math.hypot(target.x - p.x, target.z - p.z) : 0 };
  }
  return { set, update, screen, get target() { return target; }, group };
}
