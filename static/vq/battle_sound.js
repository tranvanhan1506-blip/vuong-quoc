// Âm thanh cho map chiến thuật (tự tạo bằng Web Audio, không cần file): tiếng đánh nhau, tiếng chiêu, tiếng nền, nhạc nền.
//   const sfx = createBattleSound({ listener: () => ({ x, z, dist, rx, rz }) })
//     listener: chỗ camera đang nhìn (x, z), camera xa bao nhiêu (dist), hướng sang phải của màn hình (rx, rz) -> to nhỏ + trái phải theo chỗ phát
//   sfx.play(tên, p, power)   -> phát 1 tiếng tại điểm p ({ x, z }; bỏ trống = ngay chỗ đang nhìn). Xa quá thì không phát.
//     đánh nhau: sword, spear, bow, dart, orb, arrowHit, dartHit, orbHit, hit, bite, thud, wood, die, dieBeast, collapse
//     làm việc: chop, mine, hammer
//     chiêu / trùm: explosion, rock, whistle, fire, gust, swish, whirl, volley, horn, heal, snare, stun, pierce, dive, levelUp, revive, thunder (sấm sét)
//     giao diện: alarm (tù và báo động), deny (chưa sẵn sàng), ready (hồi xong), click
//   sfx.monster(obj)          -> gán vào obj.userData.sound của rồng / kaiju / khủng long: tiếng gầm, phun, đập cánh, dậm chân theo đúng chỗ con đó
//   sfx.update(dt, { battle }) mỗi khung hình: battle 0..1 = trận đánh căng cỡ nào (nhạc nền chuyển từ nhẹ nhàng sang trống trận dồn dập)
//   sfx.mount(el)             -> nút 🔊 + bảng chỉnh to nhỏ (tiếng chung / nhạc / tiếng nền), nhớ trên máy này
//   Trình duyệt chỉ cho phát tiếng sau khi người chơi bấm chuột / phím lần đầu -> tự bật lúc đó.
import { createSound } from "../sound.js";

const KEY = "rts-sound";
const GAP = { thunder: 0.15, bow: 0.06, sword: 0.05, spear: 0.05, arrowHit: 0.05, hit: 0.06, wood: 0.12, die: 0.15, dieBeast: 0.2, chop: 0.1, mine: 0.1, hammer: 0.1, fire: 0.25, bite: 0.06 };
const MAX_VOICES = 26;

