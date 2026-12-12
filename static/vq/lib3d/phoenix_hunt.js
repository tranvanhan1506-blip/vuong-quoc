// SĂN + THUẦN HOÁ PHƯỢNG HOÀNG (Hẻm Nanh Heo - tổ trên vành núi lửa). Phượng hoàng là 1 quân "boss" trong units.js -> tướng chém, quân bắn xa bắn trúng.
//   const HUNT = createPhoenixHunt({ PX, stage, units, combat, party, nest: { x, y, z }, center: { x, y, z }, groundAt, notify });
//   Hiền: lượn vòng quanh miệng núi, thỉnh thoảng sà xuống đậu tổ.
//   Quân mình tới gần tổ (< 75 m) hoặc đánh nó -> NỔI GIẬN, xoay vòng 4 đòn nhắm quân gần nhất (ưu tiên tướng đang điều khiển):
//     BỔ NHÀO cào (3,5 m, 70) · CẦU LỬA từ trên không x3 (3 m, 55) · ĐÁP ĐẤT vỗ cánh lửa 7 s (4,5 m, 40 mỗi nhịp - lúc này dễ chém nhất) · bổ nhào
//   Máu xuống 20% (u.minHp - không chết) -> rơi về tổ KIỆT SỨC (không bị đánh nữa). Tướng đang điều khiển đứng gần (< 8 m), GIỮ T 3 giây -> THUẦN HOÁ
//     -> setPhoenixTamed() = đã khuất phục (ván này không gặp lại nữa); thú cưỡi giờ chọn lúc bắt đầu ván (gamepick.js)
//   Kiệt sức 40 s không ai thuần -> HỒI SINH TRONG LỬA (nửa máu) và đánh tiếp. Quân mình bỏ đi xa (> 140 m) -> về hiền, hồi máu dần.
//   HUNT.state · HUNT.unit · HUNT.ph
// TRÙM BAY KHÁC (rồng GLB...): createSkyBoss({ creature, name, icon, hp, power, stage, units, combat, party, nest, center, groundAt, notify, span, onDown })
//   -> cùng bộ đòn, KHÔNG thuần hoá: hết máu thì rơi xuống chết, gọi onDown() (lưu "đã hạ" theo ván)
import { THREE } from "../../lib3d/core.js";
import { createFireballs } from "./fireball.js";
import { setPhoenixTamed } from "./phoenix_mount.js";

const HP = 2600, AGGRO_R = 75, LOSE_R = 140, TAME_T = 3, TAME_R = 8, EXHAUST_T = 40;

export const createSkyBoss = (o) => createPhoenixHunt({ tamable: false, ...o });

