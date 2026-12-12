// ĐIỀU KHIỂN CẢM ỨNG (điện thoại / máy tính bảng) cho góc NHẬP VAI - 2026-11-24, bố cục kiểu game MOBA điện thoại 2026-11-25
//   createTouchControls({ party, cam, el, stage })   (hero_unit.js gọi) · tự bật khi máy có màn cảm ứng chính ((pointer: coarse))
//   ép bật để thử trên máy tính: thêm "?touch" (hoặc "?mobile" = bản điện thoại) vào địa chỉ, hoặc localStorage "touch-ui" = "1" (tắt: "0")
//   BỐ CỤC (màn ngang, tính theo cao 360 px rồi phóng theo màn):
//   - TRÁI DƯỚI: cần gạt cố định (chạm gần vòng = gạt ở đó, chạm xa hơn trong nửa trái = vòng nhảy tới ngón) -> party.stick đi mọi hướng
//                + bấm hộ W A S D cho thú cưỡi; đẩy hết cỡ = chạy nhanh (Shift)
//   - PHẢI DƯỚI: nút đánh to · Q E F vòng cung trong · tuyệt chiêu 1-4 vòng cung ngoài (số giây hồi) · hàng dưới: nhảy, né, bình máu, bình linh lực
//                bấm đánh / chiêu: tự quay mặt về địch gần nhất (party.nearestEnemy)
//   - TRÁI TRÊN: (bản đồ nhỏ - mobile.css) + khung tướng: chân dung, cảnh giới, máu, linh lực, tu vi · dưới: theo dõi nhiệm vụ (party.ui.quests)
//                chạm 1 nhiệm vụ = mũi tên chỉ đường (giữa trên) tới đó
//   - PHẢI TRÊN: ☯ bảng nhân vật · 🗺 bản đồ lớn · 🏮 mua thuốc (trong làng) · thú cưỡi · 🔁 đổi tướng · ⚙ (mở cột nút cũ: cài đặt, lưu ván, âm thanh...)
//     🎮→🗺 về góc RTS chỉ có khi KHÔNG phải bản điện thoại (party.locked)
//   - NỬA PHẢI trống: vuốt = xoay máy quay · chạm nhanh = chém · 2 ngón chụm / mở = gần / xa
//   party.ui (map gắn): { map(): mở bản đồ lớn, quests(): [{ icon, text, sub, at:[x,z], hot, done }], gold(): vàng, buy(id): mua thuốc }
//   Lớp phủ nằm trên khung vẽ (z 30) nhưng dưới các bảng (≥100) -> bảng C, cửa hàng... vẫn bấm được
import { THREE } from "../../lib3d/core.js";
import { skillIcon, skillInfo } from "../../lib3d/skillicons.js";
import { REALMS, realmOf } from "./power.js";
import { POTIONS, potionIcon } from "./shop.js";

