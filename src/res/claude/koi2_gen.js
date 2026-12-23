// Generates "koi 2": the two circling koi of koi.gif, abstracted further so they belong with
// traffic7.gif and server_row2.gif. Each fish is only a loose formation of straight, rigid
// blocks (thick, mid, thin) on a few curved lanes: stepped outline, see-through gaps, dithered
// ends, no drawn details. Blocks flow from head to tail. One fish is warm, the other cool.
// Writes: koi2.gif (seamless loop, one full lap) and koi2.png (still).
// With --scroll it writes the page version instead: koi2_frames/000.png ... (one lap, 1.3x
// larger so text fits inside the circle), driven by src/js/scroll_art.js.
// Usage: node koi2_gen.js [--scroll] [outDir]      (no dependencies)
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const SCROLL = process.argv.includes('--scroll'), ZOOM = SCROLL ? 1.3 : 1;
const W = 760 * ZOOM, H = 600 * ZOOM, SS = 2, FRAMES = SCROLL ? 120 : 280, DELAY = 40;       // 11.2 s per lap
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

const PALE_NAVY = mix(C.navy, WHITE, 0.68);
const WARMS = [C.orange, C.flame, C.orange, C.flame, C.red, C.red, PALE_ORANGE];
const COOLS = [C.navy, C.cyan, C.blue, C.sky, C.cyan, DEEP, C.sky, PALE_SKY];

let seed = 8888;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + rnd() * (b - a);
const pick = a => a[Math.floor(rnd() * a.length)];

// ---- camera: above the circle (radius 1), tilted so the bars show their sides ----
const ELEV = 50 * Math.PI / 180, DIST = 6, FOC = 1417 * ZOOM, CX = W / 2, CY = H / 2 - 40 * ZOOM;
const SE = Math.sin(ELEV), CE = Math.cos(ELEV);
const proj = (x, y, z) => {
  const d = DIST + y * CE - z * SE;
  return [(CX + FOC * x / d) * SS, (CY - FOC * (y * SE + z * CE) / d) * SS, 1 / d];
};

// ---- rasterizer: z-buffer + screen-door dither (order independent) ----
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = v => (v = clamp(v)) * v * (3 - 2 * v);
let zb, cb;
function quad(pts, vs, col, bias = 0) {             // vs: opacity at each corner, drawn as dither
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
      const al = w0 * vs[a] + w1 * vs[b] + w2 * vs[d];
      if (al < 0.999 && al <= BAYER[(fy & 3) * 4 + (fx & 3)]) continue;
      zb[i] = iz + bias; cb[i] = c;
    }
  }
}

// ---- fish anatomy. u: angle behind the nose (radians), lat: offset from the spine, + = outwards ----
const BODY = 1.72;                                  // nose to tail root
const PROFILE = [[0, 0.12], [0.05, 0.185], [0.13, 0.25], [0.25, 0.305], [0.38, 0.315], [0.55, 0.265], [0.72, 0.17], [0.87, 0.09], [1, 0.05]];
function halfWidth(u) {
  const t = clamp(u / BODY);
  let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < t) i++;
  const [a, va] = PROFILE[i - 1], [b, vb] = PROFILE[i];
  return va + (vb - va) * (1 - Math.cos(Math.PI * (t - a) / (b - a))) / 2;
}
const KOI = 0.66;                                   // fish size relative to the circle (1 = nose to tail)
const SWIM = 5;                                     // tail beats per lap
const wave = (u, t) => (0.012 + 0.1 * (Math.max(0, u) / 2.4) ** 2) * Math.sin(2 * Math.PI * SWIM * t - 2.3 * u);

