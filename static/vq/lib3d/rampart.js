// Lối đi trên tường thành: quân leo bậc thang lên mặt tường, đi dọc tường, đứng gác; xuống bậc thang rồi đi tiếp dưới đất.
// Mỗi bức tường thẳng (nhiều đoạn "wall" của build.js nối nhau) là 1 khúc; bậc thang đặt sát mặt trong tường, -z của bậc quay vào tường.
//   import { createRampart } from "./lib3d/rampart.js";
//   const rp = createRampart({ units, heightAt, wallH: (lv) => cao, wallT: (lv) => dày, minLevel: 2 });
//   rp.addSection({ a: [x, z], b: [x, z], segs: [đoạn tường], inward: [nx, nz] })   -> khúc tường (inward: hướng vào làng)
//   rp.addSection({ pts: [[x, z], ...], segs, inward: (x, z) => [nx, nz] })   -> khúc tường GẤP KHÚC (vòng tường cong: đi dọc qua từng đỉnh)
//   rp.addStairs(u)                -> bậc thang (quân "building" build.js, gốc ở giữa ô 9 x 2 m) gắn vào khúc tường gần nhất
//   rp.snapStairs(x, z) -> { x, z, rot, ok }   chỗ đặt bậc thang hút vào mặt trong khúc tường gần chuột (build.js: BUILDINGS.stairs.snap)
//   rp.sectionOf(wallUnit) · rp.walkable(sec) (mọi đoạn đủ cấp, còn đứng) · rp.isOn(u)
//   rp.up(list, sec, point)        -> đi tới chân bậc thang gần nhất, leo, đi dọc tường tới chỗ bấm (đứng dàn hàng dọc tường)
//   rp.down(list, then(u))         -> xuống bậc thang gần nhất; xuống tới đất thì gọi then(u) (vd ra lệnh tiếp)
//   rp.stairsH() -> độ cao bậc thang hiện tại · rp.refresh(make) -> dựng lại hình bậc thang khi tường lên cấp
//   rp.update() mỗi khung hình
// Quân trên tường dùng u.lane (units.js): bỏ qua lưới đường đi, chỉ đi trong mặt tường + bậc thang + chiếu nghỉ (đứng ngoài thì được đi vào).
import { THREE } from "../../lib3d/core.js";

export const STAIRS = { L: 9, w: 2, off: 3.1, land: 1.6 };       // dài, rộng, tâm bậc cách tim tường, chiếu nghỉ
const V = (x, z) => new THREE.Vector3(x, 0, z);

