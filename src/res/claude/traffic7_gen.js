// Generates traffic7.gif: traffic6.gif stretched 30% wider (rendered natively): traffic3.gif (wide, low-angle two-carriageway "data traffic"
// road with 3D blocks) on a transparent background. Near the image border every lane
// dissolves over its own stretch, at different points, so the frame edges disappear.
// Left carriageway flows toward the viewer, right carriageway flows away.
// Usage: node traffic7_gen.js [out.gif]   (needs gifenc + pngjs)
const fs = require('fs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PNG } = require('pngjs');

const XS = 1.3;                                    // horizontal stretch vs. traffic6
const W = 1248, H = 240, FRAMES = 300, DELAY = 30;   // ~33 fps, 9 s loop
const SS = 2;                                     // supersampling factor
const CX = W / 2, HY = 6;                         // horizon / vanishing point near the top edge
const CAMH = H - HY;                              // camera height: ground at the bottom row has scale 1
const D0 = 560;                                   // distance to the bottom row (larger = flatter view)
const F = D0;                                     // focal length, so 1 world unit = 1 px at the bottom row
const P = 2000;                                   // pattern period along the road
const FADE0 = 0.17, FADE1 = 0.06;                 // horizon fade, by perspective scale (1 = bottom row)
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

// ---- border cut-offs ----
// Each lane stops at its own distance before it would reach the bottom or side border.
let seed2 = 4242;
const rnd2 = () => ((seed2 = (seed2 * 16807) % 2147483647) / 2147483647);
let seed3 = 777;
const rnd3 = () => ((seed3 = (seed3 * 16807) % 2147483647) / 2147483647);
const taperLen = () => 140 + 620 * rnd3();         // length of each lane's fade-out stretch
function nearCut(xOuter) {
  const zExit = Math.max(D0 * 1.03, F * XS * xOuter / (W / 2) * 1.03);   // where it would hit the frame
  return zExit + 8 + 300 * rnd2() ** 1.8;
}

// ---- lanes ----
const WARM = [LOGO.orange, LOGO.flame, LOGO.orange, LOGO.flame, LOGO.red, TINT.paleOrange]; // red as an accent
const COOL = [LOGO.navy, LOGO.cyan, LOGO.blue, LOGO.sky, LOGO.indigo, TINT.paleSky, TINT.paleNavy, TINT.deep];
const KINDS = {
  thick: { w: [16, 36], h: [10, 18], a: [0.84, 0.95], k: [1], seg: [760, 1600], gap: [50, 180] },
  mid:   { w: [6, 13],  h: [5, 9],   a: [0.88, 0.97], k: [1, 2], seg: [360, 1040], gap: [60, 280] },
  thin:  { w: [2, 4],   h: [2, 4],   a: [0.9, 1], k: [2, 2], seg: [40, 520], gap: [50, 260] },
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
  const warmSide = side < 0;
  const pool = () => (rnd() < 0.7) === warmSide ? WARM : COOL;
  const col = pick(warmSide ? WARM : COOL), a = range(...K.a), k = pick(K.k);
  const segs = [];
  let u = rnd() * 100;
  while (true) {
    const len = range(...K.seg), gap = range(...K.gap);
    if (u + len + 40 > P) break;
    segs.push([u, len, rnd() < 0.4 ? pick(pool()) : col]);
    u += len + gap;
  }
  lanes.push({ x0: x - w / 2, x1: x + w / 2, h, a, k, dir: side < 0 ? -1 : 1, segs, zcut: nearCut(Math.abs(x) + w / 2), lf: taperLen() });
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 8; i++) addLane('thick', side);
  for (let i = 0; i < 14; i++) addLane('mid', side);
  for (let i = 0; i < 18; i++) addLane('thin', side);
}

// ---- rasterizer (supersampled, premultiplied alpha on a transparent backdrop) ----
const BW = W * SS, BH = H * SS, NEAR = 40;
const proj = p => [SS * (CX + XS * F * p[0] / p[2]), SS * (HY + F * (CAMH - p[1]) / p[2])];
const fadeOf = sc => sc >= FADE0 ? 1 : sc <= FADE1 ? 0 : ((sc - FADE1) / (FADE0 - FADE1)) ** 1.6;
const rowFade = new Float32Array(BH).map((_, y) => fadeOf(((y + 0.5) / SS - HY) / CAMH));
let rgb, cov, fmin;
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
function fill(poly3, col, alpha, fm = 1) {
  const c = clipNear(poly3);
  if (c.length < 3) return;
  const pts = c.map(proj);
  const y0 = Math.max(0, Math.ceil(Math.min(...pts.map(p => p[1])) - 0.5));
  const y1 = Math.min(BH - 1, Math.floor(Math.max(...pts.map(p => p[1])) - 0.5));
  for (let y = y0; y <= y1; y++) {
    const g = rowFade[y] * fm;                    // horizon fade x lane fade-out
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
        // bars are solid on empty ground; their alpha only blends with what is beneath
        const al = g * (cov[i] > 0 ? alpha : 1);
        rgb[j] += col[0] * al - rgb[j] * al;
        rgb[j + 1] += col[1] * al - rgb[j + 1] * al;
        rgb[j + 2] += col[2] * al - rgb[j + 2] * al;
        cov[i] = cov[i] + (1 - cov[i]) * g;
        if (g < fmin[i]) fmin[i] = g;
      }
    }
  }
}
const ZFAR = F / FADE1 + 50;
const ground = (x0, x1, col, a, zn) => fill([[x0, 0, zn], [x1, 0, zn], [x1, 0, ZFAR], [x0, 0, ZFAR]], col, a);
// road markings, each with its own cut-off
const MARKS = [[-EDGE - 6, -EDGE, LOGO.navy, 0.9], [EDGE, EDGE + 6, LOGO.navy, 0.9], [-16, -9, LOGO.orange, 0.95], [9, 16, LOGO.orange, 0.95]]
  .map(([x0, x1, col, a]) => ({ x0, x1, col, a, zcut: nearCut(Math.max(Math.abs(x0), Math.abs(x1))), lf: taperLen() }));