// a lane: path(s) -> [u, lat, halfwidth, z], s 0..1, carrying its own blocks
function lane(list, o) {
  const segs = [], span = o.path(1)[0] - o.path(0)[0], per = 1 + range(0.03, 0.1);
  let s = 0, prev = null;
  while (s < per - 0.04) {
    const len = Math.min(range(...o.seg) / span, per - s - 0.03);
    let col; do col = rnd() < 0.42 ? pick(o.pool) : o.col; while (col === prev && rnd() < 0.5);
    if (len > 0.04) segs.push([s, len, prev = col, o.h * range(0.8, 1.25)]);
    s += len + range(...o.gap) / span;
  }
  list.push({ ...o, segs, per, phase: rnd() });
}
const koi = [WARMS, COOLS].map((pool, k) => {
  const other = k ? WARMS : COOLS, pale = k ? PALE_SKY : PALE_ORANGE, list = [];
  let last = null;
  const next = () => { let c; do c = pick(pool); while (c === last); return last = c; };
  const mixed = [...pool, ...pool, pick(other)];
  // body: seven lanes, [center, width] as a share of the outline, at staggered starts and ends
  const BODYLANES = [[-0.89, 0.2], [-0.585, 0.37], [-0.31, 0.12], [-0.02, 0.4], [0.275, 0.13], [0.54, 0.34], [0.86, 0.24]];
  const START = [0.3, 0.08, 0.02, 0, 0.05, 0.1, 0.34], END = [-0.3, -0.06, 0.14, 0.02, 0.2, 0, -0.22];
  BODYLANES.forEach(([m, w], i) => {
    const u0 = START[i], u1 = BODY + END[i], wide = w > 0.3;
    lane(list, {
      pool, col: next(), seg: wide ? [0.2, 0.46] : [0.1, 0.5], gap: wide ? [0.025, 0.05] : [0.03, 0.12], flow: 1,
      h: wide ? 0.1 : w > 0.18 ? 0.075 : 0.05,
      path: s => { const u = u0 + (u1 - u0) * s, b = halfWidth(u); return [u, m * b, Math.max(0.011, w * b / 2 - 0.005), 0.35 * b * (1 - m * m)]; },
      fade: s => smooth(s / 0.02 + 0.5) * smooth((1 - s) / 0.15),
    });
  });
  // tail: two lobes of a few heavy blocks each, spreading apart and dissolving at different lengths
  const TAIL = [[-1, 0.6, 0.04], [-0.78, 0.82, 0.062], [-0.52, 0.66, 0.03], [-0.2, 0.4, 0.042], [0.22, 0.42, 0.03], [0.55, 0.74, 0.056], [0.82, 0.84, 0.032], [1, 0.62, 0.044]];
  for (const [q, len, hw] of TAIL) {
    const u0 = BODY - 0.06 + range(0, 0.08), reach = q < 0 ? 0.42 : 0.33;
    lane(list, {
      pool: [...mixed, pale], col: next(), seg: [0.14, 0.34], gap: [0.025, 0.07], flow: 1, h: hw > 0.05 ? 0.06 : 0.04,
      path: s => [u0 + len * s, q * (0.05 + reach * s ** 1.25), hw * (0.45 + 0.55 * Math.min(1, s * 2.2)), 0.02],
      fade: s => smooth(s / 0.06 + 0.3) * smooth((1 - s) / 0.62),
    });
  }
  // side fins: one thick and one thin run of blocks
  for (const side of [-1, 1]) for (const [du, out, hw, len] of [[0, 0.34, 0.032, 0.58], [0.13, 0.2, 0.014, 0.46]]) {
    const u0 = 0.56 + du;
    lane(list, {
      pool: mixed, col: next(), seg: [0.16, 0.3], gap: [0.025, 0.06], flow: 1, h: 0.04, fin: side,
      path: s => [u0 + len * s, side * (halfWidth(u0) + 0.03 + (side > 0 ? out : out * 0.85) * s), hw, 0.01],
      fade: s => smooth((1 - s) / 0.75),
    });
  }
  // wake: thin dashes along the circle, like the road markings
  for (const [lat, u0, len] of [[0.02, 2.35, 1.6], [0.46, 1.6, 1.5]]) lane(list, {
    pool: [pale, next()], col: pale, seg: [0.08, 0.26], gap: [0.06, 0.14], flow: 1, h: 0.008, calm: true,
    path: s => [u0 + len * s, lat, 0.009, 0], fade: s => smooth(s / 0.25) * smooth((1 - s) / 0.6),
  });
  return list;
});

