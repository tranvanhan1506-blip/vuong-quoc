// Thư viện HIỆU ỨNG HẮC ÁM cho chiêu tướng hệ bóng tối (Arissa + rồng Nyx) - chỉ lo HÌNH, sát thương do skills_arissa.js tính.
//   const vfx = createDarkVfx(scene);   mỗi khung: vfx.update(dt, camera)
//   const sh = vfx.shadowForm(model)  -> sh.set(k)  k 0..1: người hoá bóng (đen dần, mờ, viền đỏ tím); 0 = trả lại vật liệu gốc
//   vfx.crescent(p, dir, { width, life, tilt, color })   -> vệt TRĂNG KHUYẾT đỏ máu bay theo dir (Nguyệt Ảnh Trảm), nở to rồi tan
//   vfx.number(p, value, { crit, color, small })          -> số sát thương bật lên rồi bay lên mờ dần (crit: to, vàng đỏ, có "!" · small: số nhỏ cho độc)
//   vfx.text(p, str, { color, size })                     -> chữ nổi (thoại, "KẾT LIỄU"...)
//   vfx.cracks(p, r, { life })                             -> NỨT ĐỎ hình tròn trên mặt đất (Giáng Thế): loé đỏ rồi tắt nhanh (mặc định 0,5 s)
//       trả về mesh, mesh.userData.points = các điểm (thế giới) dọc rãnh nứt -> cho khói / độc bốc lên đúng chỗ rãnh
//   vfx.pool(p, r, { life })                               -> VŨNG BÓNG tím đen loang trên mặt đất (Ám Viêm Long Tức): loang ra, gợn viền tím, tan dần
//   vfx.shock(p, r, { color, life })                       -> vòng sóng chấn loang trên mặt đất + vòm sáng mờ bung lên
//   vfx.airBurst(p, { color, r, life })                    -> sóng xung kích trên không (đạp khí bật lên): 2 vòng ngang, chớp, tia gió, vệt khí dội xuống
// Nhẹ: ảnh vẽ canvas dùng chung, mỗi hiệu ứng 1 mặt phẳng / sprite, không đèn.
import { THREE } from "../../lib3d/core.js";

