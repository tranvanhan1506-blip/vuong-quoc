// HIỆU ỨNG CHIÊU "ĐẸP HƠN" DÙNG CHUNG cho mọi tướng (Arissa, Jenifer, sau này chiêu kết hợp rồng) - chỉ lo HÌNH + TIẾNG, sát thương do bộ chiêu tính.
//   const FX = createSkillPolish({ scene, camera, heightAt });   mỗi khung FX.update(dt)
//   FX.trail(kiếm, mũi, chuôi, { color }) -> T;  T.on(giây)   vệt sáng bám lưỡi kiếm trong thời gian đó rồi tan (mũi / chuôi: toạ độ trong khung kiếm)
//   FX.hit(p, màu, nặng?)         chớp sáng + tia lửa + tiếng trúng đòn
//   FX.impact(p, { r, power, color })   CHẠM ĐẤT MẠNH: chớp to, đá văng, bụi cuộn vòng, tia lửa, tiếng nện đất
//   FX.flash(p, màu, cỡ) · FX.sparks(p, màu, n, { speed, implode }) · FX.debris(p, r, n) · FX.dust(p, r)
//   FX.title(chữ, màu)            chữ TÊN CHIÊU to giữa màn hình (tuyệt chiêu) · FX.darken(giây, độ tối, màu)  trời tối lại (viền màn hình)
//   FX.sound(tên, p, to)          tiếng chiêu tự tạo (Web Audio, offline): slash, slashHeavy, dash, slam, blood, charge, ultimate, hit, fire, ice, wind
//   FX.muted = true/false
// Nhẹ: không thêm đèn; tia lửa = 1 Points, đá văng = 1 InstancedMesh, chớp / bụi = sprite dùng lại (pool).
import { THREE } from "../../lib3d/core.js";
import { getSamples } from "../../lib3d/samples.js";

