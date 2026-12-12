// BẢN ĐỒ LỚN 2D (nút 🗺 cạnh bản đồ nhỏ / phím M): địa hình nhìn từ trên xuống (núi có bóng đổ, nước, đồng cỏ, đường),
// tên các vùng + cổng + trại; chỗ chưa khám phá phủ mây tối (sương mù chiến tranh fogofwar.js).
//   import { createBigMap } from "./lib3d/bigmap.js";
//   const big = createBigMap({ size, stage, units, fow, heightAt, colorAt, paths, marks, labels, onJump, onOrder, title, anchor });
//     colorAt(x, z, h) -> [r, g, b]      màu đất 1 điểm (cùng màu bản đồ nhỏ); bóng đổ núi tự tính từ heightAt
//     paths: [[[x, z], ...], ...]        đường đất
//     marks: [{ x, z, icon, name, color, r, hidden }]   (getter được: trại đã dẹp -> r 0); hidden = chỉ hiện khi đã khám phá
//     labels: [{ x, z, text, big }]      tên vùng, chỉ hiện khi đã khám phá
//     dirs: { up, down, left, right }    tên hướng 4 cạnh -> la bàn góc trên phải
//     onJump(x, z) bấm chuột trái (không kéo) · onOrder(p) chuột phải · anchor: phần tử để gắn nút 🗺 cạnh
//   -> { open(), close(), toggle(), draw(), get isOpen() }
// Điều khiển: lăn chuột phóng to / thu nhỏ quanh con trỏ, kéo chuột trái để dời, nút ＋ − ⌖ (về tướng) ⤢ (cả vùng đã khám phá).
// Mở ra: tự khung vào vùng đã khám phá (không còn cảnh cả bản đồ đen với 1 chấm nhỏ ở giữa).
// Nền vẽ dần lúc rảnh (từng dải hàng, không làm giật game), lúc mở bản đồ chỉ vẽ lại lớp sương + dấu.
import { THREE } from "../../lib3d/core.js";

