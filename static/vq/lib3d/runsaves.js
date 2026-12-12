// VÁN CHƠI CÓ TÊN (Vương quốc + Hẻm Nanh Heo + Tử Vân Cốc): lưu trên máy chủ theo tài khoản (bảng kingdom_saves, tối đa 10 ván)
//   Đang chơi vẫn dùng các khoá localStorage RUN_KEYS như cũ (mỗi map tự lưu vào đó) -> lưu ván = chép toàn bộ các khoá đó lên máy chủ,
//   mở ván = chép ngược về. Ván đang chơi: localStorage "run-cur" = { id, name, at }.
//   import { chooseRun, attachRunSave } from "./lib3d/runsaves.js";
//   await chooseRun();        // Vương quốc lúc mở: màn chọn ván (mỗi phiên trình duyệt hỏi 1 lần; qua cổng / F5 không hỏi lại)
//   attachRunSave({ notify, meta: () => ({ hero, realm, ... }), before: () => save.now(true) })   // mọi map: tự lưu lên máy chủ mỗi 2 phút + nút 📜
import { RUN_KEYS, newRun } from "./gamepick.js";
import { mobileRpg } from "./mobilemode.js";
const HOME = () => (mobileRpg() ? "index.html" : "index.html");          // bản điện thoại: ván lưu riêng (meta.mobile), về trang /dien-thoai
import { HERO_KITS } from "./hero_unit.js";

const CUR = "run-cur", ASKED = "run-asked", EVERY = 120;
// BẢN OFFLINE (APK / web tĩnh, window.VQ_OFFLINE do build_vq_web.py gắn): không có máy chủ -> giả lập đúng các đường /api/kingdom-saves bằng localStorage
//   "vq-saves" = [{ id, name, meta, updated_at }] · "vq-save-<id>" = data (chuỗi JSON). Cùng giới hạn 10 ván như máy chủ.
const OFFLINE = !!window.VQ_OFFLINE;
const httpErr = (status) => { const e = new Error("HTTP " + status); e.status = status; return e; };
function localApi(path, o) {
  const method = (o.method || "GET").toUpperCase(), body = o.body ? JSON.parse(o.body) : {};
  const list = (() => { try { return JSON.parse(localStorage.getItem("vq-saves") || "[]"); } catch { return []; } })();
  const putList = (l) => localStorage.setItem("vq-saves", JSON.stringify(l));
  const stamp = () => new Date().toISOString().slice(0, 19).replace("T", " ");     // như máy chủ: "YYYY-MM-DD HH:MM:SS" giờ UTC
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 40) : null;
  try {
    if (!path) {
      if (method === "GET") return [...list].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
      if (!name || !body.data) throw httpErr(400);
      if (list.length >= 10) throw httpErr(409);
      const id = list.reduce((m, r) => Math.max(m, r.id), 0) + 1;
      localStorage.setItem("vq-save-" + id, JSON.stringify(body.data));
      putList([...list, { id, name, meta: body.meta || {}, updated_at: stamp() }]);
      return { id };
    }
    const id = +path.slice(1), row = list.find((r) => r.id === id);
    if (method === "DELETE") { localStorage.removeItem("vq-save-" + id); putList(list.filter((r) => r !== row)); return { ok: true }; }
    if (!row) throw httpErr(404);
    if (method === "GET") return { ...row, data: JSON.parse(localStorage.getItem("vq-save-" + id) || "{}") };
    if (body.data) localStorage.setItem("vq-save-" + id, JSON.stringify(body.data));
    if (name) row.name = name;
    if (body.meta) row.meta = body.meta;
    row.updated_at = stamp(); putList(list);
    return { ok: true };
  } catch (e) { if (e.status) throw e; throw httpErr(507); }                       // đầy bộ nhớ trình duyệt (QuotaExceededError)
}
const api = (path = "", o = {}) => OFFLINE ? Promise.resolve().then(() => localApi(path, o)) : fetch("/api/kingdom-saves" + path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...o })
  .then(async (r) => { if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; e.body = await r.json().catch(() => null); throw e; } return r.json(); });