export const touchWanted = () => {
  try {
    if (window.VQ_PHONE || location.pathname.startsWith("index.html") || /[?&#](touch|mobile)\b/.test(location.search + location.hash)) return true;
    const s = localStorage.getItem("touch-ui"); if (s === "1") return true; if (s === "0") return false;
  } catch { /* bỏ qua */ }
  return !!window.matchMedia?.("(pointer: coarse)").matches;
};

const CSS = `
.tc-layer{position:fixed;inset:0;z-index:30;touch-action:none;-webkit-user-select:none;user-select:none;display:none}
.tc-stick{position:fixed;border-radius:50%;border:2px solid #ffffff40;background:radial-gradient(#0000 55%,#0006);pointer-events:none;display:none;z-index:31;transition:opacity .2s}
.tc-stick.idle{opacity:.55}
.tc-knob{position:absolute;left:50%;top:50%;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#c9b8ff 60%,#7a64b8);box-shadow:0 0 12px #000a}
.tc-btn{position:fixed;z-index:32;border-radius:50%;border:2px solid #ffffff66;background:radial-gradient(circle at 50% 35%,#2a1c40e6,#0e0818e6);color:#fff;display:none;align-items:center;justify-content:center;touch-action:none;font:700 15px sans-serif;box-shadow:0 2px 8px #000b;overflow:hidden;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
.tc-btn.on{filter:brightness(1.5);transform:scale(.93)}
.tc-btn.big{border-width:3px;border-color:#ffd98acc;background:radial-gradient(circle at 50% 35%,#5a3a1ae6,#1e1006e6)}
.tc-btn .cd{position:absolute;inset:0;border-radius:50%;pointer-events:none}
.tc-btn b{position:absolute;bottom:1px;left:0;right:0;text-align:center;font:700 10px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none}
.tc-btn u{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-decoration:none;font:700 16px sans-serif;text-shadow:0 0 4px #000;pointer-events:none}
.tc-top{border-radius:11px;border:1.5px solid #d9b56acc;background:linear-gradient(#4a1e14f0,#22100af0);box-shadow:inset 0 0 0 2px #00000055,0 2px 6px #0009}
.tc-top u{font-size:19px;filter:drop-shadow(0 0 2px #000)}
.tc-top::after{content:"";position:absolute;inset:3px;border:1px solid #d9b56a44;border-radius:8px;pointer-events:none}
.tc-sub{opacity:.72;border-width:1px}
.tc-sub.on{opacity:1}
.tc-utog{border-color:#ffd98a99;color:#ffd98a;background:radial-gradient(circle at 50% 35%,#3a2a0ce6,#140c04e6)}
.tc-utog u{font-size:20px}
.tc-utog.ready{box-shadow:0 0 10px #ffc94a,0 0 3px #ffc94a inset;border-color:#ffe08a}
.tc-utog.tc-uopen{border-color:#fff8;color:#fff}
.tc-ult{animation:tcPop .16s ease-out}
@keyframes tcPop{from{transform:scale(.4);opacity:0}to{transform:scale(1);opacity:1}}
.tc-card{position:fixed;z-index:33;display:none;gap:7px;align-items:center;padding:5px 9px 5px 5px;border-radius:12px;background:linear-gradient(90deg,#2a120cf0,#1a0c08b0);border:1px solid #d9b56a88;box-shadow:inset 0 0 0 1px #00000066,0 2px 8px #0008;color:#fff;font:600 11px sans-serif;transform-origin:0 0;pointer-events:auto}
.tc-card .av{flex:none;width:42px;height:42px;border-radius:50%;border:2px solid #ffd98a;background:#2a1c40;display:flex;align-items:center;justify-content:center;font-size:24px;position:relative}
.tc-card .av i{position:absolute;right:-4px;bottom:-4px;min-width:16px;height:16px;padding:0 3px;border-radius:8px;background:#ffd98a;color:#2a1a00;font:800 10px/16px sans-serif;font-style:normal;text-align:center}
.tc-card .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tc-bar{position:relative;height:9px;border-radius:5px;background:#000a;overflow:hidden;margin-top:3px}
.tc-bar>div{height:100%;width:0}
.tc-bar>span{position:absolute;inset:0;text-align:center;font:700 8px/9px sans-serif;text-shadow:0 0 2px #000}
.tc-quest{position:fixed;z-index:33;display:none;flex-direction:column;gap:3px;transform-origin:0 0;pointer-events:auto}
.tc-quest>div{padding:4px 8px;border-radius:9px;background:linear-gradient(90deg,#2a1a0ae0,#1a1006b8);border:1px solid #8a6d3b88;border-left:3px solid #d9b56a;color:#f6ecd4;font:11px/1.3 sans-serif;max-width:230px}
.tc-quest>div.sel{border-color:#ffd98a;background:#3a2a0ce6;box-shadow:0 0 8px #ffd98a44}
.tc-quest small{opacity:.75}
.tc-quest .qh{width:auto;flex:none;background:none;border:0;padding:0 2px;font:700 11px sans-serif;color:#ffd98a;text-shadow:0 0 3px #000}
.tc-guide{position:fixed;left:0;top:0;z-index:33;display:none;align-items:center;gap:4px;padding:3px 9px 3px 4px;border-radius:14px;background:#1a1006d0;border:1px solid #ffd25a;color:#ffe9a8;font:700 11px sans-serif;white-space:nowrap;box-shadow:0 0 10px #ffb00055;transform-origin:50% 50%}
.tc-guide i{flex:none;width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:13px;color:#2a1800;background:#ffd25a;border-radius:50%}
.tc-guide i.dir{font-size:12px}
.tc-guide small{opacity:.8;font-weight:600}
.tc-quest>div.sel::after{content:" 🧭";}
.tc-quest .qr{display:flex;gap:6px;align-items:center;background:none;border:0;padding:0;max-width:none}
.tc-quest .qf{flex:none;width:auto;border:1px solid #ffd98a99;border-radius:9px;padding:1px 7px;background:#3a2a0ccc;color:#ffe9a8;font:700 11px sans-serif}
.tc-quest .qf.hint{animation:tcHint 1s ease-in-out infinite alternate}
@keyframes tcHint{to{box-shadow:0 0 10px #ffd25a;background:#6a4a10}}
.tc-find{position:fixed;inset:0;z-index:140;display:none;align-items:center;justify-content:center;background:#0008}
.tc-find>div{width:min(420px,92vw);max-height:86vh;overflow:auto;padding:10px 12px;border-radius:14px;background:linear-gradient(#2a1c0cf4,#140c04f4);border:1px solid #d9b56a;color:#f6ecd4;font:13px sans-serif;box-shadow:0 0 24px #000c}
.tc-find h4{margin:8px 0 4px;font:700 11px sans-serif;color:#d9b56a;letter-spacing:.5px;text-transform:uppercase}
.tc-find .pl{display:flex;align-items:center;gap:8px;padding:6px 8px;margin:3px 0;border-radius:9px;background:#ffffff0d;border:1px solid #ffffff14}
.tc-find .pl.on{border-color:#ffd25a;background:#4a3712}
.tc-find .pl b{flex:none;width:26px;text-align:center;font-size:18px}
.tc-find .pl small{opacity:.7}
.tc-find .pl em{margin-left:auto;font-style:normal;opacity:.8;font-size:11px;white-space:nowrap}
.tc-dead{position:fixed;inset:0;z-index:34;display:none;align-items:center;justify-content:center;background:radial-gradient(#0000 30%,#3a0008aa);color:#fff;font:800 22px sans-serif;text-shadow:0 0 8px #000;pointer-events:none}
.tc-up{position:fixed;left:50%;top:28%;z-index:35;transform:translateX(-50%);color:#ffe9a8;font:900 26px sans-serif;text-shadow:0 0 10px #ff9a00,0 0 3px #000;pointer-events:none;opacity:0;transition:opacity .4s;white-space:nowrap}
.tc-trade{position:fixed;left:50%;z-index:33;display:none;align-items:center;gap:6px;transform:translateX(-50%);padding:8px 16px;border-radius:22px;border:2px solid #ffd98a;background:linear-gradient(#5a3a1af0,#2a1a08f0);color:#fff3d6;font:800 14px sans-serif;box-shadow:0 0 12px #ffb00066;white-space:nowrap;touch-action:none}
.tc-trade:active{filter:brightness(1.4)}
.tc-shop{position:fixed;inset:0;z-index:140;display:none;align-items:center;justify-content:center;background:#0008}
.tc-shop>div{min-width:280px;max-width:92vw;max-height:88vh;overflow:auto;padding:10px 12px;border-radius:14px;background:#1a1408f2;border:1px solid #d9b56a;color:#f6ecd4;font:13px sans-serif}
.tc-shop .row{display:flex;align-items:center;gap:8px;margin:5px 0}
.tc-shop button{border:0;border-radius:8px;padding:6px 10px;background:#5a4420;color:#fff3d6;font:700 13px sans-serif}
.tc-shop button[disabled]{opacity:.4}
html.tc-hero .rts-toast,html.tc-hero #pg-toast,html.tc-hero #tv-toast{top:auto !important;bottom:calc(112px + env(safe-area-inset-bottom)) !important;left:50% !important;max-width:46vw !important;z-index:36 !important}
html.tc-hero .rts-toast{flex-direction:column-reverse !important}
html.tc-hero #pg-toast,html.tc-hero #tv-toast,html.tc-hero .rts-toast p{font-size:12px !important;padding:4px 10px !important;border:1px solid #d9b56a66;background:#24140acc !important}
`;

export function createTouchControls({ party, cam, el, stage }) {
  if (!touchWanted()) return null;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  document.body.classList.add("touch-ui"); document.documentElement.classList.add("touch-ui");
  const mk$ = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; document.body.appendChild(d); return d; };
  const layer = mk$("tc-layer");
  const stick = mk$("tc-stick idle", '<div class="tc-knob"></div>'), knob = stick.firstChild;
  const keys = party.keys, MOVE = ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft"];
  const H = () => party.cur;
  const ui = () => party.ui ?? {};

  // ---------- nút: [cách mép phải tới tâm, cách đáy tới tâm, cỡ] (top: cách mép trên) ----------
  const btns = [];
  let sc = 1, kindNow = null, shown = null, paintT = 0;
  const STICK = { x: 118, y: 104, R: 64 };                           // tâm vòng gạt: cách mép trái / đáy
  function place() {
    sc = THREE.MathUtils.clamp(Math.min(innerHeight / 360, innerWidth / 740), 0.78, 1.6);
    for (const o of btns) {
      const [r, v, sz] = o.at, b = o.b, s = sz * sc;
      b.style.width = b.style.height = s + "px";
      b.style.right = `calc(${r * sc - s / 2}px + env(safe-area-inset-right))`;
      if (o.top) { b.style.top = `calc(${v * sc}px + env(safe-area-inset-top))`; b.style.bottom = ""; }
      else { b.style.bottom = `calc(${v * sc - s / 2}px + env(safe-area-inset-bottom))`; b.style.top = ""; }
    }
    const R = STICK.R * sc;
    stick.style.width = stick.style.height = 2 * R + "px"; stick.style.margin = `${-R}px 0 0 ${-R}px`;
    knob.style.width = knob.style.height = R * 0.8 + "px"; knob.style.margin = `${-R * 0.4}px 0 0 ${-R * 0.4}px`;
    if (stickId == null) homeStick();
    card.style.zoom = quest.style.zoom = sc;
    kindNow = null;                                                   // vẽ lại icon theo cỡ mới
  }
  addEventListener("resize", () => place());
  addEventListener("orientationchange", () => setTimeout(place, 300));
  function mk({ id, label = "", size = 54, at, tap, hold = null, top = false, cls = "" }) {
    const b = document.createElement("div"); b.className = "tc-btn" + (top ? " tc-top" : "") + (cls ? " " + cls : ""); b.dataset.id = id;
    b.innerHTML = `<div class="cd"></div><u>${label}</u><b></b>`;
    let timer = null;
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation(); b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch { /* ngón giả lập */ }
      tap?.(); if (hold) timer = setInterval(hold, 160);
    });
    const up = (e) => { e?.stopPropagation(); b.classList.remove("on"); if (timer) { clearInterval(timer); timer = null; } };
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
    document.body.appendChild(b); const o = { id, b, size, at: [at[0], at[1], size], top, want: true }; btns.push(o); return o;
  }
  // tự nhắm: quay mặt về địch gần nhất trong tầm R rồi mới đánh / tung chiêu
  function aim(R) {
    const h = H(); if (!h || h.dead || h.mounted || h.riding) return;
    const e = party.nearestEnemy?.(h, R); if (!e) return;
    const P = h.root.position, Q = e.root.position;
    if (Math.hypot(Q.x - P.x, Q.z - P.z) > 0.3) h.root.rotation.y = Math.atan2(Q.x - P.x, Q.z - P.z);
  }
  const press = (code) => { const h = H(); if (!h) return; h.key?.(code); for (const m of party.mounts) m.key?.(code, h); };
  const attack = () => { aim(7); H()?.click(); };
  // vòng cung quanh nút đánh (2026-11-25 thu gọn - người dùng chê nút chiêu chiếm nhiều màn):
  //   tâm nút đánh cách mép phải 62, cách đáy 60 · góc 180° = ngang sang trái, 90° = thẳng lên trên
  //   Q E F vòng trong · tuyệt chiêu 1-4 GỘP vào nút ✦ (sáng lên khi có chiêu dùng được): bấm = xoè 4 nút vòng ngoài, tung chiêu / 5 giây = thu lại
  const AC = [62, 60], arc = (deg, r) => [AC[0] - Math.cos(deg * Math.PI / 180) * r, AC[1] + Math.sin(deg * Math.PI / 180) * r];
  mk({ id: "atk", label: "⚔", size: 80, at: AC, tap: attack, hold: attack, cls: "big" });
  const SK = { Q: [...arc(180, 84), 50], E: [...arc(132, 84), 50], F: [...arc(84, 84), 50],
    1: [...arc(178, 150), 44], 2: [...arc(126, 150), 44], 3: [...arc(104, 150), 44], 4: [...arc(82, 150), 44] };
  const ULT = ["1", "2", "3", "4"], skBtn = {};
  let ultOpen = false, ultT = 0;
  const hasK = (k) => !!H()?.kit?.keys?.includes(k);
  function setUlt(open) {
    ultOpen = open; ultT = open ? performance.now() + 5000 : 0;
    for (const k of ULT) { const o = skBtn[k]; if (!o) continue; o.want = open && hasK(k); o.b.style.display = shown && o.want ? "flex" : "none"; }
    ultB.b.querySelector("u").textContent = open ? "✕" : "✦"; ultB.b.classList.toggle("tc-uopen", open);
  }
  for (const kk in SK) skBtn[kk] = mk({ id: "sk" + kk, size: SK[kk][2], at: SK[kk], cls: /\d/.test(kk) ? "tc-ult" : "",
    tap: () => { aim(14); H()?.cast?.(kk); if (/\d/.test(kk)) setUlt(false); } });
  const ultB = mk({ id: "ult", label: "✦", size: 42, at: arc(150, 150), cls: "tc-utog", tap: () => setUlt(!ultOpen) });
  mk({ id: "jump", label: "⤒", size: 44, at: [222, 28], cls: "tc-sub", tap: () => H()?.jump?.() });
  mk({ id: "dodge", label: "💨", size: 44, at: [270, 28], cls: "tc-sub", tap: () => H()?.dodge?.() });
  // 🎯 khoá mục tiêu (2026-11-28): chạm = khoá / đang khoá thì đổi mục tiêu · giữ > 0,45 s = bỏ khoá
  let lockAt = 0;
  const lockB = mk({ id: "lock", label: "🎯", size: 40, at: [254, 122], cls: "tc-sub", tap: () => { lockAt = performance.now(); } });
  lockB.b.addEventListener("pointerup", () => {
    if (!lockAt || !cam.active) return; const held = performance.now() - lockAt; lockAt = 0;
    if (held > 450) cam.unlock(); else if (cam.lock) cam.lockNext(1); else if (!cam.lockOn()) party.notify?.("Không có địch trong 25 m để khoá");
  });
  const pot = {
    hp: mk({ id: "p5", label: potionIcon("hpL", 26), size: 42, at: [318, 28], cls: "tc-sub", tap: () => party.shop?.drink("hp", H()) }),
    mp: mk({ id: "p6", label: potionIcon("mpL", 26), size: 42, at: [364, 28], cls: "tc-sub", tap: () => party.shop?.drink("mp", H()) }),
  };
  // hàng nút trên (góc phải trên): [cách mép phải tới tâm, cách mép trên]
  const TOP = 40, topX = (i) => 28 + i * 46;
  const topBtns = [
    mk({ id: "menu", label: "⚙", size: TOP, top: true, at: [topX(0), 8], tap: () => document.documentElement.classList.toggle("mmenu") }),
    mk({ id: "char", label: "☯", size: TOP, top: true, at: [topX(1), 8], tap: () => party.onKeyC?.() }),
    mk({ id: "map", label: "🗺", size: TOP, top: true, at: [topX(2), 8], tap: () => ui().map?.() }),
    mk({ id: "shop", label: "🏮", size: TOP, top: true, at: [topX(3), 8], tap: () => openShop() }),
  ];
  const mountB = mk({ id: "mount", label: "🐉", size: TOP, top: true, at: [topX(4), 8], tap: () => press("KeyG") });
  const swapB = mk({ id: "swap", label: "🔁", size: TOP, top: true, at: [topX(5), 8], tap: () => { const n = party.heroes.length; if (n > 1) party.select((party.heroes.indexOf(H()) + 1) % n); } });
  const rtsB = mk({ id: "rts", label: "🗺️", size: TOP, top: true, at: [topX(6), 8], tap: () => party.toggle() });
  rtsB.b.querySelector("u").textContent = "RTS"; rtsB.b.querySelector("u").style.fontSize = "11px";
  void topBtns;

  // ---------- khung tướng (trái trên, sau bản đồ nhỏ) ----------
  const card = mk$("tc-card", `<div class="av"><span></span><i></i></div><div style="width:176px"><div class="nm"></div>
    <div class="tc-bar" data-b="hp"><div style="background:linear-gradient(#ff6070,#a01830)"></div><span></span></div>
    <div class="tc-bar" data-b="mp" style="height:7px"><div style="background:linear-gradient(#6fd0ff,#1f5fd0)"></div><span style="font-size:7px;line-height:7px"></span></div>
    <div class="tc-bar" data-b="xp" style="height:4px;margin-top:2px"><div style="background:linear-gradient(90deg,#ffd98a,#ff9a3a)"></div></div></div>`);
  card.querySelector(".av").addEventListener("pointerdown", (e) => { e.stopPropagation(); party.onKeyC?.(); });
  const cb = (k) => card.querySelector(`[data-b="${k}"]`);
  // ---------- theo dõi nhiệm vụ (dưới khung tướng) + mũi tên chỉ đường ----------
  const quest = mk$("tc-quest");
  const guide = mk$("tc-guide", "<i></i><span></span>");                // dấu chỉ đích: trên đầu đích khi thấy, dính mép màn hình khi khuất (bấm = huỷ dẫn đường)
  guide.style.pointerEvents = "auto";
  guide.addEventListener("pointerdown", (e) => { e.stopPropagation(); party.guide?.set(null); qSel = null; drawQuest(); });
  const dead = mk$("tc-dead", "<span></span>");
  const upMsg = mk$("tc-up");
  // nút MUA BÁN: hiện khi đứng gần thương nhân ở chợ (party.ui.merchant / trade - market.js)
  const trade = mk$("tc-trade"); let tradeM = null;
  trade.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (tradeM) ui().trade?.(tradeM); });
  let qOpen = false, qSel = null, qList = [];                         // 12/12: mặc định thu gọn còn 1 mục chính
  quest.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target.closest(".qf")) { openFind(); return; }
    if (e.target.closest(".qh")) { qOpen = !qOpen; drawQuest(); return; }
    const d = e.target.closest("[data-i]"); if (!d) return;
    const q = qList[+d.dataset.i]; qSel = q && qSel !== qKey(q.text) && q.at ? qKey(q.text) : null;
    party.guide?.set(qSel ? { x: q.at[0], z: q.at[1], name: qSel, icon: q.icon ?? "🎯" } : null);
    if (q && !q.at) party.notify?.("Nhiệm vụ này không có chỗ cố định - mở 🗺 bản đồ lớn xem");
    drawQuest();
  });
  const qKey = (s) => String(s ?? "").replace(/\s*\(\d+\s*\/\s*\d+\)\s*$/, "");   // tên nhiệm vụ bỏ số đếm "(2/6)" -> giữ chọn khi hạ thêm quái
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function drawQuest() {
    const all = (ui().quests?.() ?? []).filter((q) => !q.done);
    qList = all.slice(0, innerHeight < 420 ? 2 : 3);                   // màn thấp: 2 dòng (khỏi đè vòng cần gạt)
    if (!qOpen) { const s = qSel && all.find((q) => qKey(q.text) === qSel); qList = [s || all.find((q) => q.hot) || all[0]].filter(Boolean); }   // thu gọn: 1 mục chính
    const G = party.guide?.target;
    if (qSel && (!G || G.name !== qSel)) qSel = null;   // (G.name = qKey của nhiệm vụ)                 // tới nơi / dẫn chỗ khác -> bỏ chọn
    let pick = qSel ? all.find((q) => qKey(q.text) === qSel) ?? null : null;
    if (qSel && !pick) { qSel = null; party.guide?.set(null); }       // nhiệm vụ xong / biến mất
    if (pick?.at && G && Math.hypot(G.x - pick.at[0], G.z - pick.at[1]) > 3) party.guide.set({ x: pick.at[0], z: pick.at[1], name: qSel, icon: pick.icon ?? "🎯" });   // mục tiêu dời chỗ (trại kế tiếp)
    if (pick && !qList.includes(pick)) qList = [pick, ...qList.slice(0, -1)];
    quest.innerHTML = `<div class="qr"><button class="qh">📜 Nhiệm vụ (${all.length}) ${qOpen ? "▾ thu" : "▸ xem hết"}</button><button class="qf${hintT > performance.now() ? " hint" : ""}">🧭 Tìm</button></div>` + (qList.length ? qList.map((q, i) =>
      `<div data-i="${i}" class="${q === pick ? "sel" : ""}">${q.hot ? "⭐ " : ""}${esc(q.icon ?? "🎯")} ${esc(q.text)}${q.sub && q === pick ? `<br><small>${esc(String(q.sub).split(" · ")[0])}</small>` : ""}</div>`).join("") : "");
  }
  // ---------- 🧭 TÌM: danh sách chỗ hay cần tới (party.ui.places - game.js) -> bấm = mũi tên dẫn đường ----------
  const findBox = mk$("tc-find", "<div></div>"); let places = [], hintT = 0, hintNext = 0;
  findBox.addEventListener("pointerdown", (e) => { if (e.target === findBox) findBox.style.display = "none"; });
  findBox.firstChild.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target.closest("[data-x]")) { findBox.style.display = "none"; return; }
    const r = e.target.closest("[data-p]"); if (!r) return;
    const P = places[+r.dataset.p]; if (!P) return;
    const G = party.guide?.target, same = G && G.name === P.name;
    party.guide?.set(same ? null : { x: P.x, z: P.z, name: P.name, icon: P.icon });
    qSel = null; hintT = 0; findBox.style.display = "none"; drawQuest();
  });
  function openFind() {
    const h = H(), p = h?.root.position, G = party.guide?.target;
    places = ui().places?.() ?? [];
    const gs = [...new Set(places.map((P) => P.g ?? ""))];
    const dist = (P) => { if (!p) return ""; const d = Math.hypot(P.x - p.x, P.z - p.z); return d > 999 ? (d / 1000).toFixed(1) + " km" : Math.round(d) + " m"; };
    findBox.firstChild.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b>🧭 Tìm đường tới</b><button data-x style="width:auto;flex:none;border:0;border-radius:8px;padding:4px 10px;background:#5a4420;color:#fff">✕</button></div>`
      + (places.length ? gs.map((g) => `<h4>${esc(g)}</h4>` + places.map((P, i) => (P.g ?? "") !== g ? "" :
        `<div class="pl${G && G.name === P.name ? " on" : ""}" data-p="${i}"><b>${esc(P.icon)}</b><div>${esc(P.name)}${P.sub ? `<br><small>${esc(P.sub)}</small>` : ""}</div><em>${G && G.name === P.name ? "đang dẫn · bấm tắt" : dist(P)}</em></div>`).join("")).join("")
      : `<i style="opacity:.7">Chưa có chỗ nào</i>`);
    findBox.style.display = "flex";
  }
  // ---------- mua thuốc (bản điện thoại không có góc RTS để chọn nhà Dược Phường: mua ngay khi đứng trong làng) ----------
  const shopBox = mk$("tc-shop", "<div></div>");
  shopBox.addEventListener("pointerdown", (e) => { if (e.target === shopBox) shopBox.style.display = "none"; });
  const nearHome = () => { const h = H(), o = party.home; if (!h || !o) return true; const p = h.root.position; return Math.hypot(p.x - o[0], p.z - o[1]) < 70; };
  function drawShop() {
    const gold = Math.floor(ui().gold?.() ?? 0), ok = nearHome(), bag = party.shop?.bag ?? {};
    shopBox.firstChild.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b>🏮 Dược Phường</b><span>💰 ${gold}</span><button data-x>✕</button></div>`
      + (ok ? "" : `<div style="color:#ffb3a0;margin:6px 0">Chỉ mua được khi đứng trong làng - chết sẽ hồi sinh ở làng, hoặc đi bộ về.</div>`)
      + Object.entries(POTIONS).map(([id, P]) => `<div class="row">${potionIcon(id, 30)}<div style="flex:1"><b>${P.vi}</b> <small>(có ${bag[id] ?? 0})</small><br><small style="opacity:.75">${P.tip}</small></div>
        <button data-buy="${id}" data-n="1" ${!ok || gold < P.gold ? "disabled" : ""}>${P.gold} 💰</button><button data-buy="${id}" data-n="5" ${!ok || gold < P.gold * 5 ? "disabled" : ""}>×5</button></div>`).join("");
  }
  shopBox.firstChild.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target.closest("[data-x]")) { shopBox.style.display = "none"; return; }
    const b = e.target.closest("[data-buy]"); if (!b || b.disabled) return;
    party.shop?.buy(b.dataset.buy, +b.dataset.n); drawShop();
  });
  function openShop() { if (!party.shop) return; drawShop(); shopBox.style.display = "flex"; }

  function homeStick() {
    stick.style.left = `calc(${STICK.x * sc}px + env(safe-area-inset-left))`; stick.style.top = innerHeight - STICK.y * sc + "px";
    knob.style.transform = ""; stick.classList.add("idle");
  }
  function goFull() {
    const d = document.documentElement;
    const p = document.fullscreenElement ? null : d.requestFullscreen?.({ navigationUI: "hide" });
    Promise.resolve(p).then(() => screen.orientation?.lock?.("landscape")).catch(() => {});
  }

  // ---------- cần gạt + vuốt máy quay ----------
  let stickId = null, s0 = null; const look = new Map();             // look: pointerId -> {x, y, t, x0, y0}
  const setMove = (x, y) => {                                         // x phải +, y lên + (đã chuẩn hoá 0..1)
    for (const c of MOVE) keys.delete(c);
    const m = Math.hypot(x, y);
    if (m < 0.2) { party.stick = null; return; }
    party.stick = { x, y };                                           // tướng: đi đúng hướng gạt (hero_unit.js fwdAx / sideAx)
    const a = Math.atan2(y, x), sx = Math.cos(a), sy = Math.sin(a);   // thú cưỡi: vẫn đọc W A S D
    if (sy > 0.38) keys.add("KeyW"); if (sy < -0.38) keys.add("KeyS"); if (sx > 0.38) keys.add("KeyD"); if (sx < -0.38) keys.add("KeyA");
    if (m > 0.92) keys.add("ShiftLeft");                              // đẩy hết cỡ: chạy nhanh
  };
  layer.addEventListener("pointerdown", (e) => {
    e.preventDefault(); try { layer.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    if (stickId == null && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.3) {
      stickId = e.pointerId;
      const R = STICK.R * sc, hx = STICK.x * sc, hy = innerHeight - STICK.y * sc;
      if (Math.hypot(e.clientX - hx, e.clientY - hy) < R * 1.5) s0 = [hx, hy];   // chạm gần vòng: gạt ngay từ vòng cố định
      else { s0 = [e.clientX, e.clientY]; stick.style.left = e.clientX + "px"; stick.style.top = e.clientY + "px"; }
      stick.classList.remove("idle"); moveKnob(e);
      return;
    }
    look.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
  });
  function moveKnob(e) {
    let dx = e.clientX - s0[0], dy = e.clientY - s0[1]; const m = Math.hypot(dx, dy), R0 = STICK.R * sc * 0.85;
    if (m > R0) { dx *= R0 / m; dy *= R0 / m; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; setMove(dx / R0, -dy / R0);
  }
  let pinch0 = null;
  layer.addEventListener("pointermove", (e) => {
    if (e.pointerId === stickId) { moveKnob(e); return; }
    const L = look.get(e.pointerId); if (!L || !cam.active) return;
    if (look.size >= 2) {                                             // 2 ngón: chụm / mở = gần / xa
      L.x = e.clientX; L.y = e.clientY; const [a, b] = [...look.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0) cam.distTo = THREE.MathUtils.clamp(cam.distTo * pinch0 / Math.max(20, d), cam.minDist, cam.maxDist);
      pinch0 = d; return;
    }
    if (!cam.lock) cam.yaw -= (e.clientX - L.x) * 0.008;              // đang khoá mục tiêu: hướng do mục tiêu quyết
    cam.nudge?.();
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + (e.clientY - L.y) * 0.005, -1.0, 1.25);
    L.x = e.clientX; L.y = e.clientY;
  });
  const end = (e) => {
    if (e.pointerId === stickId) { stickId = null; setMove(0, 0); homeStick(); return; }
    const L = look.get(e.pointerId); look.delete(e.pointerId); if (look.size < 2) pinch0 = null;
    if (L && e.type === "pointerup" && performance.now() - L.t < 250 && Math.hypot(e.clientX - L.x0, e.clientY - L.y0) < 12) attack();   // chạm nhanh = chém
  };
  layer.addEventListener("pointerup", end); layer.addEventListener("pointercancel", end);
  layer.addEventListener("contextmenu", (e) => e.preventDefault());

  place();                                                            // (sau khi đã khai báo stickId - gọi sớm hơn là lỗi TDZ)

  // ---------- mỗi khung: hiện / ẩn, icon + số giây hồi chiêu, khung tướng, nhiệm vụ, mũi tên ----------
  let deadAt = 0, lastL = null, upT = 0, questT = 0;
  stage.onFrame((dt) => {
    const on = !!(cam.active && H());
    if (on !== shown) {
      shown = on; document.documentElement.classList.toggle("tc-hero", on);   // mobile.css: góc nhập vai ẩn khung lệnh RTS
      layer.style.display = stick.style.display = on ? "block" : "none";
      card.style.display = on ? "flex" : "none"; quest.style.display = on ? "flex" : "none";
      if (!on) { stickId = null; setMove(0, 0); homeStick(); look.clear(); guide.style.display = dead.style.display = trade.style.display = "none"; tradeM = null; }
      for (const o of btns) o.b.style.display = on && o.want ? "flex" : "none";
    }
    if (!on) return;
    const h = H();
    // chết: màn đỏ + đếm ngược hồi sinh (hero_unit.js RESPAWN 10 giây)
    if (h.dead) { if (!deadAt) deadAt = performance.now(); dead.style.display = "flex"; dead.firstChild.textContent = `💀 Hồi sinh ở làng sau ${Math.max(0, Math.ceil(10 - (performance.now() - deadAt) / 1000))} giây`; }
    else if (deadAt) { deadAt = 0; dead.style.display = "none"; }
    if (upT > 0 && (upT -= dt) <= 0) upMsg.style.opacity = 0;
    if (h.kind !== kindNow) {                                         // đổi tướng: vẽ lại icon chiêu, ẩn phím tướng không có
      kindNow = h.kind;
      for (const k in skBtn) {
        const o = skBtn[k], has = h.kit.keys.includes(k), inf = skillInfo(h.kind, k), ult = /\d/.test(k);
        o.want = has && (!ult || ultOpen); o.b.style.display = o.want ? "flex" : "none"; o.b.style.borderColor = /\d/.test(k) ? "#ffd98a" : h.kit.color;
        o.b.querySelector("u").innerHTML = inf ? skillIcon(inf.shape, h.kit.color, { ult: /\d/.test(k), size: o.size * sc * 0.6 }) : k;
        o.b.querySelector("b").textContent = "";
      }
      const vis = (o, v) => { o.want = v; o.b.style.display = v ? "flex" : "none"; };
      vis(ultB, ULT.some((k) => h.kit.keys.includes(k)));
      vis(mountB, !!party.mounts.length); vis(swapB, party.heroes.length > 1); vis(rtsB, !party.locked);
      if (party.mount?.def?.icon) mountB.b.querySelector("u").textContent = party.mount.def.icon;
      card.querySelector(".av span").textContent = h.kit.icon ?? "🧝"; card.querySelector(".av").style.borderColor = h.kit.color;
    }
    // dấu chỉ đích (guide.js vẽ mũi tên + vệt chấm dưới đất): thấy đích -> treo trên đầu đích; khuất -> dính mép màn hình, mũi tên xoay về phía đích
    const GT = party.guide?.target, gs = GT && party.guide.screen(stage.camera, innerWidth, innerHeight);
    if (gs) {
      const ds = gs.d > 999 ? (gs.d / 1000).toFixed(1) + " km" : Math.round(gs.d) + " m";
      const nm = GT.name.length > 22 ? GT.name.slice(0, 21) + "…" : GT.name;
      const html = gs.off ? `<i class="dir" style="transform:rotate(${gs.ang}rad)">➤</i><span>${esc(ds)}</span>` : `<i>${esc(GT.icon ?? "🎯")}</i><span>${esc(nm)} <small>${esc(ds)}</small></span>`;
      if (guide._h !== html) { guide.innerHTML = html; guide._h = html; }
      guide.style.display = "flex";
      const bw = guide.offsetWidth, bh = guide.offsetHeight, m = 10 * sc, topM = 70 * sc, botM = innerHeight * 0.4;   // nửa dưới để cho cần gạt + nút chiêu
      let x = gs.x, y = gs.y;
      if (gs.off) {                                                   // chiếu tia từ tâm màn hình ra mép theo góc ang
        const cx = innerWidth / 2, cy = innerHeight / 2, ca = Math.cos(gs.ang), sa = Math.sin(gs.ang);
        const kx = ca ? (ca > 0 ? innerWidth - m - bw / 2 - cx : -(cx - m - bw / 2)) / ca : 1e9, ky = sa ? (sa > 0 ? innerHeight - botM - cy : -(cy - topM)) / sa : 1e9;
        const k = Math.min(Math.abs(kx), Math.abs(ky)); x = cx + ca * k; y = cy + sa * k;
      }
      x = Math.max(m + bw / 2, Math.min(innerWidth - m - bw / 2, x)); y = Math.max(topM, Math.min(innerHeight - botM, y));
      guide.style.transform = `translate(${Math.round(x - bw / 2)}px,${Math.round(y - bh / 2)}px)`;
    } else guide.style.display = "none";
    if (ultOpen && performance.now() > ultT) setUlt(false);
    if ((paintT -= dt) > 0) return; paintT = 0.2;
    const m = h.dead ? null : ui().merchant?.() ?? null;
    if (m !== tradeM) { tradeM = m; trade.style.display = m ? "flex" : "none"; if (m) trade.textContent = `🛒 ${m.icon} ${m.vi} · Mua bán`; }
    if (m) trade.style.bottom = `calc(${78 * sc}px + env(safe-area-inset-bottom))`;
    if ((questT -= 0.2) <= 0) { questT = 1; drawQuest(); if (shopBox.style.display === "flex") drawShop(); }
    const list = h.S?.list ?? [], en = h.energy ?? 0;
    for (const k in skBtn) {
      const o = skBtn[k], it = list.find((x) => x.key === k); if (!it) continue;
      const f = it.cd ? Math.min(1, (it.left ?? 0) / it.cd) : 0, poor = /\d/.test(k) && it.energy && en < it.energy;
      o.b.querySelector(".cd").style.background = f > 0 ? `conic-gradient(#000b ${f * 360}deg, transparent 0)` : "";
      o.b.querySelector("b").textContent = it.left > 0 ? Math.ceil(it.left) + "s" : "";
      o.b.style.opacity = poor || h.dead ? 0.5 : 1;
    }
    ultB.b.classList.toggle("ready", !ultOpen && !h.dead && ULT.some((k) => { const it = list.find((x) => x.key === k); return it && !(it.left > 0) && !(it.energy && en < it.energy); }));
    if (h.unit && h.unit.hp < h.unit.maxHp * 0.3 && !((party.shop?.count("hpS") ?? 0) + (party.shop?.count("hpL") ?? 0)) && performance.now() > hintNext && ui().places) {
      hintNext = performance.now() + 90000; hintT = performance.now() + 20000; drawQuest();
      party.notify?.("🧭 Máu thấp mà hết bình máu - bấm 🧭 Tìm → Dược sư ở chợ");
    }
    for (const t in pot) { const n = party.shop?.count(t) ?? 0; pot[t].b.querySelector("b").textContent = "×" + n; pot[t].b.style.opacity = n ? 1 : 0.45; }
    // khung tướng: máu, linh lực, tu vi, cảnh giới
    const U = h.unit, rp = party.rpg, L = rp?.L ?? null;
    if (U) { const k = Math.max(0, U.hp / U.maxHp); cb("hp").firstChild.style.width = (k * 100).toFixed(1) + "%"; cb("hp").lastChild.textContent = `${Math.ceil(Math.max(0, U.hp))} / ${U.maxHp}`; }
    cb("mp").firstChild.style.width = (100 * (h.mp ?? 0) / (h.mpMax ?? 100)).toFixed(1) + "%"; cb("mp").lastChild.textContent = `${Math.floor(h.mp ?? 0)} / ${h.mpMax ?? 100}`;
    if (rp) cb("xp").firstChild.style.width = Math.min(100, 100 * (rp.state?.xp ?? 0) / Math.max(1, rp.xpNeed)).toFixed(1) + "%";
    const R = L != null ? REALMS[realmOf(L)] : null;
    card.querySelector(".nm").innerHTML = `${esc(h.kit.short ?? h.kit.name)}${R ? ` · <span style="color:${R.color}">${esc(R.vi)}</span>` : ""}${ui().gold ? ` · 💰${Math.floor(ui().gold())}` : ""}`;
    card.querySelector(".av i").textContent = L != null ? L + 1 : "";   // bậc 0..20 -> hiện cấp 1..21
    if (L != null && lastL != null && L > lastL) { upMsg.textContent = `⬆ LÊN CẤP ${L + 1}${R ? " · " + R.vi : ""}`; upMsg.style.opacity = 1; upT = 2.5; }
    if (L != null) lastL = L;
    // vị trí khung tướng / nhiệm vụ: ngay sau bản đồ nhỏ (mobile.css đặt #minimap ở góc trái trên)
    const hm = document.getElementById("heromap"), mm = hm && getComputedStyle(hm).display !== "none" ? hm : document.getElementById("minimap"), r = mm && getComputedStyle(mm).display !== "none" ? mm.getBoundingClientRect() : null;   // (#minimap position:fixed -> offsetParent luôn null, không dùng được)
    const left = (r && r.width ? r.right + 6 : 8) / sc, top0 = 8;
    card.style.left = left + "px"; card.style.top = top0 + "px";
    quest.style.left = (r && r.width ? r.left : 8) / sc + "px"; quest.style.top = ((r && r.width ? r.bottom + 6 : 70 * sc) / sc) + "px";
  });
  // bảng nhiệm vụ cũ (questlog.js) trên điện thoại: ẩn sẵn, bấm nút "Nhiệm vụ" mới mở (mobile.css html.qopen)
  document.addEventListener("click", (e) => { if (e.target.closest?.(".m-qbtn")) document.documentElement.classList.toggle("qopen"); }, true);
  void el;
  return { layer, goFull, refreshQuests: drawQuest };
}