let texCres = null;
function crescentTex() {                                                 // trăng khuyết mảnh, lõi trắng hồng, viền đỏ máu loe sáng
  if (texCres) return texCres;
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d");
  const arc = (w, color, blur) => {
    g.save(); g.shadowColor = color; g.shadowBlur = blur; g.fillStyle = color; g.beginPath();
    g.ellipse(256, 236, 236, 210, 0, Math.PI, 0); g.ellipse(256, 236 + w, 236 - w * 0.6, 210 - w, 0, 0, Math.PI, true); g.closePath(); g.fill(); g.restore();
  };
  arc(70, "rgba(120,0,20,0.55)", 30); arc(44, "rgba(200,0,20,0.9)", 24); arc(16, "rgba(255,110,100,1)", 10);
  const fade = g.createLinearGradient(0, 0, 512, 0);                     // 2 đầu mũi nhọn mờ dần
  fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(0.18, "rgba(0,0,0,0)"); fade.addColorStop(0.82, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out"; g.fillStyle = fade; g.fillRect(0, 0, 512, 256);
  texCres = new THREE.CanvasTexture(c); texCres.colorSpace = THREE.SRGBColorSpace;
  return texCres;
}
const TXT = new Map();                                                    // ảnh chữ dùng lại (số sát thương lặp nhiều): khỏi vẽ canvas + tải ảnh lên card đồ hoạ mỗi lần trúng
function textTex(str, color, crit) {
  const key = str + "|" + color + "|" + (crit ? 1 : 0), hit = TXT.get(key);
  if (hit) { TXT.delete(key); TXT.set(key, hit); return hit; }             // dùng gần đây: đưa xuống cuối
  const made = makeTextTex(str, color, crit); made.t.userData.keep = true; TXT.set(key, made);
  if (TXT.size > 160) { const [k0, v0] = TXT.entries().next().value; TXT.delete(k0); v0.t.userData.keep = false; v0.t.userData.old = true; if (!v0.t.userData.inUse) v0.t.dispose(); }
  return made;
}
function makeTextTex(str, color, crit) {                                 // chữ có viền đen, canvas vừa khít
  const c = document.createElement("canvas"), g = c.getContext("2d"), fs = crit ? 64 : 48;
  g.font = `bold ${fs}px Arial Black, Arial, sans-serif`; const w = Math.ceil(g.measureText(str).width) + 20;
  c.width = w; c.height = fs + 20; g.font = `bold ${fs}px Arial Black, Arial, sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
  g.lineWidth = 8; g.strokeStyle = "rgba(10,0,10,0.9)"; g.strokeText(str, w / 2, c.height / 2);
  g.fillStyle = color; g.fillText(str, w / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { t, aspect: w / c.height };
}

let texCrack = null, crackPts = [];                                   // crackPts: điểm dọc rãnh, toạ độ -1..1 (x ảnh, y ảnh xuống)
function crackTex() {                                                    // vết nứt toả tròn: tia gãy khúc + nhánh + vòng nứt, lõi đỏ cam sáng
  if (texCrack) return texCrack;
  const N = 512, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), C = N / 2;
  const line = (pts, w, col, blur) => { g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = "round"; g.shadowColor = col; g.shadowBlur = blur; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.restore(); };
  const paths = [];
  for (let k = 0; k < 14; k++) {                                         // tia chính
    let a = (k / 14) * Math.PI * 2 + Math.random() * 0.3, r = 18, pts = [[C + Math.cos(a) * r, C + Math.sin(a) * r]];
    const R = C * (0.62 + Math.random() * 0.34);
    while (r < R) { r += 14 + Math.random() * 18; a += (Math.random() - 0.5) * 0.35; pts.push([C + Math.cos(a) * r, C + Math.sin(a) * r]);
      if (Math.random() < 0.18) { let b = a + (Math.random() < 0.5 ? 0.5 : -0.5), rr = r; const br = [pts.at(-1)];
        for (let j = 0; j < 3; j++) { rr += 12 + Math.random() * 14; b += (Math.random() - 0.5) * 0.4; br.push([C + Math.cos(b) * rr, C + Math.sin(b) * rr]); } paths.push([br, 0.5]); } }
    paths.push([pts, 1]);
  }
  for (const rr of [0.33, 0.6]) {                                        // vòng nứt đứt quãng
    let a = Math.random() * 6; const end = a + Math.PI * 2;
    while (a < end) { const seg = []; const l = 0.3 + Math.random() * 0.6; for (let t = a; t < Math.min(end, a + l); t += 0.08) seg.push([C + Math.cos(t) * C * rr * (1 + (Math.random() - 0.5) * 0.06), C + Math.sin(t) * C * rr * (1 + (Math.random() - 0.5) * 0.06)]); if (seg.length > 1) paths.push([seg, 0.6]); a += l + 0.15 + Math.random() * 0.4; }
  }
  crackPts = paths.flatMap(([pts]) => pts.map(([x, y]) => [(x - C) / C, (y - C) / C]));
  for (const [pts, w] of paths) line(pts, 9 * w, "rgba(60,0,8,0.85)", 14);
  for (const [pts, w] of paths) line(pts, 3.5 * w, "rgba(230,20,10,1)", 8);
  for (const [pts, w] of paths) line(pts, 1.2 * w, "rgba(255,140,90,1)", 0);
  const gr = g.createRadialGradient(C, C, 0, C, C, C * 0.3); gr.addColorStop(0, "rgba(40,0,6,0.85)"); gr.addColorStop(1, "rgba(40,0,6,0)");
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  texCrack = new THREE.CanvasTexture(c); texCrack.colorSpace = THREE.SRGBColorSpace;
  return texCrack;
}

let texSoftRing = null, texSoftDot = null;
function softRingTex() {                                                  // gợn khí: vòng loang mép mềm, đậm nhạt không đều (như không khí méo)
  if (texSoftRing) return texSoftRing;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), C = 64;
  const gr = g.createRadialGradient(C, C, 0, C, C, C);
  gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,0)"); gr.addColorStop(0.8, "rgba(255,255,255,0.75)"); gr.addColorStop(0.9, "rgba(255,255,255,0.3)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = "destination-out";                       // xoá loang lổ vài chỗ -> vòng không đều, ảo
  for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, x = C + Math.cos(a) * 50, y = C + Math.sin(a) * 50, rr = 10 + Math.random() * 16;
    const e = g.createRadialGradient(x, y, 0, x, y, rr); e.addColorStop(0, "rgba(0,0,0,0.6)"); e.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = e; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  texSoftRing = new THREE.CanvasTexture(c); texSoftRing.userData.keep = true;
  return texSoftRing;
}
function softDotTex() {
  if (texSoftDot) return texSoftDot;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,0.8)"); gr.addColorStop(0.4, "rgba(255,255,255,0.25)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  texSoftDot = new THREE.CanvasTexture(c); texSoftDot.userData.keep = true;
  return texSoftDot;
}
let texPool = null;
function poolTex() {                                                     // vũng bóng: lõi tím đen đặc, mép loang lổ, viền tím sáng mờ
  if (texPool) return texPool;
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"), C = N / 2;
  g.beginPath();
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, r = C * (0.78 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7)); i ? g.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r) : g.moveTo(C + Math.cos(a) * r, C + Math.sin(a) * r); }
  g.closePath(); g.save(); g.shadowColor = "rgba(170,60,255,1)"; g.shadowBlur = 18; g.strokeStyle = "rgba(150,50,230,0.8)"; g.lineWidth = 5; g.stroke(); g.restore();
  const gr = g.createRadialGradient(C, C, 0, C, C, C * 0.9); gr.addColorStop(0, "rgba(8,0,14,0.92)"); gr.addColorStop(0.75, "rgba(25,0,40,0.85)"); gr.addColorStop(1, "rgba(70,10,110,0.6)");
  g.fillStyle = gr; g.fill();
  texPool = new THREE.CanvasTexture(c); texPool.colorSpace = THREE.SRGBColorSpace;
  return texPool;
}

export function createDarkVfx(scene) {
  const live = [];
  const add = (obj, life, tick) => { scene.add(obj); live.push({ obj, life, t: 0, tick }); return obj; };

  function shadowForm(model) {
    const mats = [];
    model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!mats.some((e) => e.m === m))
      mats.push({ m, color: m.color?.clone(), em: m.emissive?.clone(), ei: m.emissiveIntensity, tr: m.transparent, op: m.opacity, dw: m.depthWrite }); });
    let cur = 0; const black = new THREE.Color(0x050008), rim = new THREE.Color(0x1c0210);
    return {
      get k() { return cur; },
      set(k) {
        k = THREE.MathUtils.clamp(k, 0, 1); if (Math.abs(k - cur) < 1e-3 && k > 0) return; cur = k;
        for (const e of mats) {
          if (e.color) e.m.color.copy(e.color).lerp(black, k);
          if (e.em) { e.m.emissive.copy(e.em).lerp(rim, k); e.m.emissiveIntensity = THREE.MathUtils.lerp(e.ei ?? 1, 1, k); }
          const on = k > 0.01, tr = on || e.tr; if (e.m.transparent !== tr) { e.m.transparent = tr; e.m.needsUpdate = true; }   // chỉ dịch lại vật liệu khi đổi trong suốt
          e.m.opacity = on ? e.op * (1 - 0.3 * k) : e.op; e.m.depthWrite = on ? k < 0.5 : e.dw;
        }
      },
    };
  }

  // trăng khuyết: mặt phẳng nằm ngang (nghiêng tilt rad quanh hướng bay), lồi về phía trước, bay theo dir
  function crescent(p, dir, { width = 3.2, life = 0.55, speed = 9, tilt = 0.25, color = 0xffffff } = {}) {
    const d = dir.clone().setY(0).normalize();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: crescentTex(), color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.renderOrder = 13; m.position.copy(p);
    // mặt phẳng: trục x = ngang (vuông góc hướng bay), trục y ảnh (lồi) = hướng bay
    const side = new THREE.Vector3(d.z, 0, -d.x), nrm = new THREE.Vector3().crossVectors(side, d);   // hệ thuận tay phải (pháp tuyến chĩa xuống, vẽ 2 mặt)
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, d, nrm));
    m.rotateY(tilt);
    return add(m, life, (k, dt) => {
      m.position.addScaledVector(d, speed * dt * (1 - k * 0.7));
      const s = width * (0.55 + 0.6 * Math.sqrt(k)); m.scale.set(s, s, 1);
      m.material.opacity = k < 0.15 ? k / 0.15 : Math.pow(1 - (k - 0.15) / 0.85, 1.5);
    });
  }

  function sprite(p, str, color, crit, h, life, rise) {
    const { t, aspect } = textTex(str, color, crit);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 20; s.position.copy(p); const vx = (Math.random() - 0.5) * 0.8;
    return add(s, life, (k, dt) => {
      const pop = k < 0.12 ? 0.6 + 0.9 * (k / 0.12) : k < 0.2 ? 1.5 - (k - 0.12) / 0.08 * 0.5 : 1;   // bật to rồi về cỡ
      s.scale.set(h * aspect * pop, h * pop, 1); s.position.y += rise * dt * (1 - k); s.position.x += vx * dt;
      s.material.opacity = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
    });
  }
  const number = (p, value, { crit = false, color, small = false } = {}) =>          // small: số nhỏ (độc, cháy theo nhịp)
    sprite(p, Math.round(value) + (crit ? "!" : ""), color ?? (crit ? "#ffcf40" : "#ff5a4a"), crit, crit ? 0.55 : small ? 0.26 : 0.38, small ? 0.8 : 1.0, small ? 0.9 : 1.4);
  const text = (p, str, { color = "#e8d0ff", size = 0.32, life = 1.6 } = {}) => sprite(p, str, color, false, size, life, 0.5);

  function cracks(p, r = 4, { life = 0.5 } = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.copy(p).setY(p.y + 0.03); m.rotation.y = Math.random() * 6; m.renderOrder = 9;
    const cs = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y);         // ảnh (x, y xuống) -> mặt phẳng (x, z) -> quay quanh trục đứng
    m.userData.points = crackPts.map(([u, v]) => new THREE.Vector3(p.x + (u * cs + v * sn) * r, p.y + 0.05, p.z + (-u * sn + v * cs) * r));
    return add(m, life, (k) => {                                          // loé sáng 0,1 s -> rực đỏ -> nguội dần (nhấp nháy như dung nham)
      const t = k * life; m.scale.setScalar(t < 0.08 ? 0.3 + 0.7 * (t / 0.08) : 1);   // loé ra 0,08 s, giữ, tắt nhanh ở 40% cuối
      m.material.opacity = k < 0.6 ? 1 : Math.pow(1 - (k - 0.6) / 0.4, 1.5);
    });
  }
  function pool(p, r = 1.5, { life = 3 } = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.position.copy(p).setY(p.y + 0.025); m.rotation.y = Math.random() * 6; m.renderOrder = 8;
    return add(m, life, (k) => {                                          // loang ra 0,3 s, gợn nhẹ, tan ở 25% cuối
      const t = k * life, s = (t < 0.3 ? 0.4 + 0.6 * (t / 0.3) : 1) * (1 + 0.03 * Math.sin(t * 4));
      m.scale.set(s, 1, s); m.material.opacity = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    });
  }
  function shock(p, r = 4, { color = 0xff2a1a, life = 0.5 } = {}) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    ring.position.copy(p).setY(p.y + 0.06); ring.renderOrder = 12;
    add(ring, life, (k) => { ring.scale.setScalar(0.3 + r * Math.sqrt(k)); ring.material.opacity = 1 - k; });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x200008, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    dome.position.copy(p); dome.renderOrder = 12;
    return add(dome, life * 0.8, (k) => { const s = 0.4 + r * 0.7 * Math.sqrt(k); dome.scale.set(s, s * 0.45, s); dome.material.opacity = 0.45 * (1 - k); });
  }

  // sóng xung kích TRÊN KHÔNG (đạp khí bật lên - nhảy lần 2) - 2026-11-26 làm lại cho MỜ ẢO (người dùng: "khá đậm, chưa chân thực"):
  //   2 gợn khí mép mềm (ảnh vòng loang, không viền cứng) loang ra rồi tan, 1 quầng sáng rất nhạt, vài sợi gió mảnh mờ; bỏ quả cầu chớp + chóp khí đặc
  function airBurst(p, { color = 0xbfe4ff, r = 3.2, life = 0.45 } = {}) {
    const L = life * 1.5;                                                  // tan chậm hơn 1 chút cho mềm
    const mk = (map, o) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    for (const [delay, rr, a0] of [[0, r, 0.42], [0.09, r * 0.72, 0.28]]) {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mk(softRingTex(), 0));
      ring.position.copy(p); ring.renderOrder = 13; ring.rotation.y = Math.random() * 6.28;
      add(ring, L + delay, (k) => { const t = Math.max(0, k * (L + delay) - delay) / L, e = 1 - (1 - t) * (1 - t);   // chậm dần như gợn khí
        ring.scale.setScalar(0.3 + rr * e); ring.material.opacity = t > 0 ? a0 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (1 - t) * 1.6 : 0; });
    }
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mk(softDotTex(), 0.22));   // quầng sáng nhạt dưới chân
    glow.position.copy(p); glow.renderOrder = 12;
    add(glow, life * 0.6, (k) => { glow.scale.setScalar(0.5 + r * 0.35 * k); glow.material.opacity = 0.22 * (1 - k); });
    const N = 8, pos = new Float32Array(N * 6), dirs = [];                  // sợi gió: mảnh, ít, mờ
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + Math.random() * 0.5; dirs.push([Math.cos(a), -0.1 - Math.random() * 0.15, Math.sin(a), 0.6 + Math.random() * 0.5]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    lines.position.copy(p); lines.renderOrder = 13; lines.frustumCulled = false;
    return add(lines, life, (k) => {
      const a = 0.5 + r * 0.8 * Math.sqrt(k), b = a - 0.6 * (1 - k);
      dirs.forEach(([x, y, z, s], i) => { pos.set([x * b * s, y * b * s, z * b * s, x * a * s, y * a * s, z * a * s], i * 6); });
      geo.attributes.position.needsUpdate = true; lines.material.opacity = 0.3 * (1 - k);
    });
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i]; e.t += dt; const k = Math.min(1, e.t / e.life); e.tick(k, dt);
      if (k >= 1) { scene.remove(e.obj); e.obj.geometry?.dispose?.(); const mp = e.obj.material.map; if (mp && e.obj.isSprite && (!mp.userData.keep || mp.userData.old)) mp.dispose(); e.obj.material.dispose(); live.splice(i, 1); }
    }
  }
  return { shadowForm, crescent, number, text, cracks, pool, shock, airBurst, update, get count() { return live.length; } };
}