const atHome = () => location.pathname === HOME() || location.pathname.endsWith("/" + HOME());   // bản offline: HOME() là "index.html"
const go = (u) => (OFFLINE ? location.replace(u) : (location.href = u));            // APK: đổi trang không chất lịch sử (nút Back = tạm dừng, không lùi map)
export const listRuns = () => api().then((l) => (Array.isArray(l) ? l.filter((r) => !!r.meta?.mobile === mobileRpg()) : l));   // điện thoại / máy tính: mỗi bên chỉ thấy ván của mình
const cur = () => { try { return JSON.parse(localStorage.getItem(CUR) || "null"); } catch { return null; } };
const setCur = (c) => { try { c ? localStorage.setItem(CUR, JSON.stringify(c)) : localStorage.removeItem(CUR); } catch { /* bỏ qua */ } };
export const currentRun = cur;

function snapshot() {
  const d = {};
  for (const k of RUN_KEYS) { const v = localStorage.getItem(k); if (v != null) d[k] = v; }
  return d;
}
function restore(data) {
  newRun();                                                     // xoá sạch ván đang có trên máy rồi chép ván đã lưu về
  for (const [k, v] of Object.entries(data || {})) if (RUN_KEYS.includes(k)) localStorage.setItem(k, v);
}
const hasLocal = () => RUN_KEYS.some((k) => localStorage.getItem(k) != null);
let metaFn = () => ({});
function meta() {
  let m = {};
  try { m = metaFn() || {}; } catch { /* bỏ qua */ }
  try { const p = JSON.parse(localStorage.getItem("game-pick") || "null"); if (p) { m.hero ??= p.hero; m.mount ??= p.mount; } } catch { /* bỏ qua */ }
  try { const r = JSON.parse(localStorage.getItem("kingdom-rpg") || "null"); if (r) { m.L ??= r.L; m.play ??= Math.round(r.play || 0); } } catch { /* bỏ qua */ }
  if (mobileRpg()) m.mobile = true;
  return m;
}

// lưu ván đang chơi (asNew: tên mới -> tạo ván khác, từ đó chơi trên ván mới)
export async function saveRun({ asNew = null } = {}) {
  const c = cur(), body = { meta: meta(), data: snapshot() };
  if (asNew || !c?.id) {
    const r = await api("", { method: "POST", body: JSON.stringify({ ...body, name: asNew || c?.name || "Ván chơi" }) });
    setCur({ id: r.id, name: asNew || c?.name || "Ván chơi", at: Date.now() });
    return r.id;
  }
  try { await api("/" + c.id, { method: "PUT", body: JSON.stringify(body) }); }
  catch (e) { if (e.status === 404) { setCur({ ...c, id: null }); return saveRun({ asNew: c.name }); } throw e; }   // ván bị xoá ở máy khác
  return c.id;
}

