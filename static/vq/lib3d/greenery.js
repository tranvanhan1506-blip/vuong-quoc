// Cây cối kiểu cảnh mẫu cổng núi (canh_mau.js): dương xỉ phủ đất + bụi 3 kiểu (shrubs.js, vẽ hàng loạt) + cây to bản nhẹ (bigtree.js).
//   import { plantGreens } from "./lib3d/greenery.js";
//   const g = plantGreens({ heightAt, slopeAt, area: [x0, x1, z0, z1], avoid: (x, z) => bool, dense: (x, z) => 0..1, trees: [[x, z, "sao"], ...] });
//   scene.add(g.group); mỗi khung: g.update(t, camera) (gió lá; dương xỉ / thân cành bụi chỉ vẽ gần máy quay: fernFar, stemFar m)
// dense: độ dày bụi / dương xỉ tại (x, z) (0 = trống, 1 = rậm như chân vách); avoid: chỗ không trồng (đường, nhà, chỗ để xây...)
// hot: [[x, z, r]] điểm nóng - dồn phần lớn lần thử vào đó (rải đều 800 m thì hầu hết rơi vào đồng trống bị bỏ)
// tile: cỡ ô (m) chia khối vẽ để bỏ qua chỗ ngoài khung hình
// size: cỡ bụi / dương xỉ (2 = to gấp đôi cảnh mẫu: máy quay RTS xa, bụi to phủ được nhiều hơn với cùng số tam giác)
// queue (buildqueue.js): dựng dần từng ô / từng cây, gần máy quay trước; onBuilt(vật) khi mỗi khối dựng xong (vd vẽ thêm bóng)
// fern / shrub: số lần thử rải (chỗ thưa bị bỏ bớt; dương xỉ nhỏ, xa không thấy -> chỉ dồn vào chỗ rậm). Dốc quá (slopeAt > 0.45) thì không mọc.
import { THREE } from "../../lib3d/core.js";
import { rng } from "../../lib3d/nature.js";
import { ferns } from "../../lib3d/scenery.js";
import { shrubs } from "../../lib3d/shrubs.js";
import { makeBigTree, treeWind } from "../../lib3d/bigtree.js";
import { realTrees, makeRealTree } from "../../lib3d/realtree.js";

