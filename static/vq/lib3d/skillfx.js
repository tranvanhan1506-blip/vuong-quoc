// Thư viện hiệu ứng chiêu thức (trùm, anh hùng...): chỉ lo HÌNH, còn sát thương do chỗ gọi tự tính.
//   const fx = createSkillFx({ scene, heightAt });  fx.update(dt) mỗi khung hình
//   fx.warn(p, r, dur, color)           -> vòng báo trước trên mặt đất: viền + mảng màu lan dần từ tâm ra tới viền đúng lúc chiêu nổ
//   fx.ball(from, to, dur, { kind: "fire" | "rock" | "holy", size, arc, onHit }) -> quả cầu lửa / tảng đá / cầu sáng bay vòng cung, chạm đích gọi onHit
//   fx.fire(p, r, dur)                  -> lửa cháy trên mặt đất (đĩa cam nhấp nháy + ngọn lửa nhỏ)
//   fx.ring(p, r, color, dur)           -> vòng sóng loang ra trên mặt đất (giậm chân, đập cánh, hô hào...)
//   fx.burst(p, r, color)               -> quả cầu sáng nổ bung rồi tắt (nổ cầu lửa, trúng chiêu)
//   fx.column(p, color, h, dur)         -> cột sáng thẳng đứng (lên cấp, hồi máu, sống lại)
//   fx.stars(obj, h, dur)               -> sao vàng xoay trên đầu (bị choáng) - đi theo obj
//   fx.aura(obj, r, color, dur)         -> vòng sáng nhấp nháy dưới chân (được tăng sức / bị làm chậm) - đi theo obj
//   fx.slash(obj, r, color)             -> vệt chém xoáy quanh người (chém xoáy)
//   fx.beam(from, to, color, dur)       -> tia thẳng (tên xuyên, sét...)
//   fx.bolt(p, color, h)                -> sét đánh từ trời xuống điểm p (thiên kiếp, chiêu sét): tia gãy khúc + loé sáng mặt đất
//   fx.sword(from, to, dur, { color, onHit }) -> phi kiếm sáng bay thẳng tới đích (mũi kiếm hướng theo đường bay)
//   fx.blades(obj, r, n, dur, color, h) -> n thanh kiếm sáng xoay vòng quanh obj (kiếm trận, pháp bảo phi kiếm) - đi theo obj
//   fx.storm(p, r, dur, color)          -> lốc xoáy / bão cát: đĩa mờ xoay + bụi bay vòng
//   fx.shield(obj, r, dur, color)       -> quả cầu sáng mờ bao quanh obj (khiên linh quang, da gỗ...)
//   mỗi hàm trả về { stop() } để tắt sớm
import { THREE } from "../../lib3d/core.js";

