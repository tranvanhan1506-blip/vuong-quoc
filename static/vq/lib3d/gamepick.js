// VÁN CHƠI: chọn 1 tướng + 1 thú cưỡi lúc BẮT ĐẦU VÁN MỚI (khoá theo ván, không đổi được; muốn đổi = ván mới)
//   import { getPick, showPick, newRun } from "./lib3d/gamepick.js";
//   const pick = getPick() ?? await showPick();   // { hero: "arissa"|"jenifer"|"oni", mount: "blue"|"demon"|"phoenix"|"baby", at }
//   newRun()  -> xoá TOÀN BỘ ván (mọi map, phượng hoàng, rồng con, lựa chọn) - gọi rồi nạp lại Vương quốc
// Lưu localStorage "game-pick". Bảng chọn nằm trên màn chờ .loader (z-index 300).
import { HERO_KITS } from "./hero_unit.js";
import { MOUNTS } from "./mounts.js";

const KEY = "game-pick";
export const RUN_KEYS = ["game-pick", "kingdom-save", "tuvan-save", "pigland-save", "phoenix-tamed", "baby-xp", "realm-where", "bosses-down", "kingdom-rpg"];   // kingdom-rpg: cảnh giới, tu vi, túi đồ, vũ khí, ngọc... (rpg.js)
export function getPick() {
  try { const p = JSON.parse(localStorage.getItem(KEY) || "null"); return p && HERO_KITS[p.hero] && MOUNTS[p.mount] ? p : null; } catch { return null; }
}
export function newRun() {
  for (const k of RUN_KEYS) { try { localStorage.removeItem(k); } catch { /* bỏ qua */ } }
  try { sessionStorage.removeItem("portal-party"); } catch { /* bỏ qua */ }
}
// ---------- màn VÁN MỚI: bước 1 chọn tướng · bước 2 chọn thú cưỡi (ảnh chụp từ mô hình: static/vq/img, trang công cụ _chup_anh.html) ----------
// Giới thiệu ngắn về nhân vật + lối chơi - KHÔNG liệt kê chiêu (người dùng 2026-11-21)
const IMG = "static/vq/img/";
export const HERO_INFO = {
  arissa: { title: "Nữ Hắc Kỵ Sĩ", lore: "Từng là kỵ sĩ cận vệ của long tộc, Arissa rời bỏ vương thành sau đêm thành thất thủ. Giờ nàng một mình mang thanh hắc kiếm đi qua những vùng đất bị bóng tối nuốt chửng.",
    tags: ["Cận chiến", "Đánh liên hoàn", "Dễ chơi"], stats: { "Tấn công": 4, "Phòng thủ": 3, "Cơ động": 3 }, diff: 1 },
  jenifer: { title: "Huyết Nguyệt Kiếm", lore: "Kiếm khách lang thang dưới trăng máu cùng thanh đao pha lê đỏ. Mỗi nhát chém trúng lại hút về chút sinh lực, càng đánh lâu càng khó bị hạ.",
    tags: ["Cận chiến", "Hút máu", "Bền bỉ"], stats: { "Tấn công": 3, "Phòng thủ": 4, "Cơ động": 3 }, diff: 2 },
  oni: { title: "Nguyệt Quỷ Đao", lore: "Nữ quỷ máy thức tỉnh từ cõi trăng, đôi cánh thép và lưỡi đao cong như trăng khuyết. Đao vung ra là khói đen cùng đàn bướm, càng bị vây càng đáng sợ.",
    tags: ["Đánh lan", "Tuyệt chiêu mạnh", "Khó chơi"], stats: { "Tấn công": 5, "Phòng thủ": 2, "Cơ động": 4 }, diff: 3 },
};
const MOUNT_INFO = {
  blue: { tags: ["Bay vững", "Cưỡi ngay"], stats: { "Tốc độ": 3, "Sức lửa": 3, "Dễ điều khiển": 5 } },
  demon: { tags: ["Nhanh nhất", "Lửa mạnh nhất", "Cưỡi ngay"], stats: { "Tốc độ": 5, "Sức lửa": 5, "Dễ điều khiển": 3 } },
  phoenix: { tags: ["Lượn đẹp", "Hồi lửa nhanh", "Cưỡi ngay"], stats: { "Tốc độ": 4, "Sức lửa": 3, "Dễ điều khiển": 4 } },
  baby: { tags: ["Lớn dần theo trận", "Cấp 3 mới cưỡi"], stats: { "Tốc độ": 2, "Sức lửa": 2, "Tiềm năng": 5 } },
};
const DIFF = ["", "Dễ", "Trung bình", "Khó"];

