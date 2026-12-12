// THÚ CƯỠI BAY DÙNG CHUNG (phượng hoàng, Blue Dragon, Demon Dragon, rồng con...) - đội tướng mọi map (hero_unit.js createParty tự gắn theo ván chơi).
//   const M = createFlyMount({ def, stage, party, groundAt, bounds, notify, units, combat, sky, overRock });   party.mounts.push(M)
//   def: { id, name, icon, size, make: async () => thú, speed, maxH, seatZ, fire: { dmg, cd, radius, size }, pet, canRide(), note() }
//     thú (phoenix.js hoặc beast_glb.js): group (đầu hướng +Z) · body · pose(tên) · bank · update(dt, cam) · seatMeshes / levels[0].root · mouth?(out)
//   Góc nhập vai, tướng đang điều khiển:
//     G: gọi thú bay tới đáp cạnh tướng · G lần nữa (đứng gần): nhảy lên lưng, cất cánh · đang cưỡi: G hạ cánh, nhảy xuống
//     đang cưỡi: W nhanh · S chậm · A D rẽ · Space lên cao · C hạ thấp · Shift tăng tốc · F phun cầu lửa xuống phía trước
//   def.pet = true (rồng con): luôn đi bộ theo tướng, tự phun lửa vào địch gần; def.canRide() false thì chưa cưỡi được
//   M.state: "none" | "come" | "wait" | "pet" | "mount" | "ride" | "land" | "dismount" | "leave" · M.ph (con thú) · M.rider
import { THREE } from "../../lib3d/core.js";
import { createFlyControl } from "./flycontrol.js";
import { createFireballs } from "./fireball.js";

