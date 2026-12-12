// DƯỢC PHƯỜNG 🏮 - tiệm thuốc của làng: mua bình máu / linh lực bằng vàng, tướng uống khi đánh nhau.
//   const shop = createShop({ bank, combat, notify, heroes: () => party.heroes, cur: () => party.cur });
//   shop.menu()            -> nút mua cho khung lệnh RTS khi chọn nhà Dược Phường (badge = số bình đang có)
//   shop.drink("hp" | "mp", H?)  -> tướng H (mặc định tướng đang chọn) uống bình hợp nhất; nghỉ DRINK_CD giây giữa 2 lần
//   shop.cmds(H)           -> 2 nút uống cho khung lệnh khi chọn tướng · shop.bag · shop.save() / shop.load(d)
//   shop.icon(id)          -> SVG bình thuốc (dùng cả ở thanh chiêu nổi khi nhập vai)
// Túi thuốc dùng chung cho cả đội tướng (mua 1 chỗ, tướng nào cũng uống được).
export const POTIONS = {
  hpS: { vi: "Bình máu nhỏ", short: "Máu nhỏ", hp: 0.3, gold: 15, color: "#e8344a", size: 0.8, tip: "Hồi 30 % máu" },
  hpL: { vi: "Bình máu lớn", short: "Máu lớn", hp: 0.6, gold: 35, color: "#ff2a3c", size: 1, tip: "Hồi 60 % máu" },
  mpS: { vi: "Bình linh lực nhỏ", short: "Linh nhỏ", mp: 0.35, gold: 12, color: "#3fa8ff", size: 0.8, tip: "Hồi 35 % linh lực" },
  mpL: { vi: "Bình linh lực lớn", short: "Linh lớn", mp: 0.7, gold: 28, color: "#36c8ff", size: 1, tip: "Hồi 70 % linh lực" },
  mix: { vi: "Hồi Nguyên Tán", short: "Hồi Nguyên", hp: 0.4, mp: 0.4, gold: 45, color: "#c79bff", size: 1, tip: "Hồi 40 % máu và 40 % linh lực" },
};
export const DRINK_CD = 1;                                     // giây nghỉ giữa 2 lần uống (cả đội)
export const SHOP_KEYS = { hp: "Digit5", mp: "Digit6" };       // phím uống khi nhập vai

