// BẢNG NHIỆM VỤ nhỏ bên phải màn hình (dùng chung mọi map): nút 📜 Nhiệm vụ + phím J bật / tắt, nhớ bật / tắt theo trình duyệt.
//   import { createQuestLog } from "./lib3d/questlog.js";
//   const Q = createQuestLog({ items: () => [{ icon: "⚓", text: "Giải phóng cảng", sub: "còn 3 trại", done: false, main: true, at: [x, z] }, ...],
//                              onGo: (x, z) => mini.jump(x, z), onMore: () => rpg.openTab("bounty"), top: 290 });
//   items(): danh sách nhiệm vụ lúc đó (gọi lại mỗi giây khi bảng mở) · at: có toạ độ -> nút 📍 đưa máy quay tới · main: nhiệm vụ chính (viền vàng)
//   hot: mục tiêu ưu tiên ("⭐ Nên làm tiếp" + why: lý do) · link: dòng nhân - quả (làm xong được gì)
//   onMore: nút "Chi tiết" (vd mở tab Truy nã của bảng nhân vật) · Q.toggle(on?) · Q.refresh()
export function createQuestLog({ items = () => [], onGo = null, onMore = null, top = 290, key = "KeyJ", id = "map" } = {}) {
  const KEY = "questlog-open-" + id;
  const btn = document.createElement("button");
  btn.type = "button"; btn.title = "Bảng nhiệm vụ (phím J)";
  btn.className = "m-qbtn"; btn.style.cssText = `position:fixed;top:${top}px;right:16px;left:auto;width:auto;z-index:121;padding:6px 12px;border-radius:10px;border:1px solid #d9b56a;background:#2a1f0ed9;color:#fff3d6;font:600 13px sans-serif;cursor:pointer`;
  const box = document.createElement("div");
  box.className = "m-qbox"; box.style.cssText = `position:fixed;top:${top + 36}px;right:16px;z-index:121;width:300px;max-height:46vh;overflow:auto;display:none;padding:8px 10px;border-radius:12px;background:#1a1408e6;border:1px solid #8a6d3b;color:#f6ecd4;font:13px/1.4 sans-serif;box-shadow:0 6px 20px #0007`;
  document.body.append(btn, box);
  let open = localStorage.getItem(KEY) !== "0", last = [];                // lần đầu: mở sẵn
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function draw() {
    last = items() ?? [];
    const left = last.filter((q) => !q.done).length;
    btn.textContent = `📜 Nhiệm vụ${left ? ` (${left})` : ""} · J`;
    if (!open) return;
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><b>📜 Nhiệm vụ</b>${onMore ? `<button data-more style="width:auto;border:0;border-radius:6px;padding:2px 8px;background:#5a4420;color:#fff3d6;cursor:pointer;font:12px sans-serif">Chi tiết</button>` : ""}</div>`
      + (last.length ? last.map((q, i) => `<div style="display:flex;gap:6px;align-items:flex-start;margin:5px 0;padding:5px 7px;border-radius:8px;background:${q.hot ? "#4a3712" : q.main ? "#3a2c10" : "#ffffff0d"};border:1px solid ${q.hot ? "#ffd98a" : q.main ? "#d9b56a" : "transparent"};${q.hot ? "box-shadow:0 0 10px #ffd98a55;" : ""}${q.done ? "opacity:.5" : ""}">
          <span style="font-size:16px">${q.done ? "✅" : esc(q.icon ?? "🎯")}</span>
          <div style="flex:1">${q.hot && !q.done ? `<div style="font:700 11px sans-serif;color:#ffd98a;letter-spacing:.3px">⭐ NÊN LÀM TIẾP${q.why ? ` <span style="font-weight:400;opacity:.85;letter-spacing:0">· ${esc(q.why)}</span>` : ""}</div>` : ""}<div>${esc(q.text)}</div>${q.sub ? `<small style="opacity:.75">${esc(q.sub)}</small>` : ""}${q.link && !q.done ? `<div style="font-size:11px;color:#e8c77a;margin-top:2px">${esc(q.link)}</div>` : ""}</div>
          ${q.at && !q.done && onGo ? `<button data-go="${i}" title="Đưa máy quay tới" style="width:auto;flex:none;border:0;border-radius:6px;padding:2px 6px;background:#5a4420;color:#fff;cursor:pointer">📍</button>` : ""}</div>`).join("")
        : `<i style="opacity:.7">Chưa có nhiệm vụ</i>`);
  }
  function toggle(on = !open) {
    open = on; localStorage.setItem(KEY, on ? "1" : "0");
    box.style.display = on ? "block" : "none";
    draw();
  }
  btn.onclick = (e) => { e.stopPropagation(); toggle(); btn.blur(); };
  box.addEventListener("pointerdown", (e) => e.stopPropagation());
  box.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]"); if (g) { const q = last[+g.dataset.go]; if (q?.at) onGo(q.at[0], q.at[1]); return; }
    if (e.target.closest("[data-more]")) onMore?.();
  });
  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, select, textarea") || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === key) { toggle(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  setInterval(draw, 1000);
  toggle(open);
  return { toggle, refresh: draw, items: () => items() ?? [], get open() { return open; } };   // items(): danh sách nhiệm vụ lúc này (touch.js)
}
