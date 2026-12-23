// Generates "koi": two koi chasing each other's tail in an endless circle (after
// src/res/yingyang.png), in the style of traffic7.gif and server_row2.gif. Each fish is a
// bundle of traffic lanes bent around the circle: raised bars in the logo colors that flow
// from head to tail, with gaps, hard edges and dithered ends. One fish is warm, one is cool,
// and each carries a spot of the other's color, as in a yin-yang.
// Writes: koi.gif (seamless loop, one full lap) and koi.png (still).
// Usage: node koi_gen.js [outDir]      (no dependencies)
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const W = 640, H = 580, SS = 2, FRAMES = 240, DELAY = 40;       // 9.6 s per lap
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
const ELEV = 60 * Math.PI / 180, DIST = 6, FOC = 1090, CX = W / 2, CY = H / 2 - 29;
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
const SWIM = 5;                                     // tail beats per lap
const wave = (u, t) => (0.012 + 0.1 * (Math.max(0, u) / 2.4) ** 2) * Math.sin(2 * Math.PI * SWIM * t - 2.3 * u);

// a streak: path(s) -> [u, lat, halfwidth, z], s 0..1, with its own bars and dissolving ends
function streak(list, o) {
  const segs = [];
  let s = range(0, 0.1);
  const per = 1 + range(0.02, 0.1);                // pattern period, a bit longer than the streak
  while (s < per - 0.03) {
    const len = Math.min(range(...o.seg), per - s - range(0.015, 0.03));
    if (len > 0.03) segs.push([s, len, rnd() < 0.3 ? pick(o.pool) : o.col]);
    s += len + range(...o.gap);
  }
  list.push({ ...o, segs, per, phase: rnd() });     // phase staggers the gaps between lanes
}
const koi = [WARMS, COOLS].map((pool, k) => {
  const other = k ? WARMS : COOLS, list = [];
  const pale = k ? PALE_SKY : PALE_ORANGE;
  const mixPool = [...pool, ...pool, ...pool, pick(other)];
  let last = null;
  const next = () => { let c; do c = pick(pool); while (c === last); return last = c; };
  // body: lanes that follow the outline, bunching up at the head and tail root
  for (let q = -1; q < 0.99;) {
    const r = rnd();
    let w = r < 0.4 ? range(0.2, 0.28) : r < 0.8 ? range(0.1, 0.15) : range(0.045, 0.07);
    if (1 - q - w < 0.05) w = 1 - q;
    const m = q + w / 2, edge = Math.abs(m), hw = (w - 0.022) / 2;
    const u0 = 0.17 * edge ** 2.5 + range(0, 0.02), u1 = BODY + range(-0.2, 0.16);
    const col = next();
    // a still layer under the moving bars keeps the head whole, then dissolves along the back
    list.push({
      segs: [[0, 1, mix(col, SHADE, 0.12)]], per: 2, flow: 0, h: 0.03,
      path: s => { const u = u0 + 0.95 * s, b = halfWidth(u); return [u, m * b, (w / 2 - 0.004) * b, 0.55 * b * Math.sqrt(1 - 0.85 * m * m) - 0.012]; },
      fade: s => smooth((1 - s) / 0.55),
    });
    streak(list, {
      pool: mixPool, col, seg: [0.16, 0.6], gap: [0.015, 0.04], flow: 2, h: range(0.035, 0.07),
      path: s => { const u = u0 + (u1 - u0) * s, b = halfWidth(u); return [u, m * b, hw * b, 0.55 * b * Math.sqrt(1 - 0.85 * m * m)]; },
      fade: s => smooth(s / 0.03 + 0.35) * smooth((1 - s) / 0.16),
    });
    q += w;
  }
  // tail: two lobes fanning out, the inner one fuller, each streak with its own length
  const FAN = 19;
  for (let i = 0; i < FAN; i++) {
    const q = -1 + 2 * (i + 0.5) / FAN, lobe = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, Math.abs(q) / 0.72) - Math.PI / 2);
    const len = 0.46 + 0.44 * lobe + range(-0.05, 0.07), u0 = BODY - 0.1 + range(0, 0.06), thin = rnd() < 0.35;
    const reach = q < 0 ? 0.46 : 0.36;
    streak(list, {
      pool: mixPool, col: rnd() < 0.3 ? pale : next(), seg: [0.25, 0.7], gap: [0.03, 0.09], flow: 2, h: range(0.015, 0.035),
      path: s => [u0 + len * s, q * (0.04 + reach * s ** 1.35), (0.04 + reach * s ** 1.35) / FAN * (thin ? 0.6 : 0.94), 0.03 + 0.02 * (1 - s)],
      fade: s => smooth(s / 0.1) * smooth((1 - s) / 0.48),
    });
  }
  // side fins: long narrow blades swept back
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const u0 = 0.5 + i * 0.045, len = 0.62 - i * 0.07, out = (side > 0 ? 0.36 : 0.3) - i * 0.055;
    streak(list, {
      pool: mixPool, col: i === 1 ? pale : next(), seg: [0.3, 0.8], gap: [0.03, 0.08], flow: 1, h: 0.02, fin: side,
      path: s => [u0 + len * s, side * (halfWidth(u0) * 0.9 + out * s ** 0.85), 0.017 * (1 - 0.55 * s), 0.05 * (1 - s)],
      fade: s => smooth((1 - s) / 0.6),
    });
  }
  // mouth: a pale arc just ahead of the nose
  list.push({
    segs: [[0, 1, pale]], per: 2, flow: 0, h: 0.035, across: 14,
    path: s => { const x = 2 * s - 1; return [-0.05 + 0.095 * x * x, 0.125 * x, 0.017, 0.03]; }, fade: () => 1,
  });
  // the yin-yang spot: short bars of the other fish's color, set on the head
  for (let i = -3; i <= 3; i++) {
    const half = 0.12 * Math.sqrt(1 - (i / 3.6) ** 2);
    list.push({
      segs: [[0, 1, pick(other.slice(0, 5))]], per: 2, flow: 0, h: 0.05,
      path: s => [0.44 + half * (2 * s - 1), i * 0.034, 0.0155, 0.245], fade: () => 1,
    });
  }
  // wake: a few thin lines along the circle towards the other fish, like road markings
  for (const [lat, u0, len] of [[0.2, 2.1, 0.8], [-0.2, 2.2, 0.65], [0.43, 1.5, 1.1]]) streak(list, {
    pool: [pale, pick(pool)], col: rnd() < 0.5 ? pale : pick(pool), seg: [0.1, 0.4], gap: [0.05, 0.16], flow: 1, h: 0.006, calm: true,
    path: s => [u0 + len * s, lat, 0.007, 0], fade: s => smooth(s / 0.25) * smooth((1 - s) / 0.6),
  });
  return list;
});

