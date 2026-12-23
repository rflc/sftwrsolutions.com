// Generates the "server row" artwork: the server_stack idea laid out like src/res/dc.png.
// A row of racks on the right of an aisle, receding to a vanishing point left of the frame.
// Each rack holds wide, horizontal servers, and every server is built from upright bars.
// Bars drop in from above, join, hold, then dissolve downwards (same transition and style
// as server_stack / traffic7: logo colors, hard edges, ordered dither, transparent).
// Writes: server_row.gif (looping preview), server_row.png (assembled still) and
//         server_row_frames/000.png ... (one file per frame, for scroll scrubbing).
// Usage: node server_row_gen.js [outDir]      (no dependencies)
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const W = 600, H = 930, SS = 2, FRAMES = 96, DELAY = 40;
const IN_END = 0.44, OUT_START = 0.56;             // assembled between these points of the timeline
const BW = W * SS, BH = H * SS;

// ---- colors (same as traffic7) ----
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const WHITE = [255, 255, 255];
const C = {
  orange: hex('#e17a3e'), navy: hex('#3d52a6'), cyan: hex('#24addc'), indigo: hex('#3d50a5'),
  flame: hex('#e85f29'), red: hex('#f02623'), blue: hex('#2c58aa'), sky: hex('#00bbed'),
};
const PALE_SKY = mix(C.sky, WHITE, 0.72), PALE_ORANGE = mix(C.orange, WHITE, 0.7);
const DEEP = mix(C.navy, [0, 0, 0], 0.45), SHADE = mix(C.navy, [0, 0, 0], 0.55);
const COOL = [C.navy, C.cyan, C.blue, C.sky, C.indigo, C.blue, C.cyan, C.navy, C.sky, C.blue, PALE_SKY];
const WARM = [C.orange, C.flame, C.orange, C.flame, C.red, PALE_ORANGE];

let seed = 20261216;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + rnd() * (b - a);
let last = null;
const pick = a => { let c; do c = a[Math.floor(rnd() * a.length)]; while (c === last); return last = c; };

// ---- scene. Unit = one rack width. x: to the right of the camera, y: up, z: distance ----
// Rack spacing, vanishing point and horizon are measured from dc.png.
const RH = 2.53;                                   // rack height
const slabs = [];
// order / leave 0..1 = when the slab arrives / goes within the sequence
function slab(x0, x1, y0, y1, z0, z1, col, order, leave = order) {
  const s = { x0, x1, y0, y1, z0, z1, col, order, leave, drop: range(0.55, 1), lights: [] };
  slabs.push(s);
  return s;
}
const POST = mix(mix(C.navy, C.sky, 0.35), WHITE, 0.8);
const FAMILIES = [                                 // each server keeps to one color family
  [C.navy, C.indigo, C.blue], [C.blue, C.navy, C.cyan], [C.cyan, C.sky, C.blue], [C.sky, C.cyan, PALE_SKY],
  [C.navy, C.blue, C.indigo], [C.orange, C.flame, PALE_ORANGE], [C.flame, C.orange, C.red],
];
const UNITS = 9, BASE = 0.07, TOPY = RH - 0.3, UH = (TOPY - BASE) / UNITS, PW = 0.1;
let lastFam = -1;