const GP_CSS = `
#gamepick{position:fixed;inset:0;z-index:300;overflow:auto;box-sizing:border-box;padding:40px 24px 28px;display:flex;flex-direction:column;align-items:center;
  font:14px "Segoe UI",system-ui,sans-serif;color:#e9e3f5;--c:#e8c77a;
  background:radial-gradient(900px 620px at 30% 55%,color-mix(in srgb,var(--c) 22%,transparent),transparent 70%),radial-gradient(1200px 600px at 50% -10%,#2e2250,transparent 60%),#0b0912;transition:background .4s}
#gamepick *{box-sizing:border-box}
#gamepick button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;font-family:inherit;transition:background .15s,border-color .15s,transform .15s,box-shadow .15s,opacity .15s,color .15s}
#gamepick button:focus-visible{outline:2px solid #e8c77a;outline-offset:3px}
.gp-head{text-align:center}
.gp-steps{display:flex;gap:10px;justify-content:center;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#7d7296}
.gp-steps b{color:#f3d98f;font-weight:600}
.gp-title{margin:8px 0 0;font:600 34px Cambria,"Times New Roman",serif;background:linear-gradient(180deg,#fff3cf,#e8c77a 55%,#b88a3e);-webkit-background-clip:text;background-clip:text;color:transparent}
.gp-sub{margin-top:6px;font-size:13px;color:#a99cc4}
.gp-main{width:min(1180px,100%);flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:28px;align-items:center;margin:14px 0 10px}
.gp-art{position:relative;height:min(58vh,560px);display:flex;align-items:flex-end;justify-content:center}
.gp-art::before{content:"";position:absolute;left:12%;right:12%;bottom:2%;height:14%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 45%,transparent),transparent);filter:blur(6px)}
.gp-art::after{content:"";position:absolute;inset:6% 14% 10%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 30%,transparent),transparent 75%)}
.gp-art img{position:relative;z-index:1;max-width:100%;max-height:100%;object-fit:contain;filter:brightness(1.18) drop-shadow(0 0 22px color-mix(in srgb,var(--c) 55%,transparent)) drop-shadow(0 18px 24px #000c);animation:gpIn .45s ease}
.gp-art.mount img{max-height:78%;margin-bottom:8%}
@keyframes gpIn{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
.gp-info{text-align:left;padding:26px 28px;border-radius:16px;background:linear-gradient(180deg,#ffffff0c,#ffffff05);border:1px solid #ffffff1a;box-shadow:0 18px 50px #0007;animation:gpIn .35s ease}
.gp-kicker{font-size:12px;letter-spacing:.25em;text-transform:uppercase;color:var(--c)}
.gp-name{margin:6px 0 2px;font:600 32px Cambria,"Times New Roman",serif;color:#fff}
.gp-lore{text-align:left;margin:14px 0 16px;line-height:1.65;color:#cfc4e6;font-size:14.5px}
.gp-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:18px}
.gp-tags span{padding:4px 10px;border-radius:99px;font-size:12px;font-weight:600;color:#f1ecfa;background:color-mix(in srgb,var(--c) 16%,transparent);border:1px solid color-mix(in srgb,var(--c) 45%,transparent)}
.gp-stat{display:grid;grid-template-columns:120px 1fr;align-items:center;gap:12px;margin:9px 0;font-size:13px;color:#b8acd2}
.gp-pips{display:flex;gap:5px}
.gp-pips i{flex:1;height:8px;border-radius:3px;background:#ffffff14}
.gp-pips i.on{background:linear-gradient(90deg,color-mix(in srgb,var(--c) 70%,#fff),var(--c));box-shadow:0 0 8px color-mix(in srgb,var(--c) 50%,transparent)}
.gp-diff{margin-top:14px;font-size:13px;color:#b8acd2}.gp-diff b{color:#f3d98f}
.gp-pick{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
#gamepick .gp-card{position:relative;width:150px;height:118px;border-radius:14px;overflow:hidden;align-items:flex-end;justify-content:flex-start;padding:10px 12px;
  background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--cc) 28%,transparent),transparent 70%),#15111e;border:1px solid #ffffff1f}
#gamepick .gp-card img{position:absolute;inset:6px 0 26px;margin:auto;max-width:92%;max-height:78%;object-fit:contain;pointer-events:none;transition:transform .2s}
#gamepick .gp-card span{position:relative;font-weight:600;font-size:13px;color:#e9e3f5;text-shadow:0 1px 4px #000}
#gamepick .gp-card:hover{border-color:color-mix(in srgb,var(--cc) 70%,transparent);transform:translateY(-2px)}
#gamepick .gp-card:hover img{transform:scale(1.05)}
#gamepick .gp-card.on{border-color:var(--cc);box-shadow:0 0 0 1px var(--cc),0 10px 28px color-mix(in srgb,var(--cc) 30%,transparent)}
.gp-foot{width:min(1180px,100%);display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px}
#gamepick .gp-back{height:44px;padding:0 20px;border-radius:11px;color:#cfc4e6;background:#ffffff0d;border:1px solid #ffffff22}
#gamepick .gp-back:hover{background:#ffffff1a;color:#fff}
#gamepick .gp-go{height:48px;padding:0 34px;border-radius:12px;font-weight:700;font-size:16px;color:#1b1206;background:linear-gradient(180deg,#f6dc95,#d9a94e);box-shadow:0 6px 20px #d9a94e40,inset 0 1px 0 #fff8}
#gamepick .gp-go:hover{transform:translateY(-1px);box-shadow:0 8px 26px #d9a94e66,inset 0 1px 0 #fff8}
.gp-note{font-size:12.5px;color:#8f84a8}
@media (max-width:900px){.gp-main{grid-template-columns:1fr}.gp-art{height:38vh}}
/* MÀN NGANG THẤP (điện thoại, 2026-11-25 người dùng: hình tướng che mất thẻ chọn): 3 cột - thẻ dọc trái · hình giữa · thông tin phải, nút dưới */
@media (max-height:560px){
#gamepick{display:grid;grid-template-columns:100px minmax(0,1fr) minmax(0,1.2fr);grid-template-rows:auto minmax(0,1fr) auto;gap:6px 14px;overflow:hidden;
  padding:8px calc(14px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left))}
.gp-head{grid-column:1/-1;grid-row:1;display:flex;align-items:baseline;justify-content:center;gap:14px}
.gp-title{font-size:21px;margin:0}.gp-sub{display:none}.gp-steps{font-size:10px;gap:6px}
.gp-main{display:contents}
.gp-art{grid-column:2;grid-row:2;height:100%;min-height:0;align-self:stretch}
.gp-art img{max-height:calc(100vh - 110px)}
.gp-art.mount img{max-height:calc(80vh - 110px);margin-bottom:6%}
.gp-info{grid-column:3;grid-row:2;align-self:center;max-height:100%;overflow:auto;padding:10px 14px;border-radius:12px}
.gp-kicker{font-size:10px}.gp-name{font-size:22px;margin:2px 0 0}
.gp-lore{font-size:12.5px;line-height:1.45;margin:6px 0 8px}
.gp-tags{margin-bottom:6px}.gp-tags span{padding:2px 8px;font-size:11px}
.gp-stat{grid-template-columns:96px 1fr;margin:4px 0;font-size:12px}.gp-diff{margin-top:4px;font-size:12px}
.gp-pick{grid-column:1;grid-row:2;flex-direction:column;flex-wrap:nowrap;justify-content:center;gap:7px;overflow:auto;min-height:0}
#gamepick .gp-card{flex:none;width:100px;height:min(74px,calc((100vh - 118px) / 4 - 7px));padding:3px 7px;border-radius:10px}
#gamepick .gp-card img{inset:3px 0 16px;max-height:80%}
#gamepick .gp-card span{font-size:11px}
.gp-foot{grid-column:1/-1;grid-row:3;margin:0}
.gp-note{display:none}
#gamepick .gp-go{height:40px;padding:0 24px;font-size:14px;margin-left:auto}
#gamepick .gp-back{height:38px}
}
`;