export function plantGreens({ heightAt, slopeAt = () => 0, area, avoid = () => false, dense = () => 0.5, trees = [], fern = 4500, shrub = [["round", 1800], ["low", 2100], ["tall", 1000]], size = 2, seed = 11, shade = 0.8, hot = [], tile = 160, fernFar = 220, stemFar = 140, queue = null, onBuilt = () => {} } = {}) {
  const group = new THREE.Group(), [x0, x1, z0, z1] = area;
  const later = (fn, x, z) => (queue ? queue.add(fn, x, z) : fn());
  // thử 1 chỗ ngẫu nhiên: giữ lại theo độ dày; null = bỏ
  // 4/5 số lần thử rơi vào quanh các điểm nóng hot [[x, z, r]] (chân vách, ven đường, quanh nhà), còn lại rải đều cả vùng
  const spot = (R, s0, s1, bias = 1) => {
    let x, z;
    if (hot.length && R() < 0.8) { const [hx, hz, hr] = hot[Math.floor(R() * hot.length)], a = R() * Math.PI * 2, d = Math.sqrt(R()) * hr; x = hx + Math.cos(a) * d; z = hz + Math.sin(a) * d; }
    else { x = x0 + R() * (x1 - x0); z = z0 + R() * (z1 - z0); }
    if (x < x0 || x > x1 || z < z0 || z > z1) return null;
    if (avoid(x, z) || slopeAt(x, z) > 0.45 || R() > dense(x, z) ** bias) return null;
    return { x, y: heightAt(x, z), z, s: s0 + R() * s1, k: shade * (0.85 + R() * 0.15) };
  };
  // rải điểm 1 lần cho cả vùng rồi gom theo ô tile x tile m: mỗi ô 1 bộ khối vẽ hàng loạt -> ô ngoài khung hình được bỏ qua
  // (1 khối trải cả vùng thì máy quay nhìn đâu cũng phải vẽ hết)
  const nx = Math.max(1, Math.round((x1 - x0) / tile)), nz = Math.max(1, Math.round((z1 - z0) / tile));
  const bucket = (n, pick) => {
    const B = Array.from({ length: nx * nz }, () => []), R = rng(seed + n);
    for (let i = 0; i < n; i++) {
      const p = pick(R);
      if (!p) continue;
      const ix = Math.min(nx - 1, Math.floor(((p.x - x0) / (x1 - x0)) * nx)), iz = Math.min(nz - 1, Math.floor(((p.z - z0) / (z1 - z0)) * nz));
      B[iz * nx + ix].push(p);
    }
    return B;
  };
  // mỗi ô: tâm + thứ chỉ vẽ ở gần (dương xỉ nhỏ, thân cành bụi - xa không nhìn thấy)
  const tiles = Array.from({ length: nx * nz }, (_, i) => ({ x: x0 + ((i % nx) + 0.5) * ((x1 - x0) / nx), z: z0 + (Math.floor(i / nx) + 0.5) * ((z1 - z0) / nz), ferns: [], stems: [] }));
  const F = bucket(fern, (R) => { const p = spot(R, 0.6 * size, 0.6 * size, 2.2); if (p) p.y -= 0.1; return p; });
  F.forEach((L, i) => { if (L.length) later(() => { const f = ferns({ count: L.length, seed: seed + i, place: (j) => L[j] }); group.add(f); tiles[i].ferns.push(f); onBuilt(f); }, tiles[i].x, tiles[i].z); });
  shrub.forEach(([kind, count], j) => {
    const S = bucket(count, (R) => { const p = spot(R, 0.9 * size, 0.9 * size, kind === "tall" ? 1.6 : 1.2); if (p) { p.y -= 0.15; p.k *= 0.9; } return p; });
    S.forEach((L, i) => {
      if (!L.length) return;
      later(() => {
        const b = shrubs({ kind, count: L.length, seed: seed + 7 * (j + 1), place: (k) => L[k] });
        group.add(b);
        b.traverse((m) => { if (m.userData.stem) tiles[i].stems.push(m); });
        onBuilt(b);
      }, tiles[i].x, tiles[i].z);
    });
  });
  // cây to: mỗi cây 1 dáng (seed khác nhau), bản nhẹ; không đổ bóng tính trực tiếp (vẽ 2 lần rất tốn - như cảnh mẫu: bóng vẽ sẵn)
  const big = [];
  trees.forEach(([x, z, kind, size = 0.55], i) => later(() => {
    // "real": cây thật tải về (realtree.js, bản đẹp nhất ~2k tam giác) - cần await loadRealTrees() trước; chưa tải thì dùng cổ thụ vẽ code
    const t = kind === "real" && realTrees() ? makeRealTree(i, { s: size * 1.55, cast: false }) : makeBigTree(kind === "real" ? "ancient" : kind, { seed: seed + i * 5, size, detail: "low" });
    t.position.set(x, heightAt(x, z) - 0.2, z);
    t.rotation.y = i * 1.3;
    t.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = false; } });
    group.add(t); big.push(t);
    t.updateMatrixWorld(true); onBuilt(t);
  }, x, z));
  // update(t, camera): gió lá + chỉ vẽ dương xỉ trong fernFar m, thân cành bụi trong stemFar m quanh máy quay (tính theo tâm ô)
  return {
    group, trees: big,
    update(t, camera) {
      treeWind.uWT.value = t;
      const RT = realTrees(); if (RT) RT.uTime.value = t;                 // gió cây thật
      if (!camera) return;
      const cx = camera.position.x, cz = camera.position.z, h = tile * 0.7;
      for (const T of tiles) {
        const d = Math.max(0, Math.hypot(T.x - cx, T.z - cz) - h);
        T.ferns.forEach((m) => { m.visible = d < fernFar; });
        T.stems.forEach((m) => { m.visible = d < stemFar; });
      }
    },
  };
}
