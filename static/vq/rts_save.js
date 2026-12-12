// Lưu ván chơi của map chiến thuật vào máy (localStorage - chạy cả khi đóng gói thành app, không cần mạng / máy chủ).
//   const save = createSave({ key, collect, apply, notify });
//   collect() -> object trạng thái ván (tự viết theo từng map) · apply(data) -> dựng lại ván từ object đó
//   save.now() -> lưu ngay · save.auto(dt) mỗi khung hình (tự lưu mỗi 60 giây) · save.has() · save.clear()
//   save.ask() -> Promise: có ván đã lưu thì hỏi "Chơi tiếp / Ván mới" (đã nạp ván thì trả true)
//   save.button(parent) -> nút 💾 (bấm để lưu)
export function createSave({ key = "rts-save", collect, apply, notify = null, every = 60 }) {
  let t = every, off = false;
  const read = () => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  function now(quiet = false) {
    if (off) return false;
    try {
      const d = collect();
      d.savedAt = Date.now();
      localStorage.setItem(key, JSON.stringify(d));
      if (!quiet && notify) notify("💾 Đã lưu ván chơi");
      return true;
    } catch (e) {
      console.warn("Không lưu được:", e);
      if (!quiet && notify) notify("Không lưu được ván chơi", "warn");
      return false;
    }
  }
  function auto(dt) { if ((t -= dt) <= 0) { t = every; now(true); } }
  function clear() { localStorage.removeItem(key); }
  const when = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} ngày ${d.getDate()}/${d.getMonth() + 1}`; };

  function ask() {
    const d = read();
    if (!d) return Promise.resolve(false);
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.className = "rts-end";
      box.innerHTML = `<div><h2>💾 Có ván đang chơi dở</h2><p>Lưu lúc ${when(d.savedAt)}${d.summary ? `<br>${d.summary}` : ""}</p>
        <button type="button" data-a="go">▶ Chơi tiếp</button> <button type="button" data-a="new" class="alt">🆕 Ván mới</button></div>`;
      box.addEventListener("click", (e) => {
        const a = e.target.dataset?.a;
        if (!a) return;
        box.remove();
        if (a === "new") { clear(); resolve(false); return; }
        try { apply(d); resolve(true); }
        catch (err) { console.error(err); notify && notify("Ván đã lưu bị lỗi - bắt đầu ván mới", "warn"); clear(); resolve(false); }
      });
      document.body.appendChild(box);
    });
  }
  function button(parent) {
    const b = document.createElement("span");
    b.className = "res save";
    b.textContent = "💾";
    b.title = "Lưu ván chơi (tự lưu mỗi phút)";
    b.addEventListener("click", () => now());
    parent.appendChild(b);
    return b;
  }
  // rời trang / thu nhỏ cửa sổ: lưu luôn
  window.addEventListener("pagehide", () => now(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) now(true); });

  return { now, auto, clear, ask, button, has: () => !!read(), read, set off(v) { off = v; }, get off() { return off; } };
}
