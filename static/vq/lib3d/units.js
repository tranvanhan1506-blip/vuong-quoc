// Quân lính kiểu game chiến thuật (Warcraft): người, thú, xe cùng chọn và ra lệnh như nhau.
//   const army = createUnits({ scene, nav, heightAt });
//   army.add(obj, { kind: "person" | "animal" | "vehicle" | "building", speed, seats, owner })   -> unit
//     building: nhà (build.js) - đứng yên, chọn được, có máu, bị đánh được; tháp có u.atkSpec thì tự bắn (combat.js)
//     obj: người (characters.js), thú (makeAnimal), xe (placeVehicle - truyền chính chiếc xe, gốc di chuyển là group cha)
//     Quy ước chung: mặt / đầu hướng +x, nên hướng đi = rotation.y = atan2(-dz, dx)
//   army.select(list) / army.selected / army.unitOf(object3D) / army.list
//   army.moveTo(units, point)      -> cả nhóm tìm đường (nav.findPath) rồi đứng thành đội hình quanh điểm đến
//   army.board(people, vehicle)    -> người đi tới xe rồi lên xe (ẩn đi, ngồi trong xe); army.unload(vehicle) -> xuống hết
//   army.stop(units)              -> đứng lại, bỏ lệnh đang làm
//   mỗi unit có: hp / maxHp (máu), icon (emoji cho thanh dưới màn hình), sight (tầm nhìn - mở sương mù)
//   army.update(dt, t)             -> gọi mỗi khung hình
//   LÁI TAY (tướng nhập vai - hero_unit.js): u.drive = { x, z, speed } -> đi theo hướng (x, z) với speed m/s thay cho đường đi
//     (vẫn né quân khác, không đi vào chỗ chặn, bám mặt đất; KHÔNG tự xoay gốc - người lái tự xoay) · u.held = true: bỏ qua hẳn (đang cưỡi rồng...)
//   army.onChange = (selected) => {}   (chọn quân / lên xuống xe thì gọi để cập nhật bảng thông tin)
//   Trạng thái thêm (đặt từ ngoài): u.flying = true -> bay thẳng, không bị nhà / nước / quân khác chặn; u.air = độ cao bay (m)
//     u.lane = { free(x, z) -> bool, height(x, z) -> y }: đi trên làn riêng (mặt tường thành, bậc thang - rampart.js): bỏ qua lưới đường đi,
//       chỉ đi trong chỗ free, đứng ở độ cao height · moveTo / goTo đi thẳng tới đích
//     u.stunT = số giây bị choáng (đứng im) · u.slowT + u.slow = số giây bị làm chậm + hệ số tốc độ (vd 0.5)
import { THREE } from "../../lib3d/core.js";
import { rollWheels } from "../../lib3d/vehicles.js";

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Tốc độ mặc định (m/s) và tốc độ quay đầu (rad/s) theo loại
const KIND = {
  person:  { speed: 2.6, turn: 7, accel: 6 },
  animal:  { speed: 4, turn: 4, accel: 4 },
  vehicle: { speed: 14, turn: 1.1, accel: 5 },
  building: { speed: 0, turn: 0, accel: 0 },
};
// Máu, tầm nhìn (m), biểu tượng mặc định
const HP = { person: 60, animal: 120, vehicle: 400, building: 600 };
const SIGHT = { person: 45, animal: 60, vehicle: 80, building: 40 };
// Tốc độ chạy từng loài (m/s, đã thu nhỏ cho vừa bản đồ): săn mồi chạy nước rút nhanh, voi / tê giác chậm mà khoẻ
const ANIMAL_SPEED = {
  lion: 6.5, tiger: 6.5, leopard: 7.5, wolf: 7, fox: 6, elephant: 3.6, rhino: 5, hippo: 3.8, bear: 4.5, giraffe: 5,
  zebra: 6.2, antelope: 7.2, deer: 6.8, boar: 4.8, buffalo: 5, camel: 4.5, ostrich: 8, kangaroo: 6, monkey: 4, crocodile: 2.5,
};
const ANIMAL_HP = { lion: 160, tiger: 170, leopard: 120, wolf: 90, fox: 50, elephant: 420, rhino: 320, hippo: 300, bear: 220, giraffe: 200, zebra: 110, antelope: 70, deer: 80, boar: 100, horse: 120, buffalo: 220, cow: 140, ostrich: 70 };
const ICONS = {
  lion: "🦁", tiger: "🐯", leopard: "🐆", antelope: "🐐", boar: "🐗", ostrich: "🦤", wolf: "🐺", fox: "🦊", elephant: "🐘", rhino: "🦏", hippo: "🦛", bear: "🐻", giraffe: "🦒", zebra: "🦓",
  deer: "🦌", horse: "🐴", buffalo: "🐃", cow: "🐄", monkey: "🐒", gorilla: "🦍", crocodile: "🐊", kangaroo: "🦘", camel: "🐪", panda: "🐼",
  police: "🚓", box: "🚚", tow: "🛻", ambulance: "🚑", fire: "🚒", bus: "🚌", taxi: "🚕", jeep: "🚙",
};
const iconOf = (obj, kind) => ICONS[obj.userData.type] || ICONS[obj.userData.key] || ICONS[obj.userData.item?.key] || ({ person: "🧑", animal: "🐾", vehicle: "🚗" })[kind];

