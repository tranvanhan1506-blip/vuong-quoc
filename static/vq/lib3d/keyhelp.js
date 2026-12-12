// BẢNG PHÍM gọn (dùng chung mọi map): nút ❔ + phím ? bật / tắt bảng phím chia theo nhóm; lần đầu vào map (mỗi phiên) tự hiện vài giây rồi ẩn.
//   import { createKeyHelp } from "./lib3d/keyhelp.js";
//   const help = createKeyHelp({ sections: [{ title: "🗺️ Góc RTS", rows: [["Chuột trái", "chọn quân"], ["Space", "camera tới quân"]] }, ...],
//                                replace: document.querySelector(".town-hint"), id: "kingdom", show: 9, top: 250 });
//   sections: mảng hoặc hàm trả về mảng (đổi theo lúc mở) · replace: phần tử hướng dẫn cũ (bị ẩn) · id: nhớ "đã xem" theo phiên · show: giây tự hiện lần đầu (0: không)
//   help.toggle(on?) · help.open · Esc: đóng
export function createKeyHelp({ sections = [], replace = null, id = "map", show = 9, top = 250 } = {}) {
  if (replace) replace.style.display = "none";
  const btn = document.createElement("button");
  btn.type = "button"; btn.textContent = "❔ Phím"; btn.title = "Bảng phím (phím ?)";
  btn.className = "m-kbtn"; btn.style.cssText = `position:fixed;top:${top}px;right:16px;left:auto;width:auto;z-index:121;padding:6px 12px;border-radius:10px;border:1px solid #9fb4d8;background:#14213dd9;color:#eef3ff;font:600 13px sans-serif;cursor:pointer`;
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;top:110px;left:50%;transform:translateX(-50%);z-index:121;display:none;width:min(1100px,94vw);box-sizing:border-box;max-height:70vh;overflow:auto;padding:12px 16px;border-radius:14px;background:#0d1626ee;border:1px solid #4a6fa5;color:#e8eefc;font:13px/1.45 sans-serif;box-shadow:0 8px 30px #0008";
  document.body.append(btn, box);
  let open = false, autoT = 0;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  const kbd = (k) => k.split(" / ").map((p) => `<kbd style="display:inline-block;min-width:18px;padding:0 5px;margin:1px 2px 1px 0;border-radius:4px;border:1px solid #6d86b3;background:#1e2f4f;font:600 12px/18px sans-serif;text-align:center">${esc(p)}</kbd>`).join(" ");
  function draw() {
    const S = typeof sections === "function" ? sections() : sections;
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:15px">⌨️ Bảng phím</b><span style="opacity:.7">? / ❔: bật tắt · Esc: đóng</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px 18px">${S.map((s) => `<div><div style="font-weight:700;color:#ffd166;margin-bottom:3px">${esc(s.title)}</div>
        <table style="border-collapse:collapse">${s.rows.map(([k, t]) => `<tr><td style="padding:1px 8px 1px 0;white-space:nowrap;vertical-align:top">${kbd(k)}</td><td style="padding:1px 0">${esc(t)}</td></tr>`).join("")}</table></div>`).join("")}</div>`;
  }
  function toggle(on = !open) {
    open = on; clearTimeout(autoT);
    if (on) draw();
    box.style.display = on ? "block" : "none";
    btn.style.background = on ? "#2b4a80" : "#14213dd9";
  }
  btn.onclick = (e) => { e.stopPropagation(); toggle(); btn.blur(); };
  box.addEventListener("pointerdown", (e) => e.stopPropagation());
  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, select, textarea")) return;
    if (e.key === "?" && !e.ctrlKey && !e.altKey) { toggle(); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === "Escape" && open) { toggle(false); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  const KEY = "keyhelp-seen-" + id;
  if (show > 0 && !sessionStorage.getItem(KEY)) {
    sessionStorage.setItem(KEY, "1");
    setTimeout(() => { toggle(true); autoT = setTimeout(() => toggle(false), show * 1000); }, 1500);
  }
  return { toggle, get open() { return open; } };
}