export function showPick() {
  return new Promise((done) => {
    if (!document.getElementById("gp-css")) { const st = document.createElement("style"); st.id = "gp-css"; st.textContent = GP_CSS; document.head.appendChild(st); }
    const heroes = Object.keys(HERO_KITS), mounts = Object.keys(MOUNTS);
    const sel = { hero: heroes[0], mount: mounts[0] };
    let step = 1;
    const box = document.createElement("div");
    box.id = "gamepick";
    document.body.appendChild(box);
    const pips = (n, of = 5) => `<div class="gp-pips">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>`;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    function draw() {
      const isHero = step === 1, id = isHero ? sel.hero : sel.mount;
      const K = isHero ? HERO_KITS[id] : MOUNTS[id], I = isHero ? HERO_INFO[id] ?? {} : MOUNT_INFO[id] ?? {};
      const name = isHero ? (K.short ?? K.name) : K.name, color = K.color;
      box.style.setProperty("--c", color);
      box.innerHTML = `<header class="gp-head"><div class="gp-steps"><span>${isHero ? "<b>1 · Chọn tướng</b>" : "1 · Chọn tướng"}</span><span>›</span><span>${isHero ? "2 · Chọn thú cưỡi" : "<b>2 · Chọn thú cưỡi</b>"}</span></div>
          <h1 class="gp-title">${isHero ? "Chọn tướng" : "Chọn thú cưỡi"}</h1><div class="gp-sub">Giữ suốt ván chơi · muốn đổi thì bắt đầu ván mới</div></header>
        <div class="gp-main">
          <div class="gp-art${isHero ? "" : " mount"}"><img src="${IMG}${isHero ? "hero_" : "mount_"}${id}.png" alt="${esc(name)}" onerror="this.style.display='none'"></div>
          <div class="gp-info"><div class="gp-kicker">${isHero ? esc(I.title ?? "") : "Thú cưỡi"}</div><h2 class="gp-name">${esc(name)}</h2>
            <p class="gp-lore">${esc(isHero ? I.lore ?? "" : K.desc ?? "")}</p>
            <div class="gp-tags">${(I.tags ?? []).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
            ${Object.entries(I.stats ?? {}).map(([k, v]) => `<div class="gp-stat"><span>${esc(k)}</span>${pips(v)}</div>`).join("")}
            ${isHero && I.diff ? `<div class="gp-stat"><span>Độ khó</span>${pips(I.diff, 3)}</div><div class="gp-diff">Độ khó: <b>${DIFF[I.diff]}</b></div>` : ""}</div>
        </div>
        <div class="gp-pick">${(isHero ? heroes : mounts).map((k) => { const C = isHero ? HERO_KITS[k] : MOUNTS[k];
          return `<button class="gp-card${k === id ? " on" : ""}" data-${isHero ? "hero" : "mount"}="${k}" style="--cc:${C.color}" title="${esc(C.name)}"><img src="${IMG}${isHero ? "hero_" : "mount_"}${k}.png" alt=""><span>${esc(isHero ? (C.short ?? C.name) : C.name)}</span></button>`; }).join("")}</div>
        <div class="gp-foot">${isHero ? `<span class="gp-note">← → đổi tướng · Enter tiếp tục</span><button class="gp-go" data-next>Tiếp: chọn thú cưỡi ›</button>`
          : `<button class="gp-back" data-back>‹ Quay lại</button><button class="gp-go" id="gp-go" data-start>Bắt đầu ván ⚔</button>`}</div>`;
    }
    function finish() {
      const p = { hero: sel.hero, mount: sel.mount, at: Date.now() };
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* bỏ qua */ }
      window.removeEventListener("keydown", onKey, true);
      box.remove(); done(p);
    }
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.hero) { sel.hero = b.dataset.hero; draw(); }
      else if (b.dataset.mount) { sel.mount = b.dataset.mount; draw(); }
      else if ("next" in b.dataset) { step = 2; draw(); }
      else if ("back" in b.dataset) { step = 1; draw(); }
      else if ("start" in b.dataset) finish();
    });
    function onKey(e) {                                                  // ← → đổi lựa chọn · Enter tiếp / bắt đầu · Esc quay lại (đọc e.code: bộ gõ tiếng Việt)
      const list = step === 1 ? heroes : mounts, k = step === 1 ? "hero" : "mount";
      if (e.code === "ArrowRight" || e.code === "ArrowLeft") { const i = list.indexOf(sel[k]); sel[k] = list[(i + (e.code === "ArrowRight" ? 1 : list.length - 1)) % list.length]; draw(); }
      else if (e.code === "Enter" || e.code === "NumpadEnter") { if (step === 1) { step = 2; draw(); } else finish(); }
      else if (e.code === "Escape" && step === 2) { step = 1; draw(); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", onKey, true);
    draw();
    // chạy thử ngầm: #pick=arissa,demon -> tự chọn
    const auto = /pick=(\w+),(\w+)/.exec(location.hash);
    if (auto) { sel.hero = auto[1]; sel.mount = auto[2]; setTimeout(finish, 300); }
  });
}
