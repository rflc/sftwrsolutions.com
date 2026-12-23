// Generates traffic4.gif: wide, low-angle view of the two-carriageway "data traffic"
// road with 3D blocks (traffic3.gif), evenly colored on both sides, on a fully
// transparent background (fades and edges are dithered, never blended to white).
// Left carriageway flows toward the viewer, right carriageway flows away.
// Usage: node traffic4_gen.js [out.gif]   (needs gifenc + pngjs)
const fs = require('fs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PNG } = require('pngjs');

const W = 960, H = 192, FRAMES = 180, DELAY = 50;
const SS = 2;                                     // supersampling factor
const CX = W / 2, HY = -7;                        // vanishing point just above the top edge
const CAMH = H - HY;                              // camera height: ground at the bottom row has scale 1
const D0 = 560;                                   // distance to the bottom row (larger = flatter view)
const F = D0;                                     // focal length, so 1 world unit = 1 px at the bottom row
const P = 2000;                                   // pattern period along the road
const FADE0 = 0.11, FADE1 = 0.025;                 // horizon fade, by perspective scale (1 = bottom row)
const MED = 48, EDGE = 505;                       // half median gap, road half width (bottom-row px)
const LW = 1.4;                                   // lateral scale vs. traffic2

const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const LOGO = {
  orange: hex('#e17a3e'), navy: hex('#3d52a6'), cyan: hex('#24addc'), indigo: hex('#3d50a5'),
  flame: hex('#e85f29'), red: hex('#f02623'), blue: hex('#2c58aa'), sky: hex('#00bbed'),
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const WHITE = [255, 255, 255];
const TINT = {
  paleSky: mix(LOGO.sky, WHITE, 0.72), paleOrange: mix(LOGO.orange, WHITE, 0.7),
  paleNavy: mix(LOGO.navy, WHITE, 0.68), deep: mix(LOGO.navy, [0, 0, 0], 0.45),
  road: mix(LOGO.navy, WHITE, 0.9),
};
const SHADE = mix(LOGO.navy, [0, 0, 0], 0.55);

let seed = 20261214;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];
const range = (a, b) => a + rnd() * (b - a);

// ---- lanes ----
const WARM = [LOGO.orange, LOGO.flame, LOGO.orange, LOGO.flame, LOGO.red, TINT.paleOrange]; // red as an accent
const COOL = [LOGO.navy, LOGO.cyan, LOGO.blue, LOGO.sky, LOGO.indigo, TINT.paleSky, TINT.paleNavy, TINT.deep];
const KINDS = {
  thick: { w: [16, 36], h: [10, 18], a: [0.84, 0.95], k: [1], seg: [760, 1600], gap: [50, 180] },
  mid:   { w: [6, 13],  h: [5, 9],   a: [0.88, 0.97], k: [1, 2], seg: [360, 1040], gap: [60, 280] },
  thin:  { w: [2, 4],   h: [2, 4],   a: [0.9, 1], k: [2, 3], seg: [40, 520], gap: [50, 260] },
};
const lanes = [];
function addLane(kind, side) {
  const K = KINDS[kind];
  const w = range(...K.w) * LW, h = range(...K.h);
  // keep blocks mostly side by side: allow at most a small lateral overlap
  let x;
  for (let tries = 0; ; tries++) {
    if (tries > 40) return;
    x = side * range(MED + 12 + w / 2, EDGE - 14 - w / 2);
    const ok = lanes.every(o => Math.min(x + w / 2, o.x1) - Math.max(x - w / 2, o.x0) < 0.4 * Math.min(w, o.x1 - o.x0));
    if (ok) break;
  }
  const pool = () => (rnd() < 0.5 ? WARM : COOL);   // same mix on both sides
  const col = null,                              // base color assigned after placement
   a = range(...K.a), k = pick(K.k);
  const segs = [];
  let u = rnd() * 100;
  while (true) {
    const len = range(...K.seg), gap = range(...K.gap);
    if (u + len + 40 > P) break;
    segs.push([u, len, rnd() < 0.4 ? pick(pool()) : null]);
    u += len + gap;
  }
  lanes.push({ x0: x - w / 2, x1: x + w / 2, h, a, k, dir: side < 0 ? -1 : 1, segs, kind, side });
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 8; i++) addLane('thick', side);
  for (let i = 0; i < 14; i++) addLane('mid', side);
  for (let i = 0; i < 18; i++) addLane('thin', side);
}
// even coloring: on each side, lanes of each size alternate warm/cool from the median outward
for (const side of [-1, 1]) for (const kind of ['thick', 'mid', 'thin']) {
  const ls = lanes.filter(l => l.side === side && l.kind === kind).sort((a, b) => Math.abs(a.x0 + a.x1) - Math.abs(b.x0 + b.x1));
  ls.forEach((l, i) => {
    const base = pick((i + (side > 0 ? 1 : 0) + (kind === 'mid' ? 1 : 0)) % 2 ? COOL : WARM);
    l.segs.forEach(sg => { if (!sg[2]) sg[2] = base; });
  });
}
if (process.env.STATS) for (const side of [-1, 1]) {
  let warm = 0, all = 0;
  for (const l of lanes.filter(l => l.side === side)) for (const [, len, c] of l.segs) { const ar = len * (l.x1 - l.x0); all += ar; if (WARM.includes(c)) warm += ar; }
  console.log(side < 0 ? 'left' : 'right', 'warm share', (warm / all).toFixed(2));
}