function rack(X, z, pos) {                         // pos: 0 far .. 1 near
  const at = v => 0.5 * pos + 0.28 * v + range(0, 0.22);      // far racks first, each from the bottom up
  // dark interior and blank panel above the servers
  for (let k = 0; k < 4; k++) {
    const o = 0.5 * pos + range(0, 0.1);
    slab(X + 0.07, X + 0.12, 0, RH - 0.02, z + k / 4, z + (k + 1) / 4, DEEP, o, Math.min(1, o + 0.25));
  }
  const PN = 6, pw = (1 - PW) / PN;
  for (let k = 0; k < PN; k++)
    slab(X + 0.02, X + 0.07, TOPY + 0.02, RH - 0.07, z + PW + k * pw, z + PW + (k + 0.86) * pw, k % 3 === 1 ? C.blue : mix(C.navy, DEEP, 0.45), at(1));
  // servers
  const detail = z < 6 ? 1 : z < 9 ? 0.7 : 0.45;
  for (let u = 0; u < UNITS; u++) {
    let f; do f = rnd() < 0.2 ? 5 + Math.floor(rnd() * 2) : Math.floor(rnd() * 5); while (f === lastFam);
    lastFam = f;
    const fam = FAMILIES[f], warm = f > 4, y0 = BASE + u * UH, y1 = y0 + UH - 0.035, za = z + PW + 0.015, zb = z + 0.985;
    const out = range(0, 0.02), n = u / (UNITS - 1);
    let v = za;
    while (v < zb - 0.01) {
      const r = rnd();
      let w = (r < 0.3 ? 0.2 : r < 0.75 ? 0.1 : 0.05) / detail;
      if (zb - v - w < 0.05) w = zb - v;
      const gap = Math.min(0.012, w * 0.15);
      const col = rnd() < 0.09 ? pick(warm ? COOL : WARM) : pick(fam);
      const b = slab(X - out - pick([0, 0.012, 0.024]), X + 0.07, y0, y1, v, v + w - gap, col, at(n));
      const c = v + (w - gap) / 2, hh = y1 - y0;
      if (detail > 0.5) {
        if (w > 0.15) {                            // vents and a status light
          const m = detail === 1 ? 4 : 3, st = (w - gap) / (m + 1);
          for (let i = 1; i <= m; i++) b.lights.push([v + i * st - st * 0.22, v + i * st + st * 0.22, y0 + hh * 0.42, y1 - hh * 0.14, SHADE]);
          b.lights.push([v + st * 0.8, v + st * 1.5, y0 + hh * 0.14, y0 + hh * 0.27, warm ? C.sky : C.flame]);
          b.lights.push([v + st * 2.2, v + st * 2.9, y0 + hh * 0.14, y0 + hh * 0.27, WHITE]);
        } else if (w > 0.07 && rnd() < 0.6) {      // a column of lights
          const k = 1 + Math.floor(rnd() * 3);
          for (let i = 0; i < k; i++) b.lights.push([c - 0.014, c + 0.014, y0 + hh * (0.18 + i * 0.22), y0 + hh * (0.3 + i * 0.22), i ? WHITE : warm ? PALE_SKY : C.orange]);
        }
      }
      v += w;
    }
  }
  // top rail and base, also cut into upright pieces
  for (let k = 0; k < 4; k++) {
    const za = z + PW + k * pw * 1.5, zb = za + pw * 1.5 - 0.008;
    slab(X - 0.04, X + 0.07, RH - 0.065, RH - 0.005, za, zb, POST, at(1));
    slab(X - 0.04, X + 0.07, 0, BASE - 0.015, za, zb, POST, at(0));
  }
  // post on the near side of the rack
  slab(X - 0.055, X + 0.025, 0, RH, z, z + PW, POST, 0.5 * pos + 0.05, Math.min(1, 0.5 * pos + 0.4));
}
// a block of racks with an end panel (upright slabs) facing the camera and a post at the far end
function rackBlock(X, z, n, depth, p0, p1) {
  for (let i = n - 1; i >= 0; i--) rack(X, z + i, p0 + (p1 - p0) * (1 - i / Math.max(1, n - 1)));
  slab(X - 0.055, X + 0.025, 0, RH, z + n, z + n + PW, POST, 0.5 * p0);
  for (let x = X + 0.025; x < X + depth - 0.01;) {
    let w = range(0.035, 0.1);
    if (X + depth - x - w < 0.035) w = X + depth - x;
    slab(x, x + w - 0.004, 0, RH + range(-0.02, 0.012), z + range(0, 0.04), z + 0.3,
      rnd() < 0.12 ? pick(WARM) : pick([C.navy, C.blue, C.indigo, C.cyan, C.blue, C.sky, C.navy]), 0.5 * p1 + range(0, 0.35), 0.5 * p1 + range(0.1, 0.5));
    x += w;
  }
}
rackBlock(1.31, 9.1, 7, 0.75, 0, 0.35);
rackBlock(1.46, 2.9, 5, 0.4, 0.45, 1);

// ---- camera: looking straight down the aisle, vanishing point left of the subject ----
const FOC = 928, CAMY = 1.49, VX = -18, VY = 404;
const proj = (x, y, z) => [(VX + FOC * x / z) * SS, (VY + FOC * (CAMY - y) / z) * SS, 1 / z];