const svgCache = {};
export function potionIcon(id, size = 34) {
  const P = POTIONS[id] ?? { color: "#aaa", size: 1 }, k = P.size, c = P.color, mix = id === "mix";
  return (svgCache[id + size] ??= `<svg viewBox="0 0 40 40" width="${size}" height="${size}" style="display:block;margin:auto">
<defs><radialGradient id="pg${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="#1a0610"/></radialGradient>
${mix ? `<linearGradient id="pm${id}" x1="0" x2="1"><stop offset=".5" stop-color="#ff2a3c"/><stop offset=".5" stop-color="#36c8ff"/></linearGradient>` : ""}</defs>
<g transform="translate(20 22) scale(${k}) translate(-20 -22)">
<rect x="16.5" y="5" width="7" height="4" rx="1.2" fill="#c9a070" stroke="#4a3020"/>
<path d="M17 9 h6 v4 c6 2 9 6 9 11 a12 12 0 0 1 -24 0 c0 -5 3 -9 9 -11 z" fill="${mix ? `url(#pm${id})` : `url(#pg${id})`}" stroke="#f3e3c0" stroke-width="1.3"/>
<path d="M11 24 a9 9 0 0 0 18 0" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>
<ellipse cx="15.5" cy="19" rx="2" ry="3.5" fill="#fff" fill-opacity=".55"/></g></svg>`);
}

export function createShop({ bank, combat, notify = () => {}, heroes = () => [], cur = () => null }) {
  const bag = Object.fromEntries(Object.keys(POTIONS).map((k) => [k, 0]));
  let cdT = 0, last = 0;
  const now = () => performance.now() / 1000;
  function buy(id, n = 1) {
    const P = POTIONS[id]; if (!P) return false;
    if (!bank.pay({ gold: P.gold * n })) return false;          // bank tự báo thiếu
    bag[id] += n; notify(`🏮 Mua ${n} ${P.vi} (-${P.gold * n} 💰) · đang có ${bag[id]}`);
    return true;
  }
  // chọn bình: máu thiếu nhiều -> bình lớn, ít -> bình nhỏ; hết loại riêng thì dùng Hồi Nguyên Tán
  function pick(type, miss) {
    const S = type + "S", L = type + "L", order = miss > 0.45 ? [L, S] : [S, L];
    return [...order, "mix"].find((k) => bag[k] > 0) ?? null;
  }
  function drink(type, H = cur()) {
    if (!H || H.dead || !H.unit) return false;
    if (now() - last < DRINK_CD) return false;
    const U = H.unit, miss = type === "hp" ? 1 - U.hp / U.maxHp : 1 - (H.mp ?? 0) / (H.mpMax ?? 100);
    if (miss < 0.01) { notify(type === "hp" ? `❤️ ${H.kit?.short ?? ""} máu đang đầy` : `💧 ${H.kit?.short ?? ""} linh lực đang đầy`); return false; }
    const id = pick(type, miss);
    if (!id) { notify(type === "hp" ? "❤️ Hết bình máu - mua ở 🏮 Dược Phường" : "💧 Hết bình linh lực - mua ở 🏮 Dược Phường"); return false; }
    const P = POTIONS[id]; bag[id]--; last = now();
    if (P.hp) combat.heal(U, U.maxHp * P.hp);
    if (P.mp) { const add = (H.mpMax ?? 100) * P.mp; H.mp = Math.min(H.mpMax ?? 100, (H.mp ?? 0) + add); combat.popText?.(U.root.position.clone().setY(U.root.position.y + 2.6), `+${Math.round(add)} 💧`, "#6fd0ff"); }
    H.onDrink?.(id, P);                                         // hiệu ứng uống (hero_unit.js)
    return true;
  }
  const count = (type) => bag[type + "S"] + bag[type + "L"] + bag.mix;
  const cdLeft = () => Math.max(0, DRINK_CD - (now() - last));
  function menu() {                                             // nút mua (chọn nhà Dược Phường)
    return Object.entries(POTIONS).map(([id, P], i) => ({
      id: "buy-" + id, icon: potionIcon(id), label: P.short, key: null, cost: { gold: P.gold }, badge: bag[id] || "",
      poor: !bank.can({ gold: P.gold }), show: () => true, group: "shop", groupLabel: "🏮 Dược Phường · mua thuốc (túi chung cả đội)", groupCols: 5,
      tip: `${P.vi}: ${P.tip}\nĐang có ${bag[id]} · Shift + bấm: mua 5`, run: () => buy(id, keysShift ? 5 : 1),
    }));
  }
  let keysShift = false;
  for (const ev of ["keydown", "keyup"]) window.addEventListener(ev, (e) => { keysShift = e.shiftKey; }, true);
  window.addEventListener("pointerdown", (e) => { keysShift = e.shiftKey; }, true);
  function cmds(H) {                                            // 2 nút uống khi chọn tướng (khung lệnh RTS)
    return [["hp", "Uống máu", "5"], ["mp", "Uống linh lực", "6"]].map(([t, label, kbd]) => ({
      id: "drink-" + t, icon: potionIcon(t === "hp" ? "hpL" : "mpL"), label, key: null, kbd, badge: count(t) || "0", cd: cdLeft(), cdMax: DRINK_CD,
      lock: H?.dead ? "Tướng đang hồi sinh" : null, poor: !count(t), show: () => true, group: "cmd",
      tip: t === "hp" ? `Hồi máu tướng đang chọn · còn ${count(t)} bình (máu ${bag.hpS} nhỏ, ${bag.hpL} lớn, ${bag.mix} Hồi Nguyên)` : `Hồi linh lực tướng đang chọn · còn ${count(t)} bình (${bag.mpS} nhỏ, ${bag.mpL} lớn, ${bag.mix} Hồi Nguyên)`,
      run: () => drink(t, H),
    }));
  }
  return {
    bag, buy, drink, menu, cmds, count, cdLeft, icon: potionIcon,
    save: () => ({ ...bag }),
    load(d) { if (d) for (const k in bag) bag[k] = Math.max(0, d[k] | 0); },
  };
}
