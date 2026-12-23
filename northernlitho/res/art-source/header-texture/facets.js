// Generate a monochrome low-poly relief texture (SVG) for the header.
// Triangular lattice with jittered vertices and a smooth height field; each facet is shaded by
// Lambert lighting from the top-left, mapped into a narrow near-black grey range.
// usage: node facets.js out.svg
const fs = require('fs');
const W = 1600, H = 220, S = 58;                 // canvas and facet size
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const rows = Math.ceil(H / (S * 0.866)) + 2, cols = Math.ceil(W / S) + 3;
const P = [];
for (let r = 0; r < rows; r++) {
  P.push([]);
  for (let c = 0; c < cols; c++) {
    const x = (c - 1) * S + (r % 2 ? S / 2 : 0) + (rnd() - .5) * S * .45;
    const y = (r - 1) * S * .866 + (rnd() - .5) * S * .4;
    // height: broad swell + ridge running diagonally + jitter
    const z = 26 * Math.sin(x / 260 + 0.6) * Math.cos(y / 90) + 14 * Math.sin((x + y * 1.7) / 140) + (rnd() - .5) * 22;
    P[r].push([x, y, z]);
  }
}
const L = (() => { const v = [-0.55, -0.65, 0.52]; const n = Math.hypot(...v); return v.map(a => a / n); })();
const shade = (a, b, c) => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[2] < 0) n = n.map(q => -q);                // face the viewer
  const len = Math.hypot(...n); n = n.map(q => q / len);
  const lam = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
  const cx = (a[0] + b[0] + c[0]) / 3;
  const fall = 1 - 0.45 * Math.min(1, cx / W);      // light fades toward the right
  const g = Math.round(6 + 52 * Math.pow(lam, 2.2) * fall);
  return `rgb(${g},${g},${g})`;
};
const f = v => Math.round(v * 10) / 10;
let tris = '';
for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
  const odd = r % 2;
  const a = P[r][c], b = P[r][c + 1], d = P[r + 1][c], e = P[r + 1][c + 1];
  const T = odd ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
  for (const [p, q, s] of T) {
    const col = shade(p, q, s);
    tris += `<path d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}L${f(s[0])} ${f(s[1])}Z" fill="${col}" stroke="${col}" stroke-width=".6"/>`;
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3" stitchTiles="stitch"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .06 0"/>
  </filter>
  <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".05"/>
    <stop offset=".35" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity=".55"/>
  </linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="#050505"/>
<g>${tris}</g>
<rect width="${W}" height="${H}" fill="url(#edge)"/>
<rect width="${W}" height="${H}" filter="url(#grain)"/>
</svg>
`;
fs.writeFileSync(process.argv[2], svg);
console.log('facets', (tris.match(/<path/g) || []).length, 'bytes', svg.length);
