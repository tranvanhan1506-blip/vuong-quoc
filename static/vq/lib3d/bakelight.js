// Vẽ sẵn bóng vào vật đứng yên (nhà, cầu, vách đá, mặt đất): tính 1 lần lúc tải, ghi vào màu đỉnh (vertex color)
// -> tắt được bóng đổ tính trực tiếp (shadow map) cho các vật này, máy đỡ phải vẽ cả cảnh thêm 1 lượt mỗi khung hình.
//   import { bakeLight } from "./lib3d/bakelight.js";
//   bakeLight([ground, cliffs, gate, bridge], { sun: stage.sun });   // vật đã đặt đúng chỗ trong cảnh
//   sau đó: mesh.castShadow = false (vật đứng yên) - vật chuyển động (người, thú) vẫn dùng bóng đổ thường
// Cách tính: rải mọi tam giác lên lưới độ cao (ô `cell` mét, lấy chỗ cao nhất), rồi với mỗi đỉnh:
//   - bóng mặt trời: dò từ đỉnh về phía mặt trời, gặp ô cao hơn tia -> trong bóng
//   - tối góc (AO): nhìn 8 hướng quanh đỉnh trong `aoRange` mét, chỗ bị vách cao vây quanh (khe, chân vách, gầm cầu) thì tối đi
// Mesh đã có màu đỉnh (vd mặt đất tô đường mòn) thì nhân thêm vào. Vật liệu được đổi sang bản vertexColors (dùng chung giữa các mesh).
import { THREE } from "../../lib3d/core.js";