export function createRampart({ units, heightAt, wallH, wallT, minLevel = 2 }) {
  const sections = [], stairs = [];
  const runOf = (H) => Math.min(STAIRS.L - STAIRS.land, H / 0.62);   // như stoneStairs (kientruc.js)
  const levelOf = (sec) => Math.min(...sec.segs.map((s) => s.level));
  const walkable = (sec) => sec.segs.every((s) => !s.dead && !s.site && s.level >= minLevel);
  // khúc tường = đường gấp khúc sec.L[i] = { x, z, ux, uz, nx, nz, len, s0 } (tường thẳng: 1 đoạn)
  const along = (sec, x, z) => {                                       // [dọc, ngang (+ vào làng)] theo đoạn gần nhất
    let best = null, bd = Infinity;
    for (const g of sec.L) {
      const dx = x - g.x, dz = z - g.z, t = dx * g.ux + dz * g.uz, l = dx * g.nx + dz * g.nz;
      const tc = Math.min(g.len, Math.max(0, t)), d = Math.hypot(t - tc, l);
      if (d < bd) { bd = d; best = [g.s0 + (sec.L.length === 1 ? t : tc), l]; }
    }
    return best;
  };
  const legAt = (sec, s) => sec.L.find((g) => s <= g.s0 + g.len) ?? sec.L[sec.L.length - 1];
  const at = (sec, s, lat = 0) => { const g = legAt(sec, s), t = s - g.s0; return [g.x + g.ux * t + g.nx * lat, g.z + g.uz * t + g.nz * lat]; };
  // đường đi dọc mặt tường từ s0 tới s1: qua các đỉnh gấp ở giữa (khỏi cắt chéo ra ngoài mặt tường)
  const route = (sec, s0, s1) => { const v = sec.L.slice(1).map((g) => g.s0).filter((c) => (c - s0) * (c - s1) < 0); if (s1 < s0) v.reverse(); return v.map((c) => { const [x, z] = at(sec, c); return V(x, z); }); };
  const segAt = (sec, s) => { let best = sec.segs[0], bd = Infinity; for (const g of sec.segs) { const [gs] = along(sec, g.root.position.x, g.root.position.z), d = Math.abs(gs - s); if (d < bd) { bd = d; best = g; } } return best; };
  const topAt = (sec, s) => { const g = segAt(sec, s); return g.root.position.y + wallH(g.level) + 0.12; };

  // toạ độ trong bậc thang: lx dọc dốc (lên về +x), lz ngang (-z: phía tường)
  const local = (st, x, z) => { const P = st.u.root.position, r = st.u.root.rotation.y, dx = x - P.x, dz = z - P.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; };
  const world = (st, lx, lz) => { const P = st.u.root.position, r = st.u.root.rotation.y; return V(P.x + lx * Math.cos(r) + lz * Math.sin(r), P.z - lx * Math.sin(r) + lz * Math.cos(r)); };
  const geo = (st) => { const H = wallH(levelOf(st.sec)), run = runOf(H), x1 = STAIRS.L / 2 - STAIRS.land; return { H, run, x1 }; };
  const foot = (st) => { const { run, x1 } = geo(st); return world(st, x1 - run - 1.6, 0); };
  const landing = (st) => world(st, STAIRS.L / 2 - STAIRS.land / 2, 0);
  const rampTop = (st) => world(st, geo(st).x1 - 0.8, 0);                 // đầu dốc: xuống thì qua đây rồi mới đi thẳng xuống (khỏi cắt góc)
  const onWall = (st) => world(st, STAIRS.L / 2 - STAIRS.land / 2, -STAIRS.off);
  const inStairs = (st, x, z) => {
    const [lx, lz] = local(st, x, z), { run, x1 } = geo(st), hw = STAIRS.w / 2 - 0.1;
    if (lx > x1 - run - 3.5 && lx < STAIRS.L / 2 - 0.2 && Math.abs(lz) < hw) return true;                     // dốc bậc + chân bậc
    return lx > x1 - 1 && lx < STAIRS.L / 2 - 0.15 && lz < hw && lz > -STAIRS.off - 0.6;                        // chiếu nghỉ sang mặt tường (+ góc rẽ đầu dốc)
  };
  const stairsY = (st, x, z) => {
    const [lx, lz] = local(st, x, z), { H, run, x1 } = geo(st);
    return st.u.root.position.y + 0.05 + H * (lz < -STAIRS.w / 2 ? 1 : Math.min(1, Math.max(0, (lx - (x1 - run)) / run)));   // bên cạnh dốc phía tường: ngang chiếu nghỉ
  };

  function addSection({ a, b, pts, segs, inward }) {
    pts = pts ?? [a, b];
    const L = []; let span = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x, z] = pts[i - 1], dx = pts[i][0] - x, dz = pts[i][1] - z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const inw = typeof inward === "function" ? inward(x + dx / 2, z + dz / 2) : inward;
      const sgn = Math.sign(-uz * inw[0] + ux * inw[1]) || 1;         // pháp tuyến quay vào làng
      L.push({ x, z, ux, uz, nx: -uz * sgn, nz: ux * sgn, len, s0: span }); span += len;
    }
    const sec = { a: pts[0], b: pts[pts.length - 1], span, L, ux: L[0].ux, uz: L[0].uz, nx: L[0].nx, nz: L[0].nz, segs, stairs: [] };
    sec.inStrip = (x, z) => { const [s, l] = along(sec, x, z), hw = wallT(levelOf(sec)) / 2 - 0.4; return s > 0.4 && s < span - 0.4 && Math.abs(l) < hw; };
    sec.lane = {
      free: (x, z) => sec.inStrip(x, z) || sec.stairs.some((st) => inStairs(st, x, z)),
      height: (x, z) => { if (sec.inStrip(x, z)) return topAt(sec, along(sec, x, z)[0]); const st = sec.stairs.find((q) => inStairs(q, x, z)); return st ? stairsY(st, x, z) : heightAt(x, z); },
    };
    sections.push(sec);
    return sec;
  }
  function nearestSection(x, z, maxLat = 15) {
    let best = null, bd = Infinity;
    for (const sec of sections) {
      const [s, l] = along(sec, x, z);
      if (s < 0 || s > sec.span || Math.abs(l) > maxLat || Math.abs(l) >= bd) continue;
      bd = Math.abs(l); best = sec;
    }
    return best;
  }
  function addStairs(u) {
    const sec = nearestSection(u.root.position.x, u.root.position.z);
    if (!sec) return null;
    const st = { u, sec, s: along(sec, u.root.position.x, u.root.position.z)[0] };
    sec.stairs.push(st); stairs.push(st);
    u.onRemove = () => { sec.stairs.splice(sec.stairs.indexOf(st), 1); stairs.splice(stairs.indexOf(st), 1); };
    return st;
  }
  function snapStairs(x, z) {
    const sec = nearestSection(x, z, 25);
    if (!sec) return { x, z, rot: 0, ok: false };
    const half = STAIRS.L / 2 + 0.5, s = Math.min(sec.span - half, Math.max(half, along(sec, x, z)[0]));
    const [px, pz] = at(sec, s, STAIRS.off), g = legAt(sec, s), ok = sec.span > half * 2 && !sec.stairs.some((q) => Math.abs(q.s - s) < STAIRS.L + 0.5);
    return { x: px, z: pz, rot: Math.atan2(g.nx, g.nz), ok, s };   // +z của bậc = hướng vào làng -> -z quay vào tường
  }
  const sectionOf = (wallUnit) => sections.find((sec) => sec.segs.includes(wallUnit)) ?? null;

  // ---------- Lệnh ----------
  function up(list, sec, point) {
    if (!walkable(sec) || !sec.stairs.length) return false;
    const [s0] = along(sec, point.x, point.z), n = list.length;
    list.forEach((u, i) => {
      const k = i - (n - 1) / 2, s = Math.min(sec.span - 0.8, Math.max(0.8, s0 + k * 1.2)), [sx, sz] = at(sec, s, 0), slot = V(sx, sz);
      if (u.lane === sec.lane && u.wall) { u.path = [...route(sec, along(sec, u.root.position.x, u.root.position.z)[0], s), slot]; u.goal = slot.clone(); u.wall.stage = "on"; return; }   // đang trên khúc này: đi dọc tường
      const go = () => {
        const P = u.root.position;
        const st = sec.stairs.reduce((b, q) => { const c = foot(q).distanceTo(V(P.x, P.z)) + Math.abs(q.s - s); return !b || c < b.c ? { q, c } : b; }, null).q;
        u.wall = { sec, st, slot, s, stage: "toFoot" };
        units.goTo(u, foot(st));
        u.task = { wall: true };
      };
      if (u.lane) down([u], go); else go();
    });
    return true;
  }
  function down(list, then = null) {
    list.forEach((u) => {
      if (!u.lane || !u.wall) { then && then(u); return; }
      const sec = u.wall.sec, P = u.root.position, [s] = along(sec, P.x, P.z);
      const st = sec.stairs.find((q) => inStairs(q, P.x, P.z)) ?? sec.stairs.reduce((b, q) => (!b || Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b), null);
      if (!st) return;
      u.path = [...route(sec, s, along(sec, onWall(st).x, onWall(st).z)[0]), onWall(st), landing(st), rampTop(st), foot(st)]; u.goal = foot(st);
      u.wall = { sec, st, stage: "down", then };
      u.task = { wall: true };
    });
  }
  function update() {
    for (const u of units.list) {
      const w = u.wall;
      if (!w) continue;
      const P = u.root.position;
      if (u.dead) { u.wall = null; u.lane = null; continue; }
      if (w.stage === "toFoot") {
        if (!u.task?.wall) { u.wall = null; continue; }                // có lệnh khác chen vào (units.moveTo / stop): thôi
        if (Math.hypot(P.x - foot(w.st).x, P.z - foot(w.st).z) < 1.6) {
          u.lane = w.sec.lane;
          const ow = onWall(w.st);
          u.path = [landing(w.st), ow, ...route(w.sec, along(w.sec, ow.x, ow.z)[0], w.s ?? along(w.sec, w.slot.x, w.slot.z)[0]), w.slot.clone()]; u.goal = w.slot.clone(); u.stuck = 0;
          w.stage = "on";
        } else if (!u.path.length) units.goTo(u, foot(w.st));
      } else if (w.stage === "down" && !u.path.length) {
        u.lane = null; u.wall = null; u.task = null;
        u.ground = heightAt(P.x, P.z);
        w.then && w.then(u);
      }
    }
  }
  return {
    sections, stairs, addSection, addStairs, snapStairs, sectionOf, walkable, up, down, update,
    isOn: (u) => !!u.lane,
    stairsH: () => wallH(sections.length ? Math.max(...sections.map(levelOf)) : 1),
    refresh(make) { stairs.forEach((st) => make(st.u, wallH(levelOf(st.sec)))); },
  };
}
