// Vùng đất (biome) cho bản đồ lớn: mỗi vùng màu đất, dáng đất, cây cối, thú hoang riêng; giáp ranh thì trộn dần.
//   import { BIOMES, createBiomeField } from "./lib3d/biomes.js";
//   const field = createBiomeField([{ kind: "desert", x, z }, { kind: "forest", x, z }, ...], { blend: 140 });
//     field.weights(x, z) -> [{ B, w }] (w cộng lại = 1) · field.pick(x, z, r) -> vùng ngẫu nhiên theo tỉ lệ (r = số 0..1)
//     field.mix(x, z, (B) => số) -> trung bình có trọng số (vd độ cao, độ dày rừng)
//   createTerrain({ ..., biomes: field }) -> địa hình tự tô màu / nặn đất / rải cây theo vùng (terrain.js)
//   BIOMES[kind]:
//     ground: "moss" -> mặt đất look "real" dán rêu + đất sỏi ướt thay cỏ (terrain.js)
//     palette { grass, grass2, dirt } · height(x, z, N) -> độ cao cộng thêm (N = bộ nhiễu của terrain)
//     forest: rừng có sẵn giữ lại bao nhiêu (0..1) · trees: rừng thêm (0..1) · treeTypes: loại cây rừng
//     lone: cây lẻ giữa đồng { type, p } · bush: bụi ít mặt giữa đồng (mặc định 0,028; sa mạc 0,006) · flowers, tuft (cỏ cao), cactus, boulder: mật độ · bigTrees: cây to quanh làng
//     herds: thú hoang quanh làng (toạ độ tương đối) · waterTree: cây mọc quanh hồ (chà là ở sa mạc)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const BIOMES = {
  kingdom: {
    key: "kingdom", vi: "đồng cỏ xanh", palette: { grass: 0x5c7040, grass2: 0x45583a, dirt: 0x6a5642 }, ground: "moss",   // tông rêu như cảnh mẫu cổng núi (canh_mau.js)
    height: (x, z, N) => 6 + N.fbm(x / 260 + 9, z / 260 - 4) * 12,                     // đồi thấp thoai thoải
    forest: 0.7, trees: 0.08, treeTypes: ["round", "round", "birch"],
    lone: { type: "round", p: 0.018 }, flowers: 0.035, tuft: 0.45, cactus: 0, boulder: 0.002,
    bigTrees: ["phuong", "bang", "sao"],
    herds: [["deer", 5, 140, 30], ["boar", 4, -120, 90], ["deer", 4, 60, -170], ["wolf", 3, -380, 60, 60], ["bear", 1, 320, -300, 40]],
  },
  beast: {
    key: "beast", vi: "thảo nguyên vàng", palette: { grass: 0xc4b45a, grass2: 0xa99c46, dirt: 0xc9965a },
    // gần như phẳng, rải rác gò đá (kopje) nhô lên
    height: (x, z, N) => 2 + N.fbm(x / 400, z / 400) * 4 + Math.max(0, N.ridged(x / 170 + 2, z / 170 - 6) - 0.72) * 70,
    forest: 0.25, trees: 0, treeTypes: ["acacia"],
    lone: { type: "acacia", p: 0.022 }, flowers: 0.006, tuft: 1.25, cactus: 0, boulder: 0.012,
    bigTrees: ["ancient", "sao"],
    herds: [["zebra", 6, 150, 20], ["antelope", 5, -110, 95], ["giraffe", 2, 230, 140, 40], ["lion", 2, 60, -420, 50], ["rhino", 1, 340, 340, 40], ["leopard", 1, -380, -260, 40]],
  },
  forest: {
    key: "forest", vi: "rừng rậm", palette: { grass: 0x4f8b3a, grass2: 0x3b6f2d, dirt: 0x7d6a46 },
    height: (x, z, N) => 8 + N.fbm(x / 200 - 3, z / 200 + 7) * 16,
    forest: 1, trees: 0.55, treeTypes: ["tall", "tall", "tall", "tall", "pine", "round"],   // rừng già: chủ yếu cây thân cao thẳng
    lone: { type: "round", p: 0.03 }, flowers: 0.02, tuft: 0.3, cactus: 0, boulder: 0.004,
    bigTrees: ["ancient", "da", "sao", "bang"],
    herds: [["deer", 5, 130, 40], ["boar", 4, -110, -90], ["deer", 3, -60, 160], ["bear", 2, 380, 120, 50], ["wolf", 4, -300, -320, 60]],
  },
  // Vùng chết (nam vùng Vương quốc): cỏ úa xám, đất trơ, đất trũng ẩm (ao bùn); cây cối / xương thú do deadland.js rải
  deadland: {
    key: "deadland", vi: "vùng chết", palette: { grass: 0x5e5b45, grass2: 0x4a4636, dirt: 0x4a4034 },
    // gò đồi lượn sóng cao thấp ~0-25 m + mỏm gò nhọn (ridged) + hõm trũng (ao bùn đặt vào đây: kingdomregion dò theo hàm này)
    height: (x, z, N) => 9 + N.fbm(x / 170 - 4, z / 170 + 2, 4) * 20 + Math.max(0, N.ridged(x / 120 + 7, z / 120 - 3, 3) - 0.5) * 36 - Math.max(0, -N.fbm(x / 70 + 11, z / 70 - 6, 2) - 0.15) * 14,
    forest: 0, trees: 0, treeTypes: [], lone: null, flowers: 0, tuft: 0.25, cactus: 0, boulder: 0.006, bigTrees: [], herds: [],
  },
  // Rừng sồi (tây vùng Vương quốc): đất rừng ẩm rêu + lá mục, đồi lượn thấp; cây sồi / bụi / nấm do oakforest.js rải
  oakwood: {
    key: "oakwood", vi: "rừng sồi", palette: { grass: 0x4c6534, grass2: 0x3a4f2a, dirt: 0x5a4632 }, ground: "moss",
    height: (x, z, N) => 7 + N.fbm(x / 210 + 5, z / 210 - 8, 3) * 14,
    forest: 0, trees: 0, treeTypes: [], lone: null, flowers: 0.02, tuft: 0.25, cactus: 0, boulder: 0.002, bigTrees: [], herds: [],
  },
  // Thung lũng chuyển giao (bắc vùng Vương quốc): cỏ núi xám xanh thưa, đất sỏi, mỏm đá nhô; đá tảng / mỏ do kingdomregion rải
  highvalley: {
    key: "highvalley", vi: "thung lũng đá", palette: { grass: 0x5e6c44, grass2: 0x4a5638, dirt: 0x6e665a }, ground: "moss",
    height: (x, z, N) => 9 + N.fbm(x / 190 - 2, z / 190 + 6, 3) * 10 + Math.max(0, N.ridged(x / 90 + 3, z / 90 - 9, 3) - 0.62) * 30,
    forest: 0, trees: 0, treeTypes: [], lone: null, flowers: 0.01, tuft: 0.4, cactus: 0, boulder: 0.006, bigTrees: [], herds: [],
  },
  redearth: {                                                      // lòng chảo đất đỏ (tộc người heo): đất sét đỏ nứt, cỏ úa lơ thơ, đá rải
    key: "redearth", vi: "đất đỏ", palette: { grass: 0x6e4a38, grass2: 0x5e3e2e, dirt: 0x7e4a34 },
    height: (x, z, N) => 6 + N.fbm(x / 220 + 4, z / 220 - 3, 3) * 6,
    forest: 0, trees: 0, treeTypes: [], lone: null, flowers: 0, tuft: 0.12, cactus: 0, boulder: 0.004, bigTrees: [], herds: [],
  },
  desert: {
    key: "desert", vi: "sa mạc", palette: { grass: 0xe6c88c, grass2: 0xd9b36c, dirt: 0xc99a5e },
    // đồi cát gợn sóng: sóng chạy chéo, đỉnh nhọn, chân thoải
    height: (x, z, N) => {
      const u = (x * 0.8 + z * 0.6) / 75 + N.fbm(x / 300, z / 300) * 2.2;
      return 3 + (1 - Math.abs(Math.sin(u))) ** 1.6 * 9 * (0.5 + 0.5 * N.fbm(x / 500 + 5, z / 500));
    },
    forest: 0, trees: 0, treeTypes: [],
    lone: null, flowers: 0, tuft: 0.08, cactus: 0.02, boulder: 0.004,
    bigTrees: ["dua", "dua"], waterTree: "palm",
    herds: [["camel", 4, 150, 30], ["ostrich", 4, -120, 80], ["camel", 3, 90, -180], ["leopard", 1, -380, 200, 40], ["lion", 1, 380, -260, 50]],
  },
};