// ---- rasterizer: z-buffer + screen-door dither (order independent) ----
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = v => (v = clamp(v)) * v * (3 - 2 * v);
let zb, cb;
function quad(pts, vs, col, fade, bias = 0) {       // vs: position along the slab, 0 bottom .. 1 top
  const p = pts.map(q => proj(...q));
  const c = (col[0] << 16) | (col[1] << 8) | col[2];
  for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
    const A = p[a], B = p[b], D = p[d];
    const area = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(area) < 1e-6) continue;
    const xa = Math.max(0, Math.floor(Math.min(A[0], B[0], D[0]))), xe = Math.min(BW - 1, Math.ceil(Math.max(A[0], B[0], D[0])));
    const ya = Math.max(0, Math.floor(Math.min(A[1], B[1], D[1]))), ye = Math.min(BH - 1, Math.ceil(Math.max(A[1], B[1], D[1])));
    for (let y = ya; y <= ye; y++) for (let x = xa; x <= xe; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w1 = ((px - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (py - A[1])) / area;
      const w2 = ((B[0] - A[0]) * (py - A[1]) - (px - A[0]) * (B[1] - A[1])) / area;
      const w0 = 1 - w1 - w2;
      if (w0 < -1e-7 || w1 < -1e-7 || w2 < -1e-7) continue;
      const iz = w0 * A[2] + w1 * B[2] + w2 * D[2], i = y * BW + x;
      if (iz + bias <= zb[i]) continue;
      const fx = (x / SS) | 0, fy = (y / SS) | 0;
      const al = fade(w0 * vs[a] + w1 * vs[b] + w2 * vs[d], fy);
      if (al < 0.999 && al <= BAYER[(fy & 3) * 4 + (fx & 3)]) continue;
      zb[i] = iz + bias; cb[i] = c;
    }
  }
}

const IN_LEN = 0.4, OUT_LEN = 0.42;                 // share of each phase one slab needs
function drawSlab(s, t) {
  const p = clamp((t / IN_END - s.order * (1 - IN_LEN)) / IN_LEN);
  const q = clamp(((t - OUT_START) / (1 - OUT_START) - s.leave * (1 - OUT_LEN)) / OUT_LEN);
  if (p <= 0 || q >= 1) return;
  const dy = s.drop * (1 - p) ** 3 - s.drop * 0.9 * q ** 2;
  const fade = (v, fy) => {
    let a = 1;
    if (p < 1) a *= smooth(2 * p - v);              // lower end appears first, tail follows
    if (q > 0) a *= 1 - smooth(2 * q - (1 - v));    // upper end dissolves first
    if (p < 1 || q > 0) a *= smooth(fy / 48) * smooth((H - fy) / 48);   // never a cut at the frame
    return a;
  };
  const { x0, x1, z0, z1 } = s, y0 = s.y0 + dy, y1 = s.y1 + dy;
  const top = mix(s.col, WHITE, 0.3), end = mix(s.col, SHADE, s.col === POST ? 0.16 : 0.3), under = mix(s.col, SHADE, s.col === POST ? 0.3 : 0.6);
  // aisle side, end towards the camera, then whichever of top / underside is visible
  quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [0, 0, 1, 1], s.col, fade);
  quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, 1, 1], end, fade);
  if (y1 < CAMY) quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [1, 1, 1, 1], top, fade);
  if (y0 > CAMY) quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, 0, 0, 0], under, fade);
  const hgt = s.y1 - s.y0;
  for (const [a, b, l, u, col] of s.lights) {
    const va = (l - s.y0) / hgt, vb = (u - s.y0) / hgt;
    quad([[x0, l + dy, a], [x0, l + dy, b], [x0, u + dy, b], [x0, u + dy, a]], [va, va, vb, vb], col, fade, 1e-5);
  }
}

function renderFrame(f) {
  zb = new Float32Array(BW * BH); cb = new Int32Array(BW * BH).fill(-1);
  for (const s of slabs) drawSlab(s, f / (FRAMES - 1));
  const out = new Int32Array(W * H).fill(-1), n = SS * SS;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let k = 0, r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const c = cb[(y * SS + dy) * BW + x * SS + dx];
      if (c >= 0) { k++; r += c >> 16; g += (c >> 8) & 255; b += c & 255; }
    }
    if (k * 2 >= n) out[y * W + x] = (Math.round(r / k) << 16) | (Math.round(g / k) << 8) | Math.round(b / k);
  }
  return out;
}

