// Thanh điều khiển dưới màn hình kiểu Warcraft (dùng chung cho các map chiến thuật - lib3d/units.js):
//   giữa: ảnh quân đang chọn + thanh máu (bấm 1 ảnh = chỉ chọn con đó, Shift + bấm = bỏ con đó, bấm đúp = đưa camera tới)
//         chọn 1 quân / 1 nhà: hiện tên, máu, tốc độ, người trên xe + describe(u) (cách đánh, việc đang làm, hàng chờ...)
//   phải: nút lệnh, mỗi nút có phím tắt
//   const hud = createRtsHud({ root, units, commands, onFocus, describe, costText });
//     commands: [...] hoặc (sel) => [...]  (đổi theo thứ đang chọn: nông dân thì có nút xây nhà, nhà thì có nút sinh quân...)
//       mỗi lệnh: { id, icon, label, key, show(sel) -> bool, run(sel), cost: { wood: 50 }, lock: "lý do bị khoá" | null,
//                   kbd: chữ phím hiện trên nút khi khác key (vd "Ctrl+Q", map tự bắt phím đó) · key " " hiện là "Space"
//                   progress: 0..1 (thanh tiến độ trên nút), badge: số nhỏ ở góc (vd số quân đang chờ),
//                   group / groupLabel / groupCols: chia nút thành cụm có nhãn + vạch ngăn (vd "skill" chiêu tướng | "cmd" lệnh Vương quốc), cụm theo thứ tự xuất hiện
//                   cd / cdMax: chiêu đang hồi (còn cd giây trên cdMax) -> nút tối dần theo vòng quạt + số giây to ở giữa, hồi xong nút loé sáng }
//     onDeny(c) -> bấm nút / phím của chiêu đang hồi (vd phát tiếng "tạch" + báo "còn N giây") · onReady(c) -> chiêu vừa hồi xong
//     describe(u) -> chữ / HTML thêm dưới tên · costText(cost) -> "🌲 50 · 💰 20"
//   hud.refresh() khi danh sách chọn đổi · hud.update(dt) mỗi khung hình (máu, tiến độ, nút sáng / tối theo tiền)
export function createRtsHud({ root, units, commands = [], onFocus = null, describe = null, costText = null, onDeny = null, onReady = null }) {
  const info = root.querySelector("[data-role=info]"), cmdBox = root.querySelector("[data-role=cmds]");
  const MAX = 24;

  const hpColor = (f) => (f > 0.6 ? "#5cff7a" : f > 0.3 ? "#ffd166" : "#ff4d4d");
  const hpBar = (u) => `<i class="hp"><b style="width:${(u.hp / u.maxHp) * 100}%;background:${hpColor(u.hp / u.maxHp)}"></b></i>`;
  const kmh = (u) => Math.round(u.speed * 3.6);
  const list = (sel) => (typeof commands === "function" ? commands(sel) : commands).filter((c) => !c.hidden);
  const usable = (c, sel) => !c.lock && (c.show ? c.show(sel) : sel.length);
  const cooling = (c) => c.cd > 0;
  const kbdOf = (c) => c.kbd ?? (c.key === " " ? "Space" : c.key ? c.key.toUpperCase() : "");   // chữ phím trên nút (kbd: tự đặt, vd "Ctrl+Q" - phím đó map tự bắt)
  let shown = [], sig = "";
  const wasCd = {};                                                 // id -> lần trước còn hồi không (để biết lúc vừa hồi xong)
  function press(c) {
    if (cooling(c)) { onDeny && onDeny(c); const b = cmdBox.querySelector(`[data-id="${c.id}"]`); if (b) { b.classList.remove("deny"); void b.offsetWidth; b.classList.add("deny"); } return; }
    c.run(units.selected);
    render();
  }

  function infoHtml(sel) {
    if (!sel.length) return `<p class="hud-tip">Bấm vào quân / nhà để chọn · kéo khung để chọn nhiều quân</p>`;
    if (sel.length === 1) {
      const u = sel[0];
      const pass = u.kind === "vehicle"
        ? `<div class="hud-pass">Trên xe: ${u.passengers.length}/${u.seats} ${u.passengers.map((p) => `<span title="${p.name}">${p.icon}</span>`).join("")}</div>` : "";
      const move = u.kind === "building" ? "" : `<small>💨 ${kmh(u)} km/h · 👁️ ${u.sight} m</small>`;
      const more = describe ? describe(u) : "";
      return `<div class="hud-one">
        <button type="button" class="hud-face big" data-i="0" title="Bấm đúp để camera tới">${u.icon}</button>
        <div><b class="hud-name">${u.name}</b>${hpBar(u)}<small data-role="hpnum">❤️ ${Math.ceil(u.hp)}/${u.maxHp}</small>
        ${move}<div data-role="desc">${more ? `<small>${more}</small>` : ""}</div>${pass}</div></div>`;
    }
    const more = sel.length > MAX ? `<span class="hud-more">+${sel.length - MAX}</span>` : "";
    return `<div class="hud-faces">${sel.slice(0, MAX).map((u, i) => `<button type="button" class="hud-face" data-i="${i}" title="${u.name}">${u.icon}${hpBar(u)}</button>`).join("")}${more}</div>`;
  }

  function render() {
    const sel = units.selected;
    root.classList.toggle("empty", !sel.length);
    info.innerHTML = infoHtml(sel);
    shown = list(sel);
    sig = shown.map((c) => c.id).join("|");
    cmdBox.innerHTML = "";
    const grouped = shown.some((c) => c.group), boxes = {};
    cmdBox.classList.toggle("grouped", grouped);
    const boxOf = (c) => {                                         // cụm nút: nhãn nhỏ + lưới riêng
      if (!grouped) return cmdBox;
      const g = c.group || "khac"; if (boxes[g]) return boxes[g];
      const w = document.createElement("div"); w.className = "hud-grp"; w.dataset.g = g;
      const first = shown.find((x) => (x.group || "khac") === g && x.groupLabel);
      w.innerHTML = `<b class="hud-glbl">${first?.groupLabel ?? ""}</b><div class="hud-gbtn" style="--cols:${first?.groupCols ?? 3}"></div>`;
      cmdBox.appendChild(w); return (boxes[g] = w.lastChild);
    };
    shown.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hud-cmd" + (c.ult ? " ult" : "");               // ult: tuyệt chiêu (viền hào quang)
      b.dataset.id = c.id;
      const cost = c.cost && costText ? `<em>${costText(c.cost)}</em>` : "";
      b.innerHTML = `<span>${c.icon}</span><small>${c.label}</small>${cost}${kbdOf(c) ? `<kbd>${kbdOf(c)}</kbd>` : ""}<i class="prog"></i><b class="badge"></b><i class="cdm"></i><b class="cdn"></b>`;
      b.addEventListener("click", () => { const cc = shown.find((x) => x.id === c.id); if (cc && usable(cc, units.selected)) press(cc); });
      boxOf(c).appendChild(b);
    });
    paint();
  }
  // Cập nhật trạng thái nút (tiền đủ / thiếu, khoá, tiến độ) mà không dựng lại bảng
  function paint() {
    const sel = units.selected;
    shown.forEach((c) => {
      const b = cmdBox.querySelector(`[data-id="${c.id}"]`);
      if (!b) return;
      b.disabled = !usable(c, sel);
      b.classList.toggle("locked", !!c.lock);
      b.classList.toggle("poor", !!c.poor);
      b.title = c.label + (kbdOf(c) ? ` (phím ${kbdOf(c)})` : "") + (c.cost && costText ? `\nGiá: ${costText(c.cost)}` : "") + (c.lock ? `\n🔒 ${c.lock}` : "") + (c.tip ? `\n${c.tip}` : "");
      const p = b.querySelector(".prog");
      p.style.width = c.progress > 0 ? `${Math.min(1, c.progress) * 100}%` : "0";
      b.querySelector(".badge").textContent = c.badge || "";
      const cool = cooling(c), m = b.querySelector(".cdm"), n = b.querySelector(".cdn");
      b.classList.toggle("cooling", cool);
      if (cool) {
        const f = Math.min(1, c.cd / (c.cdMax || c.cd)) * 360;         // phần còn phải chờ: tối, quay ngược chiều kim đồng hồ dần về 0
        m.style.background = `conic-gradient(rgba(10,20,35,.72) ${f}deg, transparent ${f}deg)`;
        n.textContent = c.cd >= 10 ? Math.ceil(c.cd) : c.cd.toFixed(1);
        b.title += `\n⏳ Còn ${Math.ceil(c.cd)} giây`;
      } else if (wasCd[c.id]) {
        b.classList.remove("ready"); void b.offsetWidth; b.classList.add("ready");   // vừa hồi xong: loé sáng
        onReady && onReady(c);
      }
      wasCd[c.id] = cool;
    });
  }

  info.addEventListener("click", (e) => {
    const b = e.target.closest(".hud-face");
    if (b) {
      const u = units.selected[+b.dataset.i];
      if (!u) return;
      if (e.shiftKey) units.select(units.selected.filter((s) => s !== u));
      else if (units.selected.length > 1) units.select([u]);
      return;
    }
    const q = e.target.closest("[data-cancel]");                   // bấm vào 1 ô trong hàng chờ: huỷ (describe tạo nút này)
    if (q && root.onCancel) { root.onCancel(units.selected[0], +q.dataset.cancel); render(); }
  });
  info.addEventListener("dblclick", (e) => {
    const b = e.target.closest(".hud-face");
    const u = b && units.selected[+b.dataset.i];
    if (u && onFocus) onFocus(u);
  });
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || (e.target.closest && e.target.closest("input, select, textarea"))) return;
    const c = list(units.selected).find((c) => c.key && c.key === e.key.toLowerCase());
    if (!c || !usable(c, units.selected)) return;
    e.preventDefault();
    if (e.repeat && cooling(c)) return;                               // giữ phím: không kêu "tạch" liên tục
    press(c);
  });

  // Máu, tiến độ, chữ mô tả thay đổi -> cập nhật tại chỗ (~4 lần / giây, có chiêu đang hồi thì 10 lần / giây cho số giây chạy mượt); danh sách nút đổi thì dựng lại
  let acc = 0;
  function update(dt) {
    acc += dt;
    if (acc < (shown.some(cooling) ? 0.1 : 0.25)) return;
    acc = 0;
    const sel = units.selected;
    const now = list(sel);
    if (now.map((c) => c.id).join("|") !== sig) { render(); return; }
    shown = now;
    paint();
    info.querySelectorAll(".hp b").forEach((b, i) => {
      const u = sel[i];
      if (!u) return;
      const f = u.hp / u.maxHp;
      b.style.width = f * 100 + "%";
      b.style.background = hpColor(f);
    });
    const n = info.querySelector("[data-role=hpnum]");
    if (n && sel[0]) n.textContent = `❤️ ${Math.ceil(sel[0].hp)}/${sel[0].maxHp}`;
    const d = info.querySelector("[data-role=desc]");
    if (d && sel.length === 1 && describe) { const html = describe(sel[0]); const want = html ? `<small>${html}</small>` : ""; if (d._last !== want) { d._last = want; d.innerHTML = want; } }
  }

  render();
  return { refresh: render, update };
}
