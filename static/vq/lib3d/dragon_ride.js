// Thư viện CƯỠI RỒNG: tướng (hero_arissa.js) lên / xuống rồng (monsters.js) TUỲ CHỌN, rồng là bạn đồng hành.
//   const nyx = makeNyx();  scene.add(nyx);                         rồng Nyx - Dạ Ảnh Long (đen ánh tím), bỏ gai lưng chỗ yên
//   const ride = createDragonRide({ dragon: nyx, hero: A, scene, mist });
//   ride.toggle()  -> đang tự do: gọi rồng đáp xuống, tướng chạy tới nhảy lên yên, rồng cất cánh
//                     đang cưỡi: rồng hạ cánh, tướng nhảy xuống đất
//   mỗi khung (SAU A.update): ride.update(dt)
//   ride.state: "free" (rồng bay vòng trên đầu) | "calling" | "approach" | "mounting" | "riding" | "landing" | "dismounting"
//   ride.controlsHero: true -> trang / game KHÔNG tự dời tướng (đang chạy tới rồng, đang trên lưng, đang nhảy)
//   ride.center: tâm vòng bay khi cưỡi (Vector3) · ride.groundAt(x, z): độ cao mặt đất (mặc định 0)
// LÁI TAY khi cưỡi (ride.manual = true mặc định): mỗi khung đặt ride.input = { fwd: -1..1, turn: -1..1 (+ = rẽ phải), up: -1..1, fast }
//   W tới nhanh / S chậm lại · A D rẽ (rồng nghiêng cánh) · lên / xuống đổi độ cao bay (so với đất, 3..60 m) · fast: tăng tốc
//   bounds: [x0, x1, z0, z1] -> chạm mép map thì rồng tự quay vào trong · ride.heading: hướng rồng theo quy ước máy quay (sin, cos)
//   ride.manual = false -> bay vòng quanh ride.center như cũ
// YỂM TRỢ / CHIÊU (skills_arissa.js gọi):
//   ride.breathAssist({ dur })  -> (rồng đang bay tự do) sà xuống lơ lửng SAU LƯNG tướng, chúc đầu phun lửa về trước mặt tướng rồi bay lên lại
//       trả về false nếu không được; ride.assist = { phase: "swoop" | "breath" | "leave", t } trong lúc làm
//   ride.breathRiding({ dur })  -> (đang cưỡi) sà thấp, chúc đầu phun dọc đường bay · ride.surge() -> (đang cưỡi) Thăng Long: vọt lên cao ~7 m rồi hạ dần
//   ride.mouthGround(out)       -> điểm mặt đất trước mõm rồng (chỗ lửa đổ xuống) - tính sát thương dải lửa
// Người ngồi: tư thế Cuoi (Mixamo Sitting) + chân tự ôm thân rồng (2 xương đùi / cẳng chân xoay về điểm gối / bàn chân
// đo trên lưới rồng thật lúc lên yên) -> đổi cỡ rồng vẫn khớp.
import { THREE } from "../../lib3d/core.js";
import { makeMonster } from "../../lib3d/monsters.js";

export const NYX_SADDLE = [1.15, 1.95];                                 // đoạn sống lưng bỏ gai (toạ độ rồng cỡ 1)
export const NYX_SIZE = 0.7;
const SEAT_X = 1.5;                                                     // chỗ ngồi: gốc cổ, trước đôi cánh (cỡ 1)

