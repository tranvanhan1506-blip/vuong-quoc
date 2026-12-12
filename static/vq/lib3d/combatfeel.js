// CẢM GIÁC ĐÁNH (12/12 người dùng: "nghiên cứu thêm hiệu ứng cho nhân vật để chiến đấu mượt hơn, đẹp hơn" -> làm toàn bộ)
//   import { createCombatFeel } from "./combatfeel.js";
//   const CF = createCombatFeel({ THREE, scene, stage, nav, fx, cam });   (hero_unit.js tạo 1 lần cho cả đội)
//   CF.struck(u, { from: [x, z], power, step, crit, point })  -> quái chớp trắng + nảy thân, bị đẩy lùi, đếm combo, rung máy (điện thoại)
//   CF.ash(u)        quái chết tan khói tro · CF.lowHp(f) viền đỏ khi máu < 30 % · CF.dust(p, k) bụi chân / tiếp đất · CF.vibrate(ms)
//   - Đẩy lùi: quái to / trùm bị đẩy ít, nhà không bị · không đẩy xuyên vật cản (nav)
//   - Đếm combo: góc phải giữa "12 HIT" - 2,2 s không trúng ai thì tắt
//   - Rung điện thoại: theo ⚙ Cài đặt "Rung khi đánh trúng" (G.rung, mặc định bật)
import { gfxSettings } from "../../lib3d/settings.js";