let TEX_GLOW = null, TEX_SMOKE = null;
function glowTex() {
  if (TEX_GLOW) return TEX_GLOW;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.75)"); r.addColorStop(0.6, "rgba(255,255,255,0.18)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (TEX_GLOW = new THREE.CanvasTexture(c));
}
function smokeTex() {
  if (TEX_SMOKE) return TEX_SMOKE;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  for (let i = 0; i < 7; i++) {                                           // vài cục mờ chồng nhau -> bụi lổn nhổn, không tròn vo
    const x = 20 + Math.random() * 24, y = 20 + Math.random() * 24, rr = 14 + Math.random() * 14;
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, "rgba(255,255,255,0.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }
  return (TEX_SMOKE = new THREE.CanvasTexture(c));
}

export function createSkillPolish({ scene, camera, heightAt = () => 0 }) {
  const FX = { muted: false };
  const live = [];                                                        // hiệu ứng đang chạy: { t, dur, step(k, dt), end() }
  const add = (dur, step, end) => live.push({ t: 0, dur, step, end });

  // ---------- chớp sáng + bụi (sprite dùng lại) ----------
  const pools = { glow: [], smoke: [] };
  function sprite(kind) {
    const s = pools[kind].pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ map: kind === "glow" ? glowTex() : smokeTex(), transparent: true, depthWrite: false,
      blending: kind === "glow" ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.visible = true; s.renderOrder = 4; scene.add(s); return s;
  }
  const free = (s, kind) => { s.visible = false; s.removeFromParent(); pools[kind].push(s); };
  FX.flash = (p, color = 0xffffff, size = 2.5, dur = 0.22) => {
    const s = sprite("glow"); s.material.color.setHex(color); s.position.copy(p); s.material.rotation = Math.random() * 6.28;
    add(dur, (k) => { const e = 1 - k; s.scale.setScalar(size * (0.5 + 0.8 * Math.sqrt(k))); s.material.opacity = e * e; }, () => free(s, "glow"));
  };
  FX.dust = (p, r = 3, color = 0x8a7a68, n = 14) => {
    const y = heightAt(p.x, p.z);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random() * 0.4, s = sprite("smoke"), sp = r * (0.9 + Math.random() * 0.5);
      s.material.color.setHex(color).multiplyScalar(0.85 + Math.random() * 0.3); s.material.rotation = Math.random() * 6.28;
      const x0 = p.x + Math.cos(a) * 0.6, z0 = p.z + Math.sin(a) * 0.6, dur = 1.1 + Math.random() * 0.5;
      add(dur, (k) => {
        const e = 1 - (1 - k) ** 3;                                       // bung nhanh rồi chậm dần
        s.position.set(x0 + Math.cos(a) * sp * e, y + 0.4 + k * 1.1, z0 + Math.sin(a) * sp * e);
        s.scale.setScalar(1.2 + k * 2.6); s.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 8);
      }, () => free(s, "smoke"));
    }
  };

  // ---------- tia lửa: 1 Points chung ----------
  const SPK = 700, spkPos = new Float32Array(SPK * 3), spkCol = new Float32Array(SPK * 3), spk = [];
  const spkGeo = new THREE.BufferGeometry();
  spkGeo.setAttribute("position", new THREE.BufferAttribute(spkPos, 3)); spkGeo.setAttribute("color", new THREE.BufferAttribute(spkCol, 3));
  const spkPts = new THREE.Points(spkGeo, new THREE.PointsMaterial({ size: 0.22, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  spkPts.frustumCulled = false; spkPts.renderOrder = 5; scene.add(spkPts);
  FX.sparks = (p, color = 0xffc070, n = 18, { speed = 7, implode = false, up = 0.5, life = 0.5 } = {}) => {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (spk.length >= SPK) spk.shift();
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() * up, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      const s = { p: p.clone(), v: d, c, t: 0, life: life * (0.6 + Math.random() * 0.7), g: implode ? 0 : 14 };
      if (implode) { s.p.addScaledVector(d, life * 0.9); s.v.multiplyScalar(-1); }   // hội tụ vào tâm (gồng sức)
      spk.push(s);
    }
  };

  // ---------- đá / đất văng: 1 InstancedMesh ----------
  const ROCKS = 260, rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.95 }), ROCKS);
  rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rockMesh.frustumCulled = false; rockMesh.castShadow = true; rockMesh.count = 0;
  rockMesh.setColorAt(0, new THREE.Color()); scene.add(rockMesh);
  const rocks = [];
  FX.debris = (p, r = 3, n = 22, color = 0x6a5a48) => {
    const base = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (rocks.length >= ROCKS) rocks.shift();
      const a = Math.random() * 6.283, d = Math.random() * r * 0.6, sp = 3 + Math.random() * 5;
      const q = new THREE.Vector3(p.x + Math.cos(a) * d, heightAt(p.x, p.z) + 0.1, p.z + Math.sin(a) * d);
      rocks.push({ p: q, v: new THREE.Vector3(Math.cos(a) * sp * 0.6, 4 + Math.random() * 7, Math.sin(a) * sp * 0.6), rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
        w: new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5), s: 0.12 + Math.random() * 0.22, t: 0, life: 1.6 + Math.random() * 0.8,
        c: base.clone().multiplyScalar(0.7 + Math.random() * 0.5), bounced: false });
    }
  };

  // ---------- vệt kiếm ----------
  const trails = [];
  // T.on(giây, pow): pow = đòn combo sau / chiêu mạnh hơn -> vệt rộng, sáng, lâu hơn (12/12)
  FX.trail = (blade, tipL, hiltL, { color = 0xff3050, samples = 30, fade = 0.24 } = {}) => {   // 12/12: lâu hơn (0,16 -> 0,24 s), mịn hơn
    const N = samples, pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; scene.add(mesh);
    const T = { blade, tipL: tipL.clone(), hiltL: hiltL.clone(), c: new THREE.Color(color), pts: [], onT: 0, mesh, fade,
      pow: 1, on(sec, pow = 1) { T.onT = Math.max(T.onT ?? 0, sec); T.pow = pow; }, setColor(c) { T.c.setHex(c); } };
    trails.push(T); return T;
  };
  const _tp = new THREE.Vector3(), _hp = new THREE.Vector3();
  function updateTrail(T, dt) {
    T.onT = Math.max(0, (T.onT ?? 0) - dt);
    for (const s of T.pts) s.age += dt;
    while (T.pts.length && T.pts[0].age > T.fade * (0.8 + 0.25 * (T.pts[0].pw ?? 1))) T.pts.shift();
    if (T.onT > 0 && T.blade && T.blade.visible !== false) {
      T.blade.updateWorldMatrix(true, false);
      T.blade.localToWorld(_tp.copy(T.tipL)); T.blade.localToWorld(_hp.copy(T.hiltL));
      const pw = T.pow ?? 1;
      _hp.lerp(_tp, Math.max(0.05, 0.35 - (pw - 1) * 0.3));            // vệt từ giữa lưỡi tới mũi; đòn mạnh: phủ gần cả lưỡi
      _tp.lerp(_hp, -(pw - 1) * 0.12);                                   // đòn mạnh: vệt vươn quá mũi kiếm 1 chút (kiếm khí)
      const last = T.pts.at(-1);
      if (!last || last.tip.distanceToSquared(_tp) > 0.0004) T.pts.push({ tip: _tp.clone(), hilt: _hp.clone(), age: 0, pw });
      const N = T.mesh.geometry.attributes.position.count / 2;
      while (T.pts.length > N) T.pts.shift();
    }
    const pts = T.pts, n = pts.length; T.mesh.visible = n >= 2; if (n < 2) return;
    const P = T.mesh.geometry.attributes.position, C = T.mesh.geometry.attributes.color, N = P.count / 2;
    for (let i = 0; i < N; i++) {
      const s = pts[Math.min(n - 1, Math.max(0, i - (N - n)))], pw = s.pw ?? 1, k = Math.max(0, 1 - s.age / (T.fade * (0.8 + 0.25 * pw))) * (i < N - n ? 0 : (i - (N - n)) / Math.max(1, n - 1)) * (0.75 + 0.3 * pw);
      P.setXYZ(i * 2, s.tip.x, s.tip.y, s.tip.z); P.setXYZ(i * 2 + 1, s.hilt.x, s.hilt.y, s.hilt.z);
      C.setXYZ(i * 2, T.c.r * k * 1.4 + k * 0.3, T.c.g * k * 1.4 + k * 0.3, T.c.b * k * 1.4 + k * 0.3);   // mũi sáng trắng hơn
      C.setXYZ(i * 2 + 1, T.c.r * k * 0.4, T.c.g * k * 0.4, T.c.b * k * 0.4);
    }
    P.needsUpdate = true; C.needsUpdate = true;
  }

  // ---------- ghép sẵn ----------
  FX.hit = (p, color = 0xff3050, heavy = false) => {
    FX.flash(p, color, heavy ? 2.4 : 1.5, 0.16); FX.flash(p, 0xffffff, heavy ? 1.1 : 0.7, 0.1);
    FX.sparks(p, color, heavy ? 22 : 12, { speed: heavy ? 9 : 6 });
    FX.sound(heavy ? "slashHeavy" : "hit", p, heavy ? 0.9 : 0.6);
  };
  FX.impact = (p, { r = 4, power = 1, color = 0xff4020 } = {}) => {
    const g = p.clone(); g.y = heightAt(p.x, p.z) + 0.3;
    FX.flash(g.clone().setY(g.y + 0.6), color, 4 + r * 1.2 * power, 0.32); FX.flash(g.clone().setY(g.y + 0.4), 0xffffff, 2 + r * 0.5, 0.14);
    FX.debris(g, r, Math.round(14 + 10 * r * power)); FX.dust(g, r * 1.1, 0x7a6a58, Math.round(10 + 3 * r));
    FX.sparks(g, color, Math.round(30 * power), { speed: 10, up: 1.2 });
    FX.sound("slam", g, Math.min(1.4, 0.7 + 0.3 * power));
  };

  // ---------- chữ tên chiêu + trời tối (lớp phủ trang) ----------
  let titleEl = null, darkEl = null;
  function css() {
    if (document.getElementById("skillpolish-css")) return;
    const st = document.createElement("style"); st.id = "skillpolish-css";
    st.textContent = `.sp-title{position:fixed;left:50%;top:26%;transform:translate(-50%,-50%);font:900 54px/1.1 "Segoe UI",sans-serif;letter-spacing:6px;color:#fff;pointer-events:none;z-index:60;white-space:nowrap;opacity:0;text-transform:uppercase}
.sp-title.show{animation:sp-in 1.9s ease-out forwards}
@keyframes sp-in{0%{opacity:0;transform:translate(-50%,-50%) scale(1.8);letter-spacing:30px}14%{opacity:1;transform:translate(-50%,-50%) scale(1);letter-spacing:6px}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.06)}}
.sp-dark{position:fixed;inset:0;pointer-events:none;z-index:55;opacity:0;transition:opacity .35s}`;
    document.head.appendChild(st);
  }
  FX.title = (text, color = "#ff2a4a") => {
    css(); titleEl ??= Object.assign(document.createElement("div"), { className: "sp-title" }); if (!titleEl.parentNode) document.body.appendChild(titleEl);
    titleEl.textContent = text; titleEl.style.textShadow = `0 0 18px ${color}, 0 0 42px ${color}, 0 4px 0 #000`;
    titleEl.classList.remove("show"); void titleEl.offsetWidth; titleEl.classList.add("show");
  };
  let darkT = 0;
  FX.darken = (sec = 2.5, k = 0.55, color = "40,0,10") => {
    css(); darkEl ??= Object.assign(document.createElement("div"), { className: "sp-dark" }); if (!darkEl.parentNode) document.body.appendChild(darkEl);
    darkEl.style.background = `radial-gradient(ellipse at center, rgba(${color},${k * 0.25}) 30%, rgba(${color},${k}) 75%, rgba(0,0,0,${Math.min(0.9, k * 1.3)}) 100%)`;
    darkEl.style.opacity = "1"; darkT = sec;
  };

  // ---------- tiếng (Web Audio tự tạo) ----------
  let ctx = null, master = null, noiseBuf = null;
  const lastPlay = {}, GAP = { hit: 0.05, slash: 0.06, slashHeavy: 0.08, dash: 0.1, slam: 0.12, blood: 0.08, charge: 0.5, ultimate: 0.5, fire: 0.2, ice: 0.1, wind: 0.2 };
  function unlock() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.75;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  addEventListener("pointerdown", unlock, true); addEventListener("keydown", unlock, true);
  function noise(t0, dur, { type = "lowpass", f0 = 2000, f1 = f0, q = 0.8, gain = 1, attack = 0.003 }, out) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(out); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }
  function tone(t0, dur, { type = "sine", f0 = 200, f1 = 60, gain = 1, attack = 0.004 }, out) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const REC = {
    hit: (t, o) => { noise(t, 0.08, { type: "bandpass", f0: 1900, f1: 600, q: 1.5, gain: 0.6 }, o); tone(t, 0.07, { type: "triangle", f0: 220, f1: 90, gain: 0.3 }, o); },
    slash: (t, o) => { noise(t, 0.2, { type: "bandpass", f0: 3500, f1: 900, q: 1.1, gain: 0.55, attack: 0.02 }, o); tone(t + 0.02, 0.12, { type: "triangle", f0: 900, f1: 300, gain: 0.12 }, o); },
    slashHeavy: (t, o) => { noise(t, 0.32, { type: "bandpass", f0: 2600, f1: 350, q: 0.9, gain: 0.75, attack: 0.02 }, o); tone(t, 0.28, { type: "sawtooth", f0: 230, f1: 70, gain: 0.25 }, o); },
    dash: (t, o) => { noise(t, 0.42, { type: "bandpass", f0: 500, f1: 2600, q: 0.7, gain: 0.5, attack: 0.08 }, o); },
    slam: (t, o) => { tone(t, 0.6, { f0: 95, f1: 28, gain: 1 }, o); noise(t, 0.7, { f0: 1800, f1: 70, gain: 0.85 }, o);
      for (let i = 0; i < 5; i++) noise(t + 0.15 + Math.random() * 0.5, 0.05, { type: "bandpass", f0: 1200 + Math.random() * 1500, q: 2, gain: 0.18 }, o); },   // đá lộp độp rơi
    blood: (t, o) => { noise(t, 0.28, { f0: 1100, f1: 180, q: 1.2, gain: 0.5 }, o); tone(t, 0.2, { f0: 170, f1: 55, gain: 0.35 }, o); },
    charge: (t, o) => { tone(t, 1.2, { type: "sawtooth", f0: 70, f1: 420, gain: 0.22, attack: 0.3 }, o); noise(t, 1.2, { type: "bandpass", f0: 300, f1: 3000, q: 2, gain: 0.25, attack: 0.4 }, o); },
    ultimate: (t, o) => { tone(t, 1.5, { f0: 75, f1: 20, gain: 1 }, o); noise(t, 1.6, { f0: 2600, f1: 45, gain: 1 }, o);
      for (let i = 0; i < 4; i++) tone(t + i * 0.05, 0.9, { type: "sine", f0: 1600 + i * 450, f1: 700, gain: 0.07 }, o); },
    fire: (t, o) => { noise(t, 0.7, { f0: 900, f1: 400, q: 0.4, gain: 0.45, attack: 0.1 }, o); },
    ice: (t, o) => { noise(t, 0.3, { type: "highpass", f0: 5000, f1: 2500, q: 2, gain: 0.4 }, o); for (let i = 0; i < 3; i++) tone(t + i * 0.04, 0.25, { f0: 2600 + Math.random() * 2000, f1: 1900, gain: 0.08 }, o); },
    wind: (t, o) => { noise(t, 0.9, { type: "bandpass", f0: 350, f1: 900, q: 1.5, gain: 0.4, attack: 0.25 }, o); },
  };
  const _ear = new THREE.Vector3();
  // 2026-11-25: ưu tiên FILE THU SẴN (lib3d/samples.js, static/vq/sfx - CC0); chưa tải xong / không có file -> tiếng tự tạo như cũ
  //   SV: độ to file so với tiếng tự tạo · BOTH: phát cả 2 cho dày tiếng (tuyệt chiêu, gồng)
  const SM = getSamples("static/vq/sfx/");
  const SV = { hit: 0.8, slash: 0.7, slashHeavy: 0.85, dash: 0.6, wind: 0.55, slam: 0.9, blood: 0.6, charge: 0.7, ultimate: 0.8, fire: 0.75, ice: 0.6 };
  const BOTH = { ultimate: 0.5, charge: 0.5, slam: 0.4 };
  const _r = new THREE.Vector3();
  FX.sound = (name, p = null, vol = 1) => {
    if (FX.muted || !REC[name]) return;
    let d = 0, pan = 0;
    if (p && camera) { camera.getWorldPosition(_ear); d = _ear.distanceTo(p); _r.setFromMatrixColumn(camera.matrixWorld, 0); pan = d > 1 ? ((p.x - _ear.x) * _r.x + (p.z - _ear.z) * _r.z) / d * 0.7 : 0; }
    const v = vol / (1 + d / 28); if (v < 0.03) return;
    const fromFile = SM.play(name, { vol: v * (SV[name] ?? 0.7), pan, pitch: name === "wind" ? 0.75 : name === "dash" ? 0.9 : 1 });
    if (!ctx || ctx.state !== "running") return;
    if (fromFile && !BOTH[name]) return;
    const t = ctx.currentTime; if (t - (lastPlay[name] ?? -9) < (GAP[name] ?? 0.05)) return; lastPlay[name] = t;
    const g = ctx.createGain(); g.gain.value = v * (fromFile ? BOTH[name] : 1); g.connect(master); REC[name](t, g);
  };

  // ---------- mỗi khung ----------
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  FX.update = (dt) => {
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; e.t += dt; const k = Math.min(1, e.t / e.dur); e.step(k, dt); if (k >= 1) { e.end?.(); live.splice(i, 1); } }
    // tia lửa
    for (let i = spk.length - 1; i >= 0; i--) { const s = spk[i]; s.t += dt; if (s.t >= s.life) { spk.splice(i, 1); continue; } s.v.y -= s.g * dt; s.p.addScaledVector(s.v, dt); }
    for (let i = 0; i < SPK; i++) {
      const s = spk[i];
      if (s) { const k = 1 - s.t / s.life; spkPos[i * 3] = s.p.x; spkPos[i * 3 + 1] = s.p.y; spkPos[i * 3 + 2] = s.p.z; spkCol[i * 3] = s.c.r * k; spkCol[i * 3 + 1] = s.c.g * k; spkCol[i * 3 + 2] = s.c.b * k; }
      else { spkPos[i * 3 + 1] = -9999; }
    }
    spkGeo.attributes.position.needsUpdate = true; spkGeo.attributes.color.needsUpdate = true; spkGeo.setDrawRange(0, spk.length);
    // đá văng: rơi, nảy 1 lần, nằm rồi nhỏ dần
    let n = 0;
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i]; r.t += dt; if (r.t >= r.life) { rocks.splice(i, 1); continue; }
      const gy = heightAt(r.p.x, r.p.z) + r.s * 0.5;
      if (r.p.y > gy || r.v.y > 0) { r.v.y -= 18 * dt; r.p.addScaledVector(r.v, dt); r.rot.x += r.w.x * dt; r.rot.y += r.w.y * dt; }
      if (r.p.y < gy) { r.p.y = gy; if (!r.bounced && r.v.y < -2) { r.v.y *= -0.3; r.v.x *= 0.5; r.v.z *= 0.5; r.bounced = true; } else { r.v.set(0, 0, 0); r.w.multiplyScalar(0.5); } }
    }
    for (const r of rocks) {
      const sh = r.t > r.life - 0.5 ? (r.life - r.t) / 0.5 : 1;
      _s.setScalar(r.s * sh); _q.setFromEuler(r.rot); rockMesh.setMatrixAt(n, _m.compose(r.p, _q, _s)); rockMesh.setColorAt(n, r.c); n++;
    }
    rockMesh.count = n; rockMesh.instanceMatrix.needsUpdate = true; if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    for (const T of trails) updateTrail(T, dt);
    if (darkT > 0) { darkT -= dt; if (darkT <= 0 && darkEl) darkEl.style.opacity = "0"; }
  };
  FX.dispose = () => { for (const T of trails) T.mesh.removeFromParent(); spkPts.removeFromParent(); rockMesh.removeFromParent(); titleEl?.remove(); darkEl?.remove(); };
  return FX;
}