export function makeNyx({ size = NYX_SIZE, seed = 7, lite = true } = {}) {   // lite: bản nhẹ ~22k tam giác (mặc định) · false: bản đủ ~234k
  const d = makeMonster("dragon", { size, seed, color: "black", saddle: NYX_SADDLE, lite });
  d.userData.vi = "Nyx – Dạ Ảnh Long"; d.userData.flyHeight = 9; d.userData.flySpeed = 9;
  d.userData.breath = "umbral";                                         // Ám Viêm: lửa đen viền tím (breath.js)
  return d;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3();
// xoay xương bone (khớp tại bone, khớp kế = child) để child nằm trên đường bone -> target (thế giới); w: mức trộn 0..1
function aimBone(bone, child, target, w = 1) {
  bone.getWorldPosition(_p0); child.getWorldPosition(_p1);
  const cur = _p1.sub(_p0).normalize(), want = _v.copy(target).sub(_p0).normalize();
  const dq = _q.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(_q2); _q2.premultiply(dq);                    // hướng thế giới mới
  bone.parent.getWorldQuaternion(_q); const loc = _q.invert().multiply(_q2);
  bone.quaternion.slerp(loc, w); bone.updateMatrixWorld(true);
}
const yawOf = (o) => { const e = new THREE.Euler().setFromQuaternion(o.getWorldQuaternion(new THREE.Quaternion()), "YXZ"); return e.y; };

export function createDragonRide({ dragon, hero, scene, mist = null, groundAt = () => 0, circleR = 11, rideR = 22, bounds = null, sky = null }) {
  const ud = dragon.userData, size = dragon.scale.x, root = hero.root;
  const body = (() => { let m = null; dragon.traverse((o) => { if (!m && o.isSkinnedMesh) m = o; }); return m; })();
  const chest = ud.bones.chest;
  const B = (n) => hero.bone(n);
  const legs = [["Left", 1], ["Right", -1]].map(([s, side]) => ({ side, up: B(s + "UpLeg"), knee: B(s + "Leg"), foot: B(s + "Foot"), tK: new THREE.Vector3(), tF: new THREE.Vector3() }));
  const api = { state: "free", controlsHero: false, center: new THREE.Vector3(), groundAt, seatTop: null, manual: true, input: { fwd: 0, turn: 0, up: 0, fast: false }, bank: 0 };
  const FLY0 = { h: ud.flyHeight ?? 14, v: ud.flySpeed ?? 7 };          // độ cao / tốc độ bay tự do (trả lại khi xuống rồng)
  dragon.rotation.order = "YZX";                                        // quay hướng (y) -> chúc ngóc (z, ngang thân) -> nghiêng cánh (x, dọc thân)
  let t = 0, jump = null, ikW = 0, orbitA = 0, lift = 0, liftV = 0, pitch = 0, pitchTo = 0, boost = 0, dive = null;   // lift: độ cao cộng thêm (Thăng Long) · dive: phun lúc cưỡi
  const seatLocal = new THREE.Vector3(), seatQ = new THREE.Quaternion();  // chỗ ngồi trong khung xương ngực (theo thân rồng)

  // ---- lái rồng: quay dần về hướng muốn, tiến theo +x với tốc độ rồng tự tính, độ cao = đất + altitude ----
  const F = sky?.floor();                                           // sky (skyground.js): sàn tính cả núi / vách -> không bay xuyên núi
  const floorAt = (dt, p) => F ? F.step(dt, p.x, p.z, Math.cos(dragon.rotation.y), -Math.sin(dragon.rotation.y)) : groundAt(p.x, p.z);
  function steer(dt, tx, tz, turn = 1.1) {
    const p = dragon.position, want = Math.atan2(-(tz - p.z), tx - p.x);
    const d = Math.atan2(Math.sin(want - dragon.rotation.y), Math.cos(want - dragon.rotation.y));
    dragon.rotation.y += THREE.MathUtils.clamp(d, -turn * dt, turn * dt);
    const v = ud.velocity ?? 0, a = dragon.rotation.y;
    p.x += Math.cos(a) * v * dt; p.z -= Math.sin(a) * v * dt;
    p.x += Math.cos(a) * v * boost * dt; p.z -= Math.sin(a) * v * boost * dt;                 // Thăng Long: lao nhanh hơn
    p.y = floorAt(dt, p) + (ud.altitude ?? 0) + lift;
    return Math.hypot(tx - p.x, tz - p.z);
  }
  // ---- lái tay: rẽ theo input.turn, tốc độ theo input.fwd / fast, độ cao bay theo input.up ----
  let turnV = 0, upWas = 0;
  function fly(dt) {
    const I = api.input, p = dragon.position;
    let turn = I.turn;
    if (bounds) {                                                       // gần mép map: tự quay vào giữa
      const [x0, x1, z0, z1] = bounds, m = 40;
      if (p.x < x0 + m || p.x > x1 - m || p.z < z0 + m || p.z > z1 - m) {
        const want = Math.atan2(-((z0 + z1) / 2 - p.z), (x0 + x1) / 2 - p.x);
        const d = Math.atan2(Math.sin(want - dragon.rotation.y), Math.cos(want - dragon.rotation.y));
        turn = THREE.MathUtils.clamp(-d * 2, -1, 1);
        api.edge = true;
      } else api.edge = false;
      p.x = THREE.MathUtils.clamp(p.x, x0 + 5, x1 - 5); p.z = THREE.MathUtils.clamp(p.z, z0 + 5, z1 - 5);
    }
    turnV += (turn - turnV) * Math.min(1, dt * 3);                     // rẽ mượt
    dragon.rotation.y -= turnV * 1.15 * dt;                             // +turn = rẽ phải = quay theo chiều kim đồng hồ nhìn từ trên
    api.bank += (turnV * 0.55 - api.bank) * Math.min(1, dt * 3);
    dragon.rotation.x = api.bank;
    ud.flySpeed = FLY0.v * (I.fwd > 0 ? (I.fast ? 2.1 : 1.45) : I.fwd < 0 ? 0.5 : 1);
    // độ cao bay: giữ phím -> đích cao hơn / thấp hơn độ cao hiện tại một chút (rồng leo / hạ theo); thả phím -> giữ đúng độ cao đang bay
    if (!dive && I.up) ud.flyHeight = THREE.MathUtils.clamp((ud.altitude ?? 0) / size + I.up * 5, 3 / size, 60 / size);
    else if (!dive && upWas) ud.flyHeight = THREE.MathUtils.clamp((ud.altitude ?? 0) / size, 3 / size, 60 / size);
    upWas = I.up;
    if (I.up) pitchTo = I.up * 0.22;
    const a = dragon.rotation.y, v = (ud.velocity ?? 0) * (1 + boost);
    p.x += Math.cos(a) * v * dt; p.z -= Math.sin(a) * v * dt;
    p.y = floorAt(dt, p) + (ud.altitude ?? 0) + lift;
  }
  Object.defineProperty(api, "heading", { get: () => Math.atan2(Math.cos(dragon.rotation.y), -Math.sin(dragon.rotation.y)) });

  // ---- đo thân rồng quanh chỗ ngồi (lưới đã uốn xương): đỉnh lưng, nửa bề ngang theo độ sâu ----
  const ray = new THREE.Raycaster();
  function measure() {
    dragon.updateMatrixWorld(true); body.computeBoundingSphere();
    const o = dragon.localToWorld(new THREE.Vector3(SEAT_X, 8, 0)), down = new THREE.Vector3(0, -1, 0);
    ray.set(o, down); let hit = ray.intersectObject(body, false)[0];
    const top = hit ? hit.point.clone() : dragon.localToWorld(new THREE.Vector3(SEAT_X, 2.62, 0));
    const left = new THREE.Vector3(0, 0, -1).applyQuaternion(dragon.quaternion);
    const half = (depth) => {                                           // nửa bề ngang ở độ sâu depth (m thế giới) dưới đỉnh lưng, phía trái
      ray.set(top.clone().addScaledVector(down, depth).addScaledVector(left, 5), left.clone().negate());
      hit = ray.intersectObject(body, false)[0];
      return hit ? 5 - hit.distance : [0.3, 0.41, 0.52, 0.56, 0.59][Math.min(4, Math.round(depth / size / 0.1))] * size;
    };
    return { top, left, half };
  }
  // ---- đặt tướng lên yên: root (khung tướng) theo khung xương ngực ----
  function seatWorld(outPos, outQ) {                                    // vị trí / hướng root khi ngồi (thế giới)
    const m = measure(); api.seatTop = m.top;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dragon.rotation.y + Math.PI / 2);   // mặt tướng (+z) = đầu rồng (+x)
    const hips = (hero.seatHips ?? new THREE.Vector3(0, 0.57, -0.2)).clone().applyQuaternion(q);
    outPos.copy(m.top).add(new THREE.Vector3(0, 0.09, 0)).sub(hips); outQ.copy(q);
    // điểm gối / bàn chân: ôm sát hai bên thân rồng
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(dragon.quaternion).setY(0).normalize();
    const wK = m.half(0.24), wF = m.half(0.62);
    legs.forEach((L) => {
      const side = m.left.clone().multiplyScalar(L.side);              // trái tướng = trái rồng
      L.tK.copy(m.top).addScaledVector(side, wK + 0.08).add(new THREE.Vector3(0, -0.22, 0)).addScaledVector(fwd, 0.16);
      L.tF.copy(m.top).addScaledVector(side, wF + 0.07).add(new THREE.Vector3(0, -0.66, 0)).addScaledVector(fwd, 0.02);
      chest.worldToLocal(L.tK); chest.worldToLocal(L.tF);             // giữ theo ngực rồng khi bay
    });
    return m;
  }
  function legIK(w) {
    if (w <= 0.001) return;
    dragon.updateMatrixWorld(true);
    for (const L of legs) {
      if (!L.up || !L.knee || !L.foot) continue;
      aimBone(L.up, L.knee, chest.localToWorld(_p0.copy(L.tK)).clone(), w);
      aimBone(L.knee, L.foot, chest.localToWorld(_p0.copy(L.tF)).clone(), w);
    }
  }
  const burst = (p, power = 1) => mist?.burst(p.clone().setY(groundAt(p.x, p.z) + 0.1), { power, radius: 1.1 });

  // ---- yểm trợ phun lửa: sà sau lưng tướng (đường cong bậc 2), lơ lửng phun, bay lên lại ----
  const HOVER_BACK = 3, HOVER_UP = 3.6, SWOOP_T = 1.1, LEAVE_T = 1.3;
  function breathAssist({ dur = 2 } = {}) {
    if (api.state !== "free") return false;
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion).setY(0).normalize();
    const hp = root.getWorldPosition(new THREE.Vector3());
    if (!dragon.visible) {                                             // đang ẩn trên trời: sà xuống từ phía sau, trên cao
      dragon.position.set(hp.x - f.x * 45, groundAt(hp.x, hp.z) + 40, hp.z - f.z * 45); dragon.visible = true;
    }
    idleT = 0;
    const H = hp.clone().addScaledVector(f, -HOVER_BACK); H.y = groundAt(H.x, H.z) + HOVER_UP;
    const P0 = dragon.position.clone(), C = P0.clone().lerp(H, 0.5); C.y = Math.max(P0.y, H.y) + 2;
    api.assist = { phase: "swoop", t: 0, dur, P0, C, H, yaw0: dragon.rotation.y, yaw1: Math.atan2(-f.z, f.x), f };
    api.state = "assist"; ud.mode = "fly";
    return true;
  }
  function stepAssist(dt) {
    const A_ = api.assist; A_.t += dt;
    const lerpYaw = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    if (A_.phase === "swoop") {
      const k = Math.min(1, A_.t / SWOOP_T), e = k * k * (3 - 2 * k), u = 1 - e;
      dragon.position.set(0, 0, 0).addScaledVector(A_.P0, u * u).addScaledVector(A_.C, 2 * u * e).addScaledVector(A_.H, e * e);
      dragon.rotation.y = lerpYaw(A_.yaw0, A_.yaw1, Math.min(1, e * 1.6)); pitchTo = -0.38 * e;
      if (k >= 1) { A_.phase = "breath"; A_.t = 0; ud.breathe(A_.dur); mist?.burst(A_.H.clone().setY(groundAt(A_.H.x, A_.H.z) + 0.1), { power: 0.8, radius: 1.4 }); }
    } else if (A_.phase === "breath") {                                  // lơ lửng: nhấp nhô theo nhịp cánh
      dragon.position.copy(A_.H); dragon.position.y += Math.sin(A_.t * 5) * 0.12; dragon.rotation.y = A_.yaw1; pitchTo = -0.38;
      if (A_.t >= A_.dur + 1.1) { A_.phase = "leave"; A_.t = 0; A_.L0 = dragon.position.clone(); }
    } else {                                                            // bay lên phía trước, về độ cao bay thường
      const k = Math.min(1, A_.t / LEAVE_T), e = k * k;
      const L1 = A_.L0.clone().addScaledVector(A_.f, 9); L1.y = groundAt(L1.x, L1.z) + (ud.altitude ?? 6);
      dragon.position.lerpVectors(A_.L0, L1, e); pitchTo = 0.25 * (1 - k);
      if (k >= 1) { api.state = "free"; api.assist = null; pitchTo = 0; orbitA = Math.atan2(dragon.position.z - root.position.z, dragon.position.x - root.position.x); }
    }
  }
  function breathRiding({ dur = 2.2 } = {}) {
    if (api.state !== "riding" || dive) return false;
    dive = { t: 0, dur, h0: ud.flyHeight }; ud.flyHeight = 4.5; ud.breathe(dur);
    return true;
  }
  function surge() {                                                    // Thăng Long
    if (api.state !== "riding") return false;
    liftV = 20; boost = 1.4; mist?.burst(dragon.position.clone(), { power: 1.3, radius: 1.6 });
    return true;
  }
  const _m = new THREE.Vector3();
  function mouthGround(out = new THREE.Vector3()) {                     // điểm đất trước mõm: theo hướng rồng, cách 1 khoảng ~ độ cao (lửa chúc xuống ~40°)
    const fx = Math.cos(dragon.rotation.y), fz = -Math.sin(dragon.rotation.y), h = Math.max(0, dragon.position.y - groundAt(dragon.position.x, dragon.position.z));
    const ahead = 2.2 * size + h * 1.1;
    out.set(dragon.position.x + fx * ahead, 0, dragon.position.z + fz * ahead); out.y = groundAt(out.x, out.z); return out;
  }

  function toggle() {
    if (api.state === "free" && !hero.state) { api.state = "calling"; t = 0; return true; }
    if (api.state === "riding") { api.state = "landing"; t = 0; ud.mode = "idle"; ud.flyHeight = FLY0.h; ud.flySpeed = FLY0.v; return true; }
    return false;
  }
  ud.mode = "fly";
  let idleT = 0;
  function update(dt) {
    t += dt;
    const hp = root.getWorldPosition(new THREE.Vector3());
    switch (api.state) {
      case "free": {                                                    // bay vòng trên đầu tướng; rảnh 8 s thì bay vút lên rồi ẩn (khỏi có 2 rồng cạnh thú cưỡi) - bấm E lại sà xuống
        ud.mode = "fly"; orbitA += dt * 0.45;
        if (!dragon.visible) { dragon.position.set(hp.x, groundAt(hp.x, hp.z) + 40, hp.z); break; }
        idleT += dt;
        if (idleT > 8) {
          dragon.position.y += dt * (6 + (idleT - 8) * 6);
          dragon.position.x += Math.cos(orbitA) * dt * 12; dragon.position.z += Math.sin(orbitA) * dt * 12;
          if (idleT > 13) dragon.visible = false;
          break;
        }
        steer(dt, hp.x + Math.cos(orbitA) * circleR, hp.z + Math.sin(orbitA) * circleR);
        break;
      }
      case "calling": {                                                 // bay về phía trước mặt tướng rồi hạ cánh
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
        const tx = hp.x + f.x * 7, tz = hp.z + f.z * 7, alt = ud.altitude ?? 0;
        const d = steer(dt, tx, tz, 1.6);
        if (ud.mode === "fly" && d < 4 + alt * 1.1) ud.mode = "idle";     // đủ gần: hạ cánh (vừa lượn vừa hạ)
        if (ud.flight === "ground" && t > 1) { api.state = "approach"; t = 0; }
        if (ud.flight === "touchdown") { hero.setBase("Dung"); hero.draw?.(); }   // cưỡi rồng cầm kiếm: rút kiếm lúc chờ rồng đáp
        break;
      }
      case "approach": {                                                // tướng chạy tới bên trái rồng, ngang chỗ ngồi
        steer(dt, dragon.position.x + Math.cos(dragon.rotation.y), dragon.position.z - Math.sin(dragon.rotation.y), 0);
        api.controlsHero = true;
        if (hero.state) break;                                          // đang rút kiếm: rút xong mới chạy tới
        if (!api.spot || api.spotAt.distanceTo(dragon.position) > 0.3) {   // chỗ đứng nhảy lên: đo 1 lần (đo lưới rồng nặng), rồng dời thì đo lại
          const m = measure(); api.spot = m.top.clone().addScaledVector(m.left, m.half(0.9) + 1.0); api.spotAt = dragon.position.clone();
        }
        const spot = api.spot.clone(); spot.y = groundAt(spot.x, spot.z);
        const to = spot.clone().sub(hp).setY(0), dist = to.length();
        if (dist > 0.25) {
          hero.setBase(dist > 2.5 ? "Chay" : "Di");
          const want = Math.atan2(to.x, to.z), dy = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
          root.rotation.y += dy * Math.min(1, dt * 8);
          const v = Math.min(hero.speed() || 1.5, dist / dt); root.position.addScaledVector(to.normalize(), v * dt);
          root.position.y = groundAt(root.position.x, root.position.z);
        } else {                                                        // tới nơi: nhảy lên yên
          const p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(); seatWorld(p1, q1);
          jump = { p0: root.position.clone(), q0: root.quaternion.clone(), p1, q1, dur: 0.75 };
          hero.setBase("Cuoi", 0.45); burst(hp, 0.7);
          api.state = "mounting"; t = 0; api.spot = null;
        }
        break;
      }
      case "mounting": {
        const k = Math.min(1, t / jump.dur), e = k * k * (3 - 2 * k);
        root.position.lerpVectors(jump.p0, jump.p1, e); root.position.y += Math.sin(Math.PI * k) * 1.1;
        root.quaternion.slerpQuaternions(jump.q0, jump.q1, e);
        ikW = Math.max(0, (k - 0.4) / 0.6);
        if (k >= 1) {                                                   // ngồi vững: gắn vào ngực rồng, rồng cất cánh
          chest.attach(root); api.state = "riding"; t = 0; ud.mode = "fly"; burst(dragon.position, 1.2);
        }
        break;
      }
      case "assist": stepAssist(dt); break;
      case "riding": {
        ikW = 1;
        pitchTo = 0;
        if (dive) { dive.t += dt; pitchTo = dive.t > 0.5 && dive.t < dive.dur + 0.8 ? -0.3 : 0; if (dive.t > dive.dur + 1.1) { ud.flyHeight = dive.h0; dive = null; } }
        if (api.manual) { fly(dt); break; }
        orbitA += dt * (ud.velocity ?? 7) / rideR;                        // bay vòng lớn quanh tâm
        steer(dt, api.center.x + Math.cos(orbitA) * rideR, api.center.z + Math.sin(orbitA) * rideR, 0.9);
        break;
      }
      case "landing": {                                                 // hạ cánh rồi tướng nhảy xuống bên trái
        steer(dt, dragon.position.x + Math.cos(dragon.rotation.y) * 10, dragon.position.z - Math.sin(dragon.rotation.y) * 10, 0.4);
        if (ud.flight === "ground" && t > 0.5) {
          scene.attach(root);
          const yaw = yawOf(root); root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); root.scale.setScalar(1);
          const m = measure(), p1 = m.top.clone().addScaledVector(m.left, m.half(0.9) + 1.3); p1.y = groundAt(p1.x, p1.z);
          jump = { p0: root.position.clone(), p1, dur: 0.7 };
          hero.setBase("Dung", 0.5); api.state = "dismounting"; t = 0;
        }
        break;
      }
      case "dismounting": {
        steer(dt, dragon.position.x + Math.cos(dragon.rotation.y), dragon.position.z - Math.sin(dragon.rotation.y), 0);
        const k = Math.min(1, t / jump.dur), e = k * k * (3 - 2 * k);
        root.position.lerpVectors(jump.p0, jump.p1, e); root.position.y += Math.sin(Math.PI * k) * 0.7;
        ikW = Math.max(0, 1 - k * 2);
        if (k >= 1) { burst(root.position, 1); api.state = "free"; api.controlsHero = false; t = 0; ikW = 0; setTimeout(() => (ud.mode = "fly"), 1200); }
        break;
      }
    }
    if (api.state === "calling") api.controlsHero = false;
    if (["approach", "mounting", "riding", "landing", "dismounting"].includes(api.state)) api.controlsHero = true;
    // Thăng Long: vận tốc lên 20 m/s giảm dần (vọt ~7 m trong ~0,8 s), rồi độ cao cộng thêm tụt dần về 0 trong ~4 s
    if (liftV > 0 || lift > 0) { lift += liftV * dt; liftV = Math.max(0, liftV - 26 * dt); if (liftV === 0) lift = Math.max(0, lift - dt * 1.8); }
    if (api.state !== "riding") { lift = 0; liftV = 0; api.bank *= Math.max(0, 1 - dt * 3); dragon.rotation.x = api.bank; }
    boost = Math.max(0, boost - dt * 1.2);
    pitchTo = liftV > 2 ? 0.45 : pitchTo;                               // vọt lên: ngóc đầu
    pitch += (pitchTo - pitch) * Math.min(1, dt * 4); dragon.rotation.z = pitch;   // chúc / ngóc đầu (trục ngang thân rồng)
    ud.update?.(dt, performance.now() / 1000);
    legIK(ikW);
  }
  api.toggle = toggle; api.update = update; api.breathAssist = breathAssist; api.breathRiding = breathRiding; api.surge = surge; api.mouthGround = mouthGround;
  Object.defineProperty(api, "lift", { get: () => lift });
  return api;
}
