// Màn hình bắt đầu cho map chiến thuật: chọn bộ tộc của mình + số bộ tộc máy (2 hoặc 3); có ván lưu thì cho chơi tiếp.
//   const pick = await startScreen({ tribes: TRIBES, heroes: HEROES, saved });
//     saved: object ván đã lưu (hoặc null) -> hiện nút "Chơi tiếp" kèm tóm tắt
//   -> { mode: "continue" } hoặc { mode: "new", tribe: "forest", ai: ["desert", "beast"], seed }
//   Nhớ lựa chọn lần trước trên máy này.
const KEY = "rts-start";

export function startScreen({ tribes, heroes, saved = null }) {
  let last = {};
  try { last = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
  const keys = Object.keys(tribes);
  let tribe = keys.includes(last.tribe) ? last.tribe : keys[0], n = last.ai === 3 ? 3 : 2;
  return new Promise((resolve) => {
    const box = document.createElement("div");
    box.className = "rts-end rts-start";
    const when = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} ngày ${d.getDate()}/${d.getMonth() + 1}`; };
    function render() {
      box.innerHTML = `<div>
        ${saved ? `<section class="st-save"><h2>💾 Có ván đang chơi dở</h2><p>Lưu lúc ${when(saved.savedAt)}${saved.summary ? `<br>${saved.summary}` : ""}</p>
          <button type="button" data-a="go">▶ Chơi tiếp</button></section><h3>…hoặc bắt đầu ván mới</h3>` : `<h2>🐉 Thế giới rồng</h2>`}
        <p>Chọn bộ tộc của mình:</p>
        <div class="st-tribes">${keys.map((k) => {
          const T = tribes[k];
          return `<button type="button" class="st-tribe${k === tribe ? " on" : ""}" data-t="${k}" style="--c:${T.css}">
            <b>${T.icon} ${T.vi}</b><small>${T.desc}</small>
            <em>Anh hùng: ${T.heroes.map((h) => `${heroes[h].icon} ${heroes[h].vi}`).join(" · ")}</em></button>`;
        }).join("")}</div>
        <p>Số bộ tộc máy (tự xây làng, tự đánh nhau và đánh mình):
          ${[2, 3].map((k) => `<button type="button" class="st-n${k === n ? " on" : ""}" data-n="${k}">${k} tộc</button>`).join(" ")}</p>
        <button type="button" data-a="new" class="${saved ? "alt" : ""}">⚔️ Bắt đầu ván mới</button>
      </div>`;
    }
    render();
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.t) { tribe = b.dataset.t; render(); return; }
      if (b.dataset.n) { n = +b.dataset.n; render(); return; }
      const a = b.dataset.a;
      if (a === "go") { box.remove(); resolve({ mode: "continue" }); return; }
      if (a === "new") {
        localStorage.setItem(KEY, JSON.stringify({ tribe, ai: n }));
        const others = keys.filter((k) => k !== tribe).sort(() => Math.random() - 0.5).slice(0, n);
        box.remove();
        resolve({ mode: "new", tribe, ai: others, seed: 1 + Math.floor(Math.random() * 1e6) });
      }
    });
    document.body.appendChild(box);
  });
}