export function createBigMap({ size, stage, units, fow = null, heightAt, colorAt, paths = [], marks = [], labels = [], dirs = null,
  onJump = null, onOrder = null, title = "🗺 Bản đồ", anchor = null, res = 1024 } = {}) {
  const R = res;
  const tmp = new THREE.Vector3();

  // ---------- giao diện (bộ chọn riêng .bm-*: không bị CSS chung của game đè) ----------
  const css = document.createElement("style");
  css.textContent = `
.bigmap-btn{flex:none;align-self:flex-start;width:34px;height:34px;margin-left:-4px;border:2px solid #d6b56d;border-radius:8px;background:#1a2230;color:#fff;font-size:18px;cursor:pointer;padding:0}
.bigmap-btn:hover{background:#26324a;transform:none;box-shadow:none}
.bm-wrap{position:fixed;inset:0;z-index:160;display:none;align-items:center;justify-content:center;background:rgba(4,6,10,.72);backdrop-filter:blur(2px)}
.bm-wrap.on{display:flex}
.bm-box{box-sizing:border-box;display:flex;flex-direction:column;width:min(94vw,calc(88vh + 260px));height:min(92vh,980px);padding:0;border:1px solid #6b5a3a;border-radius:12px;
  background:linear-gradient(#1b1f27,#12151b);color:#e8e2d0;box-shadow:0 18px 60px rgba(0,0,0,.65),inset 0 0 0 1px rgba(214,181,109,.15);font:13px "Segoe UI",sans-serif;overflow:hidden}
.bm-head{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid #3a3326;background:linear-gradient(#262016,#1a1610)}
.bm-head .bm-t{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:700 17px "Segoe UI",sans-serif;letter-spacing:.3px;color:#f0d896}
.bm-head .bm-st{flex:none;font-size:12px;color:#a89c80;white-space:nowrap}
.bm-wrap .bm-ib{flex:none;width:32px;height:30px;margin:0;padding:0;border:1px solid #5a4c32;border-radius:7px;background:#231e16;color:#f0d896;font:600 16px "Segoe UI",sans-serif;cursor:pointer;line-height:28px;text-align:center}
.bm-wrap .bm-ib:hover{background:#3a3020;border-color:#d6b56d;transform:none;box-shadow:none}
.bm-wrap .bm-x{margin-left:4px;color:#e8c0a0}
.bm-body{flex:1 1 auto;display:flex;min-height:0}
.bm-view{position:relative;flex:1 1 auto;min-width:0;background:#0a0d12}
.bm-cv{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none}
.bm-cv.drag{cursor:grabbing}
.bm-tip{position:absolute;pointer-events:none;display:none;padding:4px 8px;border:1px solid #6b5a3a;border-radius:6px;background:rgba(16,14,10,.92);color:#f0e6c8;font-size:12px;white-space:nowrap;transform:translate(12px,-50%)}
.bm-side{flex:0 0 240px;box-sizing:border-box;padding:12px 14px;border-left:1px solid #3a3326;background:#15130f;overflow:auto}
.bm-side h4{margin:4px 0 8px;font:700 12px "Segoe UI",sans-serif;letter-spacing:1px;text-transform:uppercase;color:#bfa66a}
.bm-side .bm-row{display:flex;align-items:center;gap:8px;margin:5px 0;color:#d8d0bc}
.bm-side .bm-sw{flex:none;width:14px;height:14px;border-radius:3px;border:1px solid rgba(255,255,255,.25)}
.bm-side .bm-dot{flex:none;width:16px;height:16px;border-radius:50%;display:grid;place-items:center;font-size:10px;border:1px solid #fff}
.bm-side .bm-keys{margin-top:14px;padding-top:10px;border-top:1px solid #3a3326;color:#a89c80;line-height:1.7}
.bm-side kbd{display:inline-block;min-width:16px;padding:0 5px;border:1px solid #5a4c32;border-bottom-width:2px;border-radius:4px;background:#231e16;color:#f0d896;font:11px Consolas,monospace;text-align:center}
@media (max-width:900px){.bm-side{display:none}}`;
  document.head.appendChild(css);
  const wrap = document.createElement("div"); wrap.className = "bm-wrap";
  const legend = [["#8c8576", "Núi, đá"], ["#3c6e78", "Sông, biển"], ["#5c8c40", "Đồng cỏ, rừng"], ["#c9a56b", "Đường"], ["#151a24", "Chưa khám phá"]];
  wrap.innerHTML = `<div class="bm-box">
<div class="bm-head"><span class="bm-t">${title}</span><span class="bm-st" data-r="st"></span>
  <button class="bm-ib" data-r="out" title="Thu nhỏ (lăn chuột xuống)">−</button><button class="bm-ib" data-r="in" title="Phóng to (lăn chuột lên)">＋</button>
  <button class="bm-ib" data-r="me" title="Về chỗ tướng">⌖</button><button class="bm-ib" data-r="fit" title="Xem cả vùng đã khám phá">⤢</button>
  <button class="bm-ib bm-x" data-r="x" title="Đóng (M / Esc)">✕</button></div>
<div class="bm-body"><div class="bm-view"><canvas class="bm-cv"></canvas><div class="bm-tip"></div></div>
<div class="bm-side"><h4>Chú giải</h4>${legend.map(([c, t]) => `<div class="bm-row"><span class="bm-sw" style="background:${c}"></span>${t}</div>`).join("")}
<div class="bm-row"><span class="bm-dot" style="background:#ffd166;border-color:#000"></span>Tướng (mũi tên = hướng nhìn)</div>
<div class="bm-row"><span class="bm-sw" style="background:#2f8cff"></span>Quân mình</div><div class="bm-row"><span class="bm-sw" style="background:#ff3b3b"></span>Quân địch đang thấy</div>
<div class="bm-row"><span class="bm-sw" style="background:transparent;border:1.5px solid #fff"></span>Vùng máy quay đang nhìn</div>
<h4 style="margin-top:14px">Địa điểm</h4><div data-r="places"></div>
<div class="bm-keys"><kbd>Chuột trái</kbd> bấm: tới nơi đó<br><kbd>Kéo</kbd> dời bản đồ · <kbd>Lăn</kbd> phóng to<br><kbd>Chuột phải</kbd> quân đang chọn đi tới<br><kbd>M</kbd> / <kbd>Esc</kbd> đóng</div></div></div></div>`;
  document.body.appendChild(wrap);
  const $ = (r) => wrap.querySelector(`[data-r="${r}"]`);
  const cv = wrap.querySelector("canvas"), ctx = cv.getContext("2d"), st = $("st"), tip = wrap.querySelector(".bm-tip"), view = wrap.querySelector(".bm-view");
  let btn = null;
  if (anchor) {
    btn = document.createElement("button"); btn.className = "bigmap-btn"; btn.textContent = "🗺"; btn.title = "Bản đồ lớn (M)";
    anchor.insertAdjacentElement("afterend", btn);
    btn.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  }

  // ---------- nền: màu đất + bóng đổ núi (ánh sáng từ góc trên trái), vẽ dần ----------
  const base = document.createElement("canvas"); base.width = base.height = R;
  const bctx = base.getContext("2d"), img = bctx.createImageData(R, R);
  const H = new Float32Array((R + 1) * (R + 1));
  let row = 0, baseDone = false, hRow = 0;
  const cellM = size / R;
  function paintSome(budgetMs) {
    const t0 = performance.now();
    while (hRow <= R && performance.now() - t0 < budgetMs) {
      for (let i = 0; i <= R; i++) H[hRow * (R + 1) + i] = heightAt(((i + 0.5) / R - 0.5) * size, ((hRow + 0.5) / R - 0.5) * size);
      hRow++;
    }
    while (hRow > R && row < R && performance.now() - t0 < budgetMs) {
      const k = row;
      for (let i = 0; i < R; i++) {
        const x = ((i + 0.5) / R - 0.5) * size, z = ((k + 0.5) / R - 0.5) * size, h = H[k * (R + 1) + i];
        const c = colorAt(x, z, h);
        const dx = (H[k * (R + 1) + i + 1] - h) / cellM, dz = (H[(k + 1) * (R + 1) + i] - h) / cellM;
        const sh = THREE.MathUtils.clamp(1 - (dx + dz) * 0.55, 0.55, 1.35);
        const o = (k * R + i) * 4;
        img.data[o] = c[0] * sh; img.data[o + 1] = c[1] * sh; img.data[o + 2] = c[2] * sh; img.data[o + 3] = 255;
      }
      row++;
    }
    if (row >= R && !baseDone) {
      bctx.putImageData(img, 0, 0);
      const pxB = (x, z) => [(x / size + 0.5) * R, (z / size + 0.5) * R];
      bctx.lineJoin = "round"; bctx.lineCap = "round";
      for (const [col, w] of [["rgba(40,28,14,.55)", 4.2], ["#d8b878", 2.2]]) {   // đường có viền tối -> nổi trên cỏ
        bctx.strokeStyle = col; bctx.lineWidth = w;
        for (const pts of paths) { bctx.beginPath(); pts.forEach(([x, z], j) => { const [cx, cy] = pxB(x, z); j ? bctx.lineTo(cx, cy) : bctx.moveTo(cx, cy); }); bctx.stroke(); }
      }
      baseDone = true; H.fill(0);
      if (isOpen) draw();
    }
  }
  let looping = false;
  const idle = () => {
    if (baseDone) { looping = false; st.textContent = ""; return; }
    looping = true;
    paintSome(isOpen ? 25 : 4);
    if (isOpen) st.textContent = `đang vẽ địa hình… ${Math.round(((hRow + row) / (2 * R + 1)) * 100)}%`;
    requestAnimationFrame(idle);
  };
  setTimeout(() => { if (!looping) requestAnimationFrame(idle); }, 3000);

  // ---------- lớp sương: chưa tới = mây tối (vẫn thấy lờ mờ dáng núi), đã qua nhưng không thấy = tối nhẹ ----------
  const fogC = document.createElement("canvas"); let fogCtx = null, fogImg = null, fogVer = -1;
  if (fow) { fogC.width = fogC.height = fow.res; fogCtx = fogC.getContext("2d"); fogImg = fogCtx.createImageData(fow.res, fow.res);
    for (let j = 0; j < fow.res * fow.res; j++) { const n = (Math.sin(j * 12.9898) * 43758.5453) % 1; fogImg.data[j * 4] = 16 + Math.abs(n) * 8; fogImg.data[j * 4 + 1] = 20 + Math.abs(n) * 8; fogImg.data[j * 4 + 2] = 30 + Math.abs(n) * 10; } }
  const known = (x, z) => !fow || fow.explored(x, z);
  function exploredBox() {   // khung các ô đã khám phá (m)
    if (!fow) return null;
    const s = fow.state, n = fow.res; let x0 = n, x1 = -1, y0 = n, y1 = -1;
    for (let j = 0; j < s.length; j++) if (s[j]) { const x = j % n, y = (j / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const m = (v) => (v / n - 0.5) * size; return [m(x0), m(y0), m(x1 + 1), m(y1 + 1)];
  }

  // ---------- khung nhìn: tâm (m) + tỉ lệ (px màn / m) ----------
  const V = { cx: 0, cz: 0, s: 1 };
  let W = 0, Hh = 0, dpr = 1;
  const minS = () => Math.min(W, Hh) / size * 0.95, maxS = () => Math.min(W, Hh) / 120;   // xa nhất: cả thế giới · gần nhất: 120 m
  const clampV = () => { V.s = THREE.MathUtils.clamp(V.s, minS(), maxS()); const hw = W / 2 / V.s, hh = Hh / 2 / V.s, L = size / 2;
    V.cx = hw >= L ? 0 : THREE.MathUtils.clamp(V.cx, -L + hw, L - hw); V.cz = hh >= L ? 0 : THREE.MathUtils.clamp(V.cz, -L + hh, L - hh); };
  const toS = (x, z) => [(x - V.cx) * V.s + W / 2, (z - V.cz) * V.s + Hh / 2];
  const toW = (sx, sy) => new THREE.Vector3((sx - W / 2) / V.s + V.cx, 0, (sy - Hh / 2) / V.s + V.cz);
  function resize() { const r = view.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; Hh = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); clampV(); }
  const heroPos = () => { const h = units.list.find((u) => u.hero && u.owner === "player" && !(u.hp <= 0)); return h ? h.root.getWorldPosition(tmp).clone() : null; };
  function fit() {   // khung vào vùng đã khám phá (+ lề), ít nhất 500 m
    const b = exploredBox(), p = heroPos();
    let [x0, z0, x1, z1] = b ?? [-250, -250, 250, 250];
    if (p) { x0 = Math.min(x0, p.x - 150); x1 = Math.max(x1, p.x + 150); z0 = Math.min(z0, p.z - 150); z1 = Math.max(z1, p.z + 150); }
    const w = Math.max(500, (x1 - x0) * 1.15), h = Math.max(500, (z1 - z0) * 1.15);
    V.cx = (x0 + x1) / 2; V.cz = (z0 + z1) / 2; V.s = Math.min(W / w, Hh / h); clampV(); draw();
  }
  function centerHero() { const p = heroPos(); if (p) { V.cx = p.x; V.cz = p.z; V.s = Math.max(V.s, Math.min(W, Hh) / 600); clampV(); draw(); } }
  function zoom(k, sx = W / 2, sy = Hh / 2) { const p = toW(sx, sy); V.s *= k; clampV(); const q = toW(sx, sy); V.cx += p.x - q.x; V.cz += p.z - q.z; clampV(); draw(); }

  // ---------- vẽ ----------
  function niceStep(m) { const p = Math.pow(10, Math.floor(Math.log10(m))); for (const k of [1, 2, 5, 10]) if (k * p >= m) return k * p; return 10 * p; }
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a0d12"; ctx.fillRect(0, 0, W, Hh);
    const [ox, oy] = toS(-size / 2, -size / 2), sz = size * V.s;
    ctx.imageSmoothingEnabled = true;
    if (baseDone) ctx.drawImage(base, ox, oy, sz, sz);
    else { ctx.fillStyle = "#c8bc9c"; ctx.font = "15px Segoe UI"; ctx.textAlign = "center"; ctx.fillText("Đang vẽ địa hình…", W / 2, Hh / 2); }
    if (fow) {
      if (fow.version !== fogVer) {
        fogVer = fow.version;
        const s = fow.state, d = fogImg.data;
        for (let j = 0; j < s.length; j++) d[j * 4 + 3] = s[j] === 0 ? 232 : s[j] === 1 ? 70 : 0;
        fogCtx.putImageData(fogImg, 0, 0);
      }
      ctx.filter = `blur(${Math.max(2, Math.min(14, size / fow.res * V.s * 0.6))}px)`; ctx.drawImage(fogC, ox, oy, sz, sz); ctx.filter = "none";   // mép sương mềm, không vỡ ô
    }
    // lưới toạ độ mờ
    const step = niceStep(110 / V.s);
    ctx.strokeStyle = "rgba(255,240,200,.06)"; ctx.lineWidth = 1; ctx.beginPath();
    const a = toW(0, 0), b = toW(W, Hh);
    for (let x = Math.ceil(a.x / step) * step; x < b.x; x += step) { const [sx] = toS(x, 0); ctx.moveTo(sx, 0); ctx.lineTo(sx, Hh); }
    for (let z = Math.ceil(a.z / step) * step; z < b.z; z += step) { const [, sy] = toS(0, z); ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
    ctx.stroke();
    // dấu (tính trước để tên vùng tránh đè)
    const shown = [];
    for (const m of marks) {
      if (m.hidden !== false && !known(m.x, m.z)) continue;
      const r = (m.r ?? 7); if (r < 0.5) continue;
      const [cx, cy] = toS(m.x, m.z); if (cx < -40 || cy < -40 || cx > W + 40 || cy > Hh + 40) continue;
      shown.push({ m, cx, cy, r: Math.max(8, Math.min(14, r * 1.2)) });
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const L of labels) {
      if (!known(L.x, L.z)) continue;
      let [cx, cy] = toS(L.x, L.z);
      if (shown.some((q) => Math.abs(q.cx - cx) < 90 && Math.abs(q.cy - cy) < 30)) cy -= 34;   // tên vùng nhích lên, không đè dấu
      ctx.font = `italic 600 ${L.big ? 19 : 14}px "Segoe UI", sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,8,4,.7)"; ctx.strokeText(L.text, cx, cy);
      ctx.fillStyle = "rgba(246,232,196,.95)"; ctx.fillText(L.text, cx, cy);
    }
    for (const { m, cx, cy, r } of shown) {
      ctx.beginPath(); ctx.arc(cx, cy + 1.5, r, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = m.color ?? "#ffd166"; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#f6ecd0"; ctx.stroke();
      if (m.icon) { ctx.font = `${Math.round(r * 1.15)}px "Segoe UI Emoji", sans-serif`; ctx.fillStyle = "#fff"; ctx.fillText(m.icon, cx, cy + 0.5); }
      if (m.name && V.s > minS() * 1.6) {
        ctx.font = "600 12px Segoe UI, sans-serif"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.strokeText(m.name, cx, cy + r + 10);
        ctx.fillStyle = "#f6ecd0"; ctx.fillText(m.name, cx, cy + r + 10);
      }
    }
    // quân
    const sel = new Set(units.selected ?? []); let hero = null;
    for (const u of units.list) {
      if (u.inside || u.hp <= 0 || u.dead) continue;
      const P = u.hero ? u.root.getWorldPosition(tmp) : u.root.position;
      if (u.owner !== "player" && (!fow || !fow.visible(P.x, P.z) || u.root.visible === false)) continue;
      const [cx, cy] = toS(P.x, P.z); if (cx < -10 || cy < -10 || cx > W + 10 || cy > Hh + 10) continue;
      if (u.hero && u.owner === "player") { hero = { cx, cy, u }; continue; }
      const k = u.hero ? 4 : 2.2;
      ctx.fillStyle = sel.has(u) ? "#fff" : u.owner === "player" ? "#2f8cff" : "#ff3b3b"; ctx.fillRect(cx - k, cy - k, k * 2, k * 2);
    }
    const T = stage.controls.target, cam = stage.camera ?? stage.cam;   // vùng máy quay đang nhìn (ước lượng theo khoảng cách)
    const span = cam ? Math.max(20, cam.position.distanceTo(T) * 1.1) : 60, [tx, ty] = toS(T.x, T.z), hs = Math.max(6, span * V.s / 2);
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.strokeRect(tx - hs, ty - hs * 0.75, hs * 2, hs * 1.5); ctx.setLineDash([]);
    if (hero) {   // tướng: vòng sáng nhịp + mũi tên hướng nhìn
      const { cx, cy, u } = hero, t = performance.now() / 1000, d = u.root.getWorldDirection(tmp), ang = Math.atan2(d.z, d.x);
      ctx.beginPath(); ctx.arc(cx, cy, 11 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.strokeStyle = "rgba(255,209,102,.55)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6.5); ctx.closePath();
      ctx.fillStyle = "#ffd166"; ctx.fill(); ctx.strokeStyle = "#1a1206"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    }
    // la bàn góc trên phải: mũi đỏ chỉ hướng Bắc thật của thế giới (Bắc = +z, ở phía dưới bản đồ)
    if (dirs) {
      const cx = W - 58, cy = 54, rr = 30, strip = (t) => t.replace(/[▲▼◀▶]/g, "").trim();
      ctx.beginPath(); ctx.arc(cx, cy, rr + 8, 0, Math.PI * 2); ctx.fillStyle = "rgba(16,14,10,.78)"; ctx.fill(); ctx.strokeStyle = "#6b5a3a"; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "#c0402e"; ctx.beginPath(); ctx.moveTo(cx, cy + rr - 6); ctx.lineTo(cx - 5, cy); ctx.lineTo(cx + 5, cy); ctx.fill();
      ctx.fillStyle = "#d8ccb0"; ctx.beginPath(); ctx.moveTo(cx, cy - rr + 6); ctx.lineTo(cx - 5, cy); ctx.lineTo(cx + 5, cy); ctx.fill();
      ctx.font = "700 10px Segoe UI, sans-serif"; ctx.fillStyle = "#f0d896";
      ctx.fillText(strip(dirs.up), cx, cy - rr - 1); ctx.fillStyle = "#ff8a70"; ctx.fillText(strip(dirs.down), cx, cy + rr + 1); ctx.fillStyle = "#f0d896";
      ctx.textAlign = "right"; ctx.fillText(strip(dirs.left), cx - rr + 4, cy); ctx.textAlign = "left"; ctx.fillText(strip(dirs.right), cx + rr - 4, cy); ctx.textAlign = "center";
    }
    // thước tỉ lệ góc dưới trái
    { const m = niceStep(90 / V.s), w = m * V.s, x = 16, y = Hh - 18;
      ctx.fillStyle = "rgba(16,14,10,.78)"; ctx.fillRect(x - 8, y - 18, w + 70, 28);
      ctx.strokeStyle = "#f0d896"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y - 5); ctx.stroke();
      ctx.textAlign = "left"; ctx.font = "600 12px Segoe UI, sans-serif"; ctx.fillStyle = "#f0d896"; ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + w + 8, y - 3); }
    // khung viền trong
    ctx.strokeStyle = "rgba(214,181,109,.35)"; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, Hh - 1);
  }
  function listPlaces() {   // cột phải: các địa điểm đã khám phá, bấm để xem
    const el = $("places"), list = marks.filter((m) => m.name && (m.hidden === false || known(m.x, m.z)) && (m.r ?? 7) >= 0.5);
    el.innerHTML = list.length ? list.map((m, i) => `<div class="bm-row" data-i="${i}" style="cursor:pointer"><span class="bm-dot" style="background:${m.color ?? "#ffd166"}">${m.icon ?? ""}</span>${m.name}</div>`).join("") : `<div class="bm-row" style="opacity:.6">Chưa khám phá nơi nào</div>`;
    for (const r of el.querySelectorAll("[data-i]")) r.onclick = () => { const m = list[+r.dataset.i]; V.cx = m.x; V.cz = m.z; V.s = Math.max(V.s, Math.min(W, Hh) / 500); clampV(); draw(); };
  }

  // ---------- chuột: kéo dời, lăn phóng to, bấm (không kéo) = tới nơi đó, chuột phải = ra lệnh ----------
  let drag = null;
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation();
    const [sx, sy] = local(e);
    if (e.button === 2) { onOrder?.(toW(sx, sy)); draw(); return; }
    if (e.button === 0) { drag = { sx, sy, cx: V.cx, cz: V.cz, moved: false }; cv.setPointerCapture(e.pointerId); }
  });
  cv.addEventListener("pointermove", (e) => {
    const [sx, sy] = local(e);
    if (drag) { const dx = sx - drag.sx, dy = sy - drag.sy; if (Math.hypot(dx, dy) > 4) { drag.moved = true; cv.classList.add("drag"); }
      if (drag.moved) { V.cx = drag.cx - dx / V.s; V.cz = drag.cz - dy / V.s; clampV(); draw(); } tip.style.display = "none"; return; }
    let hit = null; for (const m of marks) { if (!m.name || (m.r ?? 7) < 0.5 || (m.hidden !== false && !known(m.x, m.z))) continue; const [cx, cy] = toS(m.x, m.z); if (Math.hypot(cx - sx, cy - sy) < 14) { hit = m; break; } }
    if (hit) { tip.textContent = `${hit.icon ?? ""} ${hit.name}`; tip.style.left = sx + "px"; tip.style.top = sy + "px"; tip.style.display = "block"; } else tip.style.display = "none";
  });
  cv.addEventListener("pointerup", (e) => {
    if (!drag) return; const d = drag; drag = null; cv.classList.remove("drag");
    if (!d.moved && e.button === 0) { const [sx, sy] = local(e), p = toW(sx, sy); onJump?.(p.x, p.z); close(); }
  });
  cv.addEventListener("pointerleave", () => { tip.style.display = "none"; });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); const [sx, sy] = local(e); zoom(e.deltaY < 0 ? 1.25 : 0.8, sx, sy); }, { passive: false });
  wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) close(); });
  $("x").addEventListener("click", () => close());
  $("in").addEventListener("click", () => zoom(1.4)); $("out").addEventListener("click", () => zoom(1 / 1.4));
  $("me").addEventListener("click", centerHero); $("fit").addEventListener("click", fit);
  addEventListener("resize", () => { if (isOpen) { resize(); draw(); } });
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === "KeyM" && !e.ctrlKey && !e.altKey && !e.repeat) { toggle(); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.code === "Escape" && isOpen) { close(); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (isOpen && (e.code === "Equal" || e.code === "NumpadAdd")) { zoom(1.4); e.preventDefault(); }
    else if (isOpen && (e.code === "Minus" || e.code === "NumpadSubtract")) { zoom(1 / 1.4); e.preventDefault(); }
  }, true);

  let isOpen = false, timer = 0, first = true;
  function open() {
    if (isOpen) return; isOpen = true; wrap.classList.add("on"); resize();
    if (first) { first = false; fit(); } else draw();
    listPlaces();
    if (!baseDone && !looping) requestAnimationFrame(idle);
    timer = setInterval(() => { if (isOpen && !drag) draw(); }, 200);
  }
  function close() { if (!isOpen) return; isOpen = false; wrap.classList.remove("on"); clearInterval(timer); tip.style.display = "none"; }
  function toggle() { isOpen ? close() : open(); }
  return { open, close, toggle, draw, fit, get isOpen() { return isOpen; } };
}