// realm: cảnh giới lớn 0..4 (power.js) -> càng cao càng nhiều đòn: Trúc Cơ+ cầu lửa nhiều hơn · Nguyên Anh+ MƯA SAO BĂNG + cuồng bạo khi máu < 40 %
//   · Hóa Thần: LUYỆN NGỤC (đáp đất, 2 vòng lửa lớn lan ra 11 m)
export function createPhoenixHunt({ PX = null, creature = null, name = "Phượng Hoàng Lửa", icon = "🔥", hp = HP, power = 1, tamable = true, onDown = null, onTamed = null, realm = 0, stage, units, combat, party = null, nest, center, groundAt, notify = () => {}, span = 10 }) {
  const scene = stage.scene;
  const ph = creature ?? PX.create({ span }); scene.add(ph.group);
  const short = name.startsWith("Phượng") ? "Phượng hoàng" : name;
  ph.group.position.set(center.x + 80, center.y + 45, center.z);
  const U = units.add(ph.group, { kind: "animal", owner: "boss", name, icon, hp, radius: Math.max(2.2, span * 0.16), sight: 90 });
  U.held = true; U.atk = null; U.minHp = tamable ? Math.round(hp * 0.2) : null; U.h = Math.max(1.6, span * 0.16); U.boss = true; U.ring.visible = false; U.mark.visible = false;
  if (!tamable) U.onDeath = () => { H.state = "down"; tt = 0; notify(`🏆 Đã hạ ${icon} ${name}!`); onDown?.(); };
  ph.group.userData.onHit = () => ph.hit();
  const FB = createFireballs({ scene, groundAt });
  const H = { state: "calm", unit: U, ph, update };
  let tt = 0, ang = 0, calmSt = "circle", mv = null, seq = 0, lose = 0, tame = 0, saidNear = false;
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), tmp = new THREE.Vector3();
  const GP = ph.group.position;

  // ---------- thanh thuần hoá ----------
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;bottom:170px;left:50%;transform:translateX(-50%);z-index:121;width:260px;padding:4px 8px;border-radius:8px;background:#200a04d9;border:1px solid #ff9a3a;color:#ffe2b8;font:12px sans-serif;text-align:center;display:none";
  bar.innerHTML = '<div>🔥 Giữ <b>T</b> để khuất phục phượng hoàng</div><div style="height:8px;margin-top:4px;border-radius:4px;background:#000a;overflow:hidden"><div style="height:100%;width:0;background:linear-gradient(90deg,#ff5a10,#ffd040)"></div></div>';
  document.body.appendChild(bar);

  const players = () => units.list.filter((o) => o.owner === "player" && !o.dead && !o.inside && o.kind !== "building");
  const dNest = (o) => Math.hypot(o.root.position.x - nest.x, o.root.position.z - nest.z);
  function pickTarget() {
    const cur = party?.cur?.unit;
    if (cur && !cur.dead && !party.cur.mounted && dNest(cur) < LOSE_R) return cur;
    let best = null, bd = LOSE_R;
    for (const o of players()) { const d = dNest(o); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  const posOf = (o) => o.root.getWorldPosition(tmp).clone();
  function hurtAround(p, r, dmg) {
    for (const o of players()) if (Math.hypot(o.root.getWorldPosition(tmp).x - p.x, tmp.z - p.z) < r + o.r) combat.hit(o, dmg * power, U);
  }
  const faceTo = (x, z) => { const dx = x - GP.x, dz = z - GP.z; if (dx * dx + dz * dz > 1e-4) ph.group.rotation.y = Math.atan2(dx, dz); };

  // ---------- đòn: mỗi đòn = { kind, t, ... } ----------
  function nextMove(tg) {
    const kinds = realm >= 4 ? ["swoop", "rain", "fire", "inferno", "swoop", "ground"] : realm >= 3 ? ["swoop", "rain", "swoop", "ground", "fire"] : ["swoop", "fire", "swoop", "ground"];
    let kind = kinds[seq++ % kinds.length]; const p = posOf(tg);
    if (kind === "rain" || kind === "inferno") {
      if (kind === "rain") { const a = Math.random() * Math.PI * 2, h = p.clone().add(new THREE.Vector3(Math.cos(a) * 14, 0, Math.sin(a) * 14)); h.y = groundAt(h.x, h.z) + 22; mv = { kind, t: 0, dur: 5.5, p0: GP.clone(), h, shots: 0, n: 4 + realm * 2, tg }; notify(`${icon} ${short}: MƯA SAO BĂNG - chạy khỏi vòng lửa!`); return; }
      kind = "ground";                                                  // luyện ngục: như đáp đất + 2 vòng lửa lớn
    }
    if (kind === "swoop") {                                             // đường cong: chỗ đang bay -> sát đầu mục tiêu -> vọt lên phía bên kia
      const d = new THREE.Vector3(p.x - GP.x, 0, p.z - GP.z).normalize();
      const p2 = p.clone().addScaledVector(d, 30); p2.y = groundAt(p2.x, p2.z) + 20;
      mv = { kind, t: 0, dur: 3.2, p0: GP.clone(), p1: p.clone().setY(p.y + 1.6), p2, hit: false, tg };
      notify(`${icon} ${short} bổ nhào!`);
    } else if (kind === "fire") {
      const a = Math.random() * Math.PI * 2, h = p.clone().add(new THREE.Vector3(Math.cos(a) * 16, 0, Math.sin(a) * 16)); h.y = groundAt(h.x, h.z) + 17;
      mv = { kind, t: 0, dur: 4.2, p0: GP.clone(), h, shots: 0, tg };
    } else {                                                            // đáp xuống cạnh mục tiêu 6 m, vỗ cánh lửa
      const a = Math.atan2(GP.z - p.z, GP.x - p.x), g = p.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)); g.y = groundAt(g.x, g.z) + 0.9;
      mv = { kind, t: 0, dur: 10, p0: GP.clone(), g, beat: 2.6, tg, inferno: kinds[(seq - 1) % kinds.length] === "inferno", ring: 3.5 };
      notify(`${icon} ${short} đáp xuống - chém nó ngay!`);
    }
  }
  function stepMove(dt) {
    const m = mv; m.t += dt;
    const tg = m.tg && !m.tg.dead ? m.tg : null;
    if (m.kind === "swoop") {
      const k = Math.min(1, m.t / m.dur), u = 1 - k;
      P.set(0, 0, 0).addScaledVector(m.p0, u * u).addScaledVector(m.p1, 2 * u * k).addScaledVector(m.p2, k * k);
      if (k > 0.3 && k < 0.6 && !m.hit) { P.lerp(m.p1, 0.6); if (k > 0.45) { m.hit = true; hurtAround(m.p1, 3.5, 70); FB.boom(m.p1.clone(), 3); } }
      ph.pose(k < 0.5 ? "dive" : "takeoff"); ph.bank = 0;
      faceTo(P.x, P.z); GP.copy(P);
    } else if (m.kind === "fire") {
      const k = Math.min(1, m.t / 1.4), e = k * k * (3 - 2 * k);
      GP.lerpVectors(m.p0, m.h, e);
      if (tg) faceTo(tg.root.position.x, tg.root.position.z);
      ph.pose(k < 1 ? "glide" : "fly");
      if (m.t > 1.6 + m.shots * 0.75 && m.shots < 3 + Math.min(2, realm) && tg) {
        m.shots++;
        const to = posOf(tg); to.x += (Math.random() - 0.5) * 3; to.z += (Math.random() - 0.5) * 3; to.y = groundAt(to.x, to.z) + 0.2;
        const from = GP.clone().add(new THREE.Vector3(Math.sin(ph.group.rotation.y) * span * 0.25, -0.4, Math.cos(ph.group.rotation.y) * span * 0.25));
        FB.shoot(from, to, { speed: 24, size: 0.75, radius: 3, arc: 1.5, onBoom: (pt, r) => hurtAround(pt, r, 55) });
      }
    } else if (m.kind === "rain") {                                     // mưa sao băng: bay cao, trút n quả cầu lửa rải quanh mục tiêu
      const k = Math.min(1, m.t / 1.4), e = k * k * (3 - 2 * k);
      GP.lerpVectors(m.p0, m.h, e); ph.pose("glide");
      if (tg) faceTo(tg.root.position.x, tg.root.position.z);
      if (m.t > 1.5 + m.shots * 0.3 && m.shots < m.n && tg) {
        m.shots++;
        const to = posOf(tg), a = Math.random() * Math.PI * 2, r = m.shots === 1 ? 0 : Math.random() * 9;
        to.x += Math.cos(a) * r; to.z += Math.sin(a) * r; to.y = groundAt(to.x, to.z) + 0.2;
        FB.shoot(GP.clone(), to, { speed: 20, size: 1, radius: 3.5, arc: 3, onBoom: (pt, rr) => hurtAround(pt, rr, 60) });
      }
    } else {
      const k = Math.min(1, m.t / 2), e = k * k * (3 - 2 * k);
      if (m.inferno && m.t > m.ring && m.ring < 8) { m.ring += 3; const gp = GP.clone().setY(groundAt(GP.x, GP.z)); FB.boom(gp, 11); hurtAround(gp, 11, 90); notify(`${icon} Luyện ngục!`); }
      if (m.t < 2) { GP.lerpVectors(m.p0, m.g, e); GP.y += Math.sin(k * Math.PI) * 3; ph.pose("glide"); }
      else if (m.t < m.dur - 1.5) {
        GP.copy(m.g); GP.y += Math.sin(m.t * 5) * 0.15; ph.pose("takeoff");
        if (tg) faceTo(tg.root.position.x, tg.root.position.z);
        if (m.t > m.beat) { m.beat += 1.8; hurtAround(GP, 4.5, 40); FB.boom(GP.clone().setY(groundAt(GP.x, GP.z)), 4.5); }
      } else { GP.y += dt * 9; ph.pose("fly"); }
    }
    U.air = Math.max(0, GP.y - groundAt(GP.x, GP.z) - 0.9);
    if (m.t >= m.dur) mv = null;
  }

  // ---------- hiền: lượn vòng quanh miệng núi, thỉnh thoảng đậu tổ ----------
  function stepCalm(dt) {
    tt += dt;
    const R0 = 80 + 15 * Math.sin(tt * 0.13), H0 = center.y + 45 + 12 * Math.sin(tt * 0.21);
    if (calmSt === "circle") {
      ang += dt * 0.32;
      P.set(center.x + Math.cos(ang) * R0, H0, center.z + Math.sin(ang) * R0);
      P.lerp(GP, Math.max(0, 1 - dt * 1.5));                          // từ chỗ khác (vừa đánh xong) bay về vòng lượn mượt
      ph.pose(Math.sin(tt * 0.5) > 0.3 ? "fly" : "glide"); ph.bank = -0.35;
      if (tt > 40) { calmSt = "land"; tt = 0; Q.copy(GP); }
    } else if (calmSt === "land") {
      const k = Math.min(1, tt / 6), e = k * k * (3 - 2 * k);
      P.set(Q.x + (nest.x - Q.x) * e, Q.y + (nest.y + 0.8 - Q.y) * e + Math.sin(k * Math.PI) * 10, Q.z + (nest.z - Q.z) * e);
      ph.pose(k < 0.8 ? "glide" : "takeoff"); ph.bank = 0;
      if (k >= 1) { calmSt = "perch"; tt = 0; }
    } else if (calmSt === "perch") {
      P.set(nest.x, nest.y + 0.8, nest.z); ph.pose("perch");
      if (tt > 14) { calmSt = "up"; tt = 0; Q.copy(P); }
    } else {
      const k = Math.min(1, tt / 5);
      ang = Math.atan2(nest.z - center.z, nest.x - center.x);
      P.set(Q.x + (center.x + Math.cos(ang) * R0 - Q.x) * k, Q.y + (H0 - Q.y) * Math.sqrt(k), Q.z + (center.z + Math.sin(ang) * R0 - Q.z) * k);
      ph.pose("takeoff");
      if (k >= 1) { calmSt = "circle"; tt = 0; }
    }
    faceTo(P.x, P.z); GP.copy(P);
    U.air = Math.max(0, GP.y - groundAt(GP.x, GP.z) - 0.9);
  }

  let enraged = false;
  function update(dt) {
    FB.update(dt);
    if (!enraged && realm >= 3 && H.state === "angry" && U.hp < U.maxHp * 0.4) { enraged = true; power *= 1.4; notify(`${icon} ${short} CUỒNG BẠO - sức đánh tăng mạnh!`); }
    if (H.state === "gone") { H.goneT += dt; ph.pose("fly"); GP.y += dt * 10; ph.group.position.copy(GP); ph.update(dt, stage.camera.position); if (H.goneT > 6) { H.state = "tamed"; ph.dispose(); } return; }
    if (H.state === "tamed") return;
    if (H.state === "down") {                                           // trùm chết: combat.js cho rơi + nằm; 25 s sau dọn
      tt += dt; ph.pose("glide"); ph.bank = 0; ph.update(dt, stage.camera.position);
      if (tt > 25) { H.state = "tamed"; ph.dispose(); }
      return;
    }
    if (H.state === "calm") {
      stepCalm(dt);
      if (U.hp < U.maxHp) U.hp = Math.min(U.maxHp, U.hp + U.maxHp * 0.02 * dt);
      const near = players().some((o) => dNest(o) < AGGRO_R), hurt = U.hurtT > 3.9;
      if (near && !saidNear) { saidNear = true; }
      if (near || hurt) { H.state = "angry"; mv = null; seq = 0; lose = 0; notify(tamable ? "🔥 PHƯỢNG HOÀNG LỬA nổi giận! Đánh nó còn 20% máu để nó kiệt sức" : `${icon} ${name.toUpperCase()} nổi giận!`); }
    } else if (H.state === "angry") {
      const tg = pickTarget();
      lose = tg ? 0 : lose + dt;
      if (lose > 8) { H.state = "calm"; calmSt = "circle"; tt = 0; mv = null; notify(`${icon} ${short} bay về hang ổ`); }
      else {
        if (!mv && tg) nextMove(tg);
        if (mv) stepMove(dt); else { ph.pose("fly"); GP.y += (center.y + 40 - GP.y) * Math.min(1, dt); }
      }
      if (tamable && U.hp <= U.minHp + 0.5) {                                      // kiệt sức: rơi về tổ
        H.state = "fall"; mv = null; tt = 0; Q.copy(GP); U.invuln = true;
        notify("🔥 Phượng hoàng kiệt sức, rơi về tổ! Tới gần tổ, GIỮ T để khuất phục (40 giây)");
      }
    } else if (H.state === "fall") {
      tt += dt;
      const k = Math.min(1, tt / 4), e = k * k;
      GP.set(Q.x + (nest.x - Q.x) * e, Q.y + (nest.y + 0.5 - Q.y) * e + Math.sin(k * Math.PI) * 4, Q.z + (nest.z - Q.z) * e);
      ph.pose(k < 0.85 ? "glide" : "exhausted");
      if (k >= 1) { H.state = "exhausted"; tt = 0; tame = 0; }
    } else if (H.state === "exhausted") {
      tt += dt;
      GP.set(nest.x, nest.y + 0.5, nest.z); ph.pose("exhausted"); ph.bank = 0;
      U.air = 0;
      const me = party?.cur, close = me && !me.dead && party.cam.active && me.root.getWorldPosition(tmp).distanceTo(GP) < TAME_R;
      bar.style.display = close ? "block" : "none";
      if (close && party.keys.has("KeyT")) tame += dt; else tame = Math.max(0, tame - dt * 0.5);
      bar.lastChild.firstChild.style.width = (100 * tame / TAME_T).toFixed(0) + "%";
      if (tame >= TAME_T) {                                             // THUẦN HOÁ XONG
        H.state = "tamed"; bar.style.display = "none";
        setPhoenixTamed(true); onTamed?.();
        U.minHp = null; U.invuln = false; units.remove?.(U); U.dead = true;
        ph.group.userData.onHit = null;
        H.state = "gone"; H.goneT = 0;
        notify("🏆 ĐÃ KHUẤT PHỤC PHƯỢNG HOÀNG LỬA! Nó bay về trời, để lại sức mạnh cho tướng (+máu tối đa)");
        if (party?.cur?.unit) { party.cur.unit.maxHp += 150; party.cur.unit.hp = party.cur.unit.maxHp; }
        return;
      }
      if (tt > EXHAUST_T) {                                             // không ai thuần: hồi sinh trong lửa
        H.state = "angry"; U.invuln = false; U.hp = Math.round(U.maxHp * 0.5); bar.style.display = "none"; mv = null;
        for (let i = 0; i < 3; i++) FB.boom(GP.clone().setY(groundAt(GP.x, GP.z)), 3 + i * 2.5);
        hurtAround(GP, 7, 60);
        notify("🔥 Phượng hoàng HỒI SINH TRONG LỬA (nửa máu)!");
      }
    }
    U.ground = groundAt(GP.x, GP.z);
    ph.update(dt, stage.camera.position);
  }
  stage.onFrame(update);
  return H;
}