// ---- rasterizer (supersampled, alpha "over" on white) ----
const BW = W * SS, BH = H * SS, NEAR = 40;
const proj = p => [SS * (CX + F * p[0] / p[2]), SS * (HY + F * (CAMH - p[1]) / p[2])];
const fadeOf = sc => sc >= FADE0 ? 1 : sc <= FADE1 ? 0 : ((sc - FADE1) / (FADE0 - FADE1)) ** 1.6;
const rowFade = new Float32Array(BH).map((_, y) => fadeOf(((y + 0.5) / SS - HY) / CAMH));
let rgb, cov;
function clipNear(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ain = a[2] >= NEAR, bin = b[2] >= NEAR;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
    }
  }
  return out;
}
function fill(poly3, col, alpha) {
  const c = clipNear(poly3);
  if (c.length < 3) return;
  const pts = c.map(proj);
  const y0 = Math.max(0, Math.ceil(Math.min(...pts.map(p => p[1])) - 0.5));
  const y1 = Math.min(BH - 1, Math.floor(Math.max(...pts.map(p => p[1])) - 0.5));
  for (let y = y0; y <= y1; y++) {
    const g = rowFade[y];                         // geometric/fade coverage
    if (g <= 0) continue;
    const sy = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy))
        xs.push(a[0] + (sy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(BW - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) {
        const i = y * BW + x, j = i * 3;
        // bars are solid on empty ground; their alpha only blends with bars beneath
        const al = g * (cov[i] > 0 ? alpha : 1);
        // premultiplied "over" on a transparent backdrop
        rgb[j] += col[0] * al - rgb[j] * al;
        rgb[j + 1] += col[1] * al - rgb[j + 1] * al;
        rgb[j + 2] += col[2] * al - rgb[j + 2] * al;
        cov[i] = cov[i] + (1 - cov[i]) * g;
      }
    }
  }
}
const ZFAR = F / FADE1 + 50;
const ground = (x0, x1, col, a) => fill([[x0, 0, NEAR], [x1, 0, NEAR], [x1, 0, ZFAR], [x0, 0, ZFAR]], col, a);

// a raised block from z0 (near) to z1 (far); lit from above-left
function block(L, z0, z1, col) {
  const { x0, x1, h, a } = L;
  const top = mix(col, WHITE, 0.12), front = mix(col, SHADE, 0.22), side = mix(col, SHADE, 0.38);
  if (x1 < 0) fill([[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], side, a);
  if (x0 > 0) fill([[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], side, a);
  fill([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], top, a);
  fill([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], front, a);
}

const mod = (a, m) => ((a % m) + m) % m;
function renderFrame(f) {
  rgb = new Float32Array(BW * BH * 3);
  cov = new Float32Array(BW * BH);
  // static road markings (no surface fill: the background stays transparent)
  ground(-EDGE - 6, -EDGE, LOGO.navy, 0.9);
  ground(EDGE, EDGE + 6, LOGO.navy, 0.9);
  ground(-16, -9, LOGO.orange, 0.95);
  ground(9, 16, LOGO.orange, 0.95);
  // blocks, painted far to near
  const objs = [];
  for (const L of lanes) {
    const shift = mod(L.dir * (f / FRAMES) * L.k * P, P);
    for (const [p, len, col] of L.segs) {
      for (let s = mod(p + shift, P) - P; s < ZFAR - D0; s += P) {
        const z0 = D0 + s, z1 = z0 + len;
        if (z1 < NEAR || z0 > ZFAR) continue;
        objs.push({ z: Math.max(z0, NEAR), L, z0, z1, col });
      }
    }
  }
  objs.sort((a, b) => b.z - a.z);
  for (const o of objs) block(o.L, o.z0, o.z1, o.col);
  // downsample
  const out = new Float32Array(W * H * 3), oc = new Float32Array(W * H), n = SS * SS;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const b = (y * SS + dy) * BW + x * SS + dx;
      out[i * 3] += rgb[b * 3] / n; out[i * 3 + 1] += rgb[b * 3 + 1] / n; out[i * 3 + 2] += rgb[b * 3 + 2] / n;
      oc[i] += cov[b] / n;
    }
  }
  return { rgb: out, cov: oc };
}

const frames = [];
for (let f = 0; f < FRAMES; f++) frames.push(renderFrame(f));

// global palette from a sample of frames (index 0 reserved for transparency)
// un-premultiply; partial coverage (edges, horizon fade) becomes an ordered dither
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
for (const fr of frames) for (let i = 0; i < W * H; i++) {
  const c = fr.cov[i];
  if (c > 0) for (let j = 0; j < 3; j++) fr.rgb[i * 3 + j] = Math.min(255, fr.rgb[i * 3 + j] / c);
  const x = i % W, y = (i / W) | 0;
  fr.cov[i] = c > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0;
}
const TH = 0.5;
const sample = [];
for (let f = 0; f < FRAMES; f += 12) {
  const { rgb, cov } = frames[f];
  for (let i = 0; i < W * H; i++) if (cov[i] > TH) sample.push(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255);
}
const pal = quantize(Uint8Array.from(sample.map(Math.round)), 255, { format: 'rgb444' });
const palette = [[0, 0, 0], ...pal];

const gif = GIFEncoder();
const indexed = [];
for (const { rgb, cov } of frames) {
  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 255;
  }
  const idx = applyPalette(rgba, pal, 'rgb444');
  for (let i = 0; i < W * H; i++) idx[i] = cov[i] > TH ? idx[i] + 1 : 0;
  indexed.push(idx);
  gif.writeFrame(idx, W, H, { palette, delay: DELAY, transparent: true, transparentIndex: 0, dispose: 2, repeat: 0 });
}
gif.finish();
const out = process.argv[2] || 'traffic4.gif';
fs.writeFileSync(out, gif.bytes());
console.log('wrote', out, gif.bytes().length, 'bytes,', lanes.length, 'lanes');
