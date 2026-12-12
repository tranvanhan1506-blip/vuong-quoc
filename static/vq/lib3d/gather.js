// Khai thác tài nguyên kiểu Warcraft / AoE cho nông dân (units.js):
//   đi tới chỗ khai thác -> làm việc (chặt, đào, gặt, xẻ thịt) -> vác về kho gần nhất -> quay lại, hết thì tìm chỗ cùng loại gần đó.
//   const gather = createGather({ units, scene, nav, heightAt, bank });
//   gather.addNode(kind, obj, { amount })   kind: "tree" (gỗ) | "gold" | "stone" | "field" (ruộng: gieo -> mọc -> chín -> gặt) | "carcass" (xác thú: thịt)
//   gather.addCarcass(deadUnit, amount)     -> thú bị hạ thành chỗ xẻ thịt (combat.js giữ xác tới khi xẻ hết)
//   gather.addDropoff(obj, r) / removeDropoff(obj)   -> nhà chính, kho: nơi nộp đồ
//   gather.assign(workers, node) -> số người nhận việc · gather.nodeOf(object3D) -> node | null
//   gather.update(dt, t) mỗi khung hình (sau units.update) · gather.info(u) -> chữ mô tả việc đang làm
//   Nông dân nhận việc: u.task = { gather: node } - ra lệnh khác (đi, đánh) là bỏ việc; bị đánh thì đánh trả xong làm tiếp.
//   Nhiều phe (làng mình + tộc máy): bank có thể là hàm (owner) => kho của phe đó; addDropoff(obj, r, owner) -> nông dân chỉ nộp vào kho phe mình
//   Tu tiên: "herb" (bãi linh thảo hoang), "spirit" (linh mạch: linh thạch); ruộng linh thảo = addNode("field", obj, { res: "herb", grow: 90, crop: 12 })
//   growMul(owner) -> ruộng của phe đó mọc nhanh gấp mấy (bình nhỏ màu xanh) · rateMul(owner, res) -> khai thác nhanh gấp mấy (bộ tộc)
import { THREE } from "../../lib3d/core.js";
import { bundle } from "./resources.js";

export const NODE = {
  tree:    { res: "wood",  rate: 0.9, verb: "Chặt gỗ",  icon: "🌲" },
  gold:    { res: "gold",  rate: 0.6, verb: "Đào vàng", icon: "💰" },
  stone:   { res: "stone", rate: 0.7, verb: "Đục đá",   icon: "⛰️" },
  field:   { res: "food",  rate: 1.1, verb: "Làm ruộng", icon: "🌾", max: 2 },
  carcass: { res: "food",  rate: 1.6, verb: "Xẻ thịt",  icon: "🍖" },
  herb:    { res: "herb",  rate: 0.12, verb: "Hái linh thảo", icon: "🌿" },
  spirit:  { res: "spirit", rate: 0.25, verb: "Đào linh thạch", icon: "💎" },
};
const CAP = 10;                      // mỗi chuyến vác tối đa (linh thảo, linh thạch: 3)
const capOf = (res) => (res === "herb" || res === "spirit" ? 3 : CAP);
const FIELD = { sow: 6, grow: 40, crop: 150 };   // gieo (giây, cần người) · mọc (giây) · lượng thóc mỗi vụ

