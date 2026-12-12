// BẢN ĐỒ NHỎ GÓC NHẬP VAI (12/12 người dùng: "map nhỏ 2d khá xấu") - thay bản đồ cả thế giới (rts_minimap.js) khi đang điều khiển tướng
//   import { createHeroMap } from "./lib3d/heromap.js";
//   const HM = createHeroMap({ stage, party, size: WORLD, colorAt, paths, buildings: () => build.list, sizes: BUILDINGS, marks: () => CAMP_MARKS, units, fow, onOpen: () => BIG.toggle() });
//   - Vẽ vùng quanh tướng (bán kính R = 90 m), XOAY theo máy quay (phía trước = lên trên), khung tròn viền vàng cổ phong + chữ B N Đ T xoay theo
//   - Nền: màu địa hình colorAt(x, z) + đường đất, dựng thành tấm 2 m / điểm ảnh, dựng lại dần (vài chục hàng / khung) khi tướng đi xa
//   - Trên nền: nhà (theo kích thước BUILDINGS), trại quái (màu cảnh giới + biểu tượng), quân mình xanh, địch đỏ (chỉ chỗ đang thấy),
//     đích dẫn đường (guide.js) = ngôi sao vàng, ra ngoài khung thì ghim ở mép; chỗ chưa khám phá phủ tối
//   - Chỉ hiện khi html.tc-hero (touch.js bật) · bấm = mở bản đồ lớn
import { THREE } from "../../lib3d/core.js";

const R = 65, MPP = 2, TILE = 420;                                     // bán kính hiện (m) · mét / điểm ảnh của tấm nền · cạnh tấm nền (m)

