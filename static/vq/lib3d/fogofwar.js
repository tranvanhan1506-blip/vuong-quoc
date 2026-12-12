// Sương mù chiến tranh (fog of war) kiểu Warcraft: chỗ chưa đi tới tối đen, chỗ đã đi qua thì mờ, quanh quân mình thì sáng rõ.
//   const fow = createFogOfWar({ size: 3200, res: 128 });
//   fow.apply(scene)                 -> vá vật liệu của mọi mesh (gọi lại cho vật thêm vào sau: fow.apply(obj))
//   fow.reveal(x, z, r)              -> mở vùng nhìn thấy (gọi mỗi lần cập nhật cho từng quân), fow.commit() -> đẩy lên GPU
//   fow.update(dt, viewers)          -> tiện: viewers = [{x, z, r}], tự reveal + commit 4 lần / giây
//   fow.explored(x, z) / fow.visible(x, z) -> true/false (bản đồ nhỏ, ẩn quân địch)
//   fow.state  (Uint8Array res*res: 0 chưa tới, 1 đã tới, 2 đang thấy) - fow.res, fow.size
import { THREE } from "../../lib3d/core.js";

const PATCHABLE = new Set(["MeshStandardMaterial", "MeshPhysicalMaterial", "MeshLambertMaterial", "MeshPhongMaterial", "MeshBasicMaterial", "MeshToonMaterial", "MeshMatcapMaterial"]);

export function createFogOfWar({ size = 3200, res = 256, dark = 0x0d1117, dim = 0.55 } = {}) {
  const N = res * res, cell = size / res;
  const seen = new Uint8Array(N), vis = new Uint8Array(N), state = new Uint8Array(N);
  const data = new Uint8Array(N), rowAvg = new Float32Array(N);
  let version = 0;                                         // tăng mỗi lần sương đổi (bản đồ nhỏ chỉ vẽ lại lớp sương khi đổi)
  const tex = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const U = { fowMap: { value: tex }, fowSize: { value: size }, fowDark: { value: new THREE.Color(dark) }, fowDim: { value: dim }, fowOn: { value: 1 } };

  // ---------- Vá shader: lấy toạ độ thế giới của điểm ảnh, tra bản đồ sương mù rồi tô tối ----------
  function patch(m) {
    if (m.userData.fow || !PATCHABLE.has(m.type)) return;
    m.userData.fow = true;                                   // (bản clone cũng mang cờ này -> không vá 2 lần)
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? "";
    m.onBeforeCompile = (sh, r) => {
      prev && prev.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      // (chèn sau fog_vertex: shader riêng như lá cây rung gió thay hẳn project_vertex)
      sh.vertexShader = "varying vec2 vFowXZ;\n" + sh.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>
        vec4 fowP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fowP = instanceMatrix * fowP;
        #endif
        vFowXZ = (modelMatrix * fowP).xz;`);
      sh.fragmentShader = "varying vec2 vFowXZ;\nuniform sampler2D fowMap;\nuniform float fowSize, fowDim, fowOn;\nuniform vec3 fowDark;\n" +
        sh.fragmentShader.replace("#include <fog_fragment>", `{
          float f = texture2D(fowMap, vFowXZ / fowSize + 0.5).r;
          vec3 lit = gl_FragColor.rgb;
          vec3 c = f < 0.5 ? mix(fowDark, lit * fowDim, smoothstep(0.0, 0.5, f)) : mix(lit * fowDim, lit, smoothstep(0.5, 1.0, f));
          gl_FragColor.rgb = mix(lit, c, fowOn);
        }
        #include <fog_fragment>`);
    };
    m.customProgramCacheKey = () => key + "|fow";
    m.needsUpdate = true;
  }
  function apply(root) {
    root.traverse((o) => {
      if (!o.isMesh || o.isSprite) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && patch(m));
    });
  }

  // ---------- Lưới trạng thái ----------
  const idx = (x, z) => {
    const i = Math.floor((x + size / 2) / cell), k = Math.floor((z + size / 2) / cell);
    return i < 0 || k < 0 || i >= res || k >= res ? -1 : k * res + i;
  };
  function reveal(x, z, r) {
    const c = r / cell, ci = (x + size / 2) / cell, ck = (z + size / 2) / cell;
    for (let k = Math.max(0, Math.floor(ck - c)); k <= Math.min(res - 1, Math.floor(ck + c)); k++) {
      for (let i = Math.max(0, Math.floor(ci - c)); i <= Math.min(res - 1, Math.floor(ci + c)); i++) {
        if ((i + 0.5 - ci) ** 2 + (k + 0.5 - ck) ** 2 <= c * c) { vis[k * res + i] = 1; seen[k * res + i] = 1; }
      }
    }
  }
  function commit() {
    for (let j = 0; j < N; j++) { state[j] = vis[j] ? 2 : seen[j]; vis[j] = 0; }
    // làm mờ mép (trung bình 5x5) = làm mờ ngang 5 ô rồi dọc 5 ô: cùng kết quả, nhanh hơn ~2,5 lần
    for (let k = 0; k < res; k++) {
      for (let i = 0; i < res; i++) {
        let sum = 0, n = 0;
        for (let a = Math.max(0, i - 2); a <= Math.min(res - 1, i + 2); a++) { sum += state[k * res + a]; n++; }
        rowAvg[k * res + i] = sum / n;
      }
    }
    for (let k = 0; k < res; k++) {
      for (let i = 0; i < res; i++) {
        let sum = 0, n = 0;
        for (let b = Math.max(0, k - 2); b <= Math.min(res - 1, k + 2); b++) { sum += rowAvg[b * res + i]; n++; }
        data[k * res + i] = (sum / n) * 127;
      }
    }
    version++;
    tex.needsUpdate = true;
  }
  let acc = 1;
  function update(dt, viewers) {
    acc += dt;
    if (acc < 0.25) return false;
    acc = 0;
    viewers.forEach((v) => reveal(v.x, v.z, v.r));
    commit();
    return true;
  }

  return {
    apply, reveal, commit, update, state, res, size, cell, uniforms: U,
    get version() { return version; },
    explored: (x, z) => { const j = idx(x, z); return j >= 0 && state[j] > 0; },
    visible: (x, z) => { const j = idx(x, z); return j >= 0 && state[j] === 2; },
    set enabled(on) { U.fowOn.value = on ? 1 : 0; },
    get enabled() { return U.fowOn.value > 0; },
    // Lưu / nạp vùng đã khám phá (bước 4: lưu game)
    save: () => btoa(String.fromCharCode(...seen.reduce((a, v, j) => { if (v) a[j >> 3] |= 1 << (j & 7); return a; }, new Uint8Array(N >> 3)))),
    load(s) { const b = atob(s); for (let j = 0; j < N; j++) seen[j] = (b.charCodeAt(j >> 3) >> (j & 7)) & 1; },
  };
}
