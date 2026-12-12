// Điều khiển kiểu game chiến thuật (dùng chung cho các map có quân lính - lib3d/units.js):
//   chuột trái: bấm 1 quân để chọn (giữ Shift để chọn thêm) · kéo khung để chọn cả nhóm · bấm chỗ trống để bỏ chọn
//   chuột phải: bấm đất -> quân đã chọn đi tới đó · bấm vào xe (đang chọn người) -> người lên xe
//   màn hình cảm ứng: chạm quân để chọn, chạm đất để đi tới đó (chạm địch = đánh) · 1 ngón kéo = trượt bản đồ, 2 ngón chụm = phóng
//     GIỮ 0,4 s (rung nhẹ) rồi kéo = khung chọn cả nhóm · nút ✖ Bỏ chọn / 👥 Chọn hết quân bên trái (2026-11-24)
//   phím mũi tên: đi khắp bản đồ · Esc: bỏ chọn · lăn chuột: phóng to / thu nhỏ · giữ chuột giữa: kéo bản đồ
//   chuột phải vào thú hoang / quân địch -> tấn công (onAttack(quân đã chọn, mục tiêu))
//   onRightClick({ sel, unit, obj, point, e }) -> true nếu đã tự xử lý (gom tài nguyên, xây nhà, điểm tập trung...) - gọi trước lệnh mặc định
//     obj: vật bấm trúng trong targets() (mỏ, ruộng, xác thú...) · unit: quân / nhà bấm trúng · point: điểm trên mặt đất
//   onPointer(e, point) -> true nếu đang ở chế độ đặt nhà (build.js) và đã dùng cú bấm này · onHover(point) khi rê chuột
//   con trỏ chuột (rts_cursor.js): đang chọn quân mà rê lên quân địch -> con dao, lên xe mình -> mũi tên lên xe
//   cursorOf({ sel, unit, obj }) -> tên con trỏ riêng của map ("chop", "mine"...), null = con trỏ thường, undefined = để mặc định tự chọn
//   createRtsInput({ stage, units, heightAt, onOrder, onAttack, onRightClick, targets, onPointer, onHover, cursorOf })
import { THREE } from "../lib3d/core.js";
import { touchWanted } from "./lib3d/touch.js";
import { createCursors } from "./rts_cursor.js";

