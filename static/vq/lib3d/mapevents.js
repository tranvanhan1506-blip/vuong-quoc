// SỰ KIỆN NGẪU NHIÊN TRONG MAP PHỤ (2026-11-26 người dùng: "2 map còn lại cần có bất ngờ, khó đoán, mới lạ để tránh nhàm chán")
//   import { createMapEvents, EV } from "./lib3d/mapevents.js";
//   const ME = createMapEvents(ctx, [EV.volcano({ ... }), EV.ambush({ ... })], { first: [70, 140], gap: [160, 300], max: 3 });
//   stage.onFrame((dt) => ME.update(dt))
//   - mỗi lần vào map: rút ngẫu nhiên sự kiện (không lặp liền), giờ xảy ra ngẫu nhiên; ĐIỀM BÁO trước (chữ + màn hình / bầu trời đổi màu, tiếng động) -
//     KHÔNG hiện trên bản đồ / khung nhiệm vụ -> người chơi phải để ý
//   - ctx: { stage, heightAt, combat, units, lairs, party, rpg, notify, nav }
//   - thử: #ev=<id> trong địa chỉ -> sự kiện đó xảy ra sau 8 giây · window.__ev.fire(id)
// Sự kiện (EV.*):
//   volcano  núi lửa phun: đá lửa rơi quanh tướng (vòng đỏ báo trước, né được), chỗ rơi có thể còn Hoả Tinh Thạch nhặt được
//   ambush   heo phục kích: đoạn đường phía trước có heo nấp - tới gần thì nhảy ra vây; dẹp xong được rương
//   moon     đêm trăng tím: trời tím sẫm, Thạch tinh (quái gắn tinh thể tím) thức dậy quanh tướng, hạ được rơi linh thạch
//   mirage   ảo ảnh sương hồ: sương dày, 1 bầy quái mà chỉ 1 con thật (lấp lánh) - đánh trúng ảo ảnh thì nó tan; hạ con thật: ảo ảnh tan hết + thưởng
//   --- đợt 2 (2026-11-28) ---
//   escort   dân bị bắt (Hẻm Nanh Heo): tiếng kêu cứu -> hạ heo canh, cởi trói, hộ tống người dân về cổng (heo truy đuổi nhắm người dân)
//   lavacave hang dung nham ẩn (Hẻm Nanh Heo): cột khói nóng ở xa -> đứng trên khe nứt 2,5 s, hang trồi lên + lính giữ hang, dẹp xong Hoả Tinh Thạch
//   koi      cá chép vượt thác (Tử Vân Cốc, gần chân thác): đứng vào vòng vàng lúc cá rơi để bắt; cuối cùng cá hoá rồng, thưởng theo số cá
//   wanderer Thụ Linh lang thang (Tử Vân Cốc): cây thần hiền đi dạo rải hạt linh mộc; đánh nó -> nổi giận thành trùm, thưởng lớn
import { THREE } from "../../lib3d/core.js";
import { createTelegraphs } from "../../lib3d/telegraph.js";
import { getSamples } from "../../lib3d/samples.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const pickW = (list) => { const s = list.reduce((a, e) => a + (e.weight ?? 1), 0); let r = Math.random() * s; for (const e of list) if ((r -= e.weight ?? 1) <= 0) return e; return list[0]; };

// ---------- dùng chung ----------
function overlay() {                                                  // viền màn hình nhấp nháy (điềm báo)
  let el = document.getElementById("ev-vignette");
  if (!el) {
    el = document.createElement("div"); el.id = "ev-vignette";
    el.style.cssText = "position:fixed;inset:0;z-index:115;pointer-events:none;opacity:0;transition:opacity .6s";   // trên lớp game, dưới nút bấm
    document.body.appendChild(el);
  }
  return el;
}
function vignette(color, on, pulse = false) {
  const el = overlay();
  el.style.background = `radial-gradient(ellipse at center, transparent 55%, ${color} 100%)`;
  el.style.opacity = on ? 1 : 0;
  el.style.animation = on && pulse ? "evpulse 1.1s ease-in-out infinite" : "none";
  if (!document.getElementById("ev-css")) { const st = document.createElement("style"); st.id = "ev-css"; st.textContent = "@keyframes evpulse{0%,100%{opacity:.35}50%{opacity:1}}"; document.head.appendChild(st); }
}
function banner(text, color = "#ffd27a") {                            // chữ lớn giữa màn hình vài giây
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:50%;top:42%;transform:translate(-50%,-50%) scale(.9);z-index:125;pointer-events:none;padding:10px 22px;border-radius:14px;background:#0009;color:${color};font:800 22px sans-serif;text-align:center;text-shadow:0 2px 6px #000;opacity:0;transition:all .4s;max-width:86vw`;
  el.textContent = text; document.body.appendChild(el);
  requestAnimationFrame(() => { el.style.opacity = 1; el.style.transform = "translate(-50%,-50%) scale(1)"; });
  setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 500); }, 3200);
}
// bầu trời / sương đổi màu dần: tint(k) 0..1 trộn về màu sự kiện, restore() về như cũ
function skyTint(scene, color, { fogFar = null, dim = 1 } = {}) {
  const F = scene.fog, B = scene.background?.isColor ? scene.background : null;
  const f0 = F?.color.clone(), b0 = B?.clone(), far0 = F?.far, near0 = F?.near, C = new THREE.Color(color);
  const lights = []; scene.traverse((o) => { if (o.isLight && !o.isPointLight && !o.isSpotLight) lights.push([o, o.intensity]); });
  let k = 0;
  return {
    set(t) {
      k = THREE.MathUtils.clamp(t, 0, 1);
      if (F) { F.color.copy(f0).lerp(C, k); if (fogFar != null && F.isFog) { F.far = far0 + (fogFar - far0) * k; const n1 = Math.min(near0, fogFar * 0.15); F.near = near0 + (n1 - near0) * k; } }   // sương bắt đầu gần hơn (near luôn < far)
      if (B) B.copy(b0).lerp(C, k);
      for (const [l, i] of lights) l.intensity = i * (1 + (dim - 1) * k);
    },
    get k() { return k; },
  };
}
function realmFor(rpg, plus = 1) { return Math.max(0, Math.min(20, (rpg?.L ?? 4) + plus)); }
function reward(ctx, { gold = 0, xp = 0, item = null, spirit = 0, why = "" }) {
  const R = ctx.rpg;
  if (gold && R?.state) { R.state.pend = R.state.pend ?? {}; R.state.pend.gold = (R.state.pend.gold ?? 0) + gold; }
  if (spirit && R?.state) { R.state.pend = R.state.pend ?? {}; R.state.pend.spirit = (R.state.pend.spirit ?? 0) + spirit; }
  if (xp) R?.gain?.(xp, why ? `(${why})` : "");
  if (item) R?.addItem?.(item, 1, why);
  getSamples("static/vq/sfx/").play("coin", { vol: 0.8 });
}
const heroPos = (ctx) => ctx.party?.cur?.root.getWorldPosition(new THREE.Vector3()) ?? ctx.stage.controls?.target ?? new THREE.Vector3();
const heroUnit = (ctx) => ctx.party?.cur?.unit ?? null;
// hướng tới điểm (x, z) so với máy quay: "phía trước mặt" / "sau lưng" / "bên trái" / "bên phải" (map phụ không có la bàn chung)
function sideOf(ctx, x, z) {
  const P = heroPos(ctx), cam = ctx.stage.camera, f = new THREE.Vector3(); cam.getWorldDirection(f);
  const a = Math.atan2(x - P.x, z - P.z) - Math.atan2(f.x, f.z), d = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(d) < Math.PI / 4 ? "phía trước mặt" : Math.abs(d) > Math.PI * 0.75 ? "sau lưng" : d > 0 ? "bên trái" : "bên phải";
}
// ảnh tròn mờ (khói, luồng sáng)
const TEX = {};
function softTex(color = "#ffffff") {
  if (TEX[color]) return TEX[color];
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color); gr.addColorStop(0.45, color + "88"); gr.addColorStop(1, color + "00"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (TEX[color] = new THREE.CanvasTexture(c));
}
// trại tạm của sự kiện (lairs.js) - đánh dấu ev: khung nhiệm vụ / bản đồ bỏ qua, xong thì gỡ khỏi danh sách
function tempCamp(ctx, opt) { const c = ctx.lairs.add({ respawn: 0, ...opt }); c.ev = true; return c; }
function dropCamp(ctx, c) { const L = ctx.lairs.camps, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); }
// vật nhặt được: tinh thể phát sáng xoay, tướng tới gần 2,2 m thì nhặt
function pickup(ctx, x, z, { color = 0xff7a2a, ttl = 60, onTake }) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.7, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false }));
  m.position.y = 0.6; halo.position.y = 0.05; g.add(m, halo);
  g.position.set(x, ctx.heightAt(x, z), z); ctx.stage.scene.add(g);
  let t = 0;
  return {
    update(dt) {
      t += dt; m.rotation.y += dt * 2; m.position.y = 0.6 + Math.sin(t * 3) * 0.12; halo.material.opacity = 0.3 + Math.sin(t * 4) * 0.2;
      const P = heroPos(ctx);
      if (Math.hypot(P.x - x, P.z - z) < 2.2) { onTake?.(); g.removeFromParent(); return false; }
      if (t > ttl) { g.removeFromParent(); return false; }
      return true;
    },
    remove() { g.removeFromParent(); },
  };
}

