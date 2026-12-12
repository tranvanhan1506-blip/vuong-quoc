// Bản đồ nhỏ góc màn hình (dùng chung cho các map chiến thuật):
//   const mini = createMinimap({ canvas, size: 3200, stage, units, fow, heightAt, paint, marks, onOrder });
//     paint(ctx, px)         -> vẽ nền 1 lần (địa hình, đường, rừng...); px(x, z) -> [cx, cy] toạ độ trên canvas
//     marks: [{ x, z, color, r, label, hidden: true }]   (hidden: chỉ hiện khi vùng đó đã khám phá - chưa tới thì không vẽ gì, tối đen)
//     onOrder(point)         -> bấm chuột phải lên bản đồ nhỏ = ra lệnh đi tới đó
//   chuột trái (bấm / kéo) lên bản đồ nhỏ: đưa camera tới chỗ đó
//   mini.draw()  (tự vẽ lại ~8 lần / giây nếu gọi mini.update(dt) mỗi khung hình) · mini.jump(x, z)
import { THREE } from "../lib3d/core.js";

export function createMinimap({ canvas, size, stage, units, fow = null, paint = null, marks = [], onOrder = null }) {
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext("2d");
  const px = (x, z) => [(x / size + 0.5) * W, (z / size + 0.5) * H];
  const world = (cx, cy) => new THREE.Vector3((cx / W - 0.5) * size, 0, (cy / H - 0.5) * size);

  // Nền vẽ 1 lần, giữ lại
  const base = document.createElement("canvas");
  base.width = W; base.height = H;
  if (paint) paint(base.getContext("2d"), px);

  // Lớp sương mù: mỗi ô 1 điểm ảnh, phóng to mịn lên canvas
  const fogC = document.createElement("canvas");
  let fogCtx = null, fogImg = null, fogVer = -1;
  if (fow) {
    fogC.width = fogC.height = fow.res;
    fogCtx = fogC.getContext("2d");
    fogImg = fogCtx.createImageData(fow.res, fow.res);
  }

  const cam = stage.camera, ctl = stage.controls, ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function viewQuad() {                                         // 4 góc màn hình chiếu xuống mặt đất
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      ray.setFromCamera({ x, y }, cam);
      if (!ray.ray.intersectPlane(plane, hit) || hit.distanceTo(cam.position) > size) {
        const d = ray.ray.direction.clone().setY(0).normalize();
        hit.copy(cam.position).addScaledVector(d, size * 0.5);
      }
      return px(hit.x, hit.z);
    });
  }

  function draw() {
    ctx.drawImage(base, 0, 0);
    if (fow) {
      if (fow.version !== fogVer) {                            // lớp sương chỉ dựng lại khi sương đổi
        fogVer = fow.version;
        const s = fow.state, d = fogImg.data;
        for (let j = 0; j < s.length; j++) { d[j * 4 + 3] = s[j] === 0 ? 255 : s[j] === 1 ? 110 : 0; }
        fogCtx.putImageData(fogImg, 0, 0);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fogC, 0, 0, W, H);
    }
    marks.forEach((m) => {
      const known = !m.hidden || !fow || fow.explored(m.x, m.z);
      if (!known) return;
      const [cx, cy] = px(m.x, m.z);
      ctx.beginPath(); ctx.arc(cx, cy, m.r || 5, 0, Math.PI * 2);
      ctx.fillStyle = known ? m.color : "rgba(255,255,255,.18)";
      ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = known ? "#fff" : "rgba(255,255,255,.5)"; ctx.stroke();
      if (!known || m.label) {
        ctx.fillStyle = "#fff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(known ? m.label : "?", cx, cy + 0.5);
      }
    });
    const sel = new Set(units.selected);
    units.list.forEach((u) => {
      if (u.inside || u.hp <= 0) return;
      const P = u.root.position;
      if (u.owner !== "player" && fow && !fow.visible(P.x, P.z)) return;      // quân lạ ở chỗ không thấy -> ẩn
      const [cx, cy] = px(P.x, P.z), s = u.kind === "vehicle" ? 4 : 3;
      ctx.fillStyle = sel.has(u) ? "#ffffff" : "#" + (u.markColor ?? (u.owner === "player" ? 0x2f8cff : 0xff3b3b)).toString(16).padStart(6, "0");   // cùng màu đĩa dưới chân
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    });
    const q = viewQuad();
    ctx.beginPath(); q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.stroke();
  }

  // Đưa camera tới (x, z), giữ nguyên góc nhìn và độ xa
  function jump(x, z) {
    const off = cam.position.clone().sub(ctl.target);
    ctl.target.set(x, ctl.target.y, z);
    cam.position.copy(ctl.target).add(off);
    ctl.dispatchEvent({ type: "change" });
    draw();
  }

  const at = (e) => { const r = canvas.getBoundingClientRect(); return world((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H); };
  let drag = false;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const p = at(e);
    if (e.button === 2) { onOrder && onOrder(p); return; }
    if (e.button !== 0) return;
    drag = true;
    canvas.setPointerCapture(e.pointerId);
    jump(p.x, p.z);
  });
  canvas.addEventListener("pointermove", (e) => { if (drag) { const p = at(e); jump(p.x, p.z); } });
  canvas.addEventListener("pointerup", () => { drag = false; });

  let acc = 1;
  return {
    draw, jump, px,
    update(dt) { acc += dt; if (acc >= 0.12) { acc = 0; draw(); } },
  };
}