export function bakeLight(objects, { sun, cell = 1, shadow = 0.5, ao = 0.45, aoRange = 10 } = {}) {
  const meshes = [];
  objects.forEach((o) => { o.updateMatrixWorld(true); o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) meshes.push(m); }); });
  const L = new THREE.Vector3().subVectors(sun.position, sun.target.position).normalize();

  // ---------- Lưới độ cao ----------
  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  const x0 = box.min.x, z0 = box.min.z, nx = Math.ceil((box.max.x - x0) / cell) + 1, nz = Math.ceil((box.max.z - z0) / cell) + 1;
  const H = new Float32Array(nx * nz).fill(-Infinity);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  const mark = (v) => {
    const i = Math.round((v.x - x0) / cell), k = Math.round((v.z - z0) / cell);
    if (i >= 0 && k >= 0 && i < nx && k < nz && v.y > H[k * nx + i]) H[k * nx + i] = v.y;
  };
  const world = meshes.map((m) => {                               // toạ độ thật của mọi đỉnh (dùng lại lúc ghi màu)
    const p = m.geometry.attributes.position, w = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(w, i * 3);
    return w;
  });
  meshes.forEach((m, mi) => {                                     // rải tam giác: chia nhỏ tới cỡ ô lưới
    const w = world[mi], idx = m.geometry.index, n = idx ? idx.count : w.length / 3;
    for (let t = 0; t < n; t += 3) {
      const ia = idx ? idx.getX(t) : t, ib = idx ? idx.getX(t + 1) : t + 1, ic = idx ? idx.getX(t + 2) : t + 2;
      a.fromArray(w, ia * 3); b.fromArray(w, ib * 3); c.fromArray(w, ic * 3);
      const s = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (cell * 0.7)));
      for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) {
        q.copy(a).multiplyScalar(1 - (u + v) / s).addScaledVector(b, u / s).addScaledVector(c, v / s);
        mark(q);
      }
    }
  });
  const hAt = (x, z) => {
    const i = Math.round((x - x0) / cell), k = Math.round((z - z0) / cell);
    return i < 0 || k < 0 || i >= nx || k >= nz ? -Infinity : H[k * nx + i];
  };
  let top = -Infinity;
  for (let i = 0; i < H.length; i++) if (H[i] > top) top = H[i];

  // ---------- Ghi màu từng đỉnh ----------
  const dirs = [...Array(8)].map((_, i) => [Math.cos((i / 8) * Math.PI * 2), Math.sin((i / 8) * Math.PI * 2)]);
  const nrm = new THREE.Vector3(), nm = new THREE.Matrix3(), swapped = new Map();
  meshes.forEach((m, mi) => {
    const g = m.geometry, w = world[mi], N = g.attributes.normal, old = g.attributes.color;
    const col = new Float32Array(w.length);
    nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < w.length / 3; i++) {
      nrm.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      q.fromArray(w, i * 3).addScaledVector(nrm, cell * 1.2);       // nhích ra khỏi mặt để khỏi tự che chính mình
      // bóng mặt trời
      let lit = 1;
      if (nrm.dot(L) > 0) {
        for (let d = cell; ; d += cell) {
          const y = q.y + L.y * d;
          if (y > top) break;
          if (hAt(q.x + L.x * d, q.z + L.z * d) > y + 0.3) { lit = 0; break; }
        }
      }
      // tối góc: độ dốc của chỗ cao nhất mỗi hướng (càng bị vây càng tối)
      let occ = 0;
      for (const [dx, dz] of dirs) {
        let worst = 0;
        for (let d = cell * 1.5; d <= aoRange; d += cell * 1.5) worst = Math.max(worst, (hAt(q.x + dx * d, q.z + dz * d) - q.y) / d);
        occ += Math.min(1, Math.max(0, worst));
      }
      const k = (1 - shadow * (1 - lit)) * (1 - ao * occ / 8);
      for (let j = 0; j < 3; j++) col[i * 3 + j] = k * (old ? old.array[i * 3 + j] : 1);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const swap = (mat) => {                                       // bản vertexColors của vật liệu (dùng chung)
      if (mat.vertexColors) return mat;
      if (!swapped.has(mat)) {
        const v = mat.clone(); v.vertexColors = true;
        if (mat.onBeforeCompile) { v.onBeforeCompile = mat.onBeforeCompile; v.customProgramCacheKey = () => mat.customProgramCacheKey() + "|vc"; }   // giữ phần sửa shader (rêu phủ...)
        swapped.set(mat, v);
      }
      return swapped.get(mat);
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
  return { cells: nx * nz, verts: world.reduce((s, w) => s + w.length / 3, 0) };
}

// ---------- Bóng đổ xuống đất vẽ sẵn thành ảnh (nhìn từ trên xuống) ----------
// Lưới đất thưa (~11 m / đỉnh) không ghi được bóng nhà vào màu đỉnh -> card đồ hoạ vẽ 1 lần: mỗi đỉnh của vật đổ bóng
// được chiếu theo tia nắng xuống mặt đất, tô đen lên 1 ảnh phủ cả vùng (0,2 m / điểm ảnh), làm mờ mép. Vật nhận bóng (đất, sân, lính, bụi)
// đọc ảnh theo toạ độ thật x, z: chỗ trong bóng tắt ánh nắng trực tiếp, giữ ánh trời -> giống bóng đổ thật mà không tốn mỗi khung hình.
//   const gs = bakeGroundShadow([houses, cliffs, trees], { renderer, sun: stage.sun, heightAt, area: [x0, x1, z0, z1] });
//   land.group.traverse((m) => m.isMesh && gs.apply(m.material));   // gọi lại nhiều lần trên cùng vật liệu cũng không sao
//   gs.add([nhàMới])  · gs.redraw(): dựng dần (buildqueue.js) thì vẽ thêm bóng từng vật, xong hết vẽ lại cả ảnh cho mịn
// Mặt trời phải đứng yên (nắng cố định); vật nhận bóng là vật chuyển động (lính) thì đứng trong bóng nhà cũng tối đi.
// Tán lá vẽ thành mảng đặc (bỏ qua lỗ thủng giữa các lá).
export function bakeGroundShadow(objects, { renderer, sun, heightAt, area: [x0, x1, z0, z1], res = 4096, strength = 1 } = {}) {
  const L = new THREE.Vector3().subVectors(sun.position, sun.target.position).normalize();
  // độ cao đất đọc sẵn vào lưới 2 m -> ảnh số cho card đồ hoạ (tự nội suy giữa 4 ô)
  const S = 2, gx = Math.ceil((x1 - x0) / S) + 1, gz = Math.ceil((z1 - z0) / S) + 1, G = new Float32Array(gx * gz);
  for (let k = 0; k < gz; k++) for (let i = 0; i < gx; i++) G[k * gx + i] = heightAt(x0 + i * S, z0 + k * S);
  const hTex = new THREE.DataTexture(G, gx, gz, THREE.RedFormat, THREE.FloatType);
  hTex.needsUpdate = true;
  const area = new THREE.Vector4(x0, z0, x1 - x0, z1 - z0);
  // vật liệu vẽ bóng: chiếu đỉnh theo tia nắng xuống đất (dò độ cao 2 lần cho đất dốc), đặt thẳng vào toạ độ ảnh
  const drop = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    uniforms: { hTex: { value: hTex }, L: { value: L }, area: { value: area }, cell: { value: S } },
    vertexShader: `uniform highp sampler2D hTex; uniform vec3 L; uniform vec4 area; uniform float cell;
float hAt(vec2 p) {
  vec2 n = vec2(textureSize(hTex, 0)) - 1.001, f = clamp((p - area.xy) / cell, vec2(0.0), n);
  ivec2 i = ivec2(f); vec2 u = f - vec2(i);
  return mix(mix(texelFetch(hTex, i, 0).r, texelFetch(hTex, i + ivec2(1, 0), 0).r, u.x), mix(texelFetch(hTex, i + ivec2(0, 1), 0).r, texelFetch(hTex, i + ivec2(1, 1), 0).r, u.x), u.y);
}
void main() {
  vec4 w = vec4(position, 1.0);
#ifdef USE_INSTANCING
  w = instanceMatrix * w;
#endif
  w = modelMatrix * w;
  float t = max(0.0, (w.y - hAt(w.xz)) / L.y);
  t = max(0.0, (w.y - hAt(w.xz - L.xz * t)) / L.y);
  vec2 g = (w.xz - L.xz * t - area.xy) / area.zw;
  gl_Position = vec4(g * 2.0 - 1.0, 0.0, 1.0);
}`,
    fragmentShader: "void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }",
  });
  const target = new THREE.WebGLRenderTarget(res, res, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), LAYER = 31;
  cam.layers.set(LAYER);
  const quad = new THREE.Scene(), blur = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({   // làm mờ 3 x 3 (nửa tối mép bóng)
    depthTest: false, depthWrite: false, uniforms: { src: { value: null }, px: { value: 1.5 / res } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D src; uniform float px; varying vec2 vUv;
void main() { float s = 0.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture2D(src, vUv + vec2(i, j) * px).r * float((2 - abs(i)) * (2 - abs(j)));
  gl_FragColor = vec4(s / 16.0, 0.0, 0.0, 1.0); }`,
  }));
  blur.frustumCulled = false; quad.add(blur);
  const casters = [];
  let tris = 0;
  // vẽ ngay trong cảnh thật: máy quay chỉ thấy lớp riêng gắn tạm cho vật đổ bóng, mọi vật dùng chung vật liệu chiếu bóng.
  // full: vẽ lại cả ảnh (khử răng cưa MSAA rồi làm mờ); không full: vẽ chồng thêm lên ảnh đang có (nhanh, mép cứng hơn)
  const draw = (objs, full) => {
    if (!objs.length) return;
    let root = objs[0]; while (root.parent) root = root.parent;
    const keep = [];
    objs.forEach((o) => o.traverse((m) => {
      if (!m.isMesh || m.userData.noCast) return;                 // noCast: không đổ bóng (bọt nước, tấm sương...)
      keep.push([m, m.layers.mask, m.frustumCulled]);
      m.layers.enable(LAYER); m.frustumCulled = false;            // toạ độ ảnh tự tính trong shader: không cắt theo khung nhìn
    }));
    const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, bg: root.background, ov: root.overrideMaterial };
    renderer.setClearColor(0xffffff, 1);
    root.background = null; root.overrideMaterial = drop;
    let ms = null;
    if (full) { ms = new THREE.WebGLRenderTarget(res, res, { samples: 4, format: THREE.RedFormat, depthBuffer: false }); renderer.setRenderTarget(ms); }
    else { renderer.setRenderTarget(target); renderer.autoClear = false; }
    renderer.render(root, cam);
    renderer.autoClear = prev.auto;
    root.background = prev.bg; root.overrideMaterial = prev.ov;
    keep.forEach(([m, mask, fc]) => { m.layers.mask = mask; m.frustumCulled = fc; });
    if (full) { blur.material.uniforms.src.value = ms.texture; renderer.setRenderTarget(target); renderer.render(quad, new THREE.Camera()); ms.dispose(); }
    renderer.setRenderTarget(prev.target); renderer.setClearColor(prev.color, prev.alpha);
  };
  const count = (objs) => objs.forEach((o) => o.traverse((m) => { if (m.isMesh && !m.userData.noCast) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); }));
  { // ảnh trắng (chưa có bóng) rồi vẽ các vật đầu tiên
    const prev = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setRenderTarget(target); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setRenderTarget(prev); renderer.setClearColor(c, al);
  }
  casters.push(...objects); count(objects); draw(objects, true);
  const texture = target.texture;
  const U = { bakedShadow: { value: texture }, bsArea: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) }, bsK: { value: strength }, bsDebug: { value: 0 } };   // bsDebug 1: tô đỏ chỗ trong bóng (soi khớp chân nhà)
  const done = new WeakSet();
  const apply = (mat) => {
    if (Array.isArray(mat)) return mat.forEach(apply);
    if (!mat || done.has(mat) || !mat.isMaterial || mat.isShaderMaterial || mat.isMeshBasicMaterial) return;
    done.add(mat);
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "varying vec2 vBsXZ;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
{ vec4 bsP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  bsP = instanceMatrix * bsP;
#endif
  vBsXZ = (modelMatrix * bsP).xz; }`);
      sh.fragmentShader = "uniform sampler2D bakedShadow;\nuniform vec4 bsArea;\nuniform float bsK, bsDebug;\nvarying vec2 vBsXZ;\n" + sh.fragmentShader.replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
{ vec2 bsUv = (vBsXZ - bsArea.xy) * bsArea.zw;
  float bs = all(greaterThan(bsUv, vec2(0.0))) && all(lessThan(bsUv, vec2(1.0))) ? mix(1.0, texture2D(bakedShadow, bsUv).r, bsK) : 1.0;
  reflectedLight.directDiffuse *= bs; reflectedLight.directSpecular *= bs;
  if (bsDebug > 0.5) reflectedLight.indirectDiffuse += vec3(1.0, 0.0, 0.0) * (1.0 - bs); }`);
    };
    mat.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|bshadow";
    mat.needsUpdate = true;
  };
  return {
    texture, target, apply, uniforms: U, get tris() { return tris; },
    debug(on) { U.bsDebug.value = on ? 1 : 0; },
    add(objs) { casters.push(...objs); count(objs); draw(objs, false); },   // vật mới dựng (nhà, cây): vẽ chồng bóng lên ảnh
    redraw() {                                                            // vẽ lại cả ảnh cho mép mịn (vd khi đã dựng xong hết)
      for (let i = casters.length - 1; i >= 0; i--) { let r = casters[i]; while (r.parent) r = r.parent; if (!r.isScene) casters.splice(i, 1); }   // vật đã gỡ khỏi cảnh (nhà bị thay hình, bị phá): bỏ bóng
      draw(casters, true);
    },
  };
}

// ---------- Bóng tròn mờ dưới chân (lính, thú chuyển động) khi đã tắt bóng đổ tính trực tiếp ----------
// Cả đám = 1 lệnh vẽ. Bóng hơi lệch + kéo dài về phía khuất nắng.
//   const blobs = blobShadows({ sun: stage.sun }); scene.add(blobs.mesh);
//   mỗi khung: blobs.update(list, (o, v) => v.set(x, yĐất, z))   // list: lính / thú; hàm ghi chỗ chân chạm đất vào v
export function blobShadows({ sun, max = 1000, radius = 0.7, opacity = 0.6 } = {}) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.5, "rgba(0,0,0,0.75)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 2;
  const L = new THREE.Vector3().subVectors(sun.position, sun.target.position).normalize();
  const ang = Math.atan2(-L.x, -L.z), off = Math.min(0.6, Math.hypot(L.x, L.z) / L.y * 0.5);   // phía khuất nắng
  const v = new THREE.Vector3(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang), s = new THREE.Vector3(radius * 2, 1, radius * 2 * (1 + off)), M = new THREE.Matrix4();
  return {
    mesh,
    update(list, foot) {
      let n = 0;
      for (const o of list) {
        if (n >= max) break;
        foot(o, v);
        v.x -= L.x * off * radius; v.z -= L.z * off * radius; v.y += 0.04;
        mesh.setMatrixAt(n++, M.compose(v, q, s));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
