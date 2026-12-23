// Prepares src/res/website.png for the before / after slider, scaled down for the web:
//   website_brand.png  recolored with the colors of logo.svg only
//   website_gray.png   grayscale
// Usage: node website_gen.js   (no dependencies)
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT_W = 1660, STEP = 4;                       // STEP: gray levels are rounded to this, for a smaller file

const b = fs.readFileSync(path.join(__dirname, '../website.png'));
const W = b.readUInt32BE(16), H = b.readUInt32BE(20), idat = [];
for (let p = 8; p < b.length;) {
  const n = b.readUInt32BE(p);
  if (b.toString('latin1', p + 4, p + 8) === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + n));
  p += n + 12;
}
if (b[24] !== 8 || b[25] !== 6 || b[28]) throw new Error('expected an 8-bit RGBA, non-interlaced PNG');
const raw = zlib.inflateSync(Buffer.concat(idat)), S = W * 4, px = Buffer.alloc(S * H);
for (let y = 0; y < H; y++) {                       // undo the PNG row filters
  const f = raw[y * (S + 1)];
  for (let i = 0; i < S; i++) {
    const a = i > 3 ? px[y * S + i - 4] : 0, u = y ? px[(y - 1) * S + i] : 0, c = i > 3 && y ? px[(y - 1) * S + i - 4] : 0;
    let q = 0;
    if (f === 1) q = a; else if (f === 2) q = u; else if (f === 3) q = (a + u) >> 1;
    else if (f === 4) { const e = a + u - c, da = Math.abs(e - a), du = Math.abs(e - u), dc = Math.abs(e - c); q = da <= du && da <= dc ? a : du <= dc ? u : c; }
    px[y * S + i] = raw[y * (S + 1) + 1 + i] + q;
  }
}
// ---- brand recolor: each original hue is replaced by a logo color; strong colors also move
// towards that color's own brightness, so yellow becomes brand orange rather than pale peach ----
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// [original hue in degrees, logo color]; hues in between are blended
const HUES = [[0, '#f02623'], [12, '#f02623'], [22, '#e85f29'], [34, '#e17a3e'], [64, '#e17a3e'], [74, '#00bbed'], [165, '#24addc'],
  [190, '#2c58aa'], [225, '#2c58aa'], [250, '#3d52a6'], [300, '#3d50a5'], [335, '#f02623'], [360, '#f02623']]
  .map(([h, c]) => { const t = hex(c), y = lum(t), s = Math.max(...t) - Math.min(...t); return [h, [...t.map(v => (v - y) / s), y]]; });
const TINT = Array.from({ length: 360 }, (_, h) => {  // color direction for every hue
  let i = 1; while (HUES[i][0] < h) i++;
  const [a, A] = HUES[i - 1], [z, Z] = HUES[i], f = (h - a) / (z - a);
  return A.map((v, j) => v + (Z[j] - v) * f);
});
const brand = new Float32Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  const c = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], al = px[i * 4 + 3] / 255;
  const mx = Math.max(...c), d = mx - Math.min(...c);
  let y = lum(c);
  let h = 0;
  if (d) h = 60 * (mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4);
  const t = TINT[Math.floor(h) % 360];
  if (y > t[3]) y += (t[3] - y) * 0.62 * Math.min(1, d / 170) ** 1.5;
  let s = d * 1.3;                                  // strength, reduced where it would leave 0..255
  for (const v of t.slice(0, 3)) { if (v > 0) s = Math.min(s, (255 - y) / v); else if (v < 0) s = Math.min(s, -y / v); }
  for (let j = 0; j < 3; j++) brand[i * 3 + j] = (y + t[j] * s) * al + 255 * (1 - al);
}