export function createHeroMap({ stage, party, size, colorAt, paths = [], buildings = () => [], sizes = {}, marks = () => [], units = null, fow = null, onOpen = null, px = 240, solidAt = null } = {}) {   // solidAt(x, z): ô có nhà / tường / sạp (lưới đi bị chặn) -> tô màu mái
  const cv = document.createElement("canvas"); cv.id = "heromap"; cv.width = cv.height = px;
  cv.className = "hero-mini"; document.body.append(cv);
  const st = document.createElement("style");
  st.textContent = `.hero-mini{position:fixed;left:calc(8px + env(safe-area-inset-left));top:calc(8px + env(safe-area-inset-top));width:104px;height:104px;z-index:33;display:none;border-radius:50%;cursor:pointer;filter:drop-shadow(0 2px 6px #000c)}
html.tc-hero .hero-mini{display:block} html.tc-hero #minimap{display:none !important}
@media (min-height:480px){.hero-mini{width:132px;height:132px}}`;
  document.head.append(st);
  const g = cv.getContext("2d"), C = px / 2, RAD = C - 9 * px / 240, S = RAD / R;   // S: điểm ảnh canvas / mét

  // ---- tấm nền địa hình quanh tướng, dựng dần ----
  const N = TILE / MPP, tiles = [0, 1].map(() => { const c = document.createElement("canvas"); c.width = c.height = N; return c; });
  let cur = null, job = null;                                          // cur: { c, x0, z0 } đang dùng · job: tấm đang dựng
  function startJob(cx, cz) {
    const c = tiles.find((t) => t !== cur?.c) ?? tiles[0], x0 = Math.round(cx - TILE / 2), z0 = Math.round(cz - TILE / 2);
    job = { c, x0, z0, row: 0, img: c.getContext("2d").createImageData(N, N) };
  }
  function stepJob(rows) {
    const { img, x0, z0 } = job, d = img.data;
    for (let r = 0; r < rows && job.row < N; r++, job.row++) {
      const k = job.row, z = z0 + (k + 0.5) * MPP;
      for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) * MPP, o = (k * N + i) * 4;
        if (solidAt?.(x, z)) { d[o] = 92; d[o + 1] = 58; d[o + 2] = 40; d[o + 3] = 255; continue; }
        const c = colorAt(x, z);
        d[o] = c[0] * 0.92; d[o + 1] = c[1] * 0.92; d[o + 2] = c[2] * 0.92; d[o + 3] = 255;
      }
    }
    if (job.row < N) return;
    const t = job.c.getContext("2d"); t.putImageData(img, 0, 0);
    t.save(); t.scale(1 / MPP, 1 / MPP); t.translate(-job.x0, -job.z0);   // đường đất: nét kép (viền tối + lòng sáng)
    t.lineJoin = t.lineCap = "round";
    for (const [w, col] of [[7, "rgba(60,40,20,.55)"], [4.5, "#d8bc86"]]) {
      t.lineWidth = w; t.strokeStyle = col;
      for (const pts of paths) { t.beginPath(); pts.forEach(([x, z], j) => (j ? t.lineTo(x, z) : t.moveTo(x, z))); t.stroke(); }
    }
    t.restore();
    cur = { c: job.c, x0: job.x0, z0: job.z0 }; job = null;
  }

  // ---- sương: chỗ chưa khám phá phủ tối (1 điểm ảnh / ô sương) ----
  const fogC = document.createElement("canvas"); let fogV = -1, fogImg = null;
  if (fow) { fogC.width = fogC.height = fow.res; fogImg = fogC.getContext("2d").createImageData(fow.res, fow.res); }

  const fw = new THREE.Vector3(), col = (u) => "#" + (u.markColor ?? (u.owner === "player" ? 0x2f8cff : 0xff3b3b)).toString(16).padStart(6, "0");
  let acc = 1;
  function draw() {
    const h = party.cur; if (!h) return;
    const hp = h.root.position;
    if (!job && (!cur || Math.abs(hp.x - (cur.x0 + TILE / 2)) > TILE / 2 - R * 1.25 || Math.abs(hp.z - (cur.z0 + TILE / 2)) > TILE / 2 - R * 1.25)) startJob(hp.x, hp.z);
    if (job) { stepJob(cur ? 14 : N); }                                 // lần đầu dựng hết ngay
    stage.camera.getWorldDirection(fw); const fl = Math.hypot(fw.x, fw.z) || 1, fx = fw.x / fl, fz = fw.z / fl;
    // ma trận thế giới (x, z) -> canvas: phía trước máy quay = lên
    const A = -fz * S, B = -fx * S, Cc = fx * S, D = -fz * S, E = C + S * (fz * hp.x - fx * hp.z), F = C + S * (fx * hp.x + fz * hp.z);
    const toC = (x, z) => [A * x + Cc * z + E, B * x + D * z + F];
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.save(); g.beginPath(); g.arc(C, C, RAD, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#1a1610"; g.fillRect(0, 0, px, px);
    g.setTransform(A, B, Cc, D, E, F);
    if (cur) { g.imageSmoothingEnabled = true; g.drawImage(cur.c, cur.x0, cur.z0, TILE, TILE); }
    // nhà
    for (const u of buildings()) {
      if (u.dead || !u.root) continue; const p = u.root.position; if (Math.abs(p.x - hp.x) > R * 1.5 || Math.abs(p.z - hp.z) > R * 1.5) continue;
      const sz = sizes[u.bkey]?.size; if (!sz || u.bkey === "wall" || u.bkey === "field" || u.bkey === "herbfield") continue;
      g.save(); g.translate(p.x, p.z); g.rotate(-u.root.rotation.y);
      g.fillStyle = "#6a3a26"; g.strokeStyle = "#2a160c"; g.lineWidth = 0.8;
      g.fillRect(-sz[0] / 2, -sz[1] / 2, sz[0], sz[1]); g.strokeRect(-sz[0] / 2, -sz[1] / 2, sz[0], sz[1]);
      g.fillStyle = "#8e5236"; g.fillRect(-sz[0] / 2 + 1, -sz[1] / 2 + 1, sz[0] - 2, sz[1] / 2 - 1);   // nửa mái sáng
      g.restore();
    }
    if (fow) {
      if (fow.version !== fogV) { fogV = fow.version; const s = fow.state, d = fogImg.data; for (let j = 0; j < s.length; j++) d[j * 4 + 3] = s[j] === 0 ? 225 : 0; fogC.getContext("2d").putImageData(fogImg, 0, 0); }
      g.drawImage(fogC, -size / 2, -size / 2, size, size);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const inR = (cx, cy, m = 0) => Math.hypot(cx - C, cy - C) < RAD - m;
    // trại quái
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const m of marks()) {
      const r = m.r; if (!(r >= 1)) continue; if (m.hidden && fow && !fow.explored(m.x, m.z)) continue;
      const [cx, cy] = toC(m.x, m.z); if (!inR(cx, cy, 4)) continue;
      g.beginPath(); g.arc(cx, cy, 9 * px / 240, 0, Math.PI * 2); g.fillStyle = m.color; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
      g.lineWidth = 1.5; g.strokeStyle = "#1a0c06"; g.stroke();
      if (m.label) { g.font = `bold ${10 * px / 240}px sans-serif`; g.fillStyle = "#fff"; g.fillText(String(m.label).slice(0, 3), cx, cy + 0.5); }
    }
    // quân
    if (units) for (const u of units.list) {
      if (u.inside || u.hp <= 0 || u === h.unit) continue; const p = u.root.position;
      if (Math.abs(p.x - hp.x) > R || Math.abs(p.z - hp.z) > R) continue;
      if (u.owner !== "player" && fow && !fow.visible(p.x, p.z)) continue;
      const [cx, cy] = toC(p.x, p.z); if (!inR(cx, cy)) continue;
      g.fillStyle = col(u); g.beginPath(); g.arc(cx, cy, (u.owner === "player" ? 2.6 : 3.2) * px / 240, 0, Math.PI * 2); g.fill();
    }
    // đích dẫn đường
    const T = party.guide?.target;
    if (T) {
      let [cx, cy] = toC(T.x, T.z); const out = !inR(cx, cy, 10);
      if (out) { const a = Math.atan2(cy - C, cx - C); cx = C + Math.cos(a) * (RAD - 10 * px / 240); cy = C + Math.sin(a) * (RAD - 10 * px / 240); }
      const k = 1 + Math.sin(performance.now() / 200) * 0.15;
      star(cx, cy, 9 * k * px / 240, out ? "#ffcf4a" : "#ffe08a");
    }
    g.restore();                                                        // hết vùng cắt tròn
    // tướng: mũi tên giữa, xoay theo hướng tướng quay mặt
    const yaw = h.root.rotation.y, dx = Math.sin(yaw), dz = Math.cos(yaw), ax = A * dx + Cc * dz, ay = B * dx + D * dz, an = Math.atan2(ay, ax);
    g.save(); g.translate(C, C); g.rotate(an + Math.PI / 2); const q = px / 240;
    g.beginPath(); g.moveTo(0, -11 * q); g.lineTo(7 * q, 7 * q); g.lineTo(0, 3 * q); g.lineTo(-7 * q, 7 * q); g.closePath();
    g.fillStyle = "#fff6d8"; g.fill(); g.lineWidth = 2 * q; g.strokeStyle = "#7a4a10"; g.stroke(); g.restore();
    // khung: viền vàng kép + chữ hướng xoay theo
    g.lineWidth = 7 * px / 240; g.strokeStyle = "#2a1a08"; g.beginPath(); g.arc(C, C, RAD + 3 * px / 240, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5 * px / 240; g.strokeStyle = "#d9b56a"; g.beginPath(); g.arc(C, C, RAD + 1 * px / 240, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1 * px / 240; g.strokeStyle = "#8a6d3b"; g.beginPath(); g.arc(C, C, RAD + 6 * px / 240, 0, Math.PI * 2); g.stroke();
    g.font = `bold ${13 * px / 240}px serif`;
    for (const [t, wx, wz] of [["B", 0, 1], ["N", 0, -1], ["Đ", 1, 0], ["T", -1, 0]]) {   // bắc = +z (bản đồ lớn cùng quy ước)
      const vx = A * wx + Cc * wz, vy = B * wx + D * wz, l = Math.hypot(vx, vy) || 1, rr = RAD + 3 * px / 240, cx = C + vx / l * rr, cy = C + vy / l * rr;
      g.beginPath(); g.arc(cx, cy, 8 * px / 240, 0, Math.PI * 2); g.fillStyle = t === "B" ? "#8a1c14" : "#2a1a08"; g.fill(); g.strokeStyle = "#d9b56a"; g.lineWidth = 1.2 * px / 240; g.stroke();
      g.fillStyle = "#ffe9b0"; g.fillText(t, cx, cy + 0.5);
    }
  }
  function star(x, y, r, c) {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#5a3000"; g.stroke();
  }
  cv.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); onOpen?.(); });
  stage.onFrame((dt) => {
    if (!document.documentElement.classList.contains("tc-hero")) return;
    if ((acc += dt) < 0.1) return; acc = 0; draw();
  });
  return { canvas: cv, draw };
}
