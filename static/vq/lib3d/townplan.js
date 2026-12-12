// BỐ CỤC THÀNH (bản điện thoại, 2026-11-26 người dùng: "đi trong chợ khá nhỏ, không biết sạp bán gì, sắp xếp lại nhà / chợ")
//   import { signBoard, pave, well, tableSet, hintSprite } from "./lib3d/townplan.js";
//   - signBoard({ title, sub, w, color }) -> Mesh biển gỗ chữ VIỆT 2 mặt (tên to + món bán nhỏ), tự sáng nhẹ để đêm vẫn đọc được
//   - pave({ heightAt, cx, cz, L, W, color }) -> Mesh mặt lát đá bám địa hình (sân giếng, lối khu nghề)
//   - well() -> Group giếng làng: thành đá tròn, 2 cột + mái nhỏ, tời gỗ, gàu · foot ~ 2,6 m
//   - tableSet({ seed }) -> Group bàn vuông + 4 ghế đẩu + bát đĩa (quán ăn giữa chợ)
//   - hintSprite(text) -> Sprite chữ nổi (ẩn sẵn: opacity 0) - VD "🛒 Bấm để mua" trên đầu thương nhân
import { THREE } from "../../lib3d/core.js";
import { surface, SCALE } from "../../lib3d/surfaces.js";

function wrapCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function texOf(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const hex = (n) => "#" + n.toString(16).padStart(6, "0");

// biển gỗ chữ Việt: nền gỗ sẫm, viền màu nghề, dòng 1 to (tên), dòng 2 nhỏ (món bán) · 2 mặt (PlaneGeometry DoubleSide lật chữ -> dựng 2 tấm)
export function signBoard({ title, sub = "", w = 3.6, color = 0xd9b56a } = {}) {
  const CW = 768, CH = sub ? 220 : 150, [c, g] = wrapCanvas(CW, CH);
  g.fillStyle = "#24170c"; g.fillRect(0, 0, CW, CH);
  g.strokeStyle = hex(color); g.lineWidth = 14; g.strokeRect(7, 7, CW - 14, CH - 14);
  g.textAlign = "center"; g.textBaseline = "middle";
  const fit = (txt, px, maxW, weight) => { let s = px; do { g.font = `${weight} ${s}px "Segoe UI", sans-serif`; s -= 4; } while (g.measureText(txt).width > maxW && s > 20); };
  fit(title, 92, CW - 60, "bold"); g.fillStyle = "#ffe2a0"; g.fillText(title, CW / 2, sub ? 78 : CH / 2 + 4);
  if (sub) { fit(sub, 54, CW - 60, "600"); g.fillStyle = "#f2e6cc"; g.fillText(sub, CW / 2, 168); }
  const h = w * CH / CW, tex = texOf(c);
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.8 });
  const grp = new THREE.Group();
  for (const r of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.rotation.y = r; m.position.z = r ? -0.035 : 0.035; grp.add(m); }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0x3a2614, roughness: 0.9 }));
  grp.add(frame);
  grp.userData.size = [w, h];
  grp.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return grp;
}

// mặt lát đá: tấm L (trục x) × W (trục z) tâm (cx, cz), bám địa hình, nhô 0,05 m
export function pave({ heightAt, cx, cz, L, W, color = 0xb8b2a6, lift = 0.05 }) {
  const geo = new THREE.PlaneGeometry(L, W, Math.max(1, Math.ceil(L / 4)), Math.max(1, Math.ceil(W / 4))).rotateX(-Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, z = p.getZ(i) + cz; p.setY(i, heightAt(x, z) + lift); uv.setXY(i, x / SCALE.ashlar, z / SCALE.ashlar); }
  geo.computeVertexNormals();
  const m = surface("ashlar").clone(); m.color.set(color);
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(cx, 0, cz); mesh.receiveShadow = true;
  return mesh;
}

// giếng làng
export function well() {
  const g = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.95 }), wood = new THREE.MeshStandardMaterial({ color: 0x5a3c22, roughness: 0.85 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.9, 16, 1, true), stone); ring.position.y = 0.45; g.add(ring);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 6, 18).rotateX(Math.PI / 2), stone); lip.position.y = 0.9; g.add(lip);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1e3a48, roughness: 0.15, metalness: 0.3 })); water.position.y = 0.55; g.add(water);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), wood); p.position.set(sx * 1.2, 1.15, 0); g.add(p); }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.3, 8).rotateZ(Math.PI / 2), wood); axle.position.y = 1.75; g.add(axle);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0xc8b48a })); rope.position.y = 1.3; g.add(rope);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 10), wood); bucket.position.y = 0.75; g.add(bucket);
  const roofM = new THREE.MeshStandardMaterial({ color: 0x4a4e56, roughness: 0.8 });
  for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 1.15), roofM); r.position.set(0, 2.55, sz * 0.48); r.rotation.x = sz * 0.5; g.add(r); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  g.userData.foot = [2.6, 2.6];
  return g;
}

