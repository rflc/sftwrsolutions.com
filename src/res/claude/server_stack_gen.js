// Generates the "server stack" artwork in the style of traffic7.gif: 3D blocks in the logo
// colors, hard edges, screen-fixed ordered dither for every fade, transparent background.
// A blade-server rack seen from the front-left, built only from upright slabs. They drop in
// from above, join into the rack, hold, then dissolve downwards.
// Writes: server_stack.gif (looping preview), server_stack.png (assembled still) and
//         server_stack_frames/000.png ... (one file per frame, for scroll scrubbing).
// Usage: node server_stack_gen.js [outDir]      (no dependencies)
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const W = 560, H = 640, SS = 2, FRAMES = 96, DELAY = 40;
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

// ---- rack (x: left-right along the front, y: up, z: away from the front) ----
const RW = 250, RD = 210, RH = 430, TIERS = 4, TGAP = 8;
const slabs = [];
// order 0..1 = when it arrives (and leaves) within the sequence
function slab(x0, x1, y0, y1, z0, z1, col, order) {
  const s = { x0, x1, y0, y1, z0, z1, col, order, drop: range(170, 290), leave: order, lights: [] };
  slabs.push(s);
  return s;
}
// body: rows of upright slabs one behind the other; their ends are the rack's left side
for (let z = 16; z < RD - 4;) {
  let t = range(9, 30);
  if (RD - z - t < 9) t = RD - z;
  const front = z === 16;
  let prev = null;
  for (let x = 0; x < RW - 1;) {
    let w = front ? RW / 7 : range(34, 80);
    if (RW - x - w < 30) w = RW - x;
    const col = front ? DEEP : rnd() < (x ? 0.2 : 0.1) ? pick(WARM) : pick([C.navy, C.blue, C.indigo, C.cyan, C.navy, C.blue, C.sky]);
    const b = slab(x ? x : range(-4, 2), x + w - (front ? 0 : 1.5), 0, RH + (front ? 0 : range(-4, 4)), z, z + t - 1.5, col, 0.5 * rnd());
    b.leave = front ? 0.45 + 0.5 * rnd() : 0.3 + 0.7 * rnd();
    x += w;
  }
  z += t;
}
// corner posts framing the front
for (const x of [-8, RW]) slab(x, x + 8, 0, RH + 7, -9, 22, x < 0 ? C.blue : C.navy, x < 0 ? 0.12 : 0.3).leave = x < 0 ? 0.6 : 0.8;
// front: four tiers of blades
const th = (RH - TGAP * (TIERS - 1)) / TIERS;
for (let r = 0; r < TIERS; r++) {
  const y0 = r * (th + TGAP);
  for (let x = 0; x < RW - 3;) {
    const roll = rnd();
    let w = roll < 0.45 ? 27 : roll < 0.85 ? 13.5 : 6.75;     // full, half and quarter width modules
    if (RW - x - w < 6) w = RW - x;
    const warm = rnd() < 0.2;
    const s = slab(x, x + w - 1.8, y0, y0 + th, -pick([0, 2, 4, 7]), 14.5,
      pick(warm ? WARM : COOL), 0.22 + 0.5 * r / (TIERS - 1) + range(0, 0.28));
    const b = w - 1.8, m = x + b / 2, yt = s.y1;
    if (w > 20) {
      // wide blade: vent slits on top, drive handle and status lights below
      const n = Math.floor((b - 8) / 5);
      for (let i = 0; i < n; i++) {
        const vx = m + (i - (n - 1) / 2) * 5;
        s.lights.push([vx - 1.1, vx + 1.1, yt - 44, yt - 9, SHADE]);
      }
      s.lights.push([x + 5, x + 8.5, y0 + 10, y0 + 40, warm ? PALE_ORANGE : PALE_SKY]);
      s.lights.push([x + b - 8, x + b - 4, y0 + 10, y0 + 15, warm ? C.sky : C.red]);
      s.lights.push([x + b - 8, x + b - 4, y0 + 19, y0 + 24, WHITE]);
    } else if (w > 9) {
      const n = 1 + Math.floor(rnd() * 3), base = y0 + range(12, 50);
      for (let i = 0; i < n; i++)
        s.lights.push([m - 1.9, m + 1.9, base + i * 9, base + i * 9 + 5, i ? WHITE : warm ? PALE_SKY : C.flame]);
    }
    x += w;
  }
}

// ---- camera: in front and to the left, slightly above the top; verticals stay vertical ----
const YAW = 40 * Math.PI / 180, DIST = 1000, FOC = 1000, CAMY = RH + 70;
const SN = Math.sin(YAW), CS = Math.cos(YAW), SX = W / 2 + 4, SY = H / 2 - 12;
const Y_SHIFT = SY - FOC * (CAMY - RH / 2) / DIST;
const proj = (x, y, z) => {
  const dx = x - RW / 2, dz = z - RD / 2, d = DIST + dx * SN + dz * CS;
  return [(SX + FOC * (dx * CS - dz * SN) / d) * SS, (Y_SHIFT + FOC * (CAMY - y) / d) * SS, 1 / d];
};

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
    if (p < 1 || q > 0) a *= smooth(fy / 50) * smooth((H - fy) / 50);   // never a cut at the frame
    return a;
  };
  const { x0, x1, z0, z1 } = s, y0 = s.y0 + dy, y1 = s.y1 + dy;
  const top = mix(s.col, WHITE, 0.3), side = mix(s.col, SHADE, 0.42);
  quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, 1, 1], s.col, fade);
  quad([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [0, 0, 1, 1], side, fade);
  quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [1, 1, 1, 1], top, fade);
  const hgt = s.y1 - s.y0;
  for (const [a, b, l, u, col] of s.lights) {
    const va = (l - s.y0) / hgt, vb = (u - s.y0) / hgt;
    quad([[a, l + dy, z0], [b, l + dy, z0], [b, u + dy, z0], [a, u + dy, z0]], [va, va, vb, vb], col, fade, 1e-7);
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

const dir = process.argv[2] || __dirname, fdir = path.join(dir, 'server_stack_frames');
fs.mkdirSync(fdir, { recursive: true });
let total = 0;
indexed.forEach((px, f) => { const b = png(px); total += b.length; fs.writeFileSync(path.join(fdir, String(f).padStart(3, '0') + '.png'), b); });
fs.writeFileSync(path.join(dir, 'server_stack.png'), png(indexed[FRAMES >> 1]));
const g = gif(indexed);
fs.writeFileSync(path.join(dir, 'server_stack.gif'), g);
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