export function createBiomeField(list, { blend = 140 } = {}) {
  const C = list.map((c) => ({ ...c, B: BIOMES[c.kind] }));
  const ws = new Float32Array(C.length);
  // trọng số: vùng gần nhất = 1, vùng khác giảm theo khoảng cách hơn kém (ranh giới mềm ~blend m)
  function calc(x, z) {
    let d0 = Infinity;
    for (let i = 0; i < C.length; i++) { const d = Math.hypot(x - C[i].x, z - C[i].z); ws[i] = d; if (d < d0) d0 = d; }
    let s = 0;
    for (let i = 0; i < C.length; i++) { ws[i] = Math.exp(-(ws[i] - d0) / blend * 3); s += ws[i]; }
    for (let i = 0; i < C.length; i++) ws[i] /= s;
    return ws;
  }
  return {
    list: C,
    weights(x, z) { const w = calc(x, z); return C.map((c, i) => ({ B: c.B, w: w[i] })); },
    mix(x, z, fn) { const w = calc(x, z); let s = 0; for (let i = 0; i < C.length; i++) if (w[i] > 0.01) s += w[i] * fn(C[i].B); return s; },
    pick(x, z, r) { const w = calc(x, z); let acc = 0; for (let i = 0; i < C.length; i++) { acc += w[i]; if (r <= acc) return C[i].B; } return C[C.length - 1].B; },
    main(x, z) { const w = calc(x, z); let b = 0; for (let i = 1; i < C.length; i++) if (w[i] > w[b]) b = i; return C[b].B; },
    smooth,
  };
}