export function createBattleSound({ listener }) {
  let ctx = null, master, comp, sfxBus, musicBus, ambBus, noise;
  const cfg = { muted: false, sfx: 1, music: 0.45, amb: 0.6 };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch {}
  const last = {}, voices = [], monsters = [];
  let intensity = 0, want = 0;

  function start() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();                     // trận lớn nhiều tiếng cùng lúc: nén lại cho khỏi vỡ tiếng
    comp.threshold.value = -16; comp.ratio.value = 6;
    master = gain(cfg.muted ? 0 : 0.85);
    sfxBus = gain(cfg.sfx); musicBus = gain(cfg.music * 0.5); ambBus = gain(cfg.amb * 0.6);
    sfxBus.connect(comp); musicBus.connect(comp); ambBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = b;
    ctx.__noise = b;
    startAmbience();
    music.next = ctx.currentTime + 0.3;
  }
  ["pointerdown", "keydown", "touchstart"].forEach((ev) => window.addEventListener(ev, start, { passive: true }));
  const ready = () => ctx && ctx.state === "running";

  // ---------- nút âm thanh cơ bản ----------
  function gain(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function filter(type, f, Q = 0.7) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = Q; return x; }
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
  function osc(type, f, at, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.start(at); o.stop(at + dur + 0.05); return o; }
  function nz(at, dur) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.05); return s; }
  // đường bao: lên tới peak sau a giây rồi tắt dần (hằng số tắt d)
  function env(g, at, peak, a, d, hold = 0) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.setTargetAtTime(0, at + a + hold, d); }
  function tone(out, type, f0, f1, at, dur, peak, { a = 0.005, d = dur / 3, lp = 0, bp = 0, Q = 1 } = {}) {
    const o = osc(type, f0, at, dur), g = gain(0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const fl = lp ? filter("lowpass", lp) : bp ? filter("bandpass", bp, Q) : null;
    fl ? chain(o, fl, g, out) : chain(o, g, out);
    env(g, at, peak, a, d);
    return o;
  }
  function hiss(out, at, dur, peak, type, f, { Q = 0.8, a = 0.005, d = dur / 3, f1 = 0, hold = 0 } = {}) {
    const fl = filter(type, f, Q), g = gain(0);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, at + dur);
    chain(nz(at, dur + d * 4), fl, g, out);
    env(g, at, peak, a, d, hold);
    return fl;
  }

  // ---------- chỗ phát: to nhỏ theo khoảng cách, trái / phải theo màn hình ----------
  function spot(p) {
    const L = listener();
    if (!p) return { g: 1, pan: 0 };
    const dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(Math.hypot(dx, dz), (L.dist ?? 30) * 0.55);
    const g = d < 28 ? 1 : Math.max(0, 1 - (d - 28) / 120) ** 1.6;
    return { g, pan: Math.max(-0.85, Math.min(0.85, (dx * (L.rx ?? 1) + dz * (L.rz ?? 0)) / 40)) };
  }
  function voice(p, power = 1, dur = 1) {
    const S = spot(p), now = ctx.currentTime;
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i] < now) voices.splice(i, 1);
    if (S.g * power < 0.02) return null;
    if (voices.length >= MAX_VOICES) return null;
    voices.push(now + dur);
    const g = gain(S.g * power), pan = ctx.createStereoPanner();
    pan.pan.value = S.pan;
    chain(g, pan, sfxBus);
    return g;
  }

  // ---------- các tiếng ----------
  const SFX = {
    sword(o, t) {                                                   // kiếm chém: keng kim loại (3 hoạ âm lệch) + tiếng xoẹt
      [1820, 2710, 3960].forEach((f, i) => tone(o, i ? "triangle" : "square", f * (0.97 + Math.random() * 0.06), 0, t, 0.35, [0.05, 0.06, 0.04][i], { d: 0.09 }));
      hiss(o, t, 0.08, 0.18, "highpass", 3000, { d: 0.03 });
      return 0.5;
    },
    spear(o, t) { hiss(o, t, 0.16, 0.25, "bandpass", 700, { f1: 1900, Q: 1.2, d: 0.05 }); tone(o, "sine", 160, 80, t + 0.1, 0.12, 0.3, { d: 0.05 }); return 0.4; },
    bow(o, t) {                                                     // dây cung bật + tên rít đi
      tone(o, "triangle", 210, 120, t, 0.18, 0.22, { d: 0.06 });
      hiss(o, t, 0.03, 0.2, "bandpass", 1500, { d: 0.02 });
      hiss(o, t + 0.04, 0.35, 0.08, "bandpass", 2600, { f1: 1200, Q: 2, a: 0.05, d: 0.1 });
      return 0.6;
    },
    dart(o, t) { hiss(o, t, 0.05, 0.3, "highpass", 2500, { d: 0.02 }); tone(o, "sine", 900, 400, t, 0.12, 0.08, { d: 0.04 }); return 0.3; },
    orb(o, t) { tone(o, "sine", 880, 1320, t, 0.35, 0.08, { a: 0.03, d: 0.12 }); tone(o, "sine", 1760, 1980, t, 0.3, 0.04, { a: 0.02, d: 0.1 }); return 0.5; },
    arrowHit(o, t) { tone(o, "sine", 230, 90, t, 0.09, 0.3, { d: 0.04 }); hiss(o, t, 0.05, 0.18, "lowpass", 1200, { d: 0.03 }); return 0.25; },
    dartHit(o, t) { hiss(o, t, 0.04, 0.15, "highpass", 3000, { d: 0.02 }); return 0.2; },
    orbHit(o, t) { tone(o, "sine", 1320, 660, t, 0.3, 0.07, { d: 0.1 }); hiss(o, t, 0.2, 0.06, "highpass", 4000, { d: 0.08 }); return 0.4; },
    hit(o, t) { hiss(o, t, 0.1, 0.35, "lowpass", 500, { d: 0.05 }); tone(o, "sine", 130, 70, t, 0.12, 0.3, { d: 0.05 }); return 0.3; },
    bite(o, t) { hiss(o, t, 0.06, 0.3, "bandpass", 1300, { Q: 2, d: 0.02 }); hiss(o, t + 0.07, 0.06, 0.25, "bandpass", 1000, { Q: 2, d: 0.02 }); tone(o, "sine", 110, 60, t, 0.12, 0.25, { d: 0.05 }); return 0.3; },
    thud(o, t) { tone(o, "sine", 90, 40, t, 0.3, 0.6, { d: 0.1 }); hiss(o, t, 0.25, 0.35, "lowpass", 300, { d: 0.1 }); return 0.5; },
    wood(o, t) { tone(o, "sine", 170, 120, t, 0.1, 0.3, { d: 0.04 }); hiss(o, t, 0.06, 0.2, "bandpass", 700, { Q: 1.5, d: 0.03 }); return 0.25; },
    die(o, t) {                                                     // người ngã: tiếng kêu ngắn + thịch xuống đất
      const f = 170 + Math.random() * 60;
      tone(o, "sawtooth", f, f * 0.6, t, 0.45, 0.06, { a: 0.04, d: 0.15, lp: 900 });
      tone(o, "sine", 100, 45, t + 0.35, 0.25, 0.3, { d: 0.08 }); hiss(o, t + 0.35, 0.15, 0.18, "lowpass", 400, { d: 0.06 });
      return 0.8;
    },
    dieBeast(o, t) {
      tone(o, "sawtooth", 120, 55, t, 0.7, 0.08, { a: 0.05, d: 0.25, lp: 700 });
      tone(o, "sine", 80, 35, t + 0.5, 0.4, 0.45, { d: 0.12 }); hiss(o, t + 0.5, 0.3, 0.3, "lowpass", 350, { d: 0.12 });
      return 1.2;
    },
    collapse(o, t) { hiss(o, t, 1.4, 0.6, "lowpass", 600, { f1: 120, a: 0.05, d: 0.5 }); for (let i = 0; i < 6; i++) this.wood(o, t + 0.1 + i * 0.13 + Math.random() * 0.05); return 1.8; },
    chop(o, t) { tone(o, "sine", 320, 190, t, 0.06, 0.3, { d: 0.03 }); hiss(o, t, 0.05, 0.22, "bandpass", 1600, { Q: 1.5, d: 0.025 }); return 0.2; },
    mine(o, t) { tone(o, "sine", 2300, 2200, t, 0.18, 0.08, { d: 0.05 }); tone(o, "sine", 3450, 3300, t, 0.12, 0.04, { d: 0.03 }); hiss(o, t, 0.04, 0.12, "highpass", 2000, { d: 0.02 }); return 0.25; },
    hammer(o, t) { tone(o, "sine", 420, 300, t, 0.05, 0.3, { d: 0.025 }); hiss(o, t, 0.03, 0.15, "highpass", 2500, { d: 0.015 }); return 0.15; },
    explosion(o, t) {                                               // nổ: ầm trầm + dội + lửa tung toé
      tone(o, "sine", 85, 28, t, 0.9, 0.9, { d: 0.3 });
      hiss(o, t, 1.2, 0.8, "lowpass", 1400, { f1: 110, d: 0.4 });
      hiss(o, t, 0.3, 0.25, "highpass", 2200, { d: 0.08 });
      return 1.6;
    },
    rock(o, t) { tone(o, "sine", 70, 30, t, 0.7, 0.9, { d: 0.25 }); hiss(o, t, 0.9, 0.7, "lowpass", 700, { f1: 120, d: 0.3 }); hiss(o, t + 0.05, 0.6, 0.15, "bandpass", 1500, { d: 0.2 }); return 1.3; },
    whistle(o, t) { tone(o, "sine", 1700, 500, t, 1.4, 0.05, { a: 0.3, d: 0.5 }); hiss(o, t, 1.4, 0.06, "bandpass", 900, { f1: 300, a: 0.4, d: 0.5 }); return 1.5; },
    fire(o, t) {                                                    // lửa cháy: phừng + lách tách
      hiss(o, t, 1.2, 0.18, "lowpass", 700, { a: 0.1, d: 0.4 });
      for (let i = 0; i < 9; i++) hiss(o, t + Math.random() * 1.1, 0.02, 0.12 * Math.random(), "highpass", 1800, { d: 0.01 });
      return 1.4;
    },
    gust(o, t) { hiss(o, t, 0.7, 0.6, "bandpass", 300, { f1: 900, a: 0.12, d: 0.25 }); tone(o, "sine", 70, 40, t, 0.4, 0.4, { a: 0.06, d: 0.12 }); return 0.9; },
    swish(o, t) { hiss(o, t, 0.5, 0.45, "bandpass", 400, { f1: 1600, Q: 1.2, a: 0.08, d: 0.15 }); return 0.7; },
    whirl(o, t) { [0, 0.16].forEach((k) => hiss(o, t + k, 0.18, 0.35, "bandpass", 800, { f1: 3000, Q: 1.5, a: 0.03, d: 0.05 })); this.sword(o, t + 0.1); return 0.6; },
    volley(o, t) { for (let i = 0; i < 6; i++) this.bow(o, t + i * 0.07); for (let i = 0; i < 8; i++) this.arrowHit(o, t + 0.5 + i * 0.12); return 1.6; },
    horn(o, t) {                                                    // tù và hô hào: tiếng kèn đồng trầm ngân dài
      [220, 330].forEach((f, i) => {
        const x = osc("sawtooth", f * 0.94, t, 1.4), g = gain(0), lp = filter("lowpass", 1200), vib = osc("sine", 5, t, 1.4), vg = gain(3);
        x.frequency.linearRampToValueAtTime(f, t + 0.25); chain(vib, vg); vg.connect(x.frequency);
        chain(x, lp, g, o); env(g, t, i ? 0.05 : 0.09, 0.15, 0.25, 0.9);
      });
      return 1.6;
    },
    heal(o, t) { [523, 659, 784, 1047].forEach((f, i) => tone(o, "sine", f, f, t + i * 0.09, 0.5, 0.07, { a: 0.01, d: 0.18 })); hiss(o, t, 0.6, 0.03, "highpass", 6000, { a: 0.2, d: 0.2 }); return 0.9; },
    revive(o, t) { [392, 523, 659, 784].forEach((f, i) => tone(o, "triangle", f, f, t + i * 0.12, 0.6, 0.07, { a: 0.02, d: 0.25 })); return 1; },
    snare(o, t) { const f = hiss(o, t, 0.6, 0.18, "bandpass", 2800, { Q: 1.5, a: 0.05, d: 0.2 }); f.frequency.linearRampToValueAtTime(1200, t + 0.6); return 0.8; },
    stun(o, t) { tone(o, "sine", 1480, 1480, t, 0.9, 0.06, { d: 0.3 }); tone(o, "sine", 2220, 2220, t, 0.7, 0.03, { d: 0.22 }); return 1; },
    pierce(o, t) { tone(o, "sine", 3200, 700, t, 0.4, 0.07, { d: 0.12 }); hiss(o, t, 0.4, 0.2, "bandpass", 2000, { f1: 600, Q: 2, d: 0.1 }); return 0.5; },
    thunder(o, t) {                                                 // sét đánh: tiếng nổ giòn + sấm rền kéo dài
      hiss(o, t, 0.12, 0.9, "highpass", 1800, { d: 0.06 });
      hiss(o, t + 0.04, 2.2, 0.75, "lowpass", 500, { f1: 90, a: 0.05, d: 0.9 });
      tone(o, "sine", 60, 30, t + 0.05, 1.8, 0.6, { a: 0.04, d: 0.7 });
      return 2.2;
    },
    dive(o, t) { hiss(o, t, 1.0, 0.35, "bandpass", 1800, { f1: 300, Q: 1.3, a: 0.4, d: 0.2 }); return 1.1; },
    levelUp(o, t) {                                                 // nhạc lên cấp: 4 nốt đi lên rồi hợp âm ngân
      [392, 523, 659, 784].forEach((f, i) => tone(o, "square", f, f, t + i * 0.11, 0.2, 0.035, { d: 0.06, lp: 2400 }));
      [523, 659, 784, 1047].forEach((f) => tone(o, "triangle", f, f, t + 0.46, 1, 0.045, { a: 0.02, d: 0.35 }));
      return 1.6;
    },
    alarm(o, t) {                                                   // tù và báo động: 2 hồi trầm
      [0, 0.9].forEach((k) => [147, 220].forEach((f) => {
        const x = osc("sawtooth", f, t + k, 0.75), g = gain(0);
        chain(x, filter("lowpass", 900), g, o); env(g, t + k, 0.07, 0.08, 0.2, 0.5);
      }));
      return 1.9;
    },
    deny(o, t) { tone(o, "square", 150, 120, t, 0.09, 0.08, { d: 0.03, lp: 1200 }); tone(o, "square", 150, 120, t + 0.11, 0.09, 0.07, { d: 0.03, lp: 1200 }); return 0.3; },
    ready(o, t) { tone(o, "sine", 1046, 1046, t, 0.15, 0.05, { d: 0.05 }); tone(o, "sine", 1568, 1568, t + 0.07, 0.2, 0.05, { d: 0.07 }); return 0.4; },
    click(o, t) { tone(o, "sine", 900, 700, t, 0.04, 0.05, { d: 0.015 }); return 0.1; },
  };

  function play(name, p = null, power = 1) {
    if (!ready() || cfg.muted || !SFX[name]) return;
    const now = ctx.currentTime;
    if (now - (last[name] ?? -9) < (GAP[name] ?? 0.03)) return;    // cùng 1 tiếng dồn dập quá thì bỏ bớt
    const o = voice(p, power, 1.5);
    if (!o) return;
    last[name] = now;
    SFX[name].call(SFX, o, now + 0.005);
  }

  // ---------- tiếng quái vật (sound.js) theo đúng chỗ con quái ----------
  function monster(obj) {
    const m = { obj, g: null, pan: null, snd: null };
    monsters.push(m);
    const ensure = () => {
      if (!ready()) return null;
      if (!m.snd) {
        m.g = gain(0); m.pan = ctx.createStereoPanner();
        chain(m.g, m.pan, sfxBus);
        m.snd = createSound({ ctx, out: m.g, engine: false });
        place(m);
      }
      return m.snd;
    };
    const call = (k) => (...a) => { if (cfg.muted) return; const s = ensure(); if (s && near(m)) s[k](...a); };
    return { roar: call("roar"), kaijuRoar: call("kaijuRoar"), breath: call("breath"), flap: call("flap"), stomp: call("stomp"), atomicCharge: call("atomicCharge"), atomicBeam: call("atomicBeam") };
  }
  const tmp = { x: 0, z: 0 };
  const at = (m) => { const e = m.obj.matrixWorld.elements; tmp.x = e[12]; tmp.z = e[14]; return tmp; };
  const near = (m) => m.obj.parent && spot(at(m)).g > 0.02;      // xa quá thì khỏi phát
  function place(m) {
    const S = spot(at(m)), now = ctx.currentTime;
    m.g.gain.setTargetAtTime(m.obj.parent ? S.g * 1.2 : 0, now, 0.1);
    m.pan.pan.setTargetAtTime(S.pan, now, 0.1);
  }

  // ---------- tiếng nền: gió + chim hót ----------
  const amb = { wind: null, windF: null, birdT: 2, t: 0 };
  function startAmbience() {
    amb.windF = filter("bandpass", 380, 0.8);
    amb.wind = gain(0.12);
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start();
    chain(s, amb.windF, amb.wind, ambBus);
  }
  function bird(t) {
    const o = gain(0.5 + Math.random() * 0.5), pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    chain(o, pan, ambBus);
    const base = 2600 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {                                   // vài tiếng líu lo: vút lên / xuống nhanh
      const at = t + i * (0.09 + Math.random() * 0.06), x = osc("sine", base * (0.9 + Math.random() * 0.2), at, 0.08), g = gain(0);
      x.frequency.exponentialRampToValueAtTime(base * (Math.random() < 0.5 ? 1.35 : 0.75), at + 0.07);
      chain(x, g, o); env(g, at, 0.035, 0.01, 0.025);
    }
  }

  // ---------- nhạc nền: yên bình (đàn gảy ngũ cung + nền êm) <-> trận đánh (trống trận + bè trầm dồn dập) ----------
  const music = { next: 0, step: 0, calm: null, war: null, mel: 4, chord: 0 };
  const BPM = 96, STEP = 60 / BPM / 2;                              // nốt móc đơn
  const CALM = [0, 2, 4, 7, 9, 12, 14, 16];                         // ngũ cung trưởng (C)
  const CHORDS = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]];   // C, Am, F, G (số MIDI)
  const WAR_BASS = [45, 45, 57, 45, 48, 45, 43, 45];                // A thứ, giật
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  function musicTick() {
    if (!music.calm) { music.calm = gain(1); music.war = gain(0); music.calm.connect(musicBus); music.war.connect(musicBus); }
    const now = ctx.currentTime;
    music.calm.gain.setTargetAtTime(Math.max(0, 1 - intensity * 1.4), now, 0.8);
    music.war.gain.setTargetAtTime(Math.min(1, intensity * 1.4), now, 0.6);
    while (music.next < now + 0.3) {
      const t = music.next, s = music.step;
      // --- nhẹ nhàng ---
      if (intensity < 0.75) {
        if (s % 16 === 0) {                                           // nền hợp âm êm đổi mỗi 2 ô nhịp
          music.chord = (s / 16) % 4;
          CHORDS[music.chord].forEach((m) => tone(music.calm, "sine", hz(m), hz(m), t, STEP * 16, 0.025, { a: 0.6, d: 1.2, lp: 900 }));
        }
        if (s % 2 === 0 && Math.random() < 0.62) {                    // đàn gảy: đi dạo ngũ cung
          music.mel = Math.max(0, Math.min(CALM.length - 1, music.mel + Math.round((Math.random() - 0.5) * 3)));
          const f = hz(60 + CALM[music.mel]);
          tone(music.calm, "triangle", f, f, t, 0.9, 0.05, { a: 0.004, d: 0.28, lp: 2600 });
        }
      }
      // --- trống trận ---
      if (intensity > 0.05) {
        const W = music.war;
        if (s % 4 === 0) tone(W, "sine", 120, 42, t, 0.35, 0.55, { d: 0.12 });                 // trống cái
        if (s % 8 === 6 || s % 8 === 7) tone(W, "sine", 95, 60, t, 0.25, 0.35, { d: 0.08 });   // trống phụ dồn
        if (s % 4 === 2) hiss(W, t, 0.12, 0.12, "bandpass", 1800, { d: 0.04 });               // tiếng rền mặt trống
        const b = WAR_BASS[s % 8];
        tone(W, "sawtooth", hz(b), hz(b), t, STEP * 0.9, 0.05, { d: STEP * 0.35, lp: 500 });   // bè trầm giật
        if (s % 32 === 0 || s % 32 === 20) [57, 64].forEach((m) => tone(W, "sawtooth", hz(m), hz(m), t, STEP * 5, 0.03, { a: 0.05, d: 0.4, lp: 1400 }));   // kèn đồng
      }
      music.next += STEP;
      music.step++;
    }
  }

  // ---------- mỗi khung hình ----------
  let placeT = 0;
  function update(dt, { battle = 0 } = {}) {
    if (!ready()) return;
    want = battle;
    intensity += (want - intensity) * Math.min(1, dt * (want > intensity ? 1.2 : 0.25));   // vào trận nhanh, nguôi chậm
    if (cfg.music > 0 && !cfg.muted) musicTick(); else music.next = ctx.currentTime + 0.3;
    amb.t += dt;
    const gust = 0.7 + 0.3 * Math.sin(amb.t * 0.5) * Math.sin(amb.t * 0.17 + 1);
    amb.wind.gain.setTargetAtTime(0.1 * gust, ctx.currentTime, 0.4);
    amb.windF.frequency.setTargetAtTime(280 + 260 * gust, ctx.currentTime, 0.5);
    if ((amb.birdT -= dt) <= 0) { amb.birdT = 1.5 + Math.random() * 4; if (intensity < 0.4) bird(ctx.currentTime + 0.05); }
    if ((placeT -= dt) <= 0) { placeT = 0.1; for (let i = monsters.length - 1; i >= 0; i--) { const m = monsters[i]; if (m.g) place(m); if (!m.obj.parent && !m.g) monsters.splice(i, 1); } }
  }

  // ---------- nút chỉnh âm thanh ----------
  function apply() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {}
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(cfg.muted ? 0 : 0.85, now, 0.05);
    sfxBus.gain.setTargetAtTime(cfg.sfx, now, 0.05);
    musicBus.gain.setTargetAtTime(cfg.music * 0.5, now, 0.05);
    ambBus.gain.setTargetAtTime(cfg.amb * 0.6, now, 0.05);
  }
  function mount(el) {
    const wrap = document.createElement("span");
    wrap.className = "snd-ctl";
    wrap.innerHTML = `<button type="button" class="snd-btn" title="Âm thanh (bấm để tắt / bật, giữ chuột để chỉnh)"></button>
      <div class="snd-pop" hidden>
        <label>🔊 Tiếng đánh nhau <input type="range" min="0" max="1" step="0.05" data-k="sfx"></label>
        <label>🎵 Nhạc nền <input type="range" min="0" max="1" step="0.05" data-k="music"></label>
        <label>🌿 Tiếng gió, chim <input type="range" min="0" max="1" step="0.05" data-k="amb"></label>
        <label class="snd-mute"><input type="checkbox" data-k="muted"> Tắt hết tiếng</label>
      </div>`;
    const btn = wrap.querySelector(".snd-btn"), pop = wrap.querySelector(".snd-pop");
    const show = () => { btn.textContent = cfg.muted ? "🔇" : "🔊"; pop.querySelectorAll("input").forEach((i) => { if (i.type === "checkbox") i.checked = cfg[i.dataset.k]; else i.value = cfg[i.dataset.k]; }); };
    btn.addEventListener("click", (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; });
    pop.addEventListener("input", (e) => { const i = e.target, k = i.dataset.k; cfg[k] = i.type === "checkbox" ? i.checked : +i.value; apply(); show(); });
    pop.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.addEventListener("pointerdown", (e) => { if (!wrap.contains(e.target)) pop.hidden = true; });
    show();
    el.appendChild(wrap);
    return wrap;
  }

  return {
    play, monster, update, mount, start,
    get ready() { return ready(); },
    get intensity() { return intensity; },
    get muted() { return cfg.muted; }, set muted(v) { cfg.muted = !!v; apply(); },
    get voices() { return voices.length; },
  };
}