// nông dân nam / nữ (u.gender, production.js): nam giỏi gỗ / mỏ / thịt, nữ giỏi ruộng / thuốc (+25%, trái nghề -40%) - nhóm lẫn thì tự chia (assign)
const GOOD_F = new Set(["field", "herb"]);
export const jobMul = (u, kind) => (!u?.gender ? 1 : (u.gender === "f") === GOOD_F.has(kind) ? 1.25 : 0.6);
export function createGather({ units, scene, nav = null, heightAt, bank, onChange = null, growMul = () => 1, rateMul = () => 1 }) {
  const nodes = [], drops = [];
  const bankOf = (u) => (typeof bank === "function" ? bank(u.owner) : bank);
  const V = new THREE.Vector3();

  function addNode(kind, obj, { amount = 300, r = obj.userData.radius ?? 1, owner = null, res = null, grow = FIELD.grow, crop = FIELD.crop } = {}) {
    const n = { kind, ...NODE[kind], obj, x: obj.position.x, z: obj.position.z, r, amount, max: amount, workers: new Set(), owner };
    if (kind === "field") Object.assign(n, { state: "bare", t: 0, amount: 0, max: crop, size: obj.userData.size, grow });
    if (res) { n.res = res; if (res === "herb") { n.rate = 0.3; n.icon = "🌿"; n.verb = "Trồng linh thảo"; } }
    obj.userData.node = n;
    nodes.push(n);
    return n;
  }
  function addCarcass(u, amount) {
    u.hold = true;                                            // combat.js giữ xác, không cho chìm
    const n = addNode("carcass", u.root, { amount, r: u.r });
    n.unit = u;
    return n;
  }
  const addDropoff = (obj, r, owner = "player") => { drops.push({ obj, r, owner }); };
  const removeDropoff = (obj) => { const i = drops.findIndex((d) => d.obj === obj); if (i >= 0) drops.splice(i, 1); };
  const nodeOf = (o) => { while (o) { if (o.userData?.node && nodes.includes(o.userData.node)) return o.userData.node; o = o.parent; } return null; };

  // Chỗ đứng làm việc: ruộng thì 1 điểm trong ruộng; còn lại đứng quanh mép, xoay theo hướng người tới + lệch theo thứ tự
  function standAt(n, u, k = 0) {
    const P = u.root.position;
    if (n.kind === "field") {
      const [w, d] = n.size, a = n.obj.rotation.y, lx = (Math.random() - 0.5) * (w - 2), lz = (Math.random() - 0.5) * (d - 2);
      return new THREE.Vector3(n.x + lx * Math.cos(a) + lz * Math.sin(a), 0, n.z - lx * Math.sin(a) + lz * Math.cos(a));
    }
    const a = Math.atan2(P.z - n.z, P.x - n.x) + k * 0.55, d = n.r + u.r + 0.4;
    return new THREE.Vector3(n.x + Math.cos(a) * d, 0, n.z + Math.sin(a) * d);
  }
  const free = (n) => n.amount > 0 || (n.kind === "field");
  const room = (n) => !n.max || n.kind !== "field" || n.workers.size < NODE.field.max;

  // nhóm có cả nam lẫn nữ: người trái nghề với nút được bấm đi làm việc sở trường gần nhất (nữ -> ruộng còn chỗ / linh thảo, nam -> cây);
  // không có thì làm luôn việc được bấm (chậm hơn). Nhóm toàn nam hoặc toàn nữ: nghe lệnh.
  function altFor(u, node) {
    const wantF = u.gender === "f";
    let best = null, bd = 70;
    for (const n of nodes) {
      if (!free(n) || (wantF ? !GOOD_F.has(n.kind) : n.kind !== "tree")) continue;
      if (n.kind === "field" && (n.owner !== u.owner || !room(n))) continue;
      const d = Math.hypot(n.x - node.x, n.z - node.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function assign(workers, node) {
    let k = 0;
    const ppl = workers.filter((u) => u.kind === "person" && !u.dead && !u.inside && u.role === "farmer");
    const mixed = ppl.some((u) => u.gender === "f") && ppl.some((u) => u.gender === "m");
    workers.forEach((u) => {
      if (u.kind !== "person" || u.dead || u.inside || u.role !== "farmer") return;
      let n = node;
      if (mixed && jobMul(u, node.kind) < 1) { const m = altFor(u, node); if (m) { start(u, m, m.workers.size); k++; return; } }
      if (n.kind === "field" && !room(n)) n = nearest(n.kind, n, u, true) || n;   // ruộng đủ người -> sang ruộng bên cạnh
      start(u, n, k++);
    });
    onChange && onChange();
    return k;
  }
  function start(u, n, k = 0) {
    stop(u);
    u.task = { gather: n };
    u.target = null;
    u.job = { node: n, phase: "go", carry: u.job?.carry ?? 0, res: u.job?.res ?? null, at: standAt(n, u, k), t: 0 };
    n.workers.add(u);
    units.goTo(u, u.job.at);
  }
  function stop(u) {
    if (u.job) u.job.node.workers.delete(u);
    u.job = null;
    showCarry(u, null);
    tool(u, false);
    const ud = u.obj.userData;
    ud.setPose && ud.setPose(ud.poseName || "stand");          // tay về tư thế thường
  }
  // nút gần nhất cùng loại (trong 60m)
  function nearest(kind, from, u, needRoom = false) {
    let best = null, bd = 60;
    for (const n of nodes) {
      if (n === from || n.kind !== kind || !free(n) || (needRoom && !room(n))) continue;
      const d = Math.hypot(n.x - from.x, n.z - from.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function nearestDrop(u) {
    const P = u.root.position;
    let best = null, bd = Infinity;
    for (const d of drops) {
      if (d.owner !== u.owner) continue;
      const dd = Math.hypot(d.obj.position.x - P.x, d.obj.position.z - P.z) - d.r;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  }

  // ---------- Bó đồ trên vai + động tác ----------
  function showCarry(u, res) {
    const ud = u.obj.userData;
    if (ud.setCarry) return ud.setCarry(res);                   // nông dân Mixamo: bó đồ có sẵn trong lưới
    ud.carryMesh ??= {};
    for (const k in ud.carryMesh) ud.carryMesh[k].visible = false;
    if (!res) return;
    if (!ud.carryMesh[res]) {
      const b = bundle(res), S = ud.legLen / 0.972;
      b.position.set(-0.1 * S, 0.62 * S, 0.17 * S);
      b.scale.setScalar(S);
      u.obj.add(b);
      ud.carryMesh[res] = b;
    }
    ud.carryMesh[res].visible = true;
  }
  function tool(u, working) {
    const w = u.obj.userData.weapon;
    if (w) w.mesh.visible = !working;                         // đang làm thì cất vũ khí
  }
  function swing(u, t, kind) {
    if (u.obj.userData.work) return u.obj.userData.work(kind === "field" && u.job?.node?.res === "herb" ? "herb" : kind);   // nông dân Mixamo: động tác + dụng cụ
    const A = u.obj.userData.arms;
    if (!A) return;
    const s = Math.sin(t * (kind === "field" ? 5 : 8));
    if (kind === "field") { A[0].sh.rotation.z = 0.6 + s * 0.3; A[1].sh.rotation.z = 0.6 - s * 0.3; A[0].el.rotation.z = A[1].el.rotation.z = 0.5; }
    else { A[0].sh.rotation.z = A[1].sh.rotation.z = 1.5 + s * 0.9; A[0].el.rotation.z = A[1].el.rotation.z = 0.3 - s * 0.3; }
  }
  const faceTo = (u, x, z) => { u.root.rotation.y = Math.atan2(-(z - u.root.position.z), x - u.root.position.x); };

  // ---------- Hết chỗ khai thác ----------
  function deplete(n) {
    const i = nodes.indexOf(n);
    if (i >= 0) nodes.splice(i, 1);
    if (n.kind === "tree") { n.falling = 0; fallen.push(n); }
    if (n.kind === "carcass" && n.unit) n.unit.hold = false;
    n.obj.userData.setAmount?.(0);
    const next = [...n.workers];
    n.workers.clear();
    next.forEach((u) => {
      const m = nearest(n.kind === "carcass" ? "carcass" : n.kind, n, u);
      if (m) { const c = u.job.carry, r = u.job.res; start(u, m); u.job.carry = c; u.job.res = r; if (c) showCarry(u, r === "food" && n.kind === "carcass" ? "meat" : r); }
      else if (u.job.carry > 0) { u.job.node = n; u.job.phase = "back"; u.job.last = true; goDrop(u); }
      else { stop(u); u.task = null; }
    });
  }
  const fallen = [];

  function goDrop(u) {
    const d = nearestDrop(u);
    if (!d) { u.job.phase = "wait"; return; }
    u.job.drop = d;
    const P = u.root.position, a = Math.atan2(P.z - d.obj.position.z, P.x - d.obj.position.x);
    units.goTo(u, V.set(d.obj.position.x + Math.cos(a) * (d.r + 1.2), 0, d.obj.position.z + Math.sin(a) * (d.r + 1.2)));
  }

  // ---------- Mỗi khung hình ----------
  function update(dt, t) {
    // ruộng tự mọc
    for (const n of nodes) {
      if (n.kind !== "field") continue;
      if (n.state === "grow") {
        n.t += dt * growMul(n.owner);
        if (n.t >= n.grow) { n.state = "ripe"; n.amount = n.max; }
        n.obj.userData.setCrop(Math.min(1, n.t / n.grow), n.state === "ripe", 1);
      }
    }
    for (const u of units.list) {
      const J = u.job;
      if (!J) continue;
      if (u.dead || u.inside || u.task?.gather !== J.node) { stop(u); continue; }   // có lệnh mới -> bỏ việc
      if (u.target || u.act) { tool(u, false); continue; }                // đang đánh nhau: làm tiếp sau
      const n = J.node, P = u.root.position;
      if (J.phase === "go") {
        const near = Math.hypot(J.at.x - P.x, J.at.z - P.z) < 1.1 || (!u.path.length && Math.hypot(n.x - P.x, n.z - P.z) < n.r + u.r + 3.5);
        if (near) { J.phase = "work"; u.path = []; }
        else if (!u.path.length) units.goTo(u, J.at);
        continue;
      }
      if (J.phase === "work") {
        if (n.kind !== "field" || n.state !== "ripe") faceTo(u, n.x, n.z);
        tool(u, true);
        swing(u, t + u.r * 7, n.kind);
        if (n.kind === "field" && n.state !== "ripe") {
          if (n.state === "bare") {                                   // gieo hạt
            n.t += dt * jobMul(u, "field");
            n.obj.userData.setCrop(0.05, false, Math.min(1, n.t / FIELD.sow));
            if (n.t >= FIELD.sow) { n.state = "grow"; n.t = 0; }
          }
          if (J.carry > 0 && n.state !== "ripe") { J.phase = "back"; tool(u, false); goDrop(u); }   // đợi lúa chín thì mang thóc đang có về trước
          continue;
        }
        const res = n.res;
        if (J.res && J.res !== res && J.carry > 0) J.carry = 0;   // đổi việc: bỏ đồ cũ
        J.res = res;
        const take = Math.min(dt * n.rate * rateMul(u.owner, res) * jobMul(u, n.kind), n.amount, capOf(res) - J.carry);
        J.carry += take; n.amount -= take;
        if (n.kind === "field") n.obj.userData.setCrop(1, true, n.amount / n.max);
        else n.obj.userData.setAmount?.(n.amount / n.max);
        if (n.amount <= 0.001) {
          if (n.kind === "field") { n.state = "bare"; n.t = 0; n.amount = 0; n.obj.userData.setCrop(0, false, 0); }
          else { tool(u, false); showCarry(u, n.kind === "carcass" ? "meat" : res); deplete(n); continue; }
        }
        if (J.carry >= capOf(res) - 1e-6 || (n.kind === "field" && n.state === "bare" && J.carry > 0)) {
          tool(u, false);
          showCarry(u, n.kind === "carcass" ? "meat" : res);
          J.phase = "back";
          goDrop(u);
        }
        continue;
      }
      if (J.phase === "back" || J.phase === "wait") {
        if (J.phase === "wait") { if (drops.some((d) => d.owner === u.owner)) { J.phase = "back"; goDrop(u); } continue; }
        const d = J.drop;
        if (!d || !drops.includes(d)) { goDrop(u); continue; }
        const dist = Math.hypot(d.obj.position.x - P.x, d.obj.position.z - P.z);
        if (dist < d.r + 2.2 || (!u.path.length && dist < d.r + 8)) {   // (sát nhà thì ô bị chặn: đứng gần nhất có thể là được)
          if (J.carry > 0) bankOf(u).add(J.res, J.res === "herb" || J.res === "spirit" ? Math.max(1, Math.round(J.carry)) : Math.round(J.carry));
          J.carry = 0;
          showCarry(u, null);
          if (J.last || !nodes.includes(n)) { stop(u); u.task = null; continue; }
          J.phase = "go";
          J.at = standAt(n, u);
          units.goTo(u, J.at);
        } else if (!u.path.length) goDrop(u);
      }
    }
    // cây đổ: ngã nghiêng 1,5 giây, nằm 15 giây rồi chìm
    for (let i = fallen.length - 1; i >= 0; i--) {
      const n = fallen[i];
      n.falling += dt;
      const k = Math.min(1, n.falling / 1.5);
      n.obj.rotation.z = k * k * Math.PI / 2 * 0.95;
      if (n.falling > 15) n.obj.position.y -= dt * 0.5;
      if (n.falling > 20) { n.obj.removeFromParent(); fallen.splice(i, 1); }   // gốc cây vẫn chặn đường (khỏi tính lại cả bản đồ đường đi -> không khựng)
    }
  }

  function removeNode(n) {
    const i = nodes.indexOf(n);
    if (i >= 0) nodes.splice(i, 1);
    [...n.workers].forEach((u) => { stop(u); u.task = null; });
    n.workers.clear();
  }
  function fieldInfo(n) {
    if (n.state === "bare") return n.t > 0 ? `🌱 Đang gieo ${Math.round((n.t / FIELD.sow) * 100)}%` : "🌾 Ruộng trống · cần nông dân gieo hạt";
    const herb = n.res === "herb", what = herb ? "🌿 Linh thảo" : "🌾 Lúa";
    if (n.state === "grow") return `${what} đang lớn ${Math.round((n.t / n.grow) * 100)}%${growMul(n.owner) > 1 ? " · 🏺 bình xanh: mọc nhanh x" + growMul(n.owner) : ""}`;
    return `${what} chín · còn ${Math.ceil(n.amount)} ${herb ? "🌿" : "🍖"} · ${n.workers.size} người làm`;
  }

  function info(u) {
    const J = u.job;
    if (!J) return null;
    const n = J.node, carry = J.carry >= 1 ? ` · mang ${Math.floor(J.carry)}/${capOf(J.res)} ${NODE[n.kind].icon}` : "";
    if (J.phase === "back") return `🎒 Đang mang về kho${carry}`;
    if (n.kind === "field" && n.state !== "ripe") return n.state === "bare" ? `🌱 Đang gieo hạt (${Math.round((n.t / FIELD.sow) * 100)}%)` : `🌾 Đang lớn (${Math.round((n.t / n.grow) * 100)}%) · chăm ruộng`;
    return `${n.icon} ${n.verb}${carry} · còn ${Math.ceil(n.amount)}`;
  }

  return { nodes, drops, addNode, addCarcass, addDropoff, removeDropoff, removeNode, assign, nodeOf, update, info, fieldInfo, stop };
}
