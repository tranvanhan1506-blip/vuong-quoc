// TRÙM NGƯỜI CÂY CỔ THỤ (Hóa Thần): bộ chiêu + trí khôn, mọi chiêu có VÙNG BÁO TRƯỚC (lib3d/telegraph.js) để né. 2026-11-20 người dùng: "trùm hơi tù, không có skill gì, như khúc gỗ nhiều máu".
//   Quật rễ (đòn thường: rễ gai đâm dưới chân mục tiêu) · Chấn Địa (đập đất, vòng gai 7 m, choáng) · Địa Mạch Triền (vệt rễ 22 m, TRÓI chân)
//   Mộc Lôi Tử (ném 3 hạt gai vào chỗ đứng / chỗ sắp chạy tới) · Thiết Mộc Xung (báo vệt rồi lao ầm, HẤT VĂNG) · Cổ Mộc Hồi Xuân (vận 3 s hồi máu, choáng hoặc dồn sát thương thì đứt)
//   Cổ Thụ Cuồng Nộ (còn 30 % máu: gầm, đi nhanh hơn, ra chiêu dày hơn)
// const T = createTreemanBoss({ scene, FX, mon, hp, radius, say });   mon = createMonster("treeman") (lib3d/monster.js)
//   mỗi khung: T.update(dt, { x, z, stunned, hurt(dmg, { stun, root, knock: [dx, dz, m] }) })   (x, z: mục tiêu · stunned: trùm đang bị choáng)
//   T.damage(d) (bị đánh: trừ máu, đứt vận hồi máu) · T.x / T.z / T.yaw / T.hp / T.max / T.dead / T.channel (0..1 lúc vận, -1 không) · T.escape(x, z) -> hướng né
//   T.reset(x, z) · T.dispose()
import { THREE } from "../../lib3d/core.js";
import { createGroundSpikes } from "../../lib3d/groundspikes.js";
import { createTelegraphs } from "../../lib3d/telegraph.js";
import { createTreemanAnim } from "../../lib3d/treeman_anim.js";

