// Thư viện con trỏ chuột cho map chiến thuật: vẽ bằng canvas (không cần ảnh ngoài), đổi hình theo việc quân sẽ làm khi bấm chuột phải.
//   const cur = createCursors(el);  cur.set("attack" | "chop" | "mine" | "harvest" | "meat" | "build" | "board" | null)
//   attack: con dao (tấn công) · chop: cái rìu (đốn củi) · mine: cái cuốc (đào đá / vàng) · harvest: cái liềm (gặt ruộng)
//   meat: con dao nhỏ + miếng thịt (xẻ thịt) · build: cái búa (xây / sửa nhà) · board: mũi tên lên xe · null: con trỏ thường
//   drawCursor(name, size) -> canvas (dùng lại để vẽ nút, chú thích...)

const OUT = "#1b1b1b";
function stroke(g, w, col, pts) {
  g.lineCap = "round"; g.lineJoin = "round";
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineWidth = w + 2.4; g.strokeStyle = OUT; g.stroke();
  g.lineWidth = w; g.strokeStyle = col; g.stroke();
}
function fill(g, col, pts) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = col; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
}
const WOOD = "#a0703c", STEEL = "#dfe6ee", GOLD = "#e8b84a";

// Mỗi hình vẽ trong ô 32 x 32; hot: điểm bấm (đầu nhọn của dụng cụ)
const SHAPES = {
  attack: { hot: [3, 3], draw(g) {                                  // dao găm: mũi nhọn ở góc trên trái
    fill(g, STEEL, [[3, 3], [7, 4.5], [19, 16.5], [16.5, 19], [4.5, 7]]);
    stroke(g, 1, "#9aa6b2", [[5, 5], [17, 17]]);
    stroke(g, 3, GOLD, [[14, 22], [22, 14]]);                      // chuôi chắn
    stroke(g, 3.6, "#6b3f1f", [[19.5, 19.5], [26, 26]]);           // cán
    fill(g, GOLD, [[25, 27.5], [27.5, 25], [29.5, 27], [27, 29.5]]);
  } },
  chop: { hot: [2, 9], draw(g) {                                    // rìu: cán chéo, lưỡi bản to cong ở bên trái đầu cán
    stroke(g, 3.2, WOOD, [[8, 5], [27, 27]]);
    g.beginPath(); g.moveTo(8, 3); g.lineTo(14, 9); g.lineTo(10, 13);
    g.quadraticCurveTo(6, 17, 2, 18); g.quadraticCurveTo(0, 10, 3, 4); g.quadraticCurveTo(5, 5, 8, 3); g.closePath();
    g.fillStyle = STEEL; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
    g.beginPath(); g.moveTo(3.4, 6); g.quadraticCurveTo(1.5, 11, 3, 16); g.lineWidth = 1.6; g.strokeStyle = "#ffffff"; g.stroke();   // lưỡi sắc sáng
    fill(g, "#8d99a6", [[9, 4], [14, 9], [11.5, 11.5], [6.5, 6.5]]);   // khâu sắt ôm cán
  } },
  mine: { hot: [4, 9], draw(g) {                                    // cuốc chim: đầu cong 2 mũi
    stroke(g, 3.2, WOOD, [[14, 9], [26, 28]]);
    g.lineCap = "round";
    g.beginPath(); g.moveTo(4, 9); g.quadraticCurveTo(13, 2, 24, 6);
    g.lineWidth = 5.4; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 3; g.strokeStyle = "#b8c2cc"; g.stroke();
  } },
  harvest: { hot: [3, 12], draw(g) {                                // liềm: lưỡi cong + cán ngắn
    g.lineCap = "round";
    g.beginPath(); g.arc(13, 13, 10, Math.PI * 0.95, Math.PI * 1.95);
    g.lineWidth = 5.4; g.strokeStyle = OUT; g.stroke(); g.lineWidth = 3; g.strokeStyle = STEEL; g.stroke();
    stroke(g, 3.6, WOOD, [[22, 11], [27, 27]]);
  } },
  meat: { hot: [4, 4], draw(g) {                                    // dao nhỏ + miếng thịt
    g.beginPath(); g.ellipse(21, 22, 8, 6, -0.5, 0, Math.PI * 2);
    g.fillStyle = "#c0504d"; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke();
    g.beginPath(); g.ellipse(21, 22, 4.2, 2.6, -0.5, 0, Math.PI * 2); g.fillStyle = "#f1c3b5"; g.fill();
    fill(g, STEEL, [[4, 4], [7, 5], [15, 13], [13, 15], [5, 7]]);
    stroke(g, 3, "#6b3f1f", [[14.5, 14.5], [18, 18]]);
  } },
  build: { hot: [5, 6], draw(g) {                                   // búa: đầu búa ngang, cán chéo
    stroke(g, 3.2, WOOD, [[11, 10], [27, 27]]);
    g.save(); g.translate(9, 8); g.rotate(-Math.PI / 4);
    g.fillStyle = "#7d8790"; g.fillRect(-8, -3.5, 16, 7); g.lineWidth = 1.4; g.strokeStyle = OUT; g.strokeRect(-8, -3.5, 16, 7);
    g.restore();
  } },
  board: { hot: [16, 3], draw(g) {                                  // mũi tên lên trên chiếc xe nhỏ
    fill(g, "#4fc3f7", [[16, 3], [24, 11], [19, 11], [19, 17], [13, 17], [13, 11], [8, 11]]);
    fill(g, "#ffd166", [[5, 21], [9, 18], [23, 18], [27, 21], [27, 26], [5, 26]]);
    [[10, 27], [22, 27]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fillStyle = "#333"; g.fill(); });
  } },
};

export function drawCursor(name, size = 32) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.scale(size / 32, size / 32);
  SHAPES[name].draw(g);
  return c;
}

export function createCursors(el) {
  const css = {};
  for (const k in SHAPES) css[k] = `url(${drawCursor(k).toDataURL()}) ${SHAPES[k].hot[0]} ${SHAPES[k].hot[1]}, pointer`;
  let now = null;
  return {
    set(name) {
      name = name && css[name] ? name : null;
      if (name === now) return;
      now = name;
      el.style.cursor = name ? css[name] : "";            // rỗng: trả về con trỏ của CSS (đặt nhà: dấu cộng...)
    },
    get current() { return now; },
  };
}