function drawKoi(list, k, t) {
  const head = -2 * Math.PI * t + k * Math.PI + 0.9;                        // clockwise
  for (const L of list) {
    const flapNow = L.fin ? 0.03 * Math.sin(2 * Math.PI * SWIM * t + (L.fin > 0 ? 0.6 : 2.2)) : 0;
    const at = s => {
      const [u, lat] = L.path(s), r = 1 + KOI * (lat + (L.calm ? 0 : wave(u, t)) + flapNow * s), a = head + KOI * u;
      return [r * Math.cos(a), r * Math.sin(a)];
    };
    for (const [s0, len, col, h0] of L.segs) for (const wrap of [-L.per, 0]) {
      const a = s0 + ((t * L.flow + (L.phase || 0)) % 1) * L.per + wrap;
      const sa = Math.max(0, a), sb = Math.min(1, a + len);
      if (sb - sa < 1e-3) continue;
      // one rigid, straight block from A to B; its width comes from the middle
      const A = at(sa), B = at(sb), mid = L.path((sa + sb) / 2), hw = KOI * mid[2], z = KOI * mid[3], h = KOI * h0;
      const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d * hw, ny = dx / d * hw;
      const top = mix(col, WHITE, 0.1), side = mix(col, SHADE, 0.38), end = mix(col, SHADE, 0.22), N = 5;
      let p = null;
      for (let i = 0; i <= N; i++) {
        const e = i / N, x = A[0] + dx * e, y = A[1] + dy * e, al = L.fade(sa + (sb - sa) * e);
        const c = [[x - nx, y - ny, z], [x + nx, y + ny, z], [x + nx, y + ny, z + h], [x - nx, y - ny, z + h]];
        if (p) {
          const v = [p.al, al, al, p.al];
          quad([p.c[3], c[3], c[2], p.c[2]], v, top);
          quad([p.c[0], c[0], c[3], p.c[3]], v, side);
          quad([p.c[1], c[1], c[2], p.c[2]], v, side);
        }
        if (i === 0 || i === N) quad(c, [al, al, al, al], end);
        p = { c, al };
      }
    }
  }
}

function renderFrame(f) {
  zb = new Float32Array(BW * BH); cb = new Int32Array(BW * BH).fill(-1);
  for (const k of [0, 1]) drawKoi(koi[k], k, f / FRAMES);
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

const dir = process.argv.slice(2).find(a => !a.startsWith('--')) || __dirname;
if (SCROLL) {
  const fdir = path.join(dir, 'koi2_frames');
  fs.mkdirSync(fdir, { recursive: true });
  let total = 0;
  indexed.forEach((px, f) => { const b = png(px); total += b.length; fs.writeFileSync(path.join(fdir, String(f).padStart(3, '0') + '.png'), b); });
  console.log(FRAMES, 'frames,', W, 'x', H + ',', total, 'bytes');
  process.exit();
}
fs.writeFileSync(path.join(dir, 'koi2.png'), png(indexed[0]));
const g = gif(indexed);
fs.writeFileSync(path.join(dir, 'koi2.gif'), g);
if (process.env.SHEET) {                            // loop check: change between neighboring frames
  const diff = (a, b) => indexed[a].reduce((n, v, i) => n + (v !== indexed[b][i]), 0);
  console.log('last->first', diff(FRAMES - 1, 0), 'typical', diff(0, 1), diff(100, 101));
}
console.log(count.size, 'colors; gif', g.length, 'bytes');

// optional contact sheet for checking: SHEET=file.png (on white, half size)
if (process.env.SHEET) {
  const pickF = [0, 12, 24, 60, 120, 180], cols = 3, w = W, h = H;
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
