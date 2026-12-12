// Ảnh trời ngoài cho kim loại phản chiếu (lính soldier.js, Paladin paladin_crowd.js...) - dựng 1 lần bằng PMREM.
import * as THREE from "three";

// Kim loại phản chiếu trời ngoài (thay cho phòng kín của scene.environment): trên sáng xanh nhạt, chân trời sáng, dưới đất sẫm, 1 đốm mặt trời.
// Cần renderer -> làm 1 lần ở lần vẽ lính đầu tiên (envHook, đợi khung hình đó vẽ xong mới dựng). Đêm: sky.js giảm envMapIntensity như mọi vật liệu.
export function outdoorEnv(renderer) {
  const sc = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), p = g.attributes.position, col = [];
  const top = new THREE.Color(0x9fbfdc), hor = new THREE.Color(0xf4efe2), gnd = new THREE.Color(0x3e3a2c), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y > 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 4));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8).translate(5, 7, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) })));   // mặt trời
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(sc, 0.02).texture;
  pm.dispose(); g.dispose();
  return tex;
}