export function createRtsInput({ stage, units, heightAt, onOrder = null, onAttack = null, onRightClick = null, targets = null, onPointer = null, onHover = null, cursorOf = null }) {
  const el = stage.renderer.domElement, cam = stage.camera, c = stage.controls;
  const cursors = createCursors(el);
  // Chuột trái để chọn quân, nên kéo bản đồ bằng chuột giữa (lăn chuột vẫn phóng to)
  c.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: null };
  el.addEventListener("contextmenu", (e) => e.preventDefault());

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function setRay(e) {
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
  }
  // Điểm trên mặt đất (địa hình có đồi núi): dò dọc tia nhìn tới khi chạm đất
  function groundAt(e) {
    setRay(e);
    const o = ray.ray.origin, d = ray.ray.direction;
    let prev = 0;
    for (let s = 1; s < 4000; s += Math.max(1, s * 0.02)) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
      if (y <= heightAt(x, z)) {
        let a = prev, b = s;                                     // chia đôi cho chính xác
        for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b);
      }
      prev = s;
    }
    return null;
  }
  function objAt(e) {
    if (!targets) return null;
    setRay(e);
    const hit = ray.intersectObjects(targets(), true)[0];
    return hit ? hit.object : null;
  }
  function unitAt(e) {
    setRay(e);
    const objs = [...units.list.filter((u) => !u.inside && !u.dead && u.root.visible).map((u) => u.obj), ...(units.pickables ?? [])];   // pickables: thú cưỡi đang chở tướng (bấm thú = chọn người cưỡi)
    const hit = ray.intersectObjects(objs, true)[0];
    return hit ? units.unitOf(hit.object) : null;
  }

  // Khung chọn (ô chữ nhật vẽ bằng thẻ div)
  const box = document.createElement("div");
  box.className = "rts-box";
  box.hidden = true;
  document.body.appendChild(box);
  let down = null;

  function screenOf(u) {
    const p = u.root.getWorldPosition(new THREE.Vector3()).project(cam), r = el.getBoundingClientRect();   // (tướng đang cưỡi: gốc gắn trên lưng thú)
    return p.z > 1 ? null : [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height];
  }

  function order(e) {
    const sel = units.selected;
    if (!sel.length) return;
    const target = unitAt(e);
    if (onRightClick && onRightClick({ sel, unit: target, obj: target ? null : objAt(e), point: groundAt(e), e })) return;
    if (target && target.kind === "vehicle" && target.owner === "player" && sel.some((u) => u.kind === "person")) {
      const n = units.board(sel, target);
      onOrder && onOrder({ type: "board", vehicle: target, count: n });
      return;
    }
    if (target && target.owner !== "player" && onAttack) {
      onAttack(sel, target);
      onOrder && onOrder({ type: "attack", target });
      return;
    }
    const p = groundAt(e);
    if (!p) return;
    units.moveTo(sel, p);
    onOrder && onOrder({ type: "move", point: p });
  }

  el.addEventListener("pointerdown", (e) => {
    if (onPointer && onPointer(e, groundAt(e))) return;           // đang đặt nhà / kéo tường
    if (e.pointerType === "touch") {
      fingers.add(e.pointerId);
      if (fingers.size > 1) { cancelTouch(); return; }               // 2 ngón: phóng / trượt bản đồ, không phải lệnh
      down = { x: e.clientX, y: e.clientY, touch: true, id: e.pointerId };
      const d = down;
      setTimeout(() => {                                             // giữ yên 0,4 s -> chế độ khung chọn
        if (down !== d || d.moved) return;
        d.box = true; stage.controls.enabled = false; navigator.vibrate?.(15);
        Object.assign(box.style, { left: d.x + "px", top: d.y + "px", width: "0px", height: "0px" }); box.hidden = false;
      }, 400);
      return;
    }
    if (e.button === 2) { order(e); return; }
    if (e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    el.setPointerCapture(e.pointerId);
  });
  // Con trỏ theo việc sẽ làm khi bấm chuột phải (dò tia ~8 lần / giây, chỉ khi đang chọn quân)
  function pickCursor(e) {
    const sel = units.selected;
    if (!sel.length || sel.every((u) => u.owner !== "player")) return null;
    const unit = unitAt(e), obj = unit ? null : objAt(e);
    const mine = cursorOf ? cursorOf({ sel, unit, obj }) : undefined;
    if (mine !== undefined) return mine;
    if (unit && unit.kind === "vehicle" && unit.owner === "player" && sel.some((u) => u.kind === "person")) return "board";
    if (unit && unit.owner !== "player" && !unit.dead && onAttack) return "attack";
    return null;
  }
  let hoverT = 0, curT = 0;
  el.addEventListener("pointermove", (e) => {
    if (onHover && performance.now() - hoverT > 30) { hoverT = performance.now(); onHover(groundAt(e), e); }
    if (!down && e.pointerType !== "touch" && performance.now() - curT > 120) { curT = performance.now(); cursors.set(pickCursor(e)); }
    if (down?.touch && e.pointerId === down.id && !down.box && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down.moved = true;   // kéo = trượt bản đồ
    if (!down || (down.touch && !down.box)) return;
    const w = Math.abs(e.clientX - down.x), h = Math.abs(e.clientY - down.y);
    if (w + h < 6) return;
    Object.assign(box.style, { left: Math.min(e.clientX, down.x) + "px", top: Math.min(e.clientY, down.y) + "px", width: w + "px", height: h + "px" });
    box.hidden = false;
  });
  const fingers = new Set();
  function cancelTouch() { if (down?.touch) { if (down.box) stage.controls.enabled = true; down = null; box.hidden = true; } }
  const lift = (e) => { if (e.pointerType === "touch") fingers.delete(e.pointerId); };
  el.addEventListener("pointercancel", (e) => { lift(e); cancelTouch(); });
  el.addEventListener("pointerup", (e) => {
    lift(e);
    if (!down) return;
    if (down.touch && e.pointerId !== down.id) return;
    const d = down;
    down = null;
    box.hidden = true;
    if (d.box) stage.controls.enabled = true;                    // khung chọn bằng ngón: chọn như kéo chuột (xuống dưới)
    if (d.touch && !d.box) {                                     // chạm (không kéo): chọn quân hoặc ra lệnh đi
      if (d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
      const u = unitAt(e);
      if (u && u.owner === "player" && !(u.kind === "vehicle" && units.selected.some((s) => s.kind === "person"))) units.select([u]);
      else order(e);
      return;
    }
    const x0 = Math.min(e.clientX, d.x), x1 = Math.max(e.clientX, d.x), y0 = Math.min(e.clientY, d.y), y1 = Math.max(e.clientY, d.y);
    let picked;
    if (x1 - x0 + y1 - y0 < 6) {
      const u = unitAt(e);
      picked = u && u.owner === "player" ? [u] : [];
    } else {
      picked = units.list.filter((u) => {
        if (u.owner !== "player" || u.inside || u.dead || u.kind === "building") return false;   // kéo khung chỉ chọn quân, không chọn nhà
        const s = screenOf(u);
        return s && s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1;
      });
    }
    units.select(d.shift ? [...new Set([...units.selected, ...picked])] : picked);
  });

  // Phím mũi tên: trượt bản đồ; Esc: bỏ chọn
  const keys = new Set();
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (e.key.startsWith("Arrow")) { keys.add(e.key); e.preventDefault(); }
    if (e.key === "Escape") units.select([]);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key));
  window.addEventListener("blur", () => keys.clear());
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  stage.onFrame((dt) => {
    if (!keys.size) return;
    const sx = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0), sy = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
    cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
    const sp = cam.position.distanceTo(c.target) * 1.1 * dt;
    const dx = (right.x * sx + fwd.x * sy) * sp, dz = (right.z * sx + fwd.z * sy) * sp;
    c.target.x += dx; c.target.z += dz; cam.position.x += dx; cam.position.z += dz;
    c.dispatchEvent({ type: "change" });                         // mapControls kéo lại nếu ra quá mép bản đồ
  });

  // nút cảm ứng góc RTS (chỉ máy cảm ứng): bỏ chọn · chọn hết quân (không chọn nông dân, nhà)
  if (touchWanted()) {
    const bar = document.createElement("div"); bar.className = "m-rtsbar";
    bar.style.cssText = "position:fixed;left:calc(8px + env(safe-area-inset-left));top:38%;z-index:25;display:flex;flex-direction:column;gap:8px";
    const mkB = (txt, fn) => { const b = document.createElement("button"); b.textContent = txt;
      b.style.cssText = "min-width:54px;padding:8px 10px;border-radius:10px;border:1px solid #ffffff55;background:#140c1ecc;color:#fff;font:600 13px sans-serif;touch-action:manipulation";
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); fn(); }); bar.appendChild(b); };
    mkB("✖ Bỏ chọn", () => units.select([]));
    mkB("👥 Cả quân", () => units.select(units.list.filter((u) => u.owner === "player" && !u.dead && !u.inside && u.kind !== "building" && u.role !== "farmer" && !u.hero)));
    document.body.appendChild(bar);
    stage.onFrame(() => { const on = !stage.controls.rpg; if (bar.hidden === on) bar.hidden = !on; });   // góc nhập vai: ẩn
  }
  return { groundAt, unitAt, cursors };
}