// a road line that dissolves over its fade-out stretch like the traffic
function mark(m) {
  const zf = m.zcut + m.lf;
  ground(m.x0, m.x1, m.col, m.a, zf);
  for (let k = 0; k < 16; k++) {
    const za = m.zcut + m.lf * k / 16, zb = m.zcut + m.lf * (k + 1) / 16, u = (k + 0.5) / 16;
    fill([[m.x0, 0, za], [m.x1, 0, za], [m.x1, 0, zb], [m.x0, 0, zb]], m.col, m.a, u * u * (3 - 2 * u));
  }
}

// a raised block from z0 (near) to z1 (far); lit from above-left
// Within L.lf of the lane's cut line the block dissolves (sliced, each slice drawn at
// its own partial coverage, which becomes a screen-fixed dither in the final GIF).
const FSLICES = 16;
function block(L, z0, z1, col) {
  const { x0, x1, h, a, zcut, lf } = L;
  const top = mix(col, WHITE, 0.12), front = mix(col, SHADE, 0.22), side = mix(col, SHADE, 0.38);
  const fade = z => { const u = Math.min(1, Math.max(0, (z - zcut) / lf)); return u * u * (3 - 2 * u); };
  const zs = [z0];
  for (let k = 1; k < FSLICES; k++) { const zb = zcut + lf * k / FSLICES; if (zb > z0 && zb < z1) zs.push(zb); }
  zs.push(z1);
  for (let n = zs.length - 2; n >= 0; n--) {               // far slices first
    const za = zs[n], zb = zs[n + 1], fm = fade((za + zb) / 2);
    if (fm <= 0) continue;
    if (x1 < 0) fill([[x1, 0, za], [x1, 0, zb], [x1, h, zb], [x1, h, za]], side, a, fm);
    if (x0 > 0) fill([[x0, 0, za], [x0, 0, zb], [x0, h, zb], [x0, h, za]], side, a, fm);
    fill([[x0, h, za], [x1, h, za], [x1, h, zb], [x0, h, zb]], top, a, fm);
  }
  const f0 = fade(z0);
  if (f0 > 0) fill([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], front, a, f0);
}

const mod = (a, m) => ((a % m) + m) % m;
function renderFrame(f) {
  rgb = new Float32Array(BW * BH * 3);
  fmin = new Float32Array(BW * BH).fill(1);
  cov = new Float32Array(BW * BH);
  // static road
  for (const m of MARKS) mark(m);
  // blocks, painted far to near
  const objs = [];
  for (const L of lanes) {
    const shift = mod(L.dir * (f / FRAMES) * L.k * P, P);
    for (const [p, len, col] of L.segs) {
      for (let s = mod(p + shift, P) - P; s < ZFAR - D0; s += P) {
        const z0 = Math.max(D0 + s, L.zcut), z1 = D0 + s + len;   // cut at the lane's border line
        if (z1 <= z0 || z0 > ZFAR) continue;
        objs.push({ z: Math.max(z0, NEAR), L, z0, z1, col });
      }
    }
  }
  objs.sort((a, b) => b.z - a.z);
  for (const o of objs) block(o.L, o.z0, o.z1, o.col);
  // downsample
  const out = new Float32Array(W * H * 3), oc = new Float32Array(W * H), om = new Float32Array(W * H).fill(1), n = SS * SS;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const b = (y * SS + dy) * BW + x * SS + dx;
      out[i * 3] += rgb[b * 3] / n; out[i * 3 + 1] += rgb[b * 3 + 1] / n; out[i * 3 + 2] += rgb[b * 3 + 2] / n;
      oc[i] += cov[b] / n;
      if (fmin[b] < om[i]) om[i] = fmin[b];
    }
  }
  return { rgb: out, cov: oc, fmin: om };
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
  // clean 50% threshold on edges; ordered dither only where something is fading
  const inFade = fr.fmin[i] < 0.999;
  fr.cov[i] = c > (inFade ? BAYER[(y & 3) * 4 + (x & 3)] : 0.5) ? 1 : 0;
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
const out = process.argv[2] || 'traffic7.gif';
fs.writeFileSync(out, gif.bytes());
console.log('wrote', out, gif.bytes().length, 'bytes,', lanes.length, 'lanes');