// Vòng sáng dưới chân quân được chọn (xanh = quân mình)
function makeRing(r, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r * 1.1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  m.visible = false;
  return m;
}

// Đĩa màu luôn hiện dưới chân để nhận ra phe từ xa: xanh dương = quân mình, đỏ = địch / thú dữ, vàng = con mồi (army.setMark)
export const MARK = { player: 0x2f8cff, enemy: 0xff3b3b, prey: 0xffd23f };
// màu đĩa riêng cho từng phe (tộc máy: màu bộ tộc) - map tự điền: OWNER_MARK.ai1 = 0xd9480f
export const OWNER_MARK = {};
const markOf = (owner) => OWNER_MARK[owner] ?? (owner === "player" ? MARK.player : MARK.enemy);
// Phe làng: "player" (mình) và các tộc máy "ai1", "ai2", "ai3" (ai_tribe.js) - các làng đánh nhau, cùng đánh bầy địch / trùm
export const isVillage = (owner) => owner === "player" || (typeof owner === "string" && owner.startsWith("ai"));
const markGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), markMats = new Map();
const markMat = (c) => markMats.get(c) ?? markMats.set(c, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false })).get(c);
function makeMark(r, color) {
  const m = new THREE.Mesh(markGeo, markMat(color));
  m.scale.setScalar(r);
  m.renderOrder = 1;
  return m;
}

