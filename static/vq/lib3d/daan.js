// Thư viện DẠ ẤN (Mark of the Eclipse / 夜印) - nội tại tướng hệ bóng tối (docs/thiet_ke_nu_hac_ky_si.md).
// Mỗi đòn trúng in 1 trăng khuyết đỏ xoay trên đầu mục tiêu (tối đa 3). Đủ 3 -> 3 trăng xoáy vào nhau thành NHẬT THỰC rồi nổ bóng đen
// (vòng sóng đỏ loang, khói đen bung, tiếng vỡ kính trầm). Ấn tồn tại 5 giây; mỗi mục tiêu kích nổ tối đa 1 lần / 3 giây.
//   const marks = createDaAn(scene, { mist });           mist: createDarkMist (tuỳ chọn) để bung khói khi nổ
//   const r = marks.add(obj, { height })  -> { count, detonate }   detonate = true: đòn này kích nổ (+60% sát thương phép theo thiết kế)
//   marks.count(obj) · mỗi khung marks.update(dt)
//   marks.onDetonate = (obj, pos) => {}                   -> báo trang / game lúc nổ thật (sau hoạt cảnh xoáy ~0,55 s)
import { THREE } from "../../lib3d/core.js";

let texMoon = null, texEclipse = null;
function moonTex() {                                                     // trăng khuyết đỏ máu, viền sáng
  if (texMoon) return texMoon;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.shadowColor = "rgba(255,40,30,1)"; g.shadowBlur = 18;
  g.fillStyle = "#ff3a2a"; g.beginPath(); g.arc(64, 64, 40, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = "destination-out"; g.shadowBlur = 0; g.beginPath(); g.arc(84, 52, 36, 0, Math.PI * 2); g.fill();
  return (texMoon = new THREE.CanvasTexture(c));
}
function eclipseTex() {                                                  // đĩa đen, vành đỏ rực loe ra (nhật thực)
  if (texEclipse) return texEclipse;
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  const gr = g.createRadialGradient(128, 128, 40, 128, 128, 126);
  gr.addColorStop(0, "rgba(255,60,30,1)"); gr.addColorStop(0.18, "rgba(255,40,20,0.9)"); gr.addColorStop(0.45, "rgba(160,10,30,0.45)"); gr.addColorStop(1, "rgba(80,0,40,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 28; k++) {                                         // tia vành
    const a = (k / 28) * Math.PI * 2 + Math.random() * 0.1, r0 = 48, r1 = 70 + Math.random() * 45;
    g.strokeStyle = `rgba(255,${60 + Math.random() * 60},40,0.5)`; g.lineWidth = 2 + Math.random() * 3;
    g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); g.stroke();
  }
  g.fillStyle = "#050208"; g.beginPath(); g.arc(128, 128, 46, 0, Math.PI * 2); g.fill();
  return (texEclipse = new THREE.CanvasTexture(c));
}

let ac = null;
function glassBreak(vol = 0.5) {                                         // tiếng vỡ kính trầm: tiếng ồn lọc dải + nốt trầm 60 Hz tắt dần
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime;
    const n = ac.sampleRate * 0.6, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * (Math.random() < 0.08 ? 2.5 : 1);
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.5); bp.Q.value = 2.5;
    const g1 = ac.createGain(); g1.gain.value = vol * 0.8; src.connect(bp).connect(g1).connect(ac.destination); src.start(t);
    const o = ac.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.7);
    const g2 = ac.createGain(); g2.gain.setValueAtTime(vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.8); o.connect(g2).connect(ac.destination); o.start(t); o.stop(t + 0.85);
  } catch { /* không có âm thanh */ }
}

export function createDaAn(scene, { mist = null, life = 5, cooldown = 3, max = 3, sound = true } = {}) {
  const S = new Map(), _p = new THREE.Vector3();
  const sprite = (tex, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.scale.setScalar(s); m.renderOrder = 5; scene.add(m); return m; };
  const rings = [];
  function state(obj, height) {
    let s = S.get(obj);
    if (!s) S.set(obj, (s = { n: 0, age: 0, cd: 0, spin: Math.random() * 6, boom: -1, h: height, moons: Array.from({ length: max }, () => sprite(moonTex(), 0.3)), ecl: sprite(eclipseTex(), 0.1) }));
    if (height != null) s.h = height;
    return s;
  }
  function add(obj, { height } = {}) {
    const s = state(obj, height ?? (obj.userData?.target?.h1 ?? 1.8) + 0.35);
    s.age = 0;
    if (s.boom >= 0) return { count: s.n, detonate: false };               // đang nổ
    s.n = Math.min(max, s.n + 1);
    const detonate = s.n >= max && s.cd <= 0;
    if (detonate) s.boom = 0;
    return { count: s.n, detonate };
  }
  function boom(obj, s, pos) {
    if (sound) glassBreak(0.45);
    mist?.burst(pos.clone().setY(0.1), { power: 1.2, radius: 1.3, n: 90 });
    mist?.slash(pos.clone().setY(0.5), pos.clone().setY(s.h), { power: 1, n: 40 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.position.copy(pos).setY(1.1); scene.add(ring); rings.push({ m: ring, t: 0 });
    api.onDetonate?.(obj, pos);
  }
  function update(dt) {
    for (const [obj, s] of S) {
      const pos = obj.getWorldPosition(_p); s.spin += dt * (s.boom >= 0 ? 14 : 2.2); s.cd = Math.max(0, s.cd - dt);
      if (s.boom < 0 && s.n > 0 && (s.age += dt) > life) s.n = 0;          // hết hạn
      const fade = s.boom < 0 ? Math.min(1, (life - s.age) / 0.5) : 1;
      let R = 0.34, eclS = 0;
      if (s.boom >= 0) {                                                // xoáy vào giữa (0-0,35 s) -> nhật thực lớn dần (0,35-0,55 s) -> nổ
        s.boom += dt; const k = Math.min(1, s.boom / 0.35); R = 0.34 * (1 - k * k);
        eclS = s.boom < 0.35 ? 0 : Math.min(1, (s.boom - 0.35) / 0.2);
        if (s.boom >= 0.55) { boom(obj, s, pos.clone()); s.boom = -1; s.n = 0; s.cd = cooldown; }
      }
      s.moons.forEach((m, i) => {
        const on = i < s.n && eclS < 1; m.visible = on; if (!on) return;
        const a = s.spin + (i / max) * Math.PI * 2;
        m.position.set(pos.x + Math.cos(a) * R, pos.y + s.h + Math.sin(s.spin * 1.3 + i) * 0.03, pos.z + Math.sin(a) * R);
        m.material.rotation = -a; m.material.opacity = fade; m.scale.setScalar(0.3 * (1 + 0.15 * Math.sin(s.spin * 2 + i)));
      });
      s.ecl.visible = eclS > 0; s.ecl.position.set(pos.x, pos.y + s.h, pos.z); s.ecl.scale.setScalar(0.15 + eclS * 0.85); s.ecl.material.rotation = s.spin * 0.2;
    }
    for (let i = rings.length - 1; i >= 0; i--) {                       // vòng sóng đỏ loang 0 -> 3,2 m trong 0,45 s
      const r = rings[i]; r.t += dt; const k = r.t / 0.45;
      r.m.scale.setScalar(0.2 + 3 * Math.sqrt(Math.min(1, k))); r.m.material.opacity = Math.max(0, 1 - k);
      if (k >= 1) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(i, 1); }
    }
  }
  const api = { add, update, count: (obj) => S.get(obj)?.n ?? 0, onDetonate: null };
  return api;
}
