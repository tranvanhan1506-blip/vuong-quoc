// LÁI TAY THÚ BAY (dùng chung: phượng hoàng cưỡi - phoenix_mount.js; thú bay khác sau này). Vật hướng đầu +Z (rotation.y = a -> hướng (sin a, cos a)).
//   const F = createFlyControl({ obj, groundAt, bounds, speed: 11, minH: 3, maxH: 60, sky });   sky: skyground.js (không bay xuyên núi)
//   mỗi khung: F.update(dt, { fwd: -1..1, turn: -1..1 (+ = rẽ phải), up: -1..1, fast })   -> dời obj, đặt độ cao = đất + F.alt
//   F.alt / F.altTo: độ cao đang bay / độ cao muốn (so với đất) · F.v: tốc độ · F.bank: nghiêng khi rẽ (+ = nghiêng phải) · F.climb: m/s lên (+) xuống (-)
//   F.edge: đang ở mép map (tự quay vào) · F.heading: hướng (= quy ước cam.yaw của rpg_camera.js)
//   Giữ phím lên / xuống: độ cao muốn đi trước độ cao hiện tại một chút; thả phím: giữ đúng độ cao đang bay.
import { THREE } from "../../lib3d/core.js";

export function createFlyControl({ obj, groundAt = () => 0, bounds = null, speed = 11, minH = 3, maxH = 60, turnRate = 1.25, climbRate = 7, sky = null }) {
  const api = { alt: minH, altTo: minH + 6, v: 0, bank: 0, edge: false, climb: 0, speed };
  let turnV = 0, upWas = 0;
  const F = sky?.floor();                                             // sky (skyground.js): sàn tính cả núi / vách
  api.update = (dt, I = {}) => {
    const p = obj.position;
    let turn = I.turn ?? 0;
    if (bounds) {                                                       // gần mép map: tự quay vào giữa
      const [x0, x1, z0, z1] = bounds, m = 40;
      api.edge = p.x < x0 + m || p.x > x1 - m || p.z < z0 + m || p.z > z1 - m;
      if (api.edge) {
        const want = Math.atan2((x0 + x1) / 2 - p.x, (z0 + z1) / 2 - p.z);
        const d = Math.atan2(Math.sin(want - obj.rotation.y), Math.cos(want - obj.rotation.y));
        turn = THREE.MathUtils.clamp(-d * 2, -1, 1);
      }
      p.x = THREE.MathUtils.clamp(p.x, x0 + 5, x1 - 5); p.z = THREE.MathUtils.clamp(p.z, z0 + 5, z1 - 5);
    }
    turnV += (turn - turnV) * Math.min(1, dt * 3);
    obj.rotation.y -= turnV * turnRate * dt;                            // + turn = rẽ phải = yaw giảm (hướng +Z quay về -X)
    api.bank += (turnV * 0.5 - api.bank) * Math.min(1, dt * 3);
    const fwd = I.fwd ?? 0, vTo = api.speed * (fwd > 0 ? (I.fast ? 2.2 : 1.5) : fwd < 0 ? 0.45 : 1);
    api.v += (vTo - api.v) * Math.min(1, dt * 1.6);
    const up = I.up ?? 0;
    if (up) api.altTo = THREE.MathUtils.clamp(api.alt + up * 4, minH, maxH);
    else if (upWas) api.altTo = THREE.MathUtils.clamp(api.alt, minH, maxH);
    upWas = up;
    const a0 = api.alt, dA = THREE.MathUtils.clamp((api.altTo - api.alt) * 1.6, -climbRate, climbRate);
    api.alt += dA * dt;
    api.climb = (api.alt - a0) / Math.max(dt, 1e-4);
    const a = obj.rotation.y;
    p.x += Math.sin(a) * api.v * dt; p.z += Math.cos(a) * api.v * dt;
    p.y = (F ? F.step(dt, p.x, p.z, Math.sin(a), Math.cos(a)) : groundAt(p.x, p.z)) + api.alt;
  };
  Object.defineProperty(api, "heading", { get: () => obj.rotation.y });
  return api;
}