export function createTreemanBoss({ scene, FX, mon, hp = 54000, radius = 2.3, say = () => {}, speed = 2.6 } = {}) {
  const TGF = createTelegraphs(scene);
  const A = createTreemanAnim(mon, { height: mon.height });           // động tác bằng code (đi, quật, đập, ném, cắm rễ, gầm, choáng, chết)
  const GS = createGroundSpikes(scene, { max: 900, color: 0x2a1c10, glow: 0x6a9a28, perCluster: 3, speed: 30, hMin: 0.9, hMax: 2.6, width: 0.6, hold: 0.6 });
  // hạt gai ném: lõi gỗ sẫm + gai + vân xanh độc
  const podGeo = new THREE.IcosahedronGeometry(0.55, 0), podMat = new THREE.MeshStandardMaterial({ color: 0x3a2814, emissive: 0x4a8a18, emissiveIntensity: 0.6, flatShading: true, roughness: 0.8 });
  const pods = [];
  const B = { hp, max: hp, x: 0, z: 0, yaw: Math.PI, dead: false, st: "chase", enraged: false, channel: -1 };
  const CD = { atk: 1.5, slam: 6, root: 3, seeds: 5, dash: 8, heal: 0, gcd: 1 };
  let now = 0, castId = 0, castEnd = 0, ev = [], dash = null, healDmg = 0, healT = 0, tx = 0, tz = 0, tvx = 0, tvz = 0, ptx = null, ptz = null, hitDash = false;
  const later = (s, fn) => { const id = castId; ev.push({ t: now + s, fn, id }); };
  const cdMul = () => (B.enraged ? 0.65 : 1);
  const dist = () => Math.hypot(tx - B.x, tz - B.z);
  const face = () => { B.yaw = Math.atan2(tx - B.x, tz - B.z); };
  const cast = (st, dur) => { castId++; B.st = st; castEnd = now + dur; CD.gcd = (B.enraged ? 0.6 : 1.2) + dur; };
  let H = null;                                                          // hurt() của mục tiêu khung này
  const inCircle = (x, z, r) => Math.hypot(tx - x, tz - z) < r;
  const P = (x, z, y = 0) => new THREE.Vector3(x, y, z);

  // ---------- chiêu ----------
  function attack() {                                                    // quật rễ: rễ gai đâm ngay dưới chân mục tiêu
    cast("cast", 1.0); face(); A.act("swipe");
    const x = tx, z = tz; TGF.circle(x, z, 1.7, 0.55);
    later(0.55, () => { GS.ring(P(x, z), { r0: 0, r1: 1.5, hold: 0.5 }); FX.sound("hit", P(x, z, 1), 0.9);
      if (inCircle(x, z, 1.9)) H?.(700 * (0.9 + Math.random() * 0.2), {}); });
    CD.atk = 2.4 * cdMul();
  }
  function slam() {                                                      // Chấn Địa
    cast("cast", 1.9); face(); say("Chấn Địa", "#ffb070", 9); A.act("slam");
    const x = B.x, z = B.z, R = 7; TGF.circle(x, z, R, 1.3);
    later(1.3, () => { const c = P(x, z); GS.ring(c, { r0: radius * 0.8, r1: R, hold: 0.9, hMin: 1.2, hMax: 3 }); FX.dust(c, R * 0.7, 0x5a4630, 26); FX.flash(c.clone().setY(0.4), 0xffa050, R * 0.7); FX.sound("slam", c, 1.5);
      if (inCircle(x, z, R)) H?.(1700 * (0.9 + Math.random() * 0.2), { stun: 1.2 }); });
    CD.slam = 10 * cdMul();
  }
  function root() {                                                      // Địa Mạch Triền: vệt rễ chạy thẳng tới mục tiêu, trói chân
    cast("cast", 1.4); face(); say("Địa Mạch Triền", "#c8ff70", 9); A.act("root");
    const d = dist() || 1, dx = (tx - B.x) / d, dz = (tz - B.z) / d, ox = B.x + dx * radius * 0.6, oz = B.z + dz * radius * 0.6, L = 22, W = 2.6;
    const T = TGF.line(ox, oz, dx, dz, L, W, 0.9);
    later(0.9, () => { GS.fire(P(ox, oz), P(dx, dz), { length: L }); FX.sound("slam", P(ox, oz), 0.8);
      const a = (tx - ox) * dx + (tz - oz) * dz;                           // rễ chạy 30 m/s: tới chỗ mục tiêu sau a/30 s
      later(Math.max(0, a) / 30, () => { if (TGF.inside(T, tx, tz, 0.2)) { H?.(1100, { root: 1.8 }); GS.ring(P(tx, tz), { r0: 0, r1: 0.9, hold: 1.8, hMin: 0.6, hMax: 1.4 }); } }); });
    CD.root = 8 * cdMul();
  }
  function seeds() {                                                     // Mộc Lôi Tử: 3 hạt gai, nhắm chỗ đứng + chỗ đang chạy tới
    cast("cast", 1.9); face(); say("Mộc Lôi Tử", "#9cff60", 9); A.act("throw");
    for (let i = 0; i < 3; i++) later(0.35 + i * 0.4, () => {
      const lead = i === 0 ? 0 : 0.55 * i;
      const x = tx + tvx * lead + (Math.random() - 0.5) * 1.2, z = tz + tvz * lead + (Math.random() - 0.5) * 1.2, R = 2.6, fl = 1.1;
      TGF.circle(x, z, R, fl);
      const m = new THREE.Mesh(podGeo, podMat); m.castShadow = true; scene.add(m);
      pods.push({ m, t: 0, fl, a: P(B.x, B.z, 9), b: P(x, z, 0.3), id: castId,
        land() { const c = P(x, z); GS.ring(c, { r0: 0, r1: R - 0.3, hold: 0.6 }); FX.dust(c, R, 0x3a4a20, 14); FX.flash(c.clone().setY(0.5), 0x8aff50, R); FX.sound("slam", c, 0.7);
          if (inCircle(x, z, R)) H?.(850 * (0.9 + Math.random() * 0.2), {}); } });
    });
    CD.seeds = 7 * cdMul();
  }
  function dashSkill() {                                                 // Thiết Mộc Xung: báo vệt rồi lao
    cast("cast", 0.85 + 1.6); face(); say("Thiết Mộc Xung", "#ff9a50", 9); A.act("crouch");
    const d = dist() || 1, dx = (tx - B.x) / d, dz = (tz - B.z) / d, L = Math.min(d + 4, 26);
    TGF.line(B.x, B.z, dx, dz, L, radius * 2, 0.85);
    later(0.85, () => { dash = { dx, dz, left: L - radius * 0.5 }; hitDash = false; A.act(null); FX.sound("dash", P(B.x, B.z, 1), 1.2); });
    CD.dash = 12 * cdMul();
  }
  function heal() {                                                      // Cổ Mộc Hồi Xuân
    cast("heal", 3.0); healDmg = 0; healT = 0; B.channel = 0; A.hold("heal"); say("Cổ Mộc Hồi Xuân", "#7dff9a", 10); FX.sound("ultimate", P(B.x, B.z, 2), 0.6);
    CD.heal = 25;
  }
  function roar() {
    cast("cast", 1.6); B.enraged = true; A.act("roar"); FX.title?.("Cổ Thụ Cuồng Nộ", "#ff7a2a"); FX.darken?.(1.6, 0.35, "60,10,0"); FX.sound("ultimate", P(B.x, B.z, 3), 1.3);
    FX.dust(P(B.x, B.z), 6, 0x6a3a18, 20); for (const k of ["root", "seeds", "dash"]) CD[k] = Math.min(CD[k], 1);
  }
  const interrupt = (why) => { castId++; ev = []; A.act(null); if (B.st === "heal") A.hold(null); B.st = "chase"; B.channel = -1; dash = null; TGF.clear(); say(why, "#9cf", 9); CD.gcd = 1.5; };

  const T = {
    get x() { return B.x; }, set x(v) { B.x = v; }, get z() { return B.z; }, set z(v) { B.z = v; },
    get yaw() { return B.yaw; }, get hp() { return B.hp; }, get max() { return B.max; }, get dead() { return B.dead; }, get channel() { return B.channel; }, get enraged() { return B.enraged; }, get st() { return B.st; },
    damage(d) {
      if (B.dead) return;
      B.hp = Math.max(0, B.hp - d); A.act("flinch");
      if (B.st === "heal" && (healDmg += d) >= B.max * 0.05) interrupt("Đứt hồi máu!");
      if (B.hp <= 0) { B.dead = true; B.st = "dead"; B.channel = -1; ev = []; TGF.clear(); A.act(null); A.hold("dead"); }
    },
    escape: (x, z) => TGF.escape(x, z),
    update(dt, tgt) {
      now += dt; TGF.update(dt); GS.update(dt);
      for (const p of pods) { p.t += dt; const k = Math.min(1, p.t / p.fl); p.m.position.lerpVectors(p.a, p.b, k); p.m.position.y += Math.sin(k * Math.PI) * 5; p.m.rotation.x += dt * 9; p.m.rotation.y += dt * 6;
        if (k >= 1) { if (p.id === castId && !B.dead) p.land(); p.m.removeFromParent(); p.done = true; } }
      for (let i = pods.length - 1; i >= 0; i--) if (pods[i].done) pods.splice(i, 1);
      A.move(0);
      if (B.dead) return;
      tx = tgt.x; tz = tgt.z; H = tgt.hurt;
      if (ptx != null && dt > 0) { tvx += ((tx - ptx) / dt - tvx) * Math.min(1, dt * 6); tvz += ((tz - ptz) / dt - tvz) * Math.min(1, dt * 6); } ptx = tx; ptz = tz;
      for (const k in CD) CD[k] -= dt;
      if (tgt.stunned) { if (B.st !== "chase" || dash) interrupt(B.st === "heal" ? "Đứt hồi máu!" : "Bị choáng!"); A.hold("stun"); return; }
      if (!B.dead && B.st !== "heal") A.hold(null);
      for (let i = 0; i < ev.length; i++) { const e = ev[i]; if (e.t <= now) { ev.splice(i--, 1); if (e.id === castId) e.fn(); } }
      if (dash) {                                                         // đang lao: 20 m/s, trúng thì hất văng theo hướng lao
        A.move(20); const s = Math.min(dash.left, 20 * dt); B.x += dash.dx * s; B.z += dash.dz * s; dash.left -= s;
        if (Math.random() < 0.6) FX.dust(P(B.x, B.z), 1.6, 0x5a4630, 3);
        if (!hitDash && inCircle(B.x, B.z, radius + 0.9)) { hitDash = true; const sd = (tx - B.x) * dash.dz - (tz - B.z) * dash.dx >= 0 ? 1 : -1;
          H?.(1450 * (0.9 + Math.random() * 0.2), { knock: [dash.dx * 0.8 + dash.dz * sd * 0.6, dash.dz * 0.8 - dash.dx * sd * 0.6, 6] }); }
        if (dash.left <= 0) { dash = null; mon.play("Idle"); FX.dust(P(B.x, B.z), 3, 0x5a4630, 12); castEnd = now + 0.6; }
        return;
      }
      if (B.st === "heal") {
        healT += dt; B.channel = healT / 3; const h = B.max * 0.08 * dt; B.hp = Math.min(B.max, B.hp + h);
        if (Math.random() < dt * 12) FX.sparks?.(P(B.x + (Math.random() - 0.5) * 4, B.z + (Math.random() - 0.5) * 4, Math.random() * 3), 0x7dff9a, 4, { speed: 2, up: 3, life: 0.9 });
        if (healT >= 3) { B.st = "chase"; B.channel = -1; A.hold(null); say("+" + Math.round(B.max * 0.24).toLocaleString("vi-VN"), "#7dff9a", 10); }
        return;
      }
      if (B.st === "cast") { if (now < castEnd) return; B.st = "chase"; }
      // chọn chiêu
      const d = dist(), reach = radius + 2.6;
      if (CD.gcd <= 0) {
        if (!B.enraged && B.hp < B.max * 0.3) return roar();
        if (CD.heal <= 0 && B.hp < B.max * 0.55) return heal();
        if (CD.slam <= 0 && d < 8.5) return slam();
        if (CD.dash <= 0 && d > 9) return dashSkill();
        if (CD.root <= 0 && d < 22 && d > 3.5) return root();
        if (CD.seeds <= 0 && d > 6) return seeds();
      }
      face();
      if (d > reach - 0.4) { const s = speed * (B.enraged ? 1.4 : 1) * dt / d; B.x += (tx - B.x) * s; B.z += (tz - B.z) * s; A.move(speed * (B.enraged ? 1.4 : 1)); }
      else { mon.play("Idle"); if (CD.atk <= 0) attack(); }
    },
    reset(x = 0, z = 15) {
      Object.assign(B, { hp: B.max, x, z, yaw: Math.PI, dead: false, st: "chase", enraged: false, channel: -1 });
      Object.assign(CD, { atk: 1.5, slam: 6, root: 3, seeds: 5, dash: 8, heal: 0, gcd: 1 });
      ev = []; dash = null; castId++; TGF.clear(); A.act(null); A.hold(null); GS.clear(); for (const p of pods) p.m.removeFromParent(); pods.length = 0; ptx = null;
    },
    anim(dt) { A.update(dt); },
    A,                                         // gọi SAU mon.update
    setViewport(h) { GS.setViewport(h); },
    dispose() { TGF.dispose(); GS.dispose(); podGeo.dispose(); podMat.dispose(); },
  };
  return T;
}
