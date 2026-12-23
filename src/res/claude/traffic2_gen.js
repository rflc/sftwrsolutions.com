// Generates traffic2.gif: the abstract "data traffic" bars of traffic.gif, flowing
// vertically on a two-carriageway road seen in perspective, fading into the horizon.
// Left carriageway flows toward the viewer, right carriageway flows away.
// Usage: node traffic2_gen.js [out.gif]   (needs gifenc + pngjs)
const fs = require('fs');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PNG } = require('pngjs');

const W = 480, H = 480, FRAMES = 180, DELAY = 50;  // 180 frames: 2/3 the speed of traffic.gif
const CX = W / 2, HY = -6;                         // vanishing point just above the top edge
const D0 = H - HY;                                 // road units ~= screen px at the bottom row
const P = 1000;                                    // pattern period along the road
const FADE0 = 0.55, FADE1 = 0.05;                  // horizon fade, by perspective scale (1 = bottom row)
// x is lateral position in bottom-row pixels (screen x = CX + x * scale)
const MED = 26, EDGE = 262;                        // half median gap, road half width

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

let seed = 20261214;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];
const range = (a, b) => a + rnd() * (b - a);

// ---- lanes ----
const WARM = [LOGO.orange, LOGO.flame, LOGO.red, TINT.paleOrange];
const COOL = [LOGO.navy, LOGO.cyan, LOGO.blue, LOGO.sky, LOGO.indigo, TINT.paleSky, TINT.paleNavy, TINT.deep];
const KINDS = {
  thick: { w: [16, 36], a: [0.8, 0.93], k: [1], seg: [380, 800], gap: [25, 90] },
  mid:   { w: [6, 13],  a: [0.85, 0.97], k: [1, 2], seg: [180, 520], gap: [30, 140] },
  thin:  { w: [2, 4],   a: [0.9, 1], k: [2, 3], seg: [20, 260], gap: [25, 130] },
};
const lanes = [];
function addLane(kind, side) {
  const K = KINDS[kind];
  const w = range(...K.w);
  const x = side * range(MED + 8 + w / 2, EDGE - 10 - w / 2);
  // each carriageway leans to one half of the palette so the two directions read apart
  const warmSide = side < 0;
  const pool = () => (rnd() < 0.68) === warmSide ? WARM : COOL;
  const col = pick(pool()), a = range(...K.a), k = pick(K.k);
  const segs = [];
  let u = rnd() * 50;
  while (true) {
    const len = range(...K.seg), gap = range(...K.gap);
    if (u + len + 20 > P) break;
    segs.push([u, len, rnd() < 0.2 ? pick(pool()) : col]);
    u += len + gap;
  }
  lanes.push({ x0: x - w / 2, x1: x + w / 2, a, k, dir: side < 0 ? -1 : 1, segs, kind });
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 8; i++) addLane('thick', side);
  for (let i = 0; i < 10; i++) addLane('mid', side);
  for (let i = 0; i < 13; i++) addLane('thin', side);
}
const order = { thick: 0, mid: 1, thin: 2 };
lanes.sort((a, b) => order[a.kind] - order[b.kind] || rnd() - 0.5);

// static road: surface + edge lines + double median line
const road = [
  { x0: -EDGE, x1: -MED, col: TINT.road, a: 1 },
  { x0: MED, x1: EDGE, col: TINT.road, a: 1 },
  { x0: -EDGE - 4, x1: -EDGE, col: LOGO.navy, a: 0.9 },
  { x0: EDGE, x1: EDGE + 4, col: LOGO.navy, a: 0.9 },
  { x0: -9, x1: -5, col: LOGO.orange, a: 0.95 },
  { x0: 5, x1: 9, col: LOGO.orange, a: 0.95 },
];

// ---- render ----
const mod = (a, m) => ((a % m) + m) % m;
const sOf = y => { const sc = (y - HY) / (H - HY); return D0 * (1 / sc - 1); };
const fadeOf = sc => sc >= FADE0 ? 1 : sc <= FADE1 ? 0 : ((sc - FADE1) / (FADE0 - FADE1)) ** 1.6;

function renderFrame(f) {
  const rgb = new Float32Array(W * H * 3).fill(255);
  const cov = new Float32Array(W * H);
  const paint = (y, sc, x0, x1, col, al) => {
    const a = CX + x0 * sc, b = CX + x1 * sc;
    const xa = Math.max(0, Math.floor(a)), xb = Math.min(W - 1, Math.ceil(b) - 1);
    for (let x = xa; x <= xb; x++) {
      const c = (Math.min(b, x + 1) - Math.max(a, x)) * al;
      if (c <= 0) continue;
      const i = y * W + x, j = i * 3;
      rgb[j] += (col[0] - rgb[j]) * c;
      rgb[j + 1] += (col[1] - rgb[j + 1]) * c;
      rgb[j + 2] += (col[2] - rgb[j + 2]) * c;
      cov[i] = cov[i] + (1 - cov[i]) * c;
    }
  };
  for (let y = 0; y < H; y++) {
    if (y + 1 <= HY) continue;
    const sTop = sOf(y), sBot = sOf(y + 1), sc = (y + 0.5 - HY) / (H - HY);
    const fa = fadeOf(sc);
    if (fa <= 0) continue;
    for (const r of road) paint(y, sc, r.x0, r.x1, r.col, r.a * fa);
    for (const L of lanes) {
      const shift = mod(L.dir * (f / FRAMES) * L.k * P, P);
      for (const [p, len, col] of L.segs) {
        // nearest periodic copy starting at or below sBot, plus the following ones in the row
        let a0 = sBot + mod(p + shift - sBot, P) - P;
        let vis = 0;
        for (; a0 < sTop; a0 += P) vis += Math.max(0, Math.min(a0 + len, sTop) - Math.max(a0, sBot));
        if (vis <= 0) continue;
        paint(y, sc, L.x0, L.x1, col, L.a * fa * Math.min(1, vis / (sTop - sBot)));
      }
    }
  }
  return { rgb, cov };
}

const frames = [];
for (let f = 0; f < FRAMES; f++) frames.push(renderFrame(f));

// global palette from a sample of frames (index 0 reserved for transparency)
const TH = 0.04;
const sample = [];
for (let f = 0; f < FRAMES; f += 12) {
  const { rgb, cov } = frames[f];
  for (let i = 0; i < W * H; i++) if (cov[i] > TH) sample.push(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255);
}
const pal = quantize(Uint8Array.from(sample.map(Math.round)), +(process.env.COLORS || 255), { format: "rgb444" });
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
const out = process.argv[2] || 'traffic2.gif';
fs.writeFileSync(out, gif.bytes());
console.log('wrote', out, gif.bytes().length, 'bytes,', lanes.length, 'lanes');

// preview PNGs on white (only when PREVIEW_DIR is set)
const pdir = process.env.PREVIEW_DIR;
if (pdir) for (const k of [0, 60, 120]) {
  const png = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) {
    const p = indexed[k][i] ? palette[indexed[k][i]] : WHITE;
    png.data.set([...p, 255], i * 4);
  }
  fs.writeFileSync(`${pdir}/preview2_${k}.png`, PNG.sync.write(png));
}
