// THÀNH TRÌ LÀNG (2026-11-21 người dùng: "thành trì ban đầu nên bao vòng quanh làng có tháp canh, có lính thủ thành sẵn - muốn chiếm cần đông quân"):
//   - CỔNG TỰ ĐÓNG khi giặc tới gần (trong 32 m, không có quân mình đứng giữa cổng) -> chặn ô giữa cổng trên lưới tìm đường; giặc hết 4 s thì mở lại.
//     Cổng bị phá: lối giữa mở luôn. Giặc gần cổng đang đóng mà nhắm vào nhà / quân trong làng -> chuyển sang đập cổng (khỏi tìm đường mãi không tới).
//   - LÍNH GÁC: mỗi người giữ 1 chốt (u.post); đánh giặc tới gần, đuổi quá 30 m thì bỏ, quay về chốt. Lính gác không tính dân số (production.js u.garrison).
//   - build.hall.siegeTarget(pos): quân máy (ai_tribe.js) hỏi nên đập gì - cổng gần nhất đang đóng nếu đứng ngoài thành, không thì null (đánh nhà chính).
//   const FG = createFortGuard({ units, combat, nav, build, notify });
//   FG.addPost(u, x, z) · FG.adopt(list) (nạp ván: quân đứng gần chốt cũ thành lính gác lại) · FG.posts() -> [[x, z]] để lưu · FG.update(dt) mỗi khung
import { THREE } from "../../lib3d/core.js";

export function createFortGuard({ units, combat, nav, build, owner = "player", notify = () => {}, closeR = 32, center = { x: 0, z: 0 } }) {
  const guards = [], gates = new Map();                             // gate unit -> { closed, quiet, rect }
  const alive = (o) => o && !o.dead && !o.inside;
  const foe = (o) => alive(o) && o.kind !== "building" && o.root.visible !== false && !o.flying &&
    (o.owner !== owner && o.owner !== "wild" || (o.owner === "wild" && o.target?.owner === owner));
  const d2 = (a, x, z) => Math.hypot(a.root.position.x - x, a.root.position.z - z);
  const rOf = (x, z) => Math.hypot(x - center.x, z - center.z);
  const name = (g) => (g.root.position.z > center.z ? "bắc" : "nam");

  function rect(g) {                                                // ô giữa cổng (giữa 2 trụ, khỏi đè trụ)
    const P = g.root.position, [w, d] = [g.w ?? 12, g.d ?? 2.5];
    return [P.x, P.z, Math.max(2, w - 3), d + 0.8, g.root.rotation.y];
  }
  function setClosed(g, S, on) {
    if (S.closed === on) return;
    S.closed = on;
    const R = S.rect ?? (S.rect = rect(g));
    (on ? nav.block : nav.unblock)(...R);
    g.closed = on;
    g.name = g.name.replace(/ \(đóng\)$/, "") + (on ? " (đóng)" : "");
    if (on) notify(`🚪 Giặc tới gần - cổng ${name(g)} đã đóng`, "warn");
  }
  function update(dt) {
    // ---- cổng ----
    for (const g of build.list) if (g.bkey === "gate" && g.owner === owner && !gates.has(g)) gates.set(g, { closed: false, quiet: 0 });
    const foes = units.list.filter(foe);
    for (const [g, S] of gates) {
      if (g.dead || g.site) { if (S.closed) { S.closed = false; if (S.rect) nav.unblock(...S.rect); } if (g.dead) gates.delete(g); continue; }
      const P = g.root.position;
      const near = foes.some((o) => d2(o, P.x, P.z) < closeR);
      const friendIn = units.list.some((o) => alive(o) && o.owner === owner && o.kind !== "building" && d2(o, P.x, P.z) < 6);
      if (near) { S.quiet = 0; if (!friendIn) setClosed(g, S, true); }
      else if (S.closed && (S.quiet += dt) > 4) setClosed(g, S, false);
      if (!S.closed) continue;
      // giặc ngoài thành nhắm vào trong làng -> đập cổng
      const rg = rOf(P.x, P.z);
      for (const o of foes) {
        if (d2(o, P.x, P.z) > 60 || rOf(o.root.position.x, o.root.position.z) < rg - 2) continue;
        const t = o.target;
        if (t && !t.dead && (t.bkey === "gate" || t.bkey === "wall" || t.bkey === "tower")) continue;
        if (!t || t.dead || rOf(t.root.position.x, t.root.position.z) < rg - 2) combat.attack([o], g);
      }
    }
    if (build.hall) build.hall.siegeTarget = siegeTarget;
    // ---- lính gác ----
    for (let i = guards.length - 1; i >= 0; i--) {
      const u = guards[i];
      if (u.dead) { guards.splice(i, 1); continue; }
      const [x, z] = u.post, away = d2(u, x, z);
      if (u.target && !u.target.dead && away > 30) { u.target = null; u.path = []; }   // đuổi xa quá: bỏ, về chốt
      if ((!u.target || u.target.dead) && !u.path.length && away > 4) units.goTo(u, new THREE.Vector3(x, 0, z));
    }
  }
  function siegeTarget(pos) {
    let best = null, bd = Infinity;
    for (const [g, S] of gates) { if (g.dead) continue; const d = d2(g, pos.x, pos.z); if (d < bd) { bd = d; best = [g, S]; } }
    if (!best || !best[1].closed) return null;
    const [g] = best;
    return rOf(pos.x, pos.z) > rOf(g.root.position.x, g.root.position.z) - 2 ? g : null;
  }
  function addPost(u, x, z) { u.post = [x, z]; u.garrison = true; if (!guards.includes(u)) guards.push(u); }
  return {
    addPost, update, siegeTarget,
    posts: () => guards.filter((u) => !u.dead).map((u) => [+u.post[0].toFixed(1), +u.post[1].toFixed(1), u.ukey]),
    adopt(list, posts) {                                            // nạp ván: quân cùng loại đứng gần chốt cũ -> lính gác lại
      const free = list.filter((u) => !u.garrison);
      for (const [x, z, k] of posts) {
        let best = null, bd = 15;
        for (const u of free) { if (u.ukey !== k || u.garrison) continue; const d = d2(u, x, z); if (d < bd) { bd = d; best = u; } }
        if (best) addPost(best, x, z);
      }
    },
    get guards() { return guards; },
  };
}