const STEP = 0.035;                                 // length of one straight piece, radians
function drawKoi(list, k, t) {
  const head = -2 * Math.PI * t + k * Math.PI + 0.9;                        // clockwise
  const at = (u, lat, z, calm, flap) => {
    const r = 1 + lat + (calm ? 0 : wave(u, t)) + flap, a = head + u;
    return [r * Math.cos(a), r * Math.sin(a), z];
  };
  for (const L of list) {
    const span = Math.abs(L.path(1)[0] - L.path(0)[0]);
    const flapNow = L.fin ? 0.035 * Math.sin(2 * Math.PI * SWIM * t + (L.fin > 0 ? 0.6 : 2.2)) : 0;
    for (const [s0, len, col] of L.segs) for (const wrap of [-L.per, 0]) {
      const a = s0 + ((t * L.flow + (L.phase || 0)) % 1) * L.per + wrap;
      const sa = Math.max(0, a), sb = Math.min(1, a + len);
      if (sb - sa < 1e-4) continue;
      const n = L.across || Math.max(1, Math.ceil((sb - sa) * span / STEP));
      const top = mix(col, WHITE, 0.08), side = mix(col, SHADE, 0.36), end = mix(col, SHADE, 0.22);
      let p = null;
      for (let i = 0; i <= n; i++) {
        const s = sa + (sb - sa) * i / n, [u, lat, hw, z] = L.path(s), al = L.fade(s), fl = flapNow * s;
        const du = L.across ? hw : 0, dl = L.across ? 0 : hw;                  // 'across' runs sideways
        const c = [at(u - du, lat - dl, z, L.calm, fl), at(u + du, lat + dl, z, L.calm, fl),
          at(u + du, lat + dl, z + L.h, L.calm, fl), at(u - du, lat - dl, z + L.h, L.calm, fl)];
        if (p) {
          const v = [p.al, al, al, p.al];
          quad([p.c[3], c[3], c[2], p.c[2]], v, top);
          quad([p.c[0], c[0], c[3], p.c[3]], v, side);
          quad([p.c[1], c[1], c[2], p.c[2]], v, side);
        }
        if (i === 0 || i === n) quad(c, [al, al, al, al], end);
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

const dir = process.argv[2] || __dirname;
fs.writeFileSync(path.join(dir, 'koi.png'), png(indexed[0]));
const g = gif(indexed);
fs.writeFileSync(path.join(dir, 'koi.gif'), g);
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
