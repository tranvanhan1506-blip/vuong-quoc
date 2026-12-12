// Kho tài nguyên + dân số + dòng thông báo cho map chiến thuật.
//   const bank = createBank({ root, start: { food, wood, stone, gold }, pop: () => số quân, popMax: () => giới hạn });
//   root = null -> kho chạy ngầm, không hiện gì (kho của tộc máy - ai_tribe.js)
//   bank.add("wood", 10) · bank.can({ wood: 50, gold: 20 }) -> true/false · bank.pay(cost) -> true (đã trừ) / false (báo thiếu)
//   bank.refund(cost) · bank.has(res) · bank.costText(cost) -> "🌲 50 · 💰 20" · bank.notify("chữ", "ok" | "warn")
//   bank.refresh() khi dân số đổi · bank.roomFor(n) -> còn chỗ cho n quân nữa không
//   Linh thảo (herb) + linh thạch (spirit): tài nguyên tu tiên (cultivation.js) - chỉ hiện trên thanh khi đã có
export const RES = {
  food: { icon: "🍖", vi: "Thực phẩm", tip: "nuôi quân · có từ ruộng, săn thú" },
  wood: { icon: "🌲", vi: "Gỗ", tip: "xây nhà · nông dân chặt cây" },
  stone: { icon: "⛰️", vi: "Đá", tip: "tường, tháp, nâng cấp · đục mỏ đá" },
  gold: { icon: "💰", vi: "Vàng", tip: "quân tinh nhuệ, nâng cấp · đào mỏ vàng, truy nã" },
  herb: { icon: "🌿", vi: "Linh thảo", rare: true, tip: "luyện đan cho tướng" },
  spirit: { icon: "💎", vi: "Linh thạch", rare: true, tip: "đột phá cảnh giới, tẩy Đạo Điểm" },
};

export function createBank({ root = null, start = {}, pop = () => 0, popMax = () => 0 }) {
  const have = Object.fromEntries(Object.keys(RES).map((k) => [k, 0]));
  Object.assign(have, start);
  let el = {}, toast = null;
  if (root) {
    root.innerHTML = Object.entries(RES).map(([k, r]) => `<span class="res${r.rare ? " rare" : ""}" data-res="${k}" data-tip="${r.vi}${r.tip ? " - " + r.tip : ""}">${r.icon} <b>0</b><i>${r.vi}</i></span>`).join("") +
      `<span class="res" data-res="pop" data-tip="Dân số / tối đa - xây chòi để thêm chỗ">👥 <b>0</b><i>Dân số</i></span>`;   // data-tip: khung gợi ý khi rê chuột (realm.css)
    el = Object.fromEntries([...root.querySelectorAll("[data-res]")].map((s) => [s.dataset.res, s]));
    toast = document.createElement("div");
    toast.className = "rts-toast";
    document.body.appendChild(toast);
  }

  function bump(k) { const s = el[k]; if (!s) return; s.classList.remove("bump"); void s.offsetWidth; s.classList.add("bump"); }
  function refresh() {
    if (!root) return;
    for (const k in RES) {
      el[k].querySelector("b").textContent = Math.floor(have[k]);
      if (RES[k].rare) el[k].hidden = have[k] <= 0 && !el[k].dataset.seen;   // linh thảo / linh thạch: có rồi mới hiện
      if (RES[k].rare && have[k] > 0) el[k].dataset.seen = "1";
    }
    const p = pop(), m = popMax();
    el.pop.querySelector("b").textContent = `${p}/${m}`;
    el.pop.classList.toggle("full", p >= m);
  }
  function notify(text, kind = "ok") {
    if (!toast) return;
    const p = document.createElement("p");
    p.className = kind;
    p.textContent = text;
    toast.prepend(p);
    while (toast.children.length > 4) toast.lastChild.remove();
    setTimeout(() => p.classList.add("out"), 2600);
    setTimeout(() => p.remove(), 3200);
  }
  const costText = (cost) => Object.entries(cost).filter(([, n]) => n > 0).map(([k, n]) => `${RES[k].icon} ${n}`).join(" · ");
  const can = (cost) => Object.entries(cost).every(([k, n]) => have[k] >= n);
  function pay(cost) {
    if (!can(cost)) {
      const miss = Object.entries(cost).filter(([k, n]) => have[k] < n).map(([k]) => RES[k].vi.toLowerCase());
      notify(`Không đủ ${miss.join(", ")}`, "warn");
      return false;
    }
    Object.entries(cost).forEach(([k, n]) => { have[k] -= n; });
    refresh();
    return true;
  }
  function add(k, n) { have[k] = (have[k] ?? 0) + n; refresh(); if (n > 0) bump(k); }
  refresh();
  return {
    add, can, pay, refresh, notify, costText,
    set(state) { Object.assign(have, state); refresh(); },               // nạp ván đã lưu
    refund(cost) { Object.entries(cost).forEach(([k, n]) => { have[k] += n; }); refresh(); },
    has: (k) => have[k],
    roomFor: (n = 1) => pop() + n <= popMax(),
    get state() { return { ...have }; },
    get quiet() { return !root; },
  };
}