export function createUnits({ scene, nav, heightAt = () => 0 }) {
  const list = [];
  let selected = [];
  const api = { onChange: null };

  function add(obj, { kind = "person", speed = null, seats = 0, owner = "player", radius = null, name = null, icon = null, hp = null, sight = null } = {}) {
    const root = kind === "vehicle" ? obj.parent : obj, B = kind === "building";                 // xe: di chuyển cả group cha (xe được căn giữa trong đó)
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
    // (hộp bao của thú có thể gồm cả hiệu ứng hơi thở / lông bay -> giới hạn bán kính)
    const r = radius ?? (B ? Math.max(size.x, size.z) / 2 : null) ?? Math.max(0.45, kind === "vehicle" ? Math.min(size.x, size.z) / 2 + 0.3 : Math.min(kind === "animal" ? 2.2 : 0.6, Math.max(size.x, size.z) / 2));
    const K = KIND[kind];
    const u = {
      obj, root, kind, owner, r, seats, passengers: [], inside: null,
      speed: speed ?? (kind === "animal" ? ANIMAL_SPEED[obj.userData.type] : null) ?? K.speed, turn: K.turn * (kind === "animal" ? 1.4 : 1), accel: K.accel, boost: 1,
      name: name ?? obj.userData.vi ?? obj.userData.item?.vi ?? kind,
      path: [], v: 0, task: null, ground: root.position.y,
      lift: kind === "person" ? root.position.y - heightAt(root.position.x, root.position.z) : 0,   // người: gốc ở hông (cao hơn mặt đất)
      ring: makeRing(kind === "vehicle" ? Math.max(size.x, size.z) / 2 + 0.4 : r + (B ? 0.8 : 0.3), owner === "player" ? 0xffffff : 0xff4d4d),
      mark: makeMark(kind === "vehicle" ? Math.max(size.x, size.z) / 2 + 0.2 : r + 0.1, markOf(owner)),
      markColor: markOf(owner),
      stuck: 0, goal: null,
      icon: icon ?? iconOf(obj, kind), sight: sight ?? SIGHT[kind], dead: false, target: null,
    };
    u.maxHp = u.hp = hp ?? (kind === "animal" ? ANIMAL_HP[obj.userData.type] : null) ?? HP[kind];
    if (!Number.isFinite(u.speed)) u.speed = K.speed;
    root.rotation.order = "YXZ";                                       // quay đầu (y) trước, rồi nghiêng / ngã theo thân (combat.js)
    scene.add(u.ring, u.mark);
    if (B) { u.mark.visible = false; u.ring.position.set(root.position.x, root.position.y + 0.2, root.position.z); }
    obj.userData.unit = u;
    list.push(u);
    return u;
  }

  const unitOf = (o) => { while (o) { if (o.userData?.unit) return o.userData.unit; o = o.parent; } return null; };

  function select(units) {
    selected.forEach((u) => { u.ring.visible = false; });
    selected = units.filter((u) => !u.inside && !u.dead);
    selected.forEach((u) => { u.ring.visible = true; });
    api.onChange && api.onChange(selected);
  }

  // ---------- Ra lệnh đi: 1 đường chung cho cả nhóm + mỗi con 1 ô trong đội hình ở cuối ----------
  function formation(units, target, from) {
    const n = units.length, cols = Math.ceil(Math.sqrt(n));
    const sp = Math.max(2.4, 2 * Math.max(...units.map((u) => u.r)) + 1.2);
    const dir = new THREE.Vector3().subVectors(target, from).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    // xe to đứng trước, người / thú đứng sau
    const order = [...units].sort((a, b) => b.r - a.r);
    const slots = new Map();
    order.forEach((u, i) => {
      const row = Math.floor(i / cols), col = i % cols, rowN = Math.min(cols, n - row * cols);
      const p = target.clone().addScaledVector(side, (col - (rowN - 1) / 2) * sp).addScaledVector(dir, -row * sp);
      slots.set(u, p);
    });
    return slots;
  }

  function findPath(from, to, r) {
    if (!nav) return [to.clone()];
    return nav.findPath(from, to, Math.min(r, 3)) || [to.clone()];
  }

  function moveTo(units, point, { task = null } = {}) {
    units = units.filter((u) => !u.inside && !u.dead && u.kind !== "building");
    if (!units.length) return;
    const from = new THREE.Vector3();
    units.forEach((u) => from.add(u.root.position));
    from.divideScalar(units.length).setY(0);
    const slots = formation(units, point, from);
    const maxR = Math.max(...units.map((u) => u.r));
    const shared = findPath(from, point, maxR);
    units.forEach((u) => {
      const slot = slots.get(u);
      const far = u.root.position.distanceTo(from) > 30;              // đứng xa nhóm -> tự tìm đường riêng
      const end = nav && nav.isBlocked(slot.x, slot.z) ? point : slot;     // ô đội hình rơi vào nhà / rào -> đứng ở điểm bấm
      const p = u.flying || u.lane ? [end] : far ? findPath(u.root.position, end, u.r) : [...shared.slice(0, -1), end];
      u.path = p.map((q) => q.clone());
      u.goal = end.clone();
      u.task = task;
      u.target = null;
      u.stuck = 0;
    });
  }

  // 1 quân đi tới 1 điểm (đuổi theo mục tiêu, chạy trốn...) - không đổi lệnh tấn công đang có
  function goTo(u, point) {
    u.path = u.flying || u.lane ? [new THREE.Vector3(point.x, 0, point.z)] : findPath(u.root.position, point, u.r);   // bay: thẳng tới luôn
    u.goal = point.clone ? point.clone() : new THREE.Vector3(point.x, 0, point.z);
    u.stuck = 0;
  }

  function remove(u) {
    const i = list.indexOf(u);
    if (i >= 0) list.splice(i, 1);
    if (selected.includes(u)) select(selected.filter((s) => s !== u));
    u.ring.removeFromParent();
    u.mark.removeFromParent();
    if (u.bar) u.bar.g.removeFromParent();
    u.root.removeFromParent();
  }

  function stop(units) {
    units.forEach((u) => { u.path = []; u.task = null; u.goal = null; u.stuck = 0; u.target = null; });
  }

  // ---------- Lên / xuống xe ----------
  function board(people, vehicle) {
    const free = vehicle.seats - vehicle.passengers.length;
    const go = people.filter((u) => u.kind === "person" && !u.inside).slice(0, Math.max(0, free));
    go.forEach((u) => {
      u.path = findPath(u.root.position, vehicle.root.position, u.r);
      u.goal = vehicle.root.position.clone();
      u.task = { board: vehicle };
      u.stuck = 0;
    });
    return go.length;
  }
  function enter(u, vehicle) {
    if (vehicle.passengers.length >= vehicle.seats) { u.task = null; return; }
    u.inside = vehicle;
    u.root.visible = false;
    u.ring.visible = false;
    u.path = []; u.task = null; u.v = 0;
    vehicle.passengers.push(u);
    if (selected.includes(u)) select(selected.filter((s) => s !== u));
    else api.onChange && api.onChange(selected);
  }
  function unload(vehicle) {
    const out = vehicle.passengers.splice(0);
    const rp = vehicle.root.position, h = vehicle.root.rotation.y;
    const fx = Math.cos(h), fz = -Math.sin(h), sx = -fz, sz = fx;
    out.forEach((u, i) => {
      // đứng thành hàng bên hông xe (phía phải), lệch dọc theo thân xe
      let x = rp.x, z = rp.z;
      for (let k = 0; k < 24; k++) {                                   // thử bên phải, bên trái, rồi xa dần cho tới chỗ trống
        const along = (i - (out.length - 1) / 2) * 1.3, side = k % 2 ? -1 : 1, off = (vehicle.r + 1.2 + Math.floor(k / 2) * 1.3) * side;
        const tx = rp.x + fx * along + sx * off, tz = rp.z + fz * along + sz * off;
        if (!nav || !nav.isBlocked(tx, tz)) { x = tx; z = tz; break; }
      }
      u.inside = null;
      u.root.visible = true;
      u.root.position.set(x, heightAt(x, z) + u.lift, z);
      u.ground = heightAt(x, z);
      u.root.rotation.y = h - Math.PI / 2;
    });
    api.onChange && api.onChange(selected);
    return out;
  }

  // ---------- Mỗi khung hình: đi theo đường, quay đầu từ từ, né nhau, bám mặt đất ----------
  function step(u, dt, t) {
    const R = u.root, P = R.position;
    if (u.inside || u.dead) u.mark.visible = false;
    if (u.inside) {                                                   // ngồi trong xe: đi theo xe
      P.copy(u.inside.root.position);
      return;
    }
    if (u.dead && !u.held && u.obj.userData.onDie) u.obj.userData.update?.(dt, t);   // quân tự có động tác ngã (người heo, quái): vẫn chạy động tác sau khi chết - cả khi đang khuất trong sương (trước đây chết lúc bị sương che thì đứng im rồi lún)
    if (u.dead || u.held) return;                                     // đã ngã (combat.js lo động tác ngã) · đang bị điều khiển hẳn từ ngoài
    if (u.kind === "building") { u.mark.visible = false; u.obj.userData.update && u.obj.userData.update(dt, t); return; }
    let want = 0;
    if (u.stunT > 0) u.stunT -= dt;
    if (u.slowT > 0) u.slowT -= dt;
    if (!u.drive && u.path.length && !(u.stunT > 0)) {               // lái tay: đường đi (nếu có) để người lái tự đọc
      const w = u.path[0], dx = w.x - P.x, dz = w.z - P.z, dist = Math.hypot(dx, dz);
      const last = u.path.length === 1;
      if (u.task?.board && Math.hypot(u.task.board.root.position.x - P.x, u.task.board.root.position.z - P.z) < u.task.board.r + 1.5) { enter(u, u.task.board); return; }
      if (dist < (last ? 0.4 : Math.max(1.5, u.r))) u.path.shift();
      else {
        const diff = wrap(Math.atan2(-dz, dx) - R.rotation.y);
        R.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * u.turn * (u.kind === "vehicle" ? Math.min(1, 0.25 + u.v / 6) : 1));
        const align = Math.abs(diff);
        want = u.kind === "vehicle" ? Math.max(0.25, 1 - align / 1.2) : align > 1.3 ? 0.15 : 1;
        if (last) want = Math.min(want, dist / (u.kind === "vehicle" ? 12 : 2) + 0.15);   // tới gần thì chậm lại
      }
    }
    if (u.drive) u.v = u.stunT > 0 ? 0 : u.drive.speed * (u.slowT > 0 ? u.slow ?? 0.5 : 1);
    else u.v += (want * u.speed * u.boost * (u.slowT > 0 ? u.slow ?? 0.5 : 1) - u.v) * Math.min(1, dt * u.accel);
    if (u.v < 0.02 && !u.path.length) u.v = 0;
    let mx = u.drive ? u.drive.x * u.v * dt : Math.cos(R.rotation.y) * u.v * dt, mz = u.drive ? u.drive.z * u.v * dt : -Math.sin(R.rotation.y) * u.v * dt;
    // Né nhau: đẩy ra khỏi quân khác đang chồng lên (xe nặng ít bị đẩy) - chỉ xét quân trong 9 ô lưới quanh mình (lưới dựng 1 lần / khung ở update)
    const tS = performance.now();
    if (!u.flying) {
      const gx = Math.floor(P.x / CELL), gz = Math.floor(P.z / CELL);
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
        const cell = grid.get(ix * 73856093 ^ iz * 19349663); if (!cell) continue;
        for (const o of cell) {
          if (o === u || !o.lane !== !u.lane) continue;                // trên tường / dưới đất: không chen nhau (nhà, xác, người bay, trong xe: không vào lưới)
          const ox = P.x - o.root.position.x, oz = P.z - o.root.position.z, min = u.r + o.r;
          if (Math.abs(ox) >= min || Math.abs(oz) >= min) continue;
          const d = Math.hypot(ox, oz);
          if (d < min && d > 1e-3) {
            const push = (min - d) * Math.min(1, dt * 4) * (u.kind === "vehicle" && o.kind !== "vehicle" ? 0.1 : 1);
            mx += (ox / d) * push; mz += (oz / d) * push;
          }
        }
      }
    }
    prof.sep += performance.now() - tS;
    const free = (x, z) => u.lane ? u.lane.free(x, z) || !u.lane.free(P.x, P.z) : u.flying || !nav || !nav.isBlocked(x, z) || nav.isBlocked(P.x, P.z);   // đang đứng trong chỗ chặn thì cho đi ra
    let moved = 0;
    if (Math.abs(mx) + Math.abs(mz) > 1e-5) {
      if (free(P.x + mx, P.z + mz)) { P.x += mx; P.z += mz; moved = Math.hypot(mx, mz); }
      else if (free(P.x + mx, P.z)) { P.x += mx; moved = Math.abs(mx); }          // trượt dọc theo vật cản
      else if (free(P.x, P.z + mz)) { P.z += mz; moved = Math.abs(mz); }
      if (u.kind === "vehicle" && moved) rollWheels(u.obj, moved);
    }
    if (u.path.length && want > 0.2) {
      u.stuck = moved < u.speed * dt * 0.2 ? u.stuck + dt : Math.max(0, u.stuck - dt);
      if (u.stuck > 1.2 && u.goal && !u.flying && !u.lane && pathBudget > 0) {               // kẹt hơn 1 giây: tìm đường mới từ chỗ đang đứng (tối đa 2 con / khung, con khác đợi khung sau)
        u.stuck = 0; pathBudget--;
        const tP = performance.now();
        u.path = findPath(P, u.goal, u.r);
        prof.path += performance.now() - tP; prof.paths++;
        if (u.kind === "vehicle") u.v = 0;
      }
    }
    u.ground += ((u.lane ? u.lane.height(P.x, P.z) : heightAt(P.x, P.z)) - u.ground) * Math.min(1, dt * 22);   // bám đất nhanh (lên dốc không lún), vẫn đủ mượt khi bước lên bậc
    P.y = u.ground + u.lift + (u.air ?? 0);
    u.ring.position.set(P.x, u.ground + 0.15, P.z);
    u.mark.position.set(P.x, u.ground + 0.1, P.z);
    u.mark.visible = R.visible;                                        // quân lạ trong sương mù (combat.js ẩn) thì đĩa cũng ẩn
    // Cử động theo tốc độ
    const ud = u.obj.userData;
    if (u.kind === "person") {
      const pose = u.v > 0.3 ? "walk" : u.pose || "stand";                 // u.pose: combat.js đặt "aim" khi đang đánh
      if (ud.poseName !== pose) ud.setPose(pose);
    } else if (u.kind === "animal") ud.move = u.v < 0.05 ? 0 : Math.min(1.8, u.v / 2.2);       // > 1.2 là chạy (chân bước kiểu phi)
    // động tác: khuất trong sương mù thì bỏ; xa máy quay thì cập nhật thưa (dồn dt lại), lệch khung theo từng con cho đều
    if (R.visible && ud.update) {
      u.animDt = (u.animDt ?? 0) + dt;
      let every = 1;
      if (api.camPos) { const cx = P.x - api.camPos.x, cz = P.z - api.camPos.z, d2 = cx * cx + cz * cz;
        every = d2 < 45 * 45 ? 1 : d2 < 90 * 90 ? 2 : d2 < 160 * 160 ? 4 : 8; }
      if (every === 1 || (frame + (u.animSlot ??= (Math.random() * 8) | 0)) % every === 0) {
        const tA = performance.now(); ud.update(Math.min(u.animDt, 0.25), t); prof.anim += performance.now() - tA; prof.anims++;
        u.animDt = 0;
      }
    } else u.animDt = 0;
  }
  // ---- lưới ô vuông cho né nhau + đo từng phần (F3: game.js đọc army.prof) ----
  const CELL = 4, grid = new Map(), prof = { sep: 0, path: 0, paths: 0, anim: 0, anims: 0 };
  let frame = 0, pathBudget = 2;
  function buildGrid() {
    for (const c of grid.values()) c.length = 0;
    for (const o of list) {
      if (o.inside || o.dead || o.kind === "building" || o.flying) continue;
      const k = Math.floor(o.root.position.x / CELL) * 73856093 ^ Math.floor(o.root.position.z / CELL) * 19349663;
      let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(o);
    }
    if (grid.size > 4000) for (const [k, c] of grid) if (!c.length) grid.delete(k);   // dọn ô rỗng thỉnh thoảng
  }

  Object.assign(api, {
    setMark(u, color) { u.markColor = color; u.mark.material = markMat(color); },
    list, add, remove, select, unitOf, moveTo, goTo, stop, board, unload,
    update(dt, t) { const h = Math.min(dt, 0.05); frame++; pathBudget = 2; buildGrid(); list.forEach((u) => step(u, h, t)); },
    prof,                                                               // ms cộng dồn: sep (né nhau) · path + paths (tìm đường lại khi kẹt) · anim + anims (động tác) - game.js đọc rồi xoá về 0
    camPos: null,                                                       // vị trí máy quay (Vector3) -> động tác quân xa cập nhật thưa
  });
  Object.defineProperty(api, "selected", { get: () => selected });
  return api;
}
