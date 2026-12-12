// BIỂN TÊN NỔI TRÊN NHÀ (bản điện thoại, 2026-11-25 người dùng: "chưa phân biệt đâu là nhà, đâu là chợ")
//   const BL = createBuildLabels({ scene, build, BUILDINGS, keys: ["shop", "smithy", ...], near: () => vị trí tướng })
//   mỗi khung BL.update(dt) - nhà nào trong `keys` có biển "icon + tên" lơ lửng trên mái, hiện rõ dần khi tướng tới gần (< R m), xa thì ẩn
//   Biển là Sprite (luôn quay về máy quay), chữ vẽ canvas; nhà đổi cấp / dựng lại thì đo lại chiều cao
import { THREE } from "../../lib3d/core.js";

function labelTex(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), F = "bold 40px sans-serif";
  g.font = F; const w = Math.ceil(g.measureText(text).width) + 48;
  c.width = w; c.height = 64;
  g.font = F; g.textBaseline = "middle"; g.textAlign = "center";
  g.fillStyle = "rgba(26,20,8,0.78)"; g.strokeStyle = "#d9b56a"; g.lineWidth = 3;
  const r = 18; g.beginPath(); g.roundRect?.(2, 2, w - 4, 60, r) ?? g.rect(2, 2, w - 4, 60); g.fill(); g.stroke();
  g.fillStyle = "#ffe9b0"; g.fillText(text, w / 2, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { t, aspect: w / 64 };
}

export function createBuildLabels({ scene, build, BUILDINGS, keys, near = () => null, R = 32 }) {
  const want = new Set(keys), map = new Map(), box = new THREE.Box3();
  let acc = 0;
  function make(u) {
    const B = BUILDINGS[u.bkey]; if (!B) return null;
    const { t, aspect } = labelTex(`${B.icon ?? ""} ${build.viOf?.(u.bkey) ?? B.vi}`.trim());
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    s.scale.set(1.1 * aspect, 1.1, 1); s.renderOrder = 20; s.visible = false;
    scene.add(s);
    return { s, lv: null, top: 0 };
  }
  function update(dt) {
    acc += dt;
    if (acc >= 1) {                                                   // mỗi giây: thêm biển nhà mới, bỏ biển nhà đã mất, đo lại chiều cao khi đổi mô hình
      acc = 0;
      const alive = new Set();
      for (const u of build.list ?? []) {
        if (!want.has(u.bkey) || u.site || u.dead) continue;
        alive.add(u);
        let L = map.get(u); if (!L) { L = make(u); if (!L) continue; map.set(u, L); }
        if (L.lv !== u.level || !L.top) { L.lv = u.level; box.setFromObject(u.root); L.top = box.max.y; }   // đổi cấp = đổi mô hình
        L.s.position.set(u.root.position.x, L.top + 1.4, u.root.position.z);
      }
      for (const [u, L] of map) if (!alive.has(u)) { L.s.removeFromParent(); L.s.material.map.dispose(); L.s.material.dispose(); map.delete(u); }
    }
    const P = near();
    for (const [u, L] of map) {
      const d = P ? Math.hypot(P.x - u.root.position.x, P.z - u.root.position.z) : Infinity;
      const want = d < R ? Math.min(1, (R - d) / 8) : 0;
      const m = L.s.material; m.opacity += (want - m.opacity) * Math.min(1, dt * 4);
      L.s.visible = m.opacity > 0.02;
    }
  }
  return { update, get count() { return map.size; } };
}