export function createCombatFeel({ THREE, scene, stage, nav = null, fx = null, cam = null } = {}) {
  // ---------- chớp trắng ở thân quái (quầng sáng cộng màu) + nảy thân ----------
  const gc = document.createElement("canvas"); gc.width = gc.height = 64;
  { const g = gc.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,250,235,.7)"); gr.addColorStop(1, "rgba(255,240,220,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const gtex = new THREE.CanvasTexture(gc);
  const pool = [], live = [];
  function glow(p, size, life, color = 0xffffff) {
    const s = pool.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.material.color.setHex(color); s.position.copy(p); s.scale.setScalar(size); s.material.opacity = 1; s.renderOrder = 11; scene.add(s);
    live.push({ s, t: 0, life, size });
  }
  const squash = new Map();                                            // obj -> { t, base }
  const pushes = new Map();                                            // unit -> { vx, vz, t }
  const _p = new THREE.Vector3();
  function struck(u, { from = null, power = 1, step = 0, crit = false, point = null } = {}) {
    if (!u || !u.root) return;
    const R = u.root.position, big = Math.max(1, (u.r ?? 0.6) / 0.7), h = u.h ?? 1.6;
    _p.set(R.x, (u.ground ?? R.y) + (u.air ?? 0) + h * 0.55, R.z);
    if (u.kind !== "building") glow(point ?? _p, Math.min(4.5, (u.r ?? 0.6) * 2.2 + h * 0.6) * (crit ? 1.5 : 1), crit ? 0.14 : 0.09, crit ? 0xfff0b0 : 0xffffff);
    const o = u.obj;
    if (o && u.kind !== "building") { const q = squash.get(o); if (q) q.t = 0; else squash.set(o, { t: 0, base: o.scale.clone(), k: 0.09 * power }); }
    // đẩy lùi
    const boss = u.boss || u.role === "boss" || u.role === "final" || u.kind === "building" || u.minHp != null || u.hold;
    if (from && !boss && !u.dead) {
      const dx = R.x - from[0], dz = R.z - from[1], d = Math.hypot(dx, dz) || 1, dist = (0.35 + step * 0.25) * power / big;
      if (dist > 0.05) pushes.set(u, { vx: dx / d * dist / 0.16, vz: dz / d * dist / 0.16, t: 0.16 });
    }
    combo(crit);
    vibrate(crit ? 45 : step >= 2 ? 30 : 14);
  }
  // ---------- đếm combo ----------
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;right:calc(18px + env(safe-area-inset-right));top:34%;z-index:34;pointer-events:none;text-align:right;opacity:0;transition:opacity .25s;font-family:Georgia,'Times New Roman',serif;color:#ffe9b0;text-shadow:0 0 6px #000,0 0 2px #000";
  box.innerHTML = `<div style="font:italic 900 40px/1 Georgia,serif"><span></span><small style="font-size:15px;margin-left:4px;letter-spacing:1px">HIT</small></div><div style="font:700 11px sans-serif;opacity:.85;letter-spacing:1px">LIÊN KÍCH</div>`;
  document.body.append(box);
  const num = box.querySelector("span"); let hits = 0, comboT = 0, popT = 0;
  function combo(crit) {
    hits++; comboT = 2.2; popT = 0.12;
    num.textContent = hits; box.style.opacity = hits >= 2 ? 1 : 0;
    num.style.color = hits >= 30 ? "#ff7a5a" : hits >= 15 ? "#ffcf4a" : "#ffe9b0";
    if (crit) num.style.color = "#fff2a8";
  }
  // ---------- rung điện thoại ----------
  let vibT = 0;
  function vibrate(ms) {
    if (gfxSettings().rung === false || !navigator.vibrate) return;
    const now = performance.now(); if (now < vibT) return; vibT = now + 70;   // nhiều đòn cùng lúc: rung 1 lần
    try { navigator.vibrate(ms); } catch { /* máy không hỗ trợ */ }
  }
  // ---------- quái chết: tan khói tro ----------
  function ash(u) {
    if (!u?.root || u.kind === "building" || !fx?.dust) return;
    const R = u.root.position, h = u.h ?? 1.6, r = u.r ?? 0.6;
    for (let i = 0; i < 3; i++) fx.dust(new THREE.Vector3(R.x, (u.ground ?? R.y) + h * (0.2 + i * 0.3), R.z), 0.6 + r * 0.9, i === 1 ? 0x3a3430 : 0x5a524a, 8);
    glow(_p.set(R.x, (u.ground ?? R.y) + h * 0.5, R.z), 1.5 + r * 2, 0.25, 0xffb070);
  }
  // ---------- viền đỏ khi máu thấp ----------
  const vig = document.createElement("div");
  vig.style.cssText = "position:fixed;inset:0;z-index:29;pointer-events:none;opacity:0;transition:opacity .4s;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 42%,rgba(120,0,8,.35) 70%,rgba(190,0,16,.85) 100%)";
  document.body.append(vig);
  let lowF = 1;
  const lowHp = (f) => { lowF = f; };
  // ---------- bụi chân ----------
  const dust = (p, k = 1) => fx?.dust?.(p, 0.35 * k, 0xa89a82, Math.round(3 + 3 * k));

  stage.onFrame((dt) => {
    for (let i = live.length - 1; i >= 0; i--) {
      const L = live[i]; L.t += dt; const f = L.t / L.life;
      if (f >= 1) { scene.remove(L.s); pool.push(L.s); live.splice(i, 1); continue; }
      L.s.material.opacity = 1 - f; L.s.scale.setScalar(L.size * (1 + f * 0.4));
    }
    for (const [o, q] of squash) {
      q.t += dt; const f = q.t / 0.14;
      if (f >= 1) { o.scale.copy(q.base); squash.delete(o); continue; }
      const s = Math.sin(f * Math.PI) * q.k; o.scale.set(q.base.x * (1 + s), q.base.y * (1 - s * 0.8), q.base.z * (1 + s));
    }
    for (const [u, P] of pushes) {
      P.t -= dt; if (P.t <= 0 || u.dead) { pushes.delete(u); continue; }
      const R = u.root.position, k = Math.max(0, P.t / 0.16), nx = R.x + P.vx * dt * k * 1.6, nz = R.z + P.vz * dt * k * 1.6;
      if (nav?.isBlocked?.(nx, nz)) { pushes.delete(u); continue; }
      R.x = nx; R.z = nz;
    }
    if (comboT > 0 && (comboT -= dt) <= 0) { hits = 0; box.style.opacity = 0; }
    if (popT > 0) { popT -= dt; box.style.transform = `scale(${1 + Math.max(0, popT) * 2.2})`; } else box.style.transform = "";
    // máu thấp: viền đỏ đập theo nhịp tim, càng thấp càng đậm
    if (lowF < 0.3) { const beat = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / (lowF < 0.15 ? 260 : 400))); vig.style.opacity = ((1 - lowF / 0.3) * 0.6 + 0.4) * beat; }
    else if (vig.style.opacity !== "0") vig.style.opacity = 0;
  });
  return { struck, ash, lowHp, dust, vibrate, glow, get hits() { return hits; } };
}