const gray = new Float32Array(W * H);               // luminance, on white where transparent
for (let i = 0; i < W * H; i++) {
  const al = px[i * 4 + 3] / 255;
  gray[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) * al + 255 * (1 - al);
}
const k = W / OUT_W, OUT_H = Math.round(H / k), out = Buffer.alloc((OUT_W + 1) * OUT_H);
const spans = (n, max) => Array.from({ length: n }, (_, i) => {
  const a = i * max / n, e = (i + 1) * max / n, r = [];
  for (let j = Math.floor(a); j < Math.min(max, Math.ceil(e)); j++) r.push([j, Math.min(e, j + 1) - Math.max(a, j)]);
  return r;
});
const sx = spans(OUT_W, W), sy = spans(OUT_H, H), g = new Uint8Array(OUT_W * OUT_H), rgb = new Uint8Array(OUT_W * OUT_H * 3);
for (let y = 0; y < OUT_H; y++) for (let x = 0; x < OUT_W; x++) {
  let v = 0, w = 0, r = 0, gr = 0, bl = 0;
  for (const [j, wy] of sy[y]) for (const [i, wx] of sx[x]) {
    const q = j * W + i, a = wx * wy;
    v += gray[q] * a; r += brand[q * 3] * a; gr += brand[q * 3 + 1] * a; bl += brand[q * 3 + 2] * a; w += a;
  }
  rgb.set([r / w, gr / w, bl / w], (y * OUT_W + x) * 3);
  g[y * OUT_W + x] = Math.min(255, Math.round(v / w / STEP) * STEP);
}
for (let y = 0; y < OUT_H; y++) {                   // "up" filter compresses this picture well
  out[y * (OUT_W + 1)] = 2;
  for (let x = 0; x < OUT_W; x++) out[y * (OUT_W + 1) + 1 + x] = g[y * OUT_W + x] - (y ? g[(y - 1) * OUT_W + x] : 0);
}
const chunk = (t, d) => {
  const c = Buffer.alloc(d.length + 12);
  c.writeUInt32BE(d.length, 0); c.write(t, 4, 'latin1'); d.copy(c, 8);
  c.writeUInt32BE(zlib.crc32(c.subarray(4, d.length + 8)), d.length + 8);
  return c;
};
const hd = Buffer.alloc(13); hd.writeUInt32BE(OUT_W, 0); hd.writeUInt32BE(OUT_H, 4); hd[8] = 8;
const file = Buffer.concat([b.subarray(0, 8), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync(path.join(__dirname, 'website_gray.png'), file);
console.log(OUT_W, 'x', OUT_H, file.length, 'bytes');

// ---- brand version as a 256 color PNG (median cut palette) ----
const count = new Map();
for (let i = 0; i < rgb.length; i += 3) {
  const k2 = (rgb[i] >> 2) << 12 | (rgb[i + 1] >> 2) << 6 | rgb[i + 2] >> 2;
  count.set(k2, (count.get(k2) || 0) + 1);
}
const make = list => {
  const lo = [63, 63, 63], hi = [0, 0, 0];
  let n = 0;
  for (const e of list) { n += e.n; e.c.forEach((v, j) => { lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v); }); }
  const size = hi.map((v, j) => v - lo[j]), axis = size.indexOf(Math.max(...size));
  return { list, n, axis, score: list.length > 1 ? size[axis] * n ** 0.4 : 0 };
};
let cells = [make([...count].map(([k2, n]) => ({ k: k2, n, c: [k2 >> 12, (k2 >> 6) & 63, k2 & 63] })))];
while (cells.length < 256) {
  cells.sort((a, b) => b.score - a.score);
  const { list, n, axis, score } = cells[0];
  if (!score) break;
  list.sort((a, b) => a.c[axis] - b.c[axis]);
  let i = 0, m = 0;
  while (i < list.length - 1 && (m += list[i].n) < n / 2) i++;
  i = Math.min(list.length - 1, Math.max(1, i));
  cells.splice(0, 1, make(list.slice(0, i)), make(list.slice(i)));
}
const plte = Buffer.alloc(768), lookup = new Map();
cells.sort((a, b) => a.list[0].n - b.list[0].n).forEach((cell, i) => {
  for (let j = 0; j < 3; j++) plte[i * 3 + j] = Math.min(255, Math.round(cell.list.reduce((t, e) => t + e.c[j] * e.n, 0) / cell.n * 4 + 2));
  for (const e of cell.list) lookup.set(e.k, i);
});
const idx = Buffer.alloc((OUT_W + 1) * OUT_H);
for (let y = 0; y < OUT_H; y++) for (let x = 0; x < OUT_W; x++) {
  const i = (y * OUT_W + x) * 3;
  idx[y * (OUT_W + 1) + 1 + x] = lookup.get((rgb[i] >> 2) << 12 | (rgb[i + 1] >> 2) << 6 | rgb[i + 2] >> 2);
}
const hd2 = Buffer.from(hd); hd2[9] = 3;
const colored = Buffer.concat([b.subarray(0, 8), chunk('IHDR', hd2), chunk('PLTE', plte), chunk('IDAT', zlib.deflateSync(idx, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync(path.join(__dirname, 'website_brand.png'), colored);
console.log('brand', colored.length, 'bytes');