// ---------- màn chọn ván ----------
// giao diện riêng (#runpick / .rp-modal): reset nút + ô nhập để CSS chung của trang (style.css: nút rộng 100%, xanh lá) không đè
const RP_CSS = `
#runpick{position:fixed;inset:0;z-index:310;overflow:auto;box-sizing:border-box;padding:56px 20px 40px;display:flex;flex-direction:column;align-items:center;
  font:14px "Segoe UI",system-ui,sans-serif;color:#e9e3f5;
  background:radial-gradient(1200px 600px at 50% -10%,#3a2a5e 0%,transparent 60%),radial-gradient(900px 500px at 50% 110%,#2a1830 0%,transparent 60%),#0c0a14}
#runpick *,.rp-modal *{box-sizing:border-box}
#runpick button,.rp-modal button,.rp-modal input{all:unset;box-sizing:border-box;font-family:inherit}
#runpick button,.rp-modal button{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:background .15s,border-color .15s,transform .15s,box-shadow .15s,color .15s}
#runpick button:focus-visible,.rp-modal button:focus-visible{outline:2px solid #e8c77a;outline-offset:2px}
.rp-head{text-align:center;margin-bottom:28px}
.rp-eyebrow{font-size:12px;letter-spacing:.35em;color:#b9a3e8;opacity:.8;text-transform:uppercase}
.rp-title{margin:6px 0 0;font:600 36px Cambria,"Times New Roman",serif;letter-spacing:.02em;
  background:linear-gradient(180deg,#fff3cf,#e8c77a 55%,#b88a3e);-webkit-background-clip:text;background-clip:text;color:transparent}
.rp-orn{display:flex;align-items:center;justify-content:center;gap:10px;margin:12px auto 10px;color:#e8c77a;font-size:11px}
.rp-orn::before,.rp-orn::after{content:"";width:90px;height:1px;background:linear-gradient(90deg,transparent,#e8c77a99)}
.rp-orn::after{transform:scaleX(-1)}
.rp-sub{font-size:13px;color:#a99cc4}
.rp-list{width:min(760px,100%);display:flex;flex-direction:column;gap:12px}
.rp-card{display:flex;align-items:center;gap:16px;padding:14px 16px;border-radius:14px;
  background:linear-gradient(180deg,#ffffff0d,#ffffff06);border:1px solid #ffffff1a;box-shadow:0 8px 24px #0006;transition:border-color .15s,transform .15s,background .15s}
.rp-card:hover{border-color:#e8c77a66;transform:translateY(-1px)}
.rp-card.cur{border-color:#e8c77aaa;background:linear-gradient(180deg,#e8c77a14,#ffffff06);box-shadow:0 0 0 1px #e8c77a33,0 10px 30px #0008}
.rp-ava{flex:none;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-size:26px;
  background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--c) 45%,#fff0),#0000 70%),#1a1526;border:2px solid var(--c);box-shadow:0 0 16px color-mix(in srgb,var(--c) 40%,#0000)}
.rp-info{flex:1;min-width:0}
.rp-name{display:flex;align-items:center;gap:8px;font:600 18px Cambria,"Times New Roman",serif;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-pill{flex:none;font:600 11px "Segoe UI",sans-serif;letter-spacing:.04em;padding:2px 8px;border-radius:99px;background:#e8c77a22;color:#f3d98f;border:1px solid #e8c77a55}
.rp-meta{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px;font-size:12.5px;color:#b8acd2}
.rp-meta span{white-space:nowrap}
.rp-meta b{color:#e9e3f5;font-weight:600}
.rp-acts{flex:none;display:flex;align-items:center;gap:8px}
#runpick .rp-play{height:40px;padding:0 20px;border-radius:10px;font-weight:700;font-size:14px;color:#1b1206;
  background:linear-gradient(180deg,#f6dc95,#d9a94e);box-shadow:0 4px 14px #d9a94e40,inset 0 1px 0 #fff8}
#runpick .rp-play:hover{transform:translateY(-1px);box-shadow:0 6px 20px #d9a94e66,inset 0 1px 0 #fff8}
#runpick .rp-icon{width:40px;height:40px;border-radius:10px;font-size:16px;color:#cfc4e6;background:#ffffff0a;border:1px solid #ffffff1f}
#runpick .rp-icon:hover{background:#ffffff18;border-color:#ffffff40;color:#fff}
#runpick .rp-icon.del:hover{background:#d23a3a26;border-color:#ff7a7a88;color:#ffb3b3}
.rp-empty{padding:36px;text-align:center;color:#a99cc4;border:1px dashed #ffffff26;border-radius:14px}
.rp-foot{width:min(760px,100%);display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:18px}
.rp-count{font-size:12.5px;color:#8f84a8}
#runpick .rp-new{height:44px;padding:0 26px;border-radius:11px;font-weight:700;font-size:15px;color:#f3d98f;border:1px solid #e8c77a88;background:#e8c77a12}
#runpick .rp-new:hover{background:#e8c77a24;border-color:#e8c77a;color:#fff3cf}
#runpick .rp-new[disabled]{opacity:.45;cursor:not-allowed}
.rp-busy{opacity:.7;pointer-events:none}
.rp-modal{position:fixed;inset:0;z-index:320;display:grid;place-items:center;background:#05030acc;backdrop-filter:blur(3px);font:14px "Segoe UI",system-ui,sans-serif;color:#e9e3f5}
.rp-dlg{text-align:left;width:min(400px,92vw);padding:22px;border-radius:14px;background:linear-gradient(180deg,#221a35,#17121f);border:1px solid #e8c77a55;box-shadow:0 20px 60px #000c}
.rp-dlg.danger{border-color:#ff7a7a66}
.rp-dlg h3{margin:0 0 14px;font:600 18px Cambria,"Times New Roman",serif;color:#fff3cf}
.rp-dlg p{text-align:left;margin:0;line-height:1.5;color:#cfc4e6}
.rp-modal input{display:block;width:100%;padding:10px 12px;border-radius:9px;border:1px solid #ffffff2a;background:#0008;color:#fff;font-size:15px}
.rp-modal input:focus{border-color:#e8c77a;box-shadow:0 0 0 3px #e8c77a2a}
.rp-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}
.rp-modal .rp-ghost,#runpick .rp-modal .rp-ghost{height:36px;padding:0 16px;border-radius:9px;color:#cfc4e6;background:#ffffff0d;border:1px solid #ffffff22}
.rp-modal .rp-ghost:hover,#runpick .rp-modal .rp-ghost:hover{background:#ffffff1a;color:#fff}
.rp-modal .rp-ok,#runpick .rp-modal .rp-ok{height:36px;padding:0 18px;border-radius:9px;font-weight:700;color:#1b1206;background:linear-gradient(180deg,#f6dc95,#d9a94e)}
.rp-modal .rp-bad,#runpick .rp-modal .rp-bad{height:36px;padding:0 18px;border-radius:9px;font-weight:700;color:#fff;background:linear-gradient(180deg,#e25555,#b72d2d)}
@media (max-width:620px){.rp-card{flex-wrap:wrap}.rp-acts{width:100%;justify-content:flex-end}}
`;
function injectCss() {
  if (document.getElementById("rp-css")) return;
  const st = document.createElement("style"); st.id = "rp-css"; st.textContent = RP_CSS; document.head.appendChild(st);
}
const heroOf = (id) => HERO_KITS[id] ?? { icon: "❔", name: "Chưa chọn tướng", color: "#8f84a8" };
const REALM_SHORT = (L) => { const n = ["Luyện Khí", "Trúc Cơ", "Kết Đan", "Nguyên Anh", "Hóa Thần", "Luyện Hư", "Hợp Thể", "Đại Thừa"], f = [0, 9, 12, 15, 18, 21, 24, 27]; let r = 0; for (let i = n.length - 1; i >= 0; i--) if (L >= f[i]) { r = i; break; } return r ? `${n[r]} ${["sơ", "trung", "hậu"][L - f[r]]} kỳ` : `Luyện Khí tầng ${L + 1}`; };
const hm = (s) => `${Math.floor(s / 3600)} giờ ${String(Math.floor(s / 60) % 60).padStart(2, "0")} phút`;
const when = (t) => { const d = new Date(t.replace(" ", "T") + "Z"); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} ${d.getDate()}/${d.getMonth() + 1}`; };
const esc = (s) => String(s).normalize("NFC").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function ask(box, title, value = "") {
  injectCss();
  return new Promise((done) => {
    const w = document.createElement("div");
    w.className = "rp-modal";
    w.innerHTML = `<form class="rp-dlg"><h3>${title}</h3><input maxlength="40" value="${esc(value)}">
      <div class="rp-btns"><button type="button" class="rp-ghost" data-x>Thôi</button><button type="submit" class="rp-ok">Đồng ý</button></div></form>`;
    (box ?? document.body).appendChild(w);
    const inp = w.querySelector("input"); inp.focus(); inp.select();
    const close = (v) => { w.remove(); done(v); };
    w.querySelector("[data-x]").onclick = () => close(null);
    w.addEventListener("keydown", (e) => { if (e.key === "Escape") close(null); });
    w.querySelector("form").onsubmit = (e) => { e.preventDefault(); close(inp.value.trim() || null); };
  });
}
function confirmBox(box, text) {
  injectCss();
  return new Promise((done) => {
    const w = document.createElement("div");
    w.className = "rp-modal";
    w.innerHTML = `<div class="rp-dlg danger"><h3>Xoá ván chơi</h3><p>${text}</p>
      <div class="rp-btns"><button class="rp-ghost" data-n>Thôi</button><button class="rp-bad" data-y>Xoá hẳn</button></div></div>`;
    box.appendChild(w);
    const close = (v) => { w.remove(); done(v); };
    w.querySelector("[data-n]").onclick = () => close(false);
    w.querySelector("[data-y]").onclick = () => close(true);
    w.addEventListener("keydown", (e) => { if (e.key === "Escape") close(false); });
    w.querySelector("[data-n]").focus();
  });
}

// Vương quốc gọi lúc mở trang. Trả về khi đã có ván (chơi tiếp / mở ván / ván mới). force: hỏi lại dù phiên này đã chọn
export async function chooseRun({ force = false } = {}) {
  if (!force && sessionStorage.getItem(ASKED)) return;
  if (/pick=/.test(location.hash)) { sessionStorage.setItem(ASKED, "1"); return; }   // chạy thử ngầm: bỏ qua màn chọn ván
  let runs = [];
  try { runs = await listRuns(); } catch (e) { console.warn("Không đọc được danh sách ván", e); sessionStorage.setItem(ASKED, "1"); return; }
  // ván đang có trên máy nhưng chưa từng lưu lên máy chủ: tự thành "Ván cũ"
  if (hasLocal() && !cur()?.id) { try { setCur({ name: "Ván cũ", at: Date.now() }); await saveRun(); runs = await listRuns(); } catch (e) { console.warn(e); } }
  const box = document.createElement("div");
  box.id = "runpick";
  injectCss();
  document.body.appendChild(box);
  return new Promise((done) => {
    const finish = () => { sessionStorage.setItem(ASKED, "1"); box.remove(); done(); };
    const draw = () => {
      const c = cur();
      const full = runs.length >= 10;
      box.innerHTML = `<header class="rp-head"><div class="rp-eyebrow">Vương quốc</div><h1 class="rp-title">Chọn ván chơi</h1>
          <div class="rp-orn">◆</div><div class="rp-sub">${OFFLINE ? "Ván lưu trong máy" : "Ván lưu theo tài khoản"} · tự lưu mỗi 2 phút</div></header>
        <div class="rp-list">${runs.map((r) => {
          const H = heroOf(r.meta.hero), on = c?.id === r.id;
          return `<div class="rp-card${on ? " cur" : ""}">
            <div class="rp-ava" style="--c:${H.color}" title="${esc(H.name)}">${H.icon}</div>
            <div class="rp-info"><div class="rp-name">${esc(r.name)}${on ? '<span class="rp-pill">ĐANG CHƠI</span>' : ""}</div>
              <div class="rp-meta"><span><b>${esc(H.short ?? H.name)}</b></span><span>☯ ${r.meta.L != null ? REALM_SHORT(r.meta.L) : "Chưa tu luyện"}</span>
                <span>⏱ ${hm(r.meta.play || 0)}</span><span>💾 ${when(r.updated_at)}</span></div></div>
            <div class="rp-acts"><button class="rp-play" data-go="${r.id}">▶ ${on ? "Chơi tiếp" : "Mở ván"}</button>
              <button class="rp-icon" data-ren="${r.id}" title="Đổi tên ván" aria-label="Đổi tên ván">✎</button>
              <button class="rp-icon del" data-del="${r.id}" title="Xoá ván" aria-label="Xoá ván">🗑</button></div></div>`;
        }).join("") || '<div class="rp-empty">Chưa có ván nào — bắt đầu một ván mới để vào Vương quốc.</div>'}</div>
        <div class="rp-foot"><span class="rp-count">${runs.length}/10 ván${full ? " · đã đủ, xoá bớt 1 ván để tạo mới" : ""}${OFFLINE ? ' · <a href="credits.html" style="color:#b9a3e8">© Ghi công</a>' : ""}${window.VQ_APK_URL && /Android/i.test(navigator.userAgent) ? ` · <a href="${window.VQ_APK_URL}" style="color:#ffcf6a;font-weight:700">📥 Tải APK</a>` : ""}</span>
          <button class="rp-new" data-new ${full ? "disabled" : ""}>＋ Ván mới</button></div>`;
    };
    draw();
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.go) {
        const id = +b.dataset.go, c = cur();
        if (c?.id === id) { finish(); return; }                                   // ván đang có trên máy: chơi tiếp luôn
        b.textContent = "Đang mở…"; b.classList.add("rp-busy");
        try { if (c?.id && hasLocal()) await saveRun(); } catch { /* bỏ qua */ }   // giữ tiến độ ván đang chơi trước khi đổi
        try { const r = await api("/" + id); restore(r.data); setCur({ id: r.id, name: r.name, at: Date.now() }); sessionStorage.setItem(ASKED, "1"); location.replace(HOME()); }
        catch (err) { console.error(err); b.textContent = "Lỗi – thử lại"; b.classList.remove("rp-busy"); }
      } else if (b.dataset.ren) {
        const r = runs.find((x) => x.id === +b.dataset.ren), n = await ask(box, "Đổi tên ván", r.name);
        if (!n) return;
        await api("/" + r.id, { method: "PUT", body: JSON.stringify({ name: n }) }).catch(console.error);
        r.name = n; const c = cur(); if (c?.id === r.id) setCur({ ...c, name: n });
        draw();
      } else if (b.dataset.del) {
        const r = runs.find((x) => x.id === +b.dataset.del);
        if (!(await confirmBox(box, `Xoá hẳn ván <b>${esc(r.name)}</b>? Không lấy lại được.`))) return;
        await api("/" + r.id, { method: "DELETE" }).catch(console.error);
        runs = runs.filter((x) => x !== r);
        if (cur()?.id === r.id) { newRun(); setCur(null); }
        draw();
      } else if ("new" in b.dataset) {
        const n = await ask(box, "Đặt tên ván mới", `Ván ${runs.length + 1}`);
        if (!n) return;
        try { if (cur()?.id && hasLocal()) await saveRun(); } catch { /* bỏ qua */ }
        newRun();
        setCur({ name: n, at: Date.now() });                                       // lưu lên máy chủ lần đầu sau khi chọn tướng
        sessionStorage.setItem(ASKED, "1");
        if (!atHome()) { location.replace(HOME()); return; }
        finish();
      }
    });
  });
}

// ---------- mọi map: tự lưu lên máy chủ + nút 📜 ----------
let attached = false;
export function attachRunSave({ notify = () => {}, meta: m = null, before = null, stage = null } = {}) {
  if (attached) return; attached = true;
  if (m) metaFn = m;
  const push = async (quiet = true, asNew = null) => {
    try { before?.(); } catch { /* bỏ qua */ }
    try { await saveRun({ asNew }); if (!quiet) notify(`📜 Đã lưu ván "${cur()?.name}"${OFFLINE ? "" : " lên máy chủ"}`); drawBtn(); return true; }
    catch (e) { console.warn("Lưu ván lên máy chủ lỗi", e); if (!quiet) notify(e.status === 409 ? "Đã đủ 10 ván - xoá bớt ở màn chọn ván" : e.status === 507 ? "Bộ nhớ máy đầy - xoá bớt ván cũ" : "Không lưu được ván"); return false; }
  };
  setInterval(() => { if (!document.hidden) push(true); }, EVERY * 1000);
  setTimeout(() => push(true), 8000);                                            // ván mới: tạo bản trên máy chủ sớm
  const btn = document.createElement("button");
  btn.className = "m-runbtn"; btn.style.cssText = "position:fixed;right:14px;top:100px;z-index:60;border:0;border-radius:12px;padding:6px 10px;font:600 13px sans-serif;background:rgba(20,24,32,.8);color:#fff;cursor:pointer;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
  const drawBtn = () => { btn.textContent = `📜 ${cur()?.name ?? "Ván chơi"}`; btn.title = "Lưu ván / lưu thành ván khác / chọn ván"; };
  drawBtn(); document.body.appendChild(btn);
  const menu = document.createElement("div");
  menu.className = "m-runmenu"; menu.style.cssText = "position:fixed;right:14px;top:136px;z-index:61;display:none;flex-direction:column;gap:4px;padding:8px;border-radius:10px;background:#1d1230f0;border:1px solid #c9a6ff;font:13px sans-serif";
  const item = (t, f) => { const b = document.createElement("button"); b.textContent = t; b.style.cssText = "padding:6px 10px;border-radius:6px;border:0;background:#ffffff18;color:#fff;text-align:left;cursor:pointer"; b.onclick = (e) => { e.stopPropagation(); menu.style.display = "none"; f(); }; menu.appendChild(b); };
  item("💾 Lưu ván ngay", () => push(false));
  item("📑 Lưu thành ván khác...", async () => { const n = await ask(null, "📑 Tên ván mới (giữ 1 bản, vd trước khi độ kiếp)", `${cur()?.name ?? "Ván"} - bản sao`); if (n) push(false, n); });
  item("📜 Về màn chọn ván", async () => { await push(true); sessionStorage.removeItem(ASKED); go(HOME()); });
  document.body.appendChild(menu);
  btn.onclick = (e) => { e.stopPropagation(); menu.style.display = menu.style.display === "none" ? "flex" : "none"; btn.blur(); };
  window.addEventListener("pointerdown", (e) => { if (!menu.contains(e.target) && e.target !== btn) menu.style.display = "none"; });
  return { push };
}