// ---- shared palette: the 255 most used colors, index 0 = transparent ----
const frames = [];
for (let f = 0; f < FRAMES; f++) frames.push(renderFrame(f));
const count = new Map();
for (const fr of frames) for (const c of fr) if (c >= 0) count.set(c, (count.get(c) || 0) + 1);
const pal = [...count].sort((a, b) => b[1] - a[1]).slice(0, 255).map(e => e[0]);
const near = new Map(pal.map((c, i) => [c, i + 1]));
const index = c => {
  if (c < 0) return 0;
  let i = near.get(c);
  if (i === undefined) {
    let best = Infinity;
    pal.forEach((p, k) => {
      const d = ((p >> 16) - (c >> 16)) ** 2 + (((p >> 8) & 255) - ((c >> 8) & 255)) ** 2 + ((p & 255) - (c & 255)) ** 2;
      if (d < best) { best = d; i = k + 1; }
    });
    near.set(c, i);
  }
  return i;
};
const PAL = Buffer.alloc(768);
pal.forEach((c, i) => { PAL[i * 3 + 3] = c >> 16; PAL[i * 3 + 4] = (c >> 8) & 255; PAL[i * 3 + 5] = c & 255; });
const indexed = frames.map(fr => Uint8Array.from(fr, index));

// ---- writers ----
function png(px) {
  const chunk = (type, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, data.length + 8)), data.length + 8);
    return b;
  };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(W, 0); hd.writeUInt32BE(H, 4); hd[8] = 8; hd[9] = 3;
  const raw = Buffer.alloc((W + 1) * H);
  for (let y = 0; y < H; y++) raw.set(px.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('PLTE', PAL),
    chunk('tRNS', Buffer.from([0])), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function lzw(px) {
  const out = []; let acc = 0, bits = 0, size = 9, next = 258, dict = new Map();
  const emit = c => { acc |= c << bits; bits += size; while (bits >= 8) { out.push(acc & 255); acc >>>= 8; bits -= 8; } };
  emit(256);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = cur * 256 + px[i], hit = dict.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    emit(cur);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { emit(256); dict = new Map(); next = 258; size = 9; }
    cur = px[i];
  }
  emit(cur);
  if (next === (1 << size) && size < 12) size++;    // the decoder adds one more entry here
  emit(257); if (bits) out.push(acc & 255);
  return out;
}
function gif(list) {
  const u16 = v => [v & 255, v >> 8], parts = [Buffer.from('GIF89a'), Buffer.from([...u16(W), ...u16(H), 0xf7, 0, 0]), PAL,
    Buffer.from([0x21, 0xff, 11]), Buffer.from('NETSCAPE2.0'), Buffer.from([3, 1, 0, 0, 0])];
  for (const px of list) {
    parts.push(Buffer.from([0x21, 0xf9, 4, 0x09, ...u16(DELAY / 10), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(W), ...u16(H), 0, 8]));
    const d = lzw(px);
    for (let i = 0; i < d.length; i += 255) { const s = d.slice(i, i + 255); parts.push(Buffer.from([s.length, ...s])); }
    parts.push(Buffer.from([0]));
  }
  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}

const dir = process.argv[2] || __dirname, fdir = path.join(dir, 'server_row_frames');
fs.mkdirSync(fdir, { recursive: true });
let total = 0;
indexed.forEach((px, f) => { const b = png(px); total += b.length; fs.writeFileSync(path.join(fdir, String(f).padStart(3, '0') + '.png'), b); });
fs.writeFileSync(path.join(dir, 'server_row.png'), png(indexed[FRAMES >> 1]));
const g = gif(indexed);
fs.writeFileSync(path.join(dir, 'server_row.gif'), g);
console.log(slabs.length, 'slabs,', count.size, 'colors; gif', g.length, 'bytes; frames', total, 'bytes');

// optional contact sheet for checking: SHEET=file.png (on white, half size)
if (process.env.SHEET) {
  const pickF = [6, 14, 22, 30, 38, 48, 58, 66, 74, 84], cols = 5, w = W, h = H;
  const big = new Uint8Array(cols * w / 2 * h);
  const SW = cols * w / 2, raw = Buffer.alloc((SW * 3 + 1) * h, 255);
  for (let y = 0; y < h; y++) raw[y * (SW * 3 + 1)] = 0;
  pickF.forEach((f, n) => {
    const ox = (n % cols) * w / 2, oy = Math.floor(n / cols) * h / 2;
    for (let y = 0; y < h / 2; y++) for (let x = 0; x < w / 2; x++) for (let j = 0; j < 3; j++) {
      let v = 0;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = indexed[f][(y * 2 + b) * w + x * 2 + a]; v += i ? PAL[i * 3 + j] : 255; }
      raw[(oy + y) * (SW * 3 + 1) + 1 + (ox + x) * 3 + j] = v / 4;
    }
  });
  const ch = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(SW, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  fs.writeFileSync(process.env.SHEET, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', hd), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]));
}