// bàn quán + 4 ghế đẩu + bát
export function tableSet({ seed = 1 } = {}) {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: 0x3e2a18, roughness: 0.9 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 1.1), wood); top.position.y = 0.76; g.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.74, 0.07), dark); l.position.set(sx * 0.46, 0.37, sz * 0.46); g.add(l); }
  for (const [x, z] of [[0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.45, 8), dark); s.position.set(x, 0.225, z); g.add(s);
  }
  const bowl = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.5 });
  for (let i = 0; i < 2 + (seed % 2); i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.08, 10), bowl); b.position.set(-0.25 + i * 0.25, 0.835, (i % 2 ? 0.2 : -0.15)); g.add(b); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

// bong bóng lời nói (Sprite, ẩn sẵn) - chữ tự xuống dòng, tối đa ~3 dòng
export function speechSprite(text, h = 1.0) {
  const F = "600 30px sans-serif", W = 520, [c0, g0] = wrapCanvas(8, 8); g0.font = F;
  const lines = [], words = String(text).split(" "); let cur = "";
  for (const w of words) { const t = cur ? cur + " " + w : w; if (g0.measureText(t).width > W - 40 && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  const H = 24 + lines.length * 38 + 18, [c, g] = wrapCanvas(W, H);
  g.fillStyle = "rgba(255,248,230,0.94)"; g.strokeStyle = "#8a6a3a"; g.lineWidth = 3;
  g.beginPath(); g.roundRect ? g.roundRect(2, 2, W - 4, H - 20, 20) : g.rect(2, 2, W - 4, H - 20); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 14, H - 19); g.lineTo(W / 2, H - 2); g.lineTo(W / 2 + 14, H - 19); g.closePath(); g.fill();
  g.font = F; g.fillStyle = "#3a2410"; g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach((l, i) => g.fillText(l, W / 2, 24 + i * 38 + 6));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texOf(c), transparent: true, depthWrite: false, depthTest: false, opacity: 0, toneMapped: false }));   // không tone mapping: chữ / nền giữ đúng màu
  s.scale.set(h * 2.6, h * 2.6 * H / W, 1); s.renderOrder = 22; s.visible = false;
  return s;
}
// chữ nổi (Sprite) ẩn sẵn - đổi material.opacity để hiện
export function hintSprite(text, h = 0.7) {
  const F = "bold 40px sans-serif", [c0, g0] = wrapCanvas(8, 8); g0.font = F;
  const w = Math.ceil(g0.measureText(text).width) + 44, [c, g] = wrapCanvas(w, 64);
  g.fillStyle = "rgba(30,60,30,0.85)"; g.strokeStyle = "#a8f0a0"; g.lineWidth = 3;
  g.beginPath(); g.roundRect ? g.roundRect(2, 2, w - 4, 60, 18) : g.rect(2, 2, w - 4, 60); g.fill(); g.stroke();
  g.font = F; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f0ffe8"; g.fillText(text, w / 2, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texOf(c), transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  s.scale.set(h * w / 64, h, 1); s.renderOrder = 21; s.visible = false;
  return s;
}

// biển cắm BÊN LỀ đường (2 cột + biển chữ Việt): không đặt trên lối đi - máy quay điện thoại thấp, đi qua dưới biển là bị che kín màn hình
//   signPost({ title, sub, w, H }) -> Group (đáy ở y = 0) · userData.posts = [[dx, 0], ...] toạ độ cột để chặn lưới đi
export function signPost({ title, sub = "", w = 3.6, H = 2.5, color } = {}) {
  const g = new THREE.Group(), bd = signBoard({ title, sub, w, color }), [, h] = bd.userData.size;
  bd.position.y = H; g.add(bd);
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2614, roughness: 0.9 }), px = w / 2 - 0.25, ph = H + h / 2 + 0.15;
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, ph, 0.16), wood); p.position.set(sx * px, ph / 2, -0.06); p.castShadow = true; g.add(p); }
  g.userData.posts = [[-px, 0], [px, 0]];
  return g;
}
