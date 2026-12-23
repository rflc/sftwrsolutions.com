// Generates traffic.gif: abstract "data traffic" — diagonal bars in the logo
// palette (after diagonal_lines_art.png) streaming like packets through lanes.
// Usage: node traffic_gen.js [out.gif]   (needs gifenc + pngjs)
const fs = require('fs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PNG } = require('pngjs');

const W = 480, H = 480, FRAMES = 120, DELAY = 50;
const ANG = 40 * Math.PI / 180;
const D = [Math.cos(ANG), -Math.sin(ANG)];   // flow direction (toward top-right)
const N = [Math.sin(ANG), Math.cos(ANG)];    // across lanes (toward bottom-right)
const CX = W / 2, CY = H / 2;
const P = 1000;                              // lane pattern period along flow (px)

const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
// logo.svg colors
const LOGO = {
  orange: hex('#e17a3e'), navy: hex('#3d52a6'), cyan: hex('#24addc'), indigo: hex('#3d50a5'),
  flame: hex('#e85f29'), red: hex('#f02623'), blue: hex('#2c58aa'), sky: hex('#00bbed'),
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const WHITE = [255, 255, 255];
const TINT = {
  paleSky: mix(LOGO.sky, WHITE, 0.72), paleOrange: mix(LOGO.orange, WHITE, 0.7),
  paleNavy: mix(LOGO.navy, WHITE, 0.68), deep: mix(LOGO.navy, [0, 0, 0], 0.45),
};

let seed = 20261214;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];
const range = (a, b) => a + rnd() * (b - a);

// Visible span along the flow for a lane at offset v (chord of the square).
function chord(v) {
  let lo = -Infinity, hi = Infinity;
  for (const [c, d, n, lim] of [[CX, D[0], N[0], W], [CY, D[1], N[1], H]]) {
    // c + u*d + v*n in [0, lim]
    const a = (0 - c - v * n) / d, b = (lim - c - v * n) / d;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
  }
  return [lo, hi];
}

// ---- lanes ----
const KINDS = {
  thick: { w: [16, 36], col: [LOGO.orange, LOGO.flame, LOGO.navy, LOGO.cyan, LOGO.blue, TINT.paleSky, TINT.paleOrange, TINT.paleNavy], a: [0.82, 0.95], k: [1], seg: [380, 800], gap: [25, 70] },
  mid:   { w: [6, 13],  col: [LOGO.orange, LOGO.flame, LOGO.cyan, LOGO.sky, LOGO.indigo, TINT.deep, TINT.paleSky, TINT.paleOrange], a: [0.85, 0.97], k: [1, 2], seg: [180, 520], gap: [30, 120] },
  thin:  { w: [2, 4],   col: [LOGO.flame, LOGO.red, LOGO.sky, LOGO.cyan, TINT.deep, LOGO.orange, TINT.paleNavy], a: [0.9, 1], k: [2, 3], seg: [20, 260], gap: [25, 110] },
};
const lanes = [];
function addLane(kind, v) {
  const K = KINDS[kind];
  const w = range(...K.w);
  const [c0, c1] = chord(v);
  if (c1 - c0 < 60) return;
  // ragged leading edge (top-right) like the inspiration; bottom-left mostly runs off-canvas
  const t = (v + 230) / 480;                         // 0 at top-left side .. 1 at bottom-right side
  const u1 = c1 - range(0.06, 0.32) * (c1 - c0) - Math.max(0, t - 0.5) * 220 - Math.max(0, 0.3 - t) * 200;
  const u0 = rnd() < 0.85 ? c0 - 40 : c0 + range(0.05, 0.25) * (c1 - c0);
  if (u1 - u0 < 80) return;
  const col = pick(K.col), a = range(...K.a), k = pick(K.k);
  // segments over one period (tile exactly so the loop is seamless)
  const segs = [];
  let u = rnd() * 50;
  while (true) {
    const len = range(...K.seg), gap = range(...K.gap);
    if (u + len + 20 > P) break;
    segs.push([u, len, rnd() < 0.2 ? pick(K.col) : col]);
    u += len + gap;
  }
  lanes.push({ v, w, u0, u1, a, k, segs, kind });
}
// density peaks across the diagonal band, sparse toward the top-left / bottom-right corners
const band = (spread) => 25 + spread * (rnd() + rnd() + rnd() - 1.5) / 1.5;   // peaked around v=25
for (let i = 0; i < 14; i++) addLane('thick', band(170));
for (let i = 0; i < 20; i++) addLane('mid', band(220));
for (let i = 0; i < 26; i++) addLane('thin', band(260));
// draw order: thick at the back, thin lines on top, otherwise shuffled
const order = { thick: 0, mid: 1, thin: 2 };
lanes.sort((a, b) => order[a.kind] - order[b.kind] || rnd() - 0.5);

// ---- render ----
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
function renderFrame(f) {
  const rgb = new Float32Array(W * H * 3).fill(255);
  const cov = new Float32Array(W * H);
  for (const L of lanes) {
    const shift = ((f / FRAMES) * L.k * P) % P;
    for (const [s0, len, col] of L.segs) {
      for (const rep of [-2, -1, 0, 1, 2]) {
        // segment span along u, clipped to the lane window
        let a0 = s0 + shift - P + rep * P, a1 = a0 + len;
        a0 = Math.max(a0, L.u0); a1 = Math.min(a1, L.u1);
        if (a1 <= a0) continue;
        const uc = (a0 + a1) / 2, hl = (a1 - a0) / 2, hw = L.w / 2;
        // bounding box of the rotated rect
        const cx = CX + uc * D[0] + L.v * N[0], cy = CY + uc * D[1] + L.v * N[1];
        const ex = Math.abs(hl * D[0]) + Math.abs(hw * N[0]) + 1, ey = Math.abs(hl * D[1]) + Math.abs(hw * N[1]) + 1;
        const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(W - 1, Math.ceil(cx + ex));
        const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(H - 1, Math.ceil(cy + ey));
        for (let y = y0; y <= y1; y++) {
          const py = y + 0.5 - cy;
          for (let x = x0; x <= x1; x++) {
            const px = x + 0.5 - cx;
            const du = px * D[0] + py * D[1], dv = px * N[0] + py * N[1];
            const c = clamp01(hl - Math.abs(du) + 0.5) * clamp01(hw - Math.abs(dv) + 0.5);
            if (c <= 0) continue;
            const al = c * L.a, i = y * W + x, j = i * 3;
            rgb[j] += (col[0] - rgb[j]) * al;
            rgb[j + 1] += (col[1] - rgb[j + 1]) * al;
            rgb[j + 2] += (col[2] - rgb[j + 2]) * al;
            cov[i] = cov[i] + (1 - cov[i]) * al;
          }
        }
      }
    }
  }
  return { rgb, cov };
}

const frames = [];
for (let f = 0; f < FRAMES; f++) frames.push(renderFrame(f));

// global palette from a sample of frames (index 0 reserved for transparency)
const sample = [];
for (let f = 0; f < FRAMES; f += 10) {
  const { rgb, cov } = frames[f];
  for (let i = 0; i < W * H; i++) if (cov[i] > 0.04) sample.push(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255);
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
  for (let i = 0; i < W * H; i++) idx[i] = cov[i] > 0.04 ? idx[i] + 1 : 0;
  indexed.push(idx);
  gif.writeFrame(idx, W, H, { palette, delay: DELAY, transparent: true, transparentIndex: 0, dispose: 2, repeat: 0 });
}
gif.finish();
const out = process.argv[2] || 'traffic.gif';
fs.writeFileSync(out, gif.bytes());
console.log('wrote', out, gif.bytes().length, 'bytes,', lanes.length, 'lanes');

// preview PNGs on white (only when PREVIEW_DIR is set)
const pdir = process.env.PREVIEW_DIR;
if (pdir) for (const k of [0, 40, 80]) {
  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) {
    const p = indexed[k][i] ? palette[indexed[k][i]] : WHITE;
    png.data.set([...p, 255], i * 4);
  }
  fs.writeFileSync(`${pdir}/preview_${k}.png`, PNG.sync.write(png));
}