export function createFlyMount({ def, stage, party, groundAt, bounds = null, notify = () => {}, units = null, combat = null, sky = null, overRock = null }) {
  const scene = stage.scene, cam = party.cam;
  const FB = createFireballs({ scene, groundAt });
  const M = { def, state: "none", ph: null, rider: null, key, update, adopt, ensure, resize };
  let petH = 0, fly = null, t = 0, jump = null, loading = null, fireCd = 0, away = 0, petCd = 0;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), land = new THREE.Vector3();
  const seat = new THREE.Vector3();                                     // chỗ ngồi trong khung thân (đo bằng tia)
  const size = () => def.size?.() ?? 10;
  const say = (s) => notify(`${def.icon} ${s}`);
  // đáp xuống sườn dốc: lấy chỗ cao nhất dưới cả thân (tâm + 8 điểm quanh bụng), không chỉ đúng tâm -> khỏi lún nửa thân vào dốc
  const restAt = (x, z) => {
    const r = size() * 0.3; let h = groundAt(x, z);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; h = Math.max(h, groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r) - 0.15); }
    return h;
  };
  const slopePitch = (ph) => {                                          // nghiêng thân theo dốc trước - sau (đầu cao: ngóc lên)
    const P = ph.group.position, a = ph.group.rotation.y, r = size() * 0.3;
    const hF = groundAt(P.x + Math.sin(a) * r, P.z + Math.cos(a) * r), hB = groundAt(P.x - Math.sin(a) * r, P.z - Math.cos(a) * r);
    ph.pitch += (THREE.MathUtils.clamp(-Math.atan2(hF - hB, 2 * r) * 0.8, -0.35, 0.35) - ph.pitch) * 0.2;
  };

  function setup(ph) {
    ph.group.userData.skyIgnore = true;
    fly = createFlyControl({ obj: ph.group, groundAt: restAt, bounds, speed: def.speed?.() ?? 11, minH: 3, maxH: def.maxH ?? 70, sky });
    measureSeat();
  }
  async function ensure() {
    if (M.ph) return M.ph;
    loading ??= (async () => {
      try { M.ph = await def.make(); scene.add(M.ph.group); M.ph.group.visible = false; setup(M.ph); }
      catch (e) { console.warn(`${def.name}: không tải được`, e); say(`Không tải được ${def.name}`); }
      return M.ph;
    })();
    return loading;
  }
  function adopt(ph, at) {
    if (M.ph && M.ph !== ph) M.ph.dispose();
    M.ph = ph; if (!ph.group.parent) scene.add(ph.group);
    setup(ph);
    if (at) ph.group.position.set(at.x, at.y, at.z);
    M.state = "wait"; t = 0; ph.pose("perch");
  }
  function resize() { if (M.ph) { measureSeat(); if (fly) fly.speed = def.speed?.() ?? 11; } }
  // chỗ ngồi: dò từ trên xuống lưng thú (dáng lượn) ở seatZ × cỡ trước tâm thân; không trúng thì dùng số mặc định
  function measureSeat() {
    const ph = M.ph, S = size(), z = S * (def.seatZ ?? 0.07);
    seat.set(0, S * 0.075, z);
    const meshes = ph.seatMeshes ?? []; if (!meshes.length) ph.levels?.[0]?.root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    const keep = ph.current; ph.pose("glide"); for (let i = 0; i < 40; i++) ph.update(0.1, null); if (keep) ph.pose(keep);
    ph.group.updateMatrixWorld(true);
    const o = ph.body.localToWorld(new THREE.Vector3(0, S, z)), ray = new THREE.Raycaster(o, new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) seat.copy(ph.body.worldToLocal(hit.point.clone())).add(new THREE.Vector3(0, 0.05, 0));
    console.log(`PROBE ${def.id} chỗ ngồi ${seat.toArray().map((n) => n.toFixed(2))} ${hit ? "dò" : "mặc định"}`);
  }

  // ---------- phím (hero_unit.js chuyển vào khi góc nhập vai) ----------
  function key(code, H) {
    if (code === "KeyG") act(H);
    if (code === "KeyF" && M.state === "ride" && M.rider === H) fire();
  }
  async function act(H) {
    if (!H || H.dead) return;
    if (M.state === "ride") { if (M.rider !== H) return; if (overRock?.(M.ph.group.position)) { say("Bên dưới là núi - bay ra chỗ đất trống rồi đáp"); return; } startLand(); return; }
    if (def.canRide && !def.canRide()) { say(def.note?.() ?? `${def.name} chưa cưỡi được`); return; }
    if (["mount", "land", "dismount"].includes(M.state)) return;
    if (M.state === "wait" || M.state === "come" || M.state === "pet") {
      const d = M.ph.group.position.distanceTo(H.root.getWorldPosition(v));
      if ((M.state === "wait" || M.state === "pet") && d < 5 + size() * 0.5) { startMount(H); return; }
      if (M.state === "pet") { say(`Tới gần ${def.name} rồi bấm G để cưỡi`); return; }
      call(H); return;
    }
    const ph = await ensure(); if (!ph) return;
    if (M.state === "none" || M.state === "leave") {                   // bay tới từ trên trời phía sau tướng
      const p = H.root.getWorldPosition(v);
      ph.group.position.set(p.x - Math.sin(H.root.rotation.y) * 60, groundAt(p.x, p.z) + 45, p.z - Math.cos(H.root.rotation.y) * 60);
      ph.group.visible = true;
    }
    call(H);
  }
  function call(H) {
    const p = H.root.getWorldPosition(v), a = H.root.rotation.y, side = 3 + size() * 0.35;
    land.set(p.x - Math.cos(a) * side, 0, p.z + Math.sin(a) * side); land.y = restAt(land.x, land.z);   // bên phải tướng
    M.state = "come"; t = 0; M.caller = H;
    say(`${def.name} đang tới · G lần nữa khi đứng gần để cưỡi`);
  }
  function startMount(H) {
    const ph = M.ph; M.rider = H; M.state = "mount"; t = 0;
    H.mounted = true; H.mountFocus = () => ph.group.getWorldPosition(v2);
    H.unit.path.length = 0;
    ph.group.updateMatrixWorld(true);
    const p1 = ph.body.localToWorld(seat.clone()).sub((H.A.seatHips ?? new THREE.Vector3(0, 0.57, -0.2)).clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ph.group.rotation.y));
    jump = { p0: H.root.position.clone(), p1, q0: H.root.quaternion.clone(), q1: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ph.group.rotation.y), dur: 0.7 };
    H.A.setBase("Cuoi", 0.4);
  }
  function startLand() { M.state = "land"; t = 0; fly.altTo = 0; }
  function blast(from, to, F, by) {
    FB.shoot(from, to, { speed: 34, size: F.size ?? 0.8, radius: F.radius ?? 3.5, arc: 0.5, onBoom(pt, r) {
      if (!units || !combat) return;
      for (const o of units.list) {
        if (o.dead || o.owner === "player" || o.kind === "building" || o.inside) continue;
        if (Math.hypot(o.root.position.x - pt.x, o.root.position.z - pt.z) < r + o.r) combat.hit(o, F.dmg, by);
      }
      if (M.rider && party.cur === M.rider) cam.shake(0.25);
    } });
  }
  function fire() {
    const F = def.fire();
    if (fireCd > 0) { notify(`⏳ Lửa: còn ${fireCd.toFixed(1)} s`); return; }
    fireCd = F.cd;
    const ph = M.ph, a = ph.group.rotation.y, p = ph.group.getWorldPosition(v).clone();
    const h = Math.max(2, p.y - groundAt(p.x, p.z)), ahead = 6 + h * 1.1;
    const to = new THREE.Vector3(p.x + Math.sin(a) * ahead, 0, p.z + Math.cos(a) * ahead); to.y = groundAt(to.x, to.z) + 0.3;
    if (ph.mouth) ph.mouth(p); else p.addScaledVector(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), size() * 0.25);
    blast(p, to, F, M.rider?.unit);
  }
  // thú cưng (rồng con): phun lửa vào địch gần nhất trong 12 m
  function petFire(dt) {
    if ((petCd -= dt) > 0 || !units || !combat) return;
    const P = M.ph.group.position; let best = null, bd = 12;
    for (const o of units.list) {
      if (o.dead || o.inside || o.kind === "building" || !(o.owner === "enemy" || o.owner === "boss")) continue;
      const d = Math.hypot(o.root.position.x - P.x, o.root.position.z - P.z); if (d < bd) { bd = d; best = o; }
    }
    if (!best) return;
    const F = def.fire(); petCd = F.cd * 1.6;
    const from = M.ph.mouth ? M.ph.mouth(new THREE.Vector3()) : P.clone().setY(P.y + size() * 0.3);
    const to = best.root.position.clone(); to.y = groundAt(to.x, to.z) + 0.5;
    M.ph.group.rotation.y = Math.atan2(to.x - P.x, to.z - P.z);
    M.ph.pose("roar");
    blast(from, to, { ...F, size: (F.size ?? 0.8) * 0.7 }, party.cur?.unit);
  }

  // ---------- mỗi khung ----------
  function update(dt) {
    FB.update(dt);
    fireCd = Math.max(0, fireCd - dt);
    const ph = M.ph;
    if (def.pet && party.cur && !party.cur.dead && (M.state === "none" || M.state === "wait") && !loading) ensure();   // thú cưng: luôn có mặt
    if (!ph || M.state === "none") { if (def.pet && ph && party.cur) { M.state = "pet"; ph.group.visible = true; const p = party.cur.root.getWorldPosition(v); ph.group.position.set(p.x + 2, restAt(p.x + 2, p.z), p.z); } return; }
    t += dt;
    const P = ph.group.position;
    const face = (x, z, k = 3) => { const want = Math.atan2(x - P.x, z - P.z), d = Math.atan2(Math.sin(want - ph.group.rotation.y), Math.cos(want - ph.group.rotation.y)); ph.group.rotation.y += d * Math.min(1, dt * k); return d; };
    switch (M.state) {
      case "come": {                                                    // bay tới chỗ đáp: xa thì bay, gần thì lượn hạ xuống
        const dx = land.x - P.x, dz = land.z - P.z, d = Math.hypot(dx, dz);
        face(land.x, land.z, 2.5);
        const sp = Math.min(16, 3 + d * 0.8);
        P.x += Math.sin(ph.group.rotation.y) * sp * dt; P.z += Math.cos(ph.group.rotation.y) * sp * dt;
        const yTo = Math.max(land.y + Math.min(30, d * 0.5), sky ? sky.at(P.x, P.z) + 4 + Math.min(30, d * 0.5) * 0.3 : -1e9);
        P.y += (yTo - P.y) * Math.min(1, dt * 1.5);
        ph.pose(d > 25 ? "fly" : d > 6 ? "glide" : "takeoff"); ph.bank *= 0.9;
        if (d < 1.5) { P.set(land.x, land.y, land.z); M.state = def.pet ? "pet" : "wait"; t = 0; ph.pose("perch"); say(`${def.name} đã đáp · G: lên lưng`); }
        break;
      }
      case "wait": {
        ph.pose("perch"); ph.bank *= 0.9;
        P.y = restAt(P.x, P.z); slopePitch(ph);
        const H = party.cur; if (H && !H.dead) face(H.root.position.x, H.root.position.z, 0.8);
        // tướng đi xa quá 80 m: bay đi (gọi lại bằng G)
        const far = party.heroes.every((h) => h.root.getWorldPosition(v).distanceTo(P) > 80);
        away = far ? away + dt : 0;
        if (away > 3) { M.state = "leave"; t = 0; }
        break;
      }
      case "pet": {                                                     // rồng con: đi bộ theo tướng (bên phải, sau ~2 m), tự phun lửa
        const H = party.cur; if (!H) break;
        const hp = H.root.getWorldPosition(v), a = H.root.rotation.y, gap = 1.6 + size() * 0.5;
        const tx = hp.x - Math.cos(a) * gap - Math.sin(a) * gap * 0.6, tz = hp.z + Math.sin(a) * gap - Math.cos(a) * gap * 0.6;
        const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz);
        // mô hình rồng con chỉ có động tác bay (không có đi bộ) -> di chuyển: vỗ cánh bay là là cách đất; đứng yên: đáp xuống
        let hop = 0;
        if (d > 45 && !H.mounted) { P.set(tx, restAt(tx, tz), tz); }
        else if (d > 0.8) {
          face(tx, tz, 6);
          const sp = Math.min(d * 2, d > 6 ? 8 : 4.2);
          P.x += Math.sin(ph.group.rotation.y) * sp * dt; P.z += Math.cos(ph.group.rotation.y) * sp * dt;
          hop = 0.8 + size() * 0.25;
          if (ph.current !== "roar" || petCd < 0.6) ph.pose("fly");
        } else { if (petCd < 1.2) ph.pose("perch"); face(hp.x, hp.z, 1.5); }
        petH += (hop - petH) * Math.min(1, dt * 4);
        P.y = restAt(P.x, P.z) + petH + (hop ? Math.sin(t * 9) * 0.08 * size() : 0); if (!hop) slopePitch(ph); else ph.pitch *= 0.9;
        ph.bank *= 0.9;
        if (!H.dead) petFire(dt);
        break;
      }
      case "mount": {
        const H = M.rider, k = Math.min(1, t / jump.dur), e = k * k * (3 - 2 * k);
        H.root.position.lerpVectors(jump.p0, jump.p1, e); H.root.position.y += Math.sin(Math.PI * k) * 1.4;
        H.root.quaternion.slerpQuaternions(jump.q0, jump.q1, e);
        if (k >= 1) {
          ph.body.attach(H.root);
          H.root.position.copy(seat).sub(H.A.seatHips ?? new THREE.Vector3(0, 0.57, -0.2)); H.root.quaternion.identity();
          M.state = "ride"; t = 0; fly.alt = 0; fly.altTo = 12; fly.v = 0; fly.speed = def.speed?.() ?? 11;
          if (units) { ph.group.userData.unit = H.unit; (units.pickables ??= new Set()).add(ph.group); H.unit.goal = null; H.unit.target = null; }   // góc RTS: bấm vào thú = chọn tướng
          say(`Đang cưỡi ${def.name} · W A S D bay theo hướng nhìn (giữ chuột phải kéo để xoay) · Space / C lên xuống · F phun lửa · G hạ cánh`);
        }
        break;
      }
      case "ride": {
        const H = M.rider, mine = party.cur === H && cam.active, K = party.keys, k = (c) => (mine && K.has(c) ? 1 : 0);
        // lái như đi bộ: W A S D = bay về phía máy quay đang nhìn / sang trái phải / quay lại (thú tự quay đầu theo), thả phím: lượn chậm
        let I = { fwd: 0, turn: 0.35, up: 0 };                           // góc RTS: lượn vòng chậm tại chỗ
        let steer = false;
        const U = H.unit;
        if (!mine && U) {                                                // góc RTS: chuột phải ra lệnh -> bay tới chỗ đó / tới quái rồi phun lửa
          const tg = U.target && !U.target.dead && U.target.hp > 0 ? U.target.root.position : null, go = tg ?? U.goal;
          if (U.target && !tg) U.target = null;
          if (go) {
            const dx = go.x - P.x, dz = go.z - P.z, dist = Math.hypot(dx, dz);
            const d = Math.atan2(Math.sin(Math.atan2(dx, dz) - ph.group.rotation.y), Math.cos(Math.atan2(dx, dz) - ph.group.rotation.y));
            if (tg) {
              const h = Math.max(2, P.y - groundAt(P.x, P.z)), reach = 6 + h * 1.1;   // tầm lửa rơi xuống trước mặt
              I = { fwd: dist > reach + 4 && Math.abs(d) < 1.3 ? 1 : dist > reach + 4 ? 0 : -1, turn: THREE.MathUtils.clamp(-d * 2.2, -1, 1), up: 0 };
              if (Math.abs(d) < 0.35 && dist < reach + 10 && fireCd <= 0) fire();
            } else if (dist > 8) I = { fwd: Math.abs(d) < 1.3 ? 1 : 0, turn: THREE.MathUtils.clamp(-d * 2.2, -1, 1), up: 0, fast: dist > 120 };
            else { U.goal = null; U.path.length = 0; }                      // tới nơi: lượn vòng chờ
          }
        }
        if (!mine && fly.altTo > 9) fly.altTo = 9;                          // góc RTS: hạ xuống bay thấp (bay cao quá máy quay RTS thì ra khỏi khung hình)
        if (U?.ring?.visible) U.ring.position.set(P.x, groundAt(P.x, P.z) + 0.2, P.z);   // vòng chọn dưới đất đi theo thú
        if (mine) {
          const fw = k("KeyW") - k("KeyS"), sd = k("KeyD") - k("KeyA");
          const mx = cam.forward.x * fw + cam.right.x * sd, mz = cam.forward.z * fw + cam.right.z * sd;
          const up = k("Space") - k("KeyC"), fast = !!(k("ShiftLeft") || k("ShiftRight"));
          if (Math.hypot(mx, mz) > 0.01) {
            steer = true;
            const want = Math.atan2(mx, mz), d = Math.atan2(Math.sin(want - ph.group.rotation.y), Math.cos(want - ph.group.rotation.y));
            I = { fwd: Math.abs(d) < 1.3 ? 1 : 0, turn: THREE.MathUtils.clamp(-d * 2.2, -1, 1), up, fast };
          } else I = { fwd: -1, turn: 0, up, fast: false };
        }
        fly.update(dt, I);
        ph.bank = fly.bank * 1.3;
        ph.pitch = THREE.MathUtils.clamp(-fly.climb * 0.04, -0.35, 0.35);
        ph.pose(fly.alt < 2 ? "takeoff" : fly.climb > 1.5 || fly.v > 14 ? "fly" : fly.climb < -2.5 ? "dive" : fly.v < 7 ? "fly" : "glide");
        if (mine && !cam.dragging && !steer) { const d = Math.atan2(Math.sin(fly.heading - cam.yaw), Math.cos(fly.heading - cam.yaw)); cam.yaw += d * Math.min(1, dt * 0.6); }   // thả phím: máy quay từ từ về sau lưng thú
        if (mine) cam.distTo = 6 + size() * 1.0;
        H.A.setBase("Cuoi", 0.3);
        if (H.dead) startLand();
        break;
      }
      case "land": {                                                    // hạ dần xuống đất (vẫn tiến chậm)
        fly.update(dt, { fwd: -1, turn: 0, up: 0 }); fly.altTo = 0;
        ph.pose(fly.alt > 3 ? "glide" : "takeoff"); ph.bank = fly.bank; ph.pitch = 0;
        if (fly.alt < 0.15) {
          const H = M.rider; scene.attach(H.root);
          delete ph.group.userData.unit; units?.pickables?.delete(ph.group);
          const yaw = ph.group.rotation.y; H.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); H.root.scale.setScalar(1);
          const side = 2 + size() * 0.3;
          const to = P.clone().add(new THREE.Vector3(Math.cos(yaw) * side, 0, -Math.sin(yaw) * side)); to.y = groundAt(to.x, to.z);   // nhảy xuống bên trái
          jump = { p0: H.root.position.clone(), p1: to, dur: 0.6 };
          H.A.setBase("Dung", 0.4); M.state = "dismount"; t = 0;
        }
        break;
      }
      case "dismount": {
        const H = M.rider, k = Math.min(1, t / jump.dur), e = k * k * (3 - 2 * k);
        H.root.position.lerpVectors(jump.p0, jump.p1, e); H.root.position.y += Math.sin(Math.PI * k) * 0.8;
        ph.pose("perch"); P.y = restAt(P.x, P.z); slopePitch(ph);
        if (k >= 1) {
          H.mounted = false; H.mountFocus = null; H.unit.ground = H.root.position.y;
          H.unit.path.length = 0; H.unit.goal = null; H.unit.target = null;   // bỏ lệnh lúc đang bay (khỏi chạy tiếp đường cũ)
          if (party.cur === H) cam.distTo = cam.P?.explore ?? 5;
          M.rider = null; M.state = def.pet ? "pet" : "wait"; t = 0;
        }
        break;
      }
      case "leave": {                                                   // bay vút lên rồi ẩn
        ph.pose("fly"); P.y += dt * 9; P.x += Math.sin(ph.group.rotation.y) * 14 * dt; P.z += Math.cos(ph.group.rotation.y) * 14 * dt;
        if (t > 6) { ph.group.visible = false; M.state = "none"; }
        break;
      }
    }
    ph.update(dt, stage.camera.position);
  }
  stage.onFrame(update);
  return M;
}