export function createSkillFx({ scene, heightAt = () => 0 }) {
  const live = [];
  const geo = {
    disc: new THREE.CircleGeometry(1, 40), ring: new THREE.RingGeometry(0.9, 1, 48), thin: new THREE.RingGeometry(0.96, 1, 48),
    ball: new THREE.SphereGeometry(1, 16, 12), rock: new THREE.DodecahedronGeometry(1, 0), cone: new THREE.ConeGeometry(0.35, 1, 6, 1, true),
    col: new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), star: starGeo(), arc: new THREE.RingGeometry(0.75, 1, 40, 1, 0, Math.PI * 1.5),
    beam: new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), blade: bladeGeo(), dust: new THREE.TetrahedronGeometry(1, 0),
  };
  const glow = (color, opacity = 0.8) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const flat = (color, opacity = 0.5) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const y0 = (p) => heightAt(p.x, p.z);
  function onGround(mesh, p, lift = 0.25) { mesh.rotation.x = -Math.PI / 2; mesh.position.set(p.x, y0(p) + lift, p.z); mesh.renderOrder = 3; return mesh; }
  function add(obj, dur, step) {
    if (obj) scene.add(obj);
    const e = { obj, t: 0, dur, step, dead: false };
    live.push(e);
    return { stop() { e.t = e.dur; } };
  }
  function kill(e) {
    e.dead = true;
    if (!e.obj) return;
    e.obj.removeFromParent();
    e.obj.traverse((m) => { if (m.material) m.material.dispose(); });
  }

  // ---------- vòng báo trước ----------
  function warn(p, r, dur, color = 0xff3b30) {
    const g = new THREE.Group(), edge = onGround(new THREE.Mesh(geo.ring, flat(color, 0.9)), { x: 0, z: 0 }, 0), fill = onGround(new THREE.Mesh(geo.disc, flat(color, 0.28)), { x: 0, z: 0 }, 0);
    edge.position.y = fill.position.y = 0;
    g.add(edge, fill);
    g.position.set(p.x, y0(p) + 0.3, p.z);
    edge.scale.setScalar(r);
    return add(g, dur, (k, t) => {
      fill.scale.setScalar(Math.max(0.01, r * k));
      edge.material.opacity = 0.55 + Math.sin(t * 14) * 0.35;
    });
  }

  // ---------- quả cầu lửa / tảng đá / cầu sáng bay vòng cung ----------
  function ball(from, to, dur, { kind = "fire", size = 0.8, arc = 6, onHit = null } = {}) {
    const g = new THREE.Group();
    let core, halo = null;
    if (kind === "rock") {
      core = new THREE.Mesh(geo.rock, new THREE.MeshStandardMaterial({ color: 0x7a6e62, roughness: 1, flatShading: true }));
      core.castShadow = true;
    } else {
      const c = kind === "holy" ? [0xfff6c8, 0x9be7ff] : [0xffe08a, 0xff5a1f];
      core = new THREE.Mesh(geo.ball, glow(c[0], 1));
      halo = new THREE.Mesh(geo.ball, glow(c[1], 0.45));
      halo.scale.setScalar(1.8);
      g.add(halo);
    }
    g.add(core);
    g.scale.setScalar(size);
    const a = from.clone(), b = to.clone(), trail = [];
    return add(g, dur, (k, t, dt, e) => {
      g.position.lerpVectors(a, b, k);
      g.position.y += Math.sin(k * Math.PI) * arc;
      core.rotation.x += dt * 5; core.rotation.y += dt * 3;
      if (halo) halo.scale.setScalar(1.7 + Math.sin(t * 30) * 0.2);
      if (kind !== "rock" && (e.puff = (e.puff ?? 0) - dt) <= 0) {   // vệt khói / tàn lửa phía sau
        e.puff = 0.05;
        const m = new THREE.Mesh(geo.ball, glow(kind === "holy" ? 0xbfefff : 0xff7a2a, 0.5));
        m.position.copy(g.position); m.scale.setScalar(size * 0.7);
        scene.add(m); trail.push({ m, t: 0 });
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        const q = trail[i]; q.t += dt;
        q.m.scale.setScalar(size * 0.7 * (1 - q.t / 0.45)); q.m.material.opacity = 0.5 * (1 - q.t / 0.45);
        if (q.t > 0.45) { q.m.removeFromParent(); q.m.material.dispose(); trail.splice(i, 1); }
      }
      if (k >= 1 && !e.hit) {
        e.hit = true;
        trail.forEach((q) => { q.m.removeFromParent(); q.m.material.dispose(); });
        trail.length = 0;
        onHit && onHit(b);
      }
    });
  }

  // ---------- lửa cháy trên đất ----------
  function fire(p, r, dur) {
    const g = new THREE.Group(), disc = new THREE.Mesh(geo.disc, glow(0xff6a1a, 0.55));
    disc.rotation.x = -Math.PI / 2; disc.scale.setScalar(r);
    g.add(disc);
    const flames = [];
    const n = Math.round(4 + r * 2);
    for (let i = 0; i < n; i++) {
      const f = new THREE.Mesh(geo.cone, glow(i % 2 ? 0xffb347 : 0xff5a1f, 0.8)), a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
      f.position.set(Math.cos(a) * d, 0.5, Math.sin(a) * d);
      f.userData.ph = Math.random() * 10;
      flames.push(f); g.add(f);
    }
    g.position.set(p.x, y0(p) + 0.2, p.z);
    return add(g, dur, (k, t) => {
      const fade = Math.min(1, (1 - k) * 5, k * 10);
      disc.material.opacity = (0.4 + Math.sin(t * 9) * 0.1) * fade;
      flames.forEach((f) => { const h = (0.8 + Math.sin(t * 12 + f.userData.ph) * 0.35) * fade * 1.6; f.scale.set(1, Math.max(0.01, h), 1); f.position.y = h / 2; });
    });
  }

  // ---------- vòng sóng / nổ / cột sáng ----------
  function ring(p, r, color = 0xd7c29a, dur = 0.8) {
    const m = onGround(new THREE.Mesh(geo.ring, flat(color, 0.85)), p, 0.3);
    return add(m, dur, (k) => { m.scale.setScalar(0.5 + k * r); m.material.opacity = 0.85 * (1 - k); });
  }
  function burst(p, r = 2, color = 0xffa040) {
    const m = new THREE.Mesh(geo.ball, glow(color, 0.9));
    m.position.copy(p);
    return add(m, 0.5, (k) => { m.scale.setScalar(0.2 + r * Math.sqrt(k)); m.material.opacity = 0.9 * (1 - k); });
  }
  function column(p, color = 0xffe066, h = 6, dur = 1.2) {
    const m = new THREE.Mesh(geo.col, glow(color, 0.6));
    m.position.set(p.x, y0(p) + h / 2, p.z);
    m.scale.set(0.9, h, 0.9);
    const base = onGround(new THREE.Mesh(geo.disc, glow(color, 0.5)), p, 0.25);
    base.scale.setScalar(1.6);
    scene.add(base);
    return add(m, dur, (k, t, dt, e) => {
      const f = Math.min(1, k * 6) * (1 - k);
      m.material.opacity = 0.6 * f; m.scale.x = m.scale.z = 0.5 + 0.6 * (1 - k);
      base.material.opacity = 0.5 * f;
      if (k >= 1 && !e.b) { e.b = true; base.removeFromParent(); base.material.dispose(); }
    });
  }

  // ---------- đi theo quân: sao choáng, vòng sáng dưới chân, chém xoáy ----------
  function stars(obj, h = 2, dur = 2) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(geo.star, glow(0xffe14d, 1));
      s.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.45, 0, Math.sin((i / 4) * Math.PI * 2) * 0.45);
      s.scale.setScalar(0.18);
      g.add(s);
    }
    return add(g, dur, (k, t) => {
      const P = obj.getWorldPosition(g.position);
      P.y += h;
      g.rotation.y = t * 5;
      g.children.forEach((s) => { s.lookAt(P.x, P.y + 10, P.z); });
      g.visible = obj.visible !== false;
    });
  }
  function aura(obj, r = 1.2, color = 0xffc93c, dur = 6) {
    const m = new THREE.Mesh(geo.thin, glow(color, 0.8)), f = new THREE.Mesh(geo.disc, glow(color, 0.18));
    const g = new THREE.Group(); m.rotation.x = f.rotation.x = -Math.PI / 2;
    g.add(m, f);
    return add(g, dur, (k, t) => {
      const P = obj.getWorldPosition(g.position);
      g.position.y = heightAt(P.x, P.z) + 0.2;
      const s = r * (1 + Math.sin(t * 6) * 0.08);
      m.scale.setScalar(s); f.scale.setScalar(s);
      m.material.opacity = 0.8 * Math.min(1, (1 - k) * 4);
      g.visible = obj.visible !== false;
    });
  }
  function slash(obj, r = 3, color = 0xdff6ff) {
    const m = new THREE.Mesh(geo.arc, glow(color, 0.9));
    m.rotation.x = -Math.PI / 2;
    return add(m, 0.45, (k) => {
      const P = obj.getWorldPosition(m.position);
      m.position.y = P.y + 0.2;
      m.rotation.z = k * Math.PI * 2.5;
      m.scale.setScalar(r * (0.6 + 0.4 * k));
      m.material.opacity = 0.9 * (1 - k * k);
    });
  }
  function beam(from, to, color = 0xfff1a8, dur = 0.35) {
    const m = new THREE.Mesh(geo.beam, glow(color, 0.9)), d = to.clone().sub(from), L = d.length();
    m.position.copy(from).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.scale.set(0.12, L, 0.12);
    return add(m, dur, (k) => { m.material.opacity = 0.9 * (1 - k); m.scale.x = m.scale.z = 0.12 + k * 0.25; });
  }

  // ---------- sét ----------
  function bolt(p, color = 0xbfe9ff, h = 45) {
    const g = new THREE.Group(), y = y0(p), mat = glow(color, 1), core = glow(0xffffff, 1);
    let x = p.x + (Math.random() - 0.5) * 6, z = p.z + (Math.random() - 0.5) * 6, yy = y + h;
    const seg = (a, b, w, m) => {
      const d = b.clone().sub(a), L = d.length(), mesh = new THREE.Mesh(geo.beam, m);
      mesh.position.copy(a).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      mesh.scale.set(w, L, w);
      g.add(mesh);
    };
    const n = 9;
    for (let i = 1; i <= n; i++) {                                 // tia chính gãy khúc, thu dần về điểm p
      const k = i / n, a = new THREE.Vector3(x, yy, z);
      x = p.x + (x - p.x) * (1 - k) + (i < n ? (Math.random() - 0.5) * 3.5 * (1 - k) : 0);
      z = p.z + (z - p.z) * (1 - k) + (i < n ? (Math.random() - 0.5) * 3.5 * (1 - k) : 0);
      yy = y + h * (1 - k);
      const b = new THREE.Vector3(x, yy, z);
      seg(a, b, 0.32, mat); seg(a, b, 0.12, core);
      if (Math.random() < 0.4 && i < n - 1) {                       // nhánh phụ
        const c = b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, -3 - Math.random() * 3, (Math.random() - 0.5) * 6));
        seg(b, c, 0.14, mat);
      }
    }
    const flash = onGround(new THREE.Mesh(geo.disc, glow(color, 0.9)), { x: 0, z: 0 }, 0);
    flash.position.set(p.x, y + 0.3, p.z);
    scene.add(flash);
    return add(g, 0.45, (k, t, dt, e) => {
      g.visible = k < 0.15 || (k > 0.25 && k < 0.4) || k > 0.55;     // chớp nháy 2-3 lần
      g.children.forEach((m) => { m.material.opacity = 1 - k; });
      flash.scale.setScalar(2 + k * 5); flash.material.opacity = 0.9 * (1 - k);
      if (k >= 1 && !e.f) { e.f = true; flash.removeFromParent(); flash.material.dispose(); }
    });
  }

  // ---------- phi kiếm ----------
  function blade(color) {
    const m = new THREE.Mesh(geo.blade, flat(color, 0.95));         // lưỡi kiếm màu đặc (sáng cộng màu trên cỏ sẽ thành trắng loá)
    const halo = new THREE.Mesh(geo.blade, glow(color, 0.22)); halo.scale.set(1.12, 1.8, 1.8);
    m.add(halo);
    return m;
  }
  function sword(from, to, dur, { color = 0x8be9fd, onHit = null, size = 1.4 } = {}) {
    const m = blade(color), a = from.clone(), b = to.clone(), dir = b.clone().sub(a).normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    m.scale.setScalar(size);
    return add(m, dur, (k, t, dt, e) => {
      m.position.lerpVectors(a, b, k * k * (3 - 2 * k));
      if (k >= 1 && !e.hit) { e.hit = true; onHit && onHit(b); }
    });
  }
  function blades(obj, r = 2.5, n = 6, dur = 6, color = 0x8be9fd, h = 1.4) {
    const g = new THREE.Group(), list = [];
    for (let i = 0; i < n; i++) { const m = blade(color); m.scale.setScalar(0.75); g.add(m); list.push(m); }
    return add(g, dur, (k, t) => {
      const P = obj.getWorldPosition(g.position);
      g.position.y = P.y + h;
      g.visible = obj.visible !== false;
      list.forEach((m, i) => {
        const a = t * 3 + (i / n) * Math.PI * 2;
        m.position.set(Math.cos(a) * r, Math.sin(t * 4 + i) * 0.25, Math.sin(a) * r);
        m.rotation.set(0, -a - Math.PI / 2, 0);                     // mũi kiếm chạy theo vòng
        m.material.opacity = 0.95 * Math.min(1, (1 - k) * 6, t * 4);
      });
    });
  }

  // ---------- lốc xoáy / bão cát ----------
  function storm(p, r = 7, dur = 5, color = 0xe0c48a) {
    const g = new THREE.Group(), disc = new THREE.Mesh(geo.disc, flat(color, 0.35)), swirl = new THREE.Mesh(geo.arc, flat(color, 0.55));
    disc.rotation.x = swirl.rotation.x = -Math.PI / 2;
    disc.scale.setScalar(r); swirl.scale.setScalar(r * 0.85); swirl.position.y = 0.1;
    g.add(disc, swirl);
    const motes = [];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(geo.dust, flat(color, 0.8));
      m.userData = { a: Math.random() * Math.PI * 2, d: 0.2 + Math.random() * 0.8, h: Math.random() * 4, s: 0.12 + Math.random() * 0.2 };
      m.scale.setScalar(m.userData.s);
      g.add(m); motes.push(m);
    }
    g.position.set(p.x, y0(p) + 0.25, p.z);
    return add(g, dur, (k, t) => {
      const fade = Math.min(1, (1 - k) * 4, k * 8);
      swirl.rotation.z = t * 3; disc.material.opacity = 0.35 * fade; swirl.material.opacity = 0.55 * fade;
      motes.forEach((m) => { const U = m.userData, a = U.a + t * (2.5 / U.d); m.position.set(Math.cos(a) * U.d * r, U.h * (0.6 + 0.4 * Math.sin(t * 2 + U.a)), Math.sin(a) * U.d * r); m.rotation.x = t * 4; m.material.opacity = 0.8 * fade; });
    });
  }

  // ---------- khiên sáng ----------
  function shield(obj, r = 1.6, dur = 6, color = 0x9be7ff) {
    const m = new THREE.Mesh(geo.ball, glow(color, 0.22));
    return add(m, dur, (k, t) => {
      const P = obj.getWorldPosition(m.position);
      m.position.y = P.y + r * 0.6;
      m.scale.setScalar(r * (1 + Math.sin(t * 5) * 0.04));
      m.material.opacity = 0.22 * Math.min(1, (1 - k) * 5, t * 4) + (Math.sin(t * 9) > 0.95 ? 0.15 : 0);
      m.visible = obj.visible !== false;
    });
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i];
      e.t += dt;
      const k = Math.min(1, e.t / e.dur);
      e.step && e.step(k, e.t, dt, e);
      if (k >= 1) { kill(e); live.splice(i, 1); }
    }
  }
  return { warn, ball, fire, ring, burst, column, stars, aura, slash, beam, bolt, sword, blades, storm, shield, update, get count() { return live.length; } };
}

// lưỡi kiếm dẹt dài 1,6 m theo trục x (mũi nhọn phía +x)
function bladeGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.6, -0.07); s.lineTo(0.8, -0.05); s.lineTo(1.0, 0); s.lineTo(0.8, 0.05); s.lineTo(-0.6, 0.07); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
}

// ngôi sao 5 cánh phẳng
function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.45 : 1;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}