// ---------- BỘ ĐIỀU PHỐI ----------
export function createMapEvents(ctx, pool, { first = [70, 140], gap = [160, 300], max = 3 } = {}) {
  ctx.TG = ctx.TG ?? createTelegraphs(ctx.stage.scene, { heightAt: ctx.heightAt });
  let wait = rnd(...first), cur = null, last = null, n = 0;
  const force = /[#&|]ev=(\w+)/.exec(location.hash)?.[1];
  if (force) wait = 8;
  function start(E) {
    if (!E || (E.can && !E.can(ctx))) return false;
    cur = { E, h: E.start(ctx) }; last = E.id; n++;
    console.log("PROBE sự kiện " + E.id);
    return true;
  }
  function update(dt) {
    ctx.TG.update(dt);
    if (cur) { if (cur.h.update(dt) === false) { cur.h.end?.(); cur = null; wait = rnd(...gap); } return; }
    if (n >= max || !ctx.party?.cur) return;
    if ((wait -= dt) > 0) return;
    const E = force && n === 0 ? pool.find((e) => e.id === force) : pickW(pool.filter((e) => e.id !== last && (!e.can || e.can(ctx))));
    if (!start(E)) wait = 20;
  }
  const api = { update, dbg: () => cur?.h.dbg?.(), fire: (id) => { if (cur) { cur.h.end?.(); cur = null; } return start(pool.find((e) => e.id === id)); }, get current() { return cur?.E.id ?? null; } };
  window.__ev = api;
  return api;
}

// ---------- CÁC SỰ KIỆN ----------
export const EV = {
  // NÚI LỬA PHUN (Hẻm Nanh Heo): rung 6 s (viền đỏ nhấp nháy, trời đỏ dần) -> 35 s đá lửa rơi quanh tướng, mỗi 5 viên có 1 viên nhắm thẳng chỗ đứng
  volcano: ({ from = null, weight = 1 } = {}) => ({ id: "volcano", vi: "Núi lửa phun", weight,
    start(ctx) {
      const sky = skyTint(ctx.stage.scene, 0xd0441a, { fogFar: 420, dim: 0.85 }), S = getSamples("static/vq/sfx/");
      ctx.notify("🌋 Đất dưới chân rung lên... núi lửa sắp phun!"); banner("🌋 Đất rung chuyển...", "#ffb07a"); vignette("rgba(255,70,20,.55)", true, true); S.play("slam", { vol: 0.9, pitch: 0.5 });
      const rocks = [], picks = [], geo = new THREE.IcosahedronGeometry(0.55, 0), mat = new THREE.MeshBasicMaterial({ color: 0xff6a1a, toneMapped: false });
      let t = 0, next = 0, k = 0, phase = 0;
      return {
        update(dt) {
          t += dt;
          if (phase === 0) { sky.set(t / 6); if (t > 6) { phase = 1; t = 0; banner("🌋 NÚI LỬA PHUN! Né các vòng đỏ!", "#ffb07a"); S.play("explosion", { vol: 1, pitch: 0.6 }); } return true; }
          if (phase === 1) {
            if ((next -= dt) <= 0 && t < 35) {
              next = rnd(0.45, 0.9); k++;
              const P = heroPos(ctx), a = Math.random() * Math.PI * 2, r = k % 5 === 0 ? rnd(0, 1.5) : rnd(6, 26), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
              const dur = 1.9; ctx.TG.circle(x, z, 3.2, dur, { color: 0xff5a1a });
              const sx = from ? from.x : x + rnd(-30, 30), sz = from ? from.z : z + rnd(-30, 30);
              const m = new THREE.Mesh(geo, mat); ctx.stage.scene.add(m);
              rocks.push({ m, x, z, sx, sz, sy: ctx.heightAt(x, z) + 55, t: 0, dur });
            }
            for (let i = rocks.length - 1; i >= 0; i--) {
              const R = rocks[i]; R.t += dt; const u = Math.min(1, R.t / R.dur), gy = ctx.heightAt(R.x, R.z);
              R.m.position.set(R.sx + (R.x - R.sx) * u, gy + (R.sy - gy) * (1 - u * u) + Math.sin(u * Math.PI) * 6, R.sz + (R.z - R.sz) * u);
              R.m.rotation.x += dt * 5;
              if (u >= 1) {                                             // chạm đất: sát thương cả 2 phe trong 3,2 m, lửa bùng, có thể để lại Hoả Tinh Thạch
                R.m.removeFromParent(); rocks.splice(i, 1);
                for (const o of ctx.units.list) if (!o.dead && o.hp > 0 && o.kind !== "building" && Math.hypot(o.root.position.x - R.x, o.root.position.z - R.z) < 3.2) ctx.combat.hit(o, Math.max(6, (o.maxHp ?? 100) * (o.hero ? 0.06 : 0.12)), null);   // tướng mất 6 % / viên (né được), quái 12 %
                ctx.combat.dust?.(new THREE.Vector3(R.x, ctx.heightAt(R.x, R.z), R.z), 2.5);
                S.play("explosion", { vol: 0.5, pitch: rnd(0.8, 1.2) });
                if (Math.random() < 0.18) picks.push(pickup(ctx, R.x, R.z, { color: 0xff7a2a, onTake: () => { reward(ctx, { item: "hoatinh", gold: 15, why: "nhặt ở chỗ đá lửa rơi" }); ctx.notify("🔥 Nhặt được Hoả Tinh Thạch!"); } }));
              }
            }
            if (t > 35 && !rocks.length) { phase = 2; t = 0; vignette("", false); ctx.notify("🌋 Núi lửa đã dịu - Hoả Tinh Thạch còn nóng quanh chỗ đá rơi, nhặt nhanh!"); }
            return true;
          }
          sky.set(1 - t / 8);
          for (let i = picks.length - 1; i >= 0; i--) if (picks[i].update(dt) === false) picks.splice(i, 1);
          return t < 8 || picks.length > 0;
        },
        end() { sky.set(0); vignette("", false); rocks.forEach((R) => R.m.removeFromParent()); picks.forEach((p) => p.remove()); },
      };
    } }),

  // HEO PHỤC KÍCH (Hẻm Nanh Heo): chỗ nấp ở phía trước tướng (theo hướng tới trại gần nhất) - chỉ có điềm báo mơ hồ; tới gần 11 m thì heo nhảy ra vây
  ambush: ({ kinds = [["warrior", 3], ["villager", 2]], weight = 1 } = {}) => ({ id: "ambush", vi: "Heo phục kích",
    weight,
    start(ctx) {
      const P = heroPos(ctx), C = ctx.lairs.camps.filter((c) => !c.cleared && !c.ev);
      let dx = 0, dz = 1;
      if (C.length) { const c = C.reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) < Math.hypot(b.x - P.x, b.z - P.z) ? a : b)); const L = Math.hypot(c.x - P.x, c.z - P.z) || 1; dx = (c.x - P.x) / L; dz = (c.z - P.z) / L; }
      let ax = P.x + dx * 45, az = P.z + dz * 45;
      for (let i = 0; i < 12 && ctx.nav?.isBlocked(ax, az); i++) { ax += rnd(-6, 6); az += rnd(-6, 6); }
      ctx.notify("🐾 Có dấu chân heo còn mới quanh đây... cẩn thận."); banner("🐾 Dấu chân heo còn mới...", "#e8c8a0");
      let t = 0, camp = null, cleared = false;
      return {
        dbg: () => { const H = heroPos(ctx); return { ax: Math.round(ax), az: Math.round(az), hx: Math.round(H.x), hz: Math.round(H.z), d: Math.round(Math.hypot(H.x - ax, H.z - az)), camp: !!camp }; },
        update(dt) {
          t += dt;
          const H = heroPos(ctx);
          if (!camp) {
            if (Math.hypot(H.x - ax, H.z - az) < 11) {
              camp = tempCamp(ctx, { x: ax, z: az, r: 5, depth: 0.4, name: "Ổ phục kích", realm: realmFor(ctx.rpg, 1),
                members: kinds.map(([k, n]) => [k, n + Math.floor((ctx.rpg?.L ?? 0) / 8)]) });
              banner("⚠️ PHỤC KÍCH! Heo nhảy ra từ khe đá!", "#ff9a7a"); getSamples("static/vq/sfx/").play("roar", { vol: 1 });
              ctx.combat.dust?.(new THREE.Vector3(ax, ctx.heightAt(ax, az), az), 5);
            }
            return t < 240;                                           // không đi về hướng đó: hết sự kiện
          }
          if (camp.built && !camp.units.some((u) => u.hp > 0 && !u.dead)) {
            if (!cleared) { cleared = true; const L = ctx.rpg?.L ?? 0; reward(ctx, { gold: 40 + L * 10, xp: 0, why: "phá ổ phục kích" }); ctx.notify(`🎁 Phá ổ phục kích: rương của heo có ${40 + L * 10} 💰`); }
            return false;
          }
          return t < 400;
        },
        end() { if (camp) dropCamp(ctx, camp); },
      };
    } }),

  // ĐÊM TRĂNG TÍM (Tử Vân Cốc): trời tím sẫm ~100 s, Thạch tinh (quái gắn tinh thể tím) thức dậy ở 3 chỗ quanh tướng; hạ 1 con rơi 2 linh thạch
  moon: ({ kinds = [["warrok", 1], ["skeleton", 2]], weight = 1, spots = null } = {}) => ({ id: "moon", vi: "Đêm trăng tím",
    weight,
    start(ctx) {
      const sky = skyTint(ctx.stage.scene, 0x2a1048, { fogFar: 380, dim: 0.55 });
      ctx.notify("🌙 Mặt trăng nhuốm tím... các tinh thể quanh cốc bắt đầu ngân lên."); banner("🌙 Trăng nhuốm tím...", "#e0b0ff"); vignette("rgba(120,40,200,.45)", true, true);
      const camps = [], shard = new THREE.OctahedronGeometry(0.28).scale(0.6, 1.6, 0.6), shardM = new THREE.MeshBasicMaterial({ color: 0xc07aff, toneMapped: false });
      let t = 0, phase = 0, killed = 0;
      const onKill = (u) => { if (u.moonGolem) { killed++; const R = ctx.rpg; if (R?.state) { R.state.pend = R.state.pend ?? {}; R.state.pend.spirit = (R.state.pend.spirit ?? 0) + 2; } ctx.notify("💎 Thạch tinh vỡ: +2 linh thạch"); } };
      ctx.combat.hooks.kill.push(onKill);
      return {
        update(dt) {
          t += dt;
          if (phase === 0) {
            sky.set(t / 8);
            if (t > 8) {
              phase = 1; t = 0; banner("🌙 ĐÊM TRĂNG TÍM - Thạch tinh thức giấc!", "#e0b0ff"); vignette("", false);
              const P = heroPos(ctx), list = (spots?.() ?? []).filter(([x, z]) => { const d = Math.hypot(x - P.x, z - P.z); return d > 25 && d < 90; }).sort(() => Math.random() - 0.5);
              for (let i = 0; i < 3; i++) {
                const [x, z] = list[i] ?? [P.x + Math.cos(i * 2.1) * rnd(30, 50), P.z + Math.sin(i * 2.1) * rnd(30, 50)];
                camps.push(tempCamp(ctx, { x, z, r: 5, depth: 0.5, name: "Thạch tinh trăng tím", realm: realmFor(ctx.rpg, 1), members: kinds }));
              }
            }
            return true;
          }
          for (const c of camps) if (c.built && !c.decor) {                // gắn tinh thể tím lên vai / lưng Thạch tinh
            c.decor = true;
            for (const u of c.units) {
              u.moonGolem = true; u.name = "Thạch tinh " + (u.name ?? "");
              const h = u.h ?? 2;
              for (let s = 0; s < 4; s++) { const m = new THREE.Mesh(shard, shardM); m.position.set(rnd(-0.35, 0.35), h * rnd(0.6, 0.95), rnd(-0.35, 0.1)); m.rotation.set(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6)); u.root.add(m); }
            }
          }
          if (phase === 1 && t > 100) { phase = 2; t = 0; ctx.notify(`🌙 Trăng tím lặn${killed ? ` - đã hạ ${killed} Thạch tinh` : ""}`); }
          if (phase === 2) { sky.set(1 - t / 8); return t < 8; }
          return true;
        },
        end() {
          sky.set(0); vignette("", false);
          const i = ctx.combat.hooks.kill.indexOf(onKill); if (i >= 0) ctx.combat.hooks.kill.splice(i, 1);
          for (const c of camps) { for (const u of c.units) if (u.hp > 0 && !u.dead) ctx.combat.kill(u, null); dropCamp(ctx, c); }
        },
      };
    } }),

  // ẢO ẢNH SƯƠNG HỒ (Tử Vân Cốc): sương dày đặc, 1 bầy quái trước mặt tướng - chỉ 1 con thật (lấp lánh); ảo ảnh trúng đòn là tan, đánh yếu
  mirage: ({ kind = "alien", n = 5, weight = 1, near = null } = {}) => ({ id: "mirage", vi: "Ảo ảnh sương hồ",
    weight, can: (ctx) => !near || near(heroPos(ctx)),
    start(ctx) {
      const sky = skyTint(ctx.stage.scene, 0xc8c0d8, { fogFar: 110, dim: 0.9 });
      ctx.notify("🌫 Sương trên mặt hồ dâng lên dày đặc... có bóng gì đó di chuyển trong sương."); banner("🌫 Sương hồ dâng lên...", "#e8e0ff");
      let t = 0, phase = 0, camp = null, real = null, spark = null, popped = 0;
      const sparkTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "#fff"); gr.addColorStop(0.3, "#e8d0ff"); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const tx = new THREE.CanvasTexture(c); return tx; })();
      const onHitIllusion = (u) => {                                   // ảo ảnh trúng đòn: tan thành sương
        if (!u.illusion || u.dead) return;
        u.illusion = false; popped++; ctx.combat.kill(u, null); u.root.visible = false;
        if (popped === 1) ctx.notify("💨 Chỉ là ảo ảnh! Tìm con có ánh lấp lánh...");
      };
      return {
        update(dt) {
          t += dt;
          if (phase === 0) {
            sky.set(t / 5);
            if (t > 5) {
              phase = 1; t = 0;
              const P = heroPos(ctx), H = ctx.party?.cur?.root, a = (H?.rotation.y ?? 0) + Math.PI / 2, x = P.x + Math.cos(a) * 16, z = P.z - Math.sin(a) * 16;
              camp = tempCamp(ctx, { x, z, r: 4, depth: 0.5, name: "Bóng trong sương", realm: realmFor(ctx.rpg, 1), members: [[kind, n]] });
              banner("🌫 ẢO ẢNH! Chỉ 1 con là thật", "#e8e0ff");
            }
            return true;
          }
          if (phase === 1 && camp.built && !real) {
            const U = camp.units.filter((u) => u.hp > 0);
            real = U[(Math.random() * U.length) | 0];
            for (const u of U) if (u !== real) { u.illusion = true; u.dmgMul = (u.dmgMul ?? 1) * 0.3; u.maxHp = u.hp = Math.max(1, Math.round(u.hp * 0.15)); u.onDamaged = () => onHitIllusion(u); }
            spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
            spark.position.y = (real.h ?? 2) * 0.75; real.root.add(spark);
          }
          if (spark) { const s = 0.5 + Math.abs(Math.sin(t * 5)) * 0.6; spark.scale.set(s, s, 1); spark.material.rotation = t; }
          if (real) for (const u of camp.units) if (u.illusion && u.hp < u.maxHp) onHitIllusion(u);   // ảo ảnh bị đánh trúng (máu tụt) -> tan
          if (real && (real.dead || real.hp <= 0) && phase === 1) {
            phase = 2; t = 0;
            for (const u of camp.units) if (u.illusion) { u.illusion = false; ctx.combat.kill(u, null); u.root.visible = false; }
            const L = ctx.rpg?.L ?? 0; reward(ctx, { gold: 30 + L * 8, xp: 0, why: "phá ảo ảnh sương hồ" });
            banner("✨ Ảo ảnh tan biến!", "#e8e0ff"); ctx.notify(`✨ Phá ảo ảnh: +${30 + L * 8} 💰${popped ? ` (đánh nhầm ${popped} ảo ảnh)` : " - không nhầm lần nào!"}`);
          }
          if (phase === 1 && t > 150) { phase = 2; t = 0; ctx.notify("🌫 Sương tan - bầy bóng ma biến mất vào hồ"); for (const u of camp?.units ?? []) if (u.hp > 0) { ctx.combat.kill(u, null); u.root.visible = false; } }
          if (phase === 2) { sky.set(1 - t / 6); return t < 6; }
          return true;
        },
        end() { sky.set(0); spark?.removeFromParent(); if (camp) dropCamp(ctx, camp); },
      };
    } }),
  // ===== ĐỢT 2 (2026-11-28) =====
  // DÂN BỊ BẮT (Hẻm Nanh Heo): tiếng kêu cứu (chỉ nói hướng so với máy quay), 1 người dân bị trói giữa toán heo canh ở xa 50-140 m dọc lòng hẻm.
  //   Hạ hết heo canh rồi tới sát cởi trói -> người dân đi theo tướng; giữa đường có heo truy đuổi nhắm vào người dân. Đưa về gần cổng (home) -> thưởng; dân ngã -> thất bại
  escort: ({ spots = null, home = null, kinds = [["warrior", 2], ["villager", 2]], weight = 1 } = {}) => ({ id: "escort", vi: "Dân bị bắt", weight,
    can: () => !!home,
    start(ctx) {
      const P = heroPos(ctx), S = getSamples("static/vq/sfx/");
      const cand = (spots?.() ?? []).filter(([x, z]) => { const d = Math.hypot(x - P.x, z - P.z); return d > 50 && d < 140 && Math.hypot(x - home.x, z - home.z) > 70; });
      let [cx, cz] = cand.length ? cand[(Math.random() * cand.length) | 0] : [P.x + rnd(-50, 50), P.z + rnd(-50, 50)];
      cx += rnd(-6, 6); cz += rnd(-6, 6);
      for (let i = 0; i < 16 && ctx.nav?.isBlocked(cx, cz); i++) { cx += rnd(-5, 5); cz += rnd(-5, 5); }
      ctx.notify(`🆘 Có tiếng kêu cứu vọng lại từ ${sideOf(ctx, cx, cz)}... hình như có người bị bắt.`); banner("🆘 Có tiếng kêu cứu...", "#ffe0a0");
      S.play("die", { vol: 0.35, pitch: 1.5 });
      let man = null, rope = null, unit = null, phase = 0, t = 0, waveT = 20, wave = null, saidWait = false, callT = 9;
      import("../../lib3d/characters.js").then(({ makePerson }) => {
        man = makePerson({ seed: 7 + ((Math.random() * 50) | 0), shirt: 0x8a6d4a, pants: 0x4a3a2a });
        man.userData.setPose?.("sitLow");
        man.position.set(cx, ctx.heightAt(cx, cz), cz); ctx.stage.scene.add(man);
        rope = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb08a50 }));
        rope.position.y = 0.55; man.add(rope);
      }).catch((e) => console.warn("Dân bị bắt: không dựng được người", e));
      const camp = tempCamp(ctx, { x: cx + 3, z: cz + 2, r: 4, depth: 0.4, name: "Toán heo bắt người", realm: realmFor(ctx.rpg, 1), members: kinds });
      const faceTo = (o, x, z) => { o.rotation.y = Math.atan2(-(z - o.position.z), x - o.position.x); };   // người dựng code nhìn +X
      return {
        dbg: () => ({ phase, cx: Math.round(cx), cz: Math.round(cz), unit: !!unit, hp: unit ? Math.round(unit.hp) : null }),
        update(dt) {
          t += dt; man?.userData.update?.(dt, t);
          const H = heroPos(ctx);
          if (phase === 0) {
            if (!man) return true;
            if ((callT -= dt) <= 0) { callT = rnd(10, 16); if (Math.hypot(H.x - cx, H.z - cz) < 110) ctx.notify(`🆘 "Cứu với!" - tiếng kêu từ ${sideOf(ctx, cx, cz)}`); }
            const guards = camp.built && camp.units.some((u) => u.hp > 0 && !u.dead), d = Math.hypot(H.x - cx, H.z - cz);
            if (d < 3.2 && guards && !saidWait) { saidWait = true; ctx.notify("⚔️ Hạ hết bọn heo canh rồi mới cởi trói được!"); }
            if (d < 3.2 && camp.built && !guards) {                       // cởi trói -> đi theo tướng
              phase = 1; rope?.removeFromParent(); man.userData.setPose?.("stand");
              unit = ctx.units.add(man, { kind: "person", owner: "player", name: "Dân làng bị bắt", icon: "🧑", hp: 220 + (ctx.rpg?.L ?? 0) * 25, radius: 0.35, speed: 4.6 });
              unit.held = true; unit.h = 1.75; unit.escort = true;
              banner("🙏 Đã cởi trói! Đưa người dân về cổng", "#ffe0a0"); ctx.notify("🙏 \"Cảm ơn ân nhân! Xin đưa tôi về cổng với, bọn heo sẽ đuổi theo đấy...\"");
            }
            if (t > 320) { ctx.notify("🆘 Tiếng kêu cứu đã tắt... bọn heo giải người đi mất rồi."); return false; }
            return true;
          }
          if (phase === 1) {
            if (!unit || unit.dead || unit.hp <= 0) { banner("💀 Người dân đã ngã xuống...", "#ff9a8a"); ctx.notify("💀 Không bảo vệ được người dân."); phase = 2; t = 0; return true; }
            const M = man.position, Hr = ctx.party?.cur?.root, back = Hr ? Hr.rotation.y : 0;   // đứng sau lưng tướng ~2 m
            const tx = H.x - Math.sin(back) * 2, tz = H.z - Math.cos(back) * 2, dx = tx - M.x, dz = tz - M.z, d = Math.hypot(dx, dz);
            if (d > 40) { M.set(tx, ctx.heightAt(tx, tz), tz); }
            else if (d > 0.6) { const sp = Math.min(6, 2 + d * 1.2) * dt; const nx = M.x + (dx / d) * sp, nz = M.z + (dz / d) * sp; if (!ctx.nav?.isBlocked(nx, nz)) { M.x = nx; M.z = nz; } faceTo(man, tx, tz); man.userData.setPose?.("walk"); }
            else { man.userData.setPose?.("stand"); faceTo(man, H.x, H.z); }
            M.y = ctx.heightAt(M.x, M.z) + (man.userData.legLen ?? 0.95);   // gốc người dựng code ở hông: đứng thì nâng bằng chiều dài chân
            if (!wave && (waveT -= dt) <= 0) {                        // heo truy đuổi: hiện sau lưng đoàn, nhắm người dân
              const a = Math.atan2(M.z - home.z, M.x - home.x), x = M.x + Math.cos(a) * 24, z = M.z + Math.sin(a) * 24;
              wave = tempCamp(ctx, { x, z, r: 3, depth: 0.35, name: "Heo truy đuổi", realm: realmFor(ctx.rpg, 1), members: [["warrior", 2], ["villager", 1]] });
              banner("🐗 Bọn heo đuổi theo! Bảo vệ người dân!", "#ff9a7a"); S.play("roar", { vol: 0.9 });
            }
            if (wave?.built && !wave.aimed) { wave.aimed = true; for (const u of wave.units) u.target = unit; }
            if (Math.hypot(M.x - home.x, M.z - home.z) < 16) {
              phase = 2; t = 0; const L = ctx.rpg?.L ?? 0, g = 70 + L * 14;
              reward(ctx, { gold: g, spirit: 2, why: "cứu người dân" }); banner("🏠 Người dân đã về tới cổng an toàn!", "#ffe0a0");
              ctx.notify(`🏠 "Ơn này không bao giờ quên!" - người dân biếu ${g} 💰 + 2 linh thạch`);
              ctx.units.remove(unit); unit = null; ctx.stage.scene.add(man); man.userData.setPose?.("wave");
            }
            return t < 600;
          }
          return t < 4;                                                // phase 2: vẫy tay chào rồi đi
        },
        end() { if (unit) ctx.units.remove(unit); man?.removeFromParent(); dropCamp(ctx, camp); if (wave) dropCamp(ctx, wave); },
      };
    } }),

  // HANG DUNG NHAM ẨN (Hẻm Nanh Heo): khói nóng bốc lên từ 1 khe nứt ở xa 30-80 m (cột khói thấy từ xa, không báo bản đồ).
  //   Đứng trên khe nứt 2,5 s -> đất nứt toác, miệng hang dung nham trồi lên, lính giữ hang xông ra; dẹp xong: Hoả Tinh Thạch + vàng. 200 s không tới -> khe nguội, khép lại
  lavacave: ({ spots = null, kinds = [["warrior", 2], ["chief", 1]], weight = 1 } = {}) => ({ id: "lavacave", vi: "Hang dung nham ẩn", weight,
    start(ctx) {
      const P = heroPos(ctx), S = getSamples("static/vq/sfx/"), scene = ctx.stage.scene;
      const cand = (spots?.() ?? []).filter(([x, z]) => { const d = Math.hypot(x - P.x, z - P.z); return d > 30 && d < 90; });
      let [cx, cz] = cand.length ? cand[(Math.random() * cand.length) | 0] : [P.x + rnd(-50, 50), P.z + rnd(-50, 50)];
      cx += rnd(-10, 10); cz += rnd(-10, 10);
      for (let i = 0; i < 16 && ctx.nav?.isBlocked(cx, cz); i++) { cx += rnd(-5, 5); cz += rnd(-5, 5); }
      const gy = ctx.heightAt(cx, cz), g = new THREE.Group(); g.position.set(cx, gy, cz); scene.add(g);
      const hot = new THREE.MeshBasicMaterial({ color: 0xff5a10, toneMapped: false });
      for (let i = 0; i < 7; i++) { const L = rnd(1.2, 2.6), a = i * 0.9 + rnd(-0.2, 0.2), m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, rnd(0.08, 0.16)), hot); m.position.set(Math.cos(a) * L / 2, 0.04, -Math.sin(a) * L / 2); m.rotation.y = a; g.add(m); }
      const glow = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.position.y = 0.06; g.add(glow);
      const smokeTex = softTex("#ffffff"), smoke = [];
      for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x6a5a50, transparent: true, depthWrite: false, opacity: 0 })); g.add(s); smoke.push({ s, t: i / 14 }); }
      ctx.notify(`♨ Hơi nóng hầm hập bốc lên từ ${sideOf(ctx, cx, cz)}... mùi lưu huỳnh nồng nặc.`); banner("♨ Mùi lưu huỳnh...", "#ffb07a");
      let phase = 0, t = 0, dig = 0, camp = null, said = false; const picks = [], rocks = [];
      return {
        dbg: () => ({ phase, cx: Math.round(cx), cz: Math.round(cz), dig: dig.toFixed(1) }),
        update(dt) {
          t += dt;
          for (const o of smoke) { o.t = (o.t + dt * (phase === 1 ? 0.35 : 0.22)) % 1; const k = o.t; o.s.position.set(Math.sin(k * 9 + o.t) * 0.6 * k, 0.5 + k * (phase === 1 ? 16 : 11), Math.cos(k * 7) * 0.6 * k); const sz = 1 + k * 4; o.s.scale.set(sz, sz, 1); o.s.material.opacity = Math.sin(k * Math.PI) * 0.55; }
          glow.material.opacity = 0.35 + Math.sin(t * 3) * 0.15;
          const H = heroPos(ctx), d = Math.hypot(H.x - cx, H.z - cz);
          if (phase === 0) {
            if (d < 3.5) { dig += dt; if (!said) { said = true; ctx.notify("♨ Khe nứt nóng rực dưới chân... đứng yên để mở ra!"); } if (Math.random() < 0.3) ctx.party?.cam?.shake?.(0.06); }
            else dig = Math.max(0, dig - dt);
            if (dig > 2.5) {                                           // nứt toác: miệng hang trồi lên + lính giữ hang
              phase = 1; t = 0; banner("🔥 HANG DUNG NHAM! Lính giữ hang xông ra!", "#ff9a6a"); S.play("explosion", { vol: 1, pitch: 0.7 }); ctx.party?.cam?.shake?.(0.3);
              const rm = new THREE.MeshStandardMaterial({ color: 0x2a2220, roughness: 1, flatShading: true });
              for (let i = 0; i < 5; i++) { const a = Math.PI * 0.15 + i * Math.PI * 0.175, m = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(1.1, 1.7), 0), rm); m.position.set(Math.cos(a) * 3.2, -2, -Math.sin(a) * 3.2 - 1); g.add(m); rocks.push({ m, y: rnd(0.4, 1.6) + (i === 2 ? 1.6 : 0) }); }
              glow.scale.setScalar(2.2);
              camp = tempCamp(ctx, { x: cx, z: cz - 4, r: 4, depth: 0.55, name: "Lính giữ hang dung nham", realm: realmFor(ctx.rpg, 2), members: kinds.filter(([k]) => k !== "chief"), boss: kinds.some(([k]) => k === "chief") ? ["chief", { name: "Hoả Đồn trưởng" }] : null });
              ctx.combat.dust?.(new THREE.Vector3(cx, gy, cz), 6);
            }
            if (t > 200) { ctx.notify("♨ Khe nứt nguội dần rồi khép lại..."); return false; }
            return true;
          }
          for (const r of rocks) r.m.position.y += (r.y - r.m.position.y) * Math.min(1, dt * 3);
          if (phase === 1 && camp.built && !camp.units.some((u) => u.hp > 0 && !u.dead)) {
            phase = 2; t = 0; const L = ctx.rpg?.L ?? 0, gold = 50 + L * 12;
            reward(ctx, { gold, why: "dẹp hang dung nham" }); banner("💎 Hang dung nham: Hoả Tinh Thạch lấp lánh!", "#ffb07a");
            ctx.notify(`💰 Rương trong hang: ${gold} 💰 - nhặt Hoả Tinh Thạch quanh miệng hang!`);
            for (let i = 0; i < 3; i++) { const a = i * 2.1, x = cx + Math.cos(a) * 2.5, z = cz + Math.sin(a) * 2.5; picks.push(pickup(ctx, x, z, { color: 0xff7a2a, ttl: 90, onTake: () => { reward(ctx, { item: "hoatinh", why: "hang dung nham" }); ctx.notify("🔥 Nhặt được Hoả Tinh Thạch!"); } })); }
          }
          if (phase === 1 && t > 420) return false;
          if (phase === 2) { for (let i = picks.length - 1; i >= 0; i--) if (picks[i].update(dt) === false) picks.splice(i, 1); return picks.length > 0 && t < 90; }
          return true;
        },
        end() { g.removeFromParent(); picks.forEach((p) => p.remove()); if (camp) dropCamp(ctx, camp); },
      };
    } }),

  // CÁ CHÉP VƯỢT THÁC (Tử Vân Cốc, gần chân thác): ~70 s cá chép vàng nhảy từ hồ lên - con trượt thác rơi xuống chỗ có vòng vàng báo trước;
  //   đứng trong vòng lúc cá rơi là bắt được. Cuối cùng 1 con vượt được thác hoá rồng bay lên. Thưởng theo số cá bắt được
  koi: ({ base = null, top = null, level = 0, weight = 1 } = {}) => ({ id: "koi", vi: "Cá chép vượt thác", weight,
    can: (ctx) => !!base && Math.hypot(heroPos(ctx).x - base.x, heroPos(ctx).z - base.z) < 130,
    start(ctx) {
      const S = getSamples("static/vq/sfx/"), scene = ctx.stage.scene;
      ctx.notify("🐟 Mặt nước dưới chân thác lấp lánh ánh vàng... cá chép đang vượt thác!"); banner("🐟 Cá chép vượt thác!", "#ffe27a");
      const body = new THREE.SphereGeometry(0.32, 12, 8).scale(1.9, 0.75, 0.6), tail = new THREE.ConeGeometry(0.28, 0.5, 6).rotateZ(Math.PI / 2).translate(-0.75, 0, 0);
      const gold = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff8a00, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 });
      const mkFish = (s = 1) => { const o = new THREE.Group(); o.add(new THREE.Mesh(body, gold), new THREE.Mesh(tail, gold)); o.scale.setScalar(s); scene.add(o); return o; };
      const fish = [], wY = (x, z) => Math.max(ctx.heightAt(x, z), level);
      let t = 0, next = 2, caught = 0, phase = 0, big = null, flare = null;
      return {
        dbg: () => ({ phase, caught, fish: fish.length, land: fish.map((F) => [+F.lx.toFixed(1), +F.lz.toFixed(1)]) }),
        update(dt) {
          t += dt;
          const H = heroPos(ctx), near = Math.hypot(H.x - base.x, H.z - base.z) < 50;
          if (phase === 0) {
            if ((next -= dt) <= 0 && t < 70) {
              next = rnd(1.1, 1.8);
              const ox = base.x + rnd(-8, 8), oz = base.z + rnd(-8, 8), a = Math.random() * Math.PI * 2, r = rnd(1.5, 6);
              const lx = near ? H.x + Math.cos(a) * r : base.x + Math.cos(a) * rnd(6, 16), lz = near ? H.z + Math.sin(a) * r : base.z + Math.sin(a) * rnd(6, 16);
              const dur = 1.35; ctx.TG.circle(lx, lz, 1.4, dur, { color: 0xffd040 });
              fish.push({ o: mkFish(), ox, oy: wY(ox, oz), oz, lx, ly: wY(lx, lz), lz, t: 0, dur, h: 4 + Math.hypot(lx - ox, lz - oz) * 0.12 });
            }
            if (t > 70 || caught >= 6) {                               // con cuối vượt thác
              phase = 1; t = 0; big = mkFish(2.2); banner(caught >= 6 ? "🐉 Cá chép sắp hoá rồng!" : "🐟 Một con cá chép đang vượt thác...", "#ffe27a");
            }
          } else if (phase === 1) {
            const k = Math.min(1, t / 3.5), x = base.x + (top.x - base.x) * k, z = base.z + (top.z - base.z) * k, y = level + (top.y - level) * k + Math.sin(k * Math.PI) * 4;
            big.position.set(x, y, z); big.rotation.z = Math.PI / 2.6; big.rotation.y = Math.atan2(-(top.z - base.z), top.x - base.x);
            if (k >= 1) {                                               // hoá rồng: luồng sáng vàng bay vút lên trời
              phase = 2; t = 0; big.removeFromParent();
              flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex("#ffe8a0"), color: 0xffd060, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
              flare.position.set(top.x, top.y, top.z); scene.add(flare); S.play("ultimate", { vol: 0.8 });
              const L = ctx.rpg?.L ?? 0, gg = 15 * caught + L * 4, xp = 40 * caught;
              banner("🐉 CÁ CHÉP HOÁ RỒNG!", "#ffe27a");
              if (caught) reward(ctx, { gold: gg, xp, spirit: caught >= 6 ? 3 : 0, why: "cá chép vượt thác" });
              ctx.notify(caught ? `🐉 Long Môn ban phúc: bắt được ${caught} cá chép -> +${gg} 💰, +${xp} tu vi${caught >= 6 ? ", +3 linh thạch" : ""}` : "🐉 Cá chép hoá rồng bay đi... lần sau hãy đứng vào vòng vàng để bắt cá!");
            }
          } else {
            flare.position.y += dt * 18; const s = 6 + t * 6; flare.scale.set(s * 0.5, s, 1); flare.material.opacity = Math.max(0, 1 - t / 3);
            if (t > 3) { flare.removeFromParent(); return false; }
          }
          for (let i = fish.length - 1; i >= 0; i--) {
            const F = fish[i]; F.t += dt; const k = Math.min(1, F.t / F.dur), o = F.o;
            const x = F.ox + (F.lx - F.ox) * k, z = F.oz + (F.lz - F.oz) * k, y = F.oy + (F.ly - F.oy) * k + Math.sin(k * Math.PI) * F.h;
            o.position.set(x, y + 0.2, z); o.rotation.y = Math.atan2(-(F.lz - F.oz), F.lx - F.ox); o.rotation.z = (0.5 - k) * 1.6; o.children[1].rotation.y = Math.sin(F.t * 25) * 0.4;
            if (k >= 1) {
              fish.splice(i, 1); o.removeFromParent();
              if (Math.hypot(H.x - F.lx, H.z - F.lz) < 1.9) { caught++; S.play("coin", { vol: 0.7 }); ctx.combat.popText?.(new THREE.Vector3(F.lx, F.ly + 2.2, F.lz), `🐟 +1 (${caught})`, "#ffe27a"); }
              else ctx.combat.dust?.(new THREE.Vector3(F.lx, F.ly, F.lz), 0.8);
            }
          }
          return true;
        },
        end() { fish.forEach((F) => F.o.removeFromParent()); big?.removeFromParent(); flare?.removeFromParent(); },
      };
    } }),

  // THỤ LINH LANG THANG (Tử Vân Cốc): cây thần khổng lồ hiền lành đi dạo qua thung, để lại hạt linh mộc phát sáng (nhặt: hồi máu + linh thạch).
  //   Không đánh thì nó đi qua rồi chìm vào đất (~4 phút) · đánh nó -> nổi giận thành trùm (chiêu Người cây), hạ được thưởng lớn
  wanderer: ({ ok = () => true, weight = 1 } = {}) => ({ id: "wanderer", vi: "Thụ Linh lang thang", weight,
    start(ctx) {
      const P = heroPos(ctx), S = getSamples("static/vq/sfx/");
      let x = P.x, z = P.z;
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = rnd(55, 85); x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r; if (ok(x, z) && !ctx.nav?.isBlocked(x, z)) break; }
      ctx.notify(`🌳 Mặt đất rung nhẹ theo từng bước chân khổng lồ... từ ${sideOf(ctx, x, z)}.`); banner("🌳 Bước chân khổng lồ...", "#b8f0a0");
      const camp = tempCamp(ctx, { x, z, r: 2, depth: 0.9, name: "Thụ Linh lang thang", realm: realmFor(ctx.rpg, 2), members: [], boss: ["treeman", { name: "Thụ Linh lang thang", scale: 1.5 }] });
      let u = null, hp0 = 0, angry = false, t = 0, wpT = 0, seedT = 4, gone = false, paid = false;
      const picks = [];
      const onKill = (v) => {
        if (v !== u || paid || gone) return; paid = true;
        const L = ctx.rpg?.L ?? 0, g = 160 + L * 25;
        reward(ctx, { gold: g, spirit: 6, item: "hoatinh", why: "hạ Thụ Linh" }); banner("🌳 Thụ Linh đổ xuống - linh mộc rơi đầy đất", "#b8f0a0");
        ctx.notify(`🌳 Hạ Thụ Linh lang thang: +${g} 💰, +6 linh thạch, Hoả Tinh Thạch`);
      };
      ctx.combat.hooks.kill.push(onKill);
      return {
        dbg: () => ({ built: !!u, angry, paid, gone, picks: picks.length, x: u ? Math.round(u.root.position.x) : null, z: u ? Math.round(u.root.position.z) : null }),
        update(dt) {
          t += dt;
          if (!u) {
            if (camp.built && camp.units[0]) {                           // tách khỏi trại (lairs thôi điều khiển) -> phe hoang dã: chỉ đánh lại khi bị đánh
              u = camp.units[0]; dropCamp(ctx, camp); u.owner = "wild"; u.target = null; hp0 = u.hp; u.speed = Math.min(u.speed ?? 2, 1.6);
            }
            return t < 120;
          }
          if (paid || u.dead || u.hp <= 0) { for (let i = picks.length - 1; i >= 0; i--) if (picks[i].update(dt) === false) picks.splice(i, 1); return picks.length > 0; }
          if (!angry && u.hp < hp0 - 1) {                                 // bị đánh: nổi giận - về lại trại tạm (lairs: chiêu Người cây, đuổi đánh)
            angry = true; u.owner = "enemy"; camp.x = u.root.position.x; camp.z = u.root.position.z; u.home = [camp.x, camp.z];
            ctx.lairs.camps.push(camp); u.target = heroUnit(ctx); u.speed = 2.6;
            banner("😡 THỤ LINH NỔI GIẬN!", "#ff9a7a"); S.play("roar", { vol: 1, pitch: 0.6 });
          }
          if (!angry) {
            if ((wpT -= dt) <= 0) {                                     // đi dạo: điểm mới 25-45 m mỗi ~15 s
              wpT = rnd(12, 18); const p = u.root.position;
              for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, r = rnd(25, 45), nx = p.x + Math.cos(a) * r, nz = p.z + Math.sin(a) * r; if (ok(nx, nz) && !ctx.nav?.isBlocked(nx, nz)) { ctx.units.moveTo([u], new THREE.Vector3(nx, 0, nz)); break; } }
            }
            if ((seedT -= dt) <= 0) {                                    // hạt linh mộc rơi sau bước chân
              seedT = rnd(6, 9); const p = u.root.position;
              picks.push(pickup(ctx, p.x + rnd(-2, 2), p.z + rnd(-2, 2), { color: 0x7aff6a, ttl: 80, onTake: () => {
                const h = ctx.party?.cur?.unit; if (h) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.12);
                reward(ctx, { spirit: 1, why: "hạt linh mộc" }); ctx.notify("🌱 Hạt linh mộc: hồi 12% máu, +1 linh thạch"); } }));
            }
            if (t > 260 && !gone) {                                      // đi qua rồi chìm vào đất
              gone = true; ctx.notify("🌳 Thụ Linh chậm rãi chìm vào lòng đất..."); ctx.units.remove(u);
            }
          }
          for (let i = picks.length - 1; i >= 0; i--) if (picks[i].update(dt) === false) picks.splice(i, 1);
          if (gone) return picks.length > 0;
          return t < 900;
        },
        end() {
          const i = ctx.combat.hooks.kill.indexOf(onKill); if (i >= 0) ctx.combat.hooks.kill.splice(i, 1);
          picks.forEach((p) => p.remove()); dropCamp(ctx, camp);
          if (u && !u.dead && u.hp > 0 && !gone) ctx.units.remove(u);
        },
      };
    } }),
};
