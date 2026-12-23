// "Editable by you": lines of code as blocks, between two curly brackets. Each block slides into
// its place as the visitor scrolls; same palette, shading and 4x4 dither as the other artwork.
(() => {
  const canvas = document.querySelector('canvas.code-art');
  if (!canvas) return;
  const W = 345, H = 400, ENTER = 0.95, SETTLE = 0.45, GLIDE = 110;   // SETTLE: complete when the center is here
  const BAR = 24, LINE = 47, DX = 9, DY = 7, INDENT = 44, GAP = 13;
  const ctx = canvas.getContext('2d');
  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const css = c => `rgb(${c})`;
  const WHITE = [255, 255, 255], SHADE = mix(hex('#3d52a6'), [0, 0, 0], 0.55);
  const C = {
    navy: hex('#3d52a6'), blue: hex('#2c58aa'), cyan: hex('#24addc'), sky: hex('#00bbed'),
    orange: hex('#e17a3e'), flame: hex('#e85f29'), red: hex('#f02623'),
    pale: mix(hex('#00bbed'), WHITE, 0.72), peach: mix(hex('#e17a3e'), WHITE, 0.7),
  };
  // indent, then [length, color] per block; a third value dissolves the end of the block
  const CODE = [
    [0, [96, 'navy'], [150, 'sky'], [40, 'pale']],
    [1, [62, 'flame'], [190, 'blue', 1]],
    [1, [120, 'cyan'], [52, 'peach'], [84, 'orange']],
    [2, [74, 'red'], [148, 'navy']],
    [2, [168, 'sky'], [58, 'flame', 1]],
    [2, [46, 'pale'], [108, 'blue']],
    [1, [88, 'orange'], [134, 'cyan', 1]],
    [0, [128, 'navy'], [64, 'red']],
  ];
  const bars = [];
  CODE.forEach(([indent, ...blocks], row) => {
    let x = 4 + indent * INDENT;
    for (const [w, color, melt] of blocks) {
      const c = C[color];
      bars.push({ x, y: 18 + row * LINE, w, melt, top: mix(c, WHITE, 0.22), front: c, side: mix(c, SHADE, 0.4), late: bars.length });
      x += w + GAP;
    }
  });

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let ratio = 1;
  const inks = new Map();
  function ink(color, level) {                        // level 0..16: how many of 16 dots are set
    if (level >= 16) return css(color);
    const key = `${color}|${level}`;
    if (!inks.has(key)) {
      const tile = document.createElement('canvas'), t = tile.getContext('2d');
      const cell = Math.max(1, Math.round(ratio));
      tile.width = tile.height = 4 * cell;
      t.fillStyle = css(color);
      BAYER.forEach((v, i) => { if (v < level) t.fillRect(i % 4 * cell, (i >> 2) * cell, cell, cell); });
      const p = ctx.createPattern(tile, 'repeat');
      p.setTransform(new DOMMatrix().scale(1 / ratio));  // dots stay whole screen pixels
      inks.set(key, p);
    }
    return inks.get(key);
  }
  const face = (points, color, level) => {
    ctx.fillStyle = ink(color, level);
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();
  };
  function bar(b, x, level) {
    const { y, w } = b, x1 = x + w, y1 = y + BAR, N = b.melt ? 12 : 1;
    if (!b.melt) face([[x1, y], [x1 + DX, y - DY], [x1 + DX, y1 - DY], [x1, y1]], b.side, level);
    for (let i = 0; i < N; i++) {
      const a = x + w * i / N, z = x + w * (i + 1) / N;
      const l = b.melt ? Math.round(level * Math.min(1, (N - i - 0.5) / (N * 0.6))) : level;
      if (l < 1) continue;
      face([[a, y], [a + DX, y - DY], [z + DX, y - DY], [z, y]], b.top, l);
      face([[a, y], [z, y], [z, y1], [a, y1]], b.front, l);
    }
  }
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  function draw(t) {
    const r = Math.min(devicePixelRatio || 1, 2) * canvas.clientWidth / W || 1, w = Math.round(W * r);
    if (canvas.width !== w || ratio !== r) { ratio = r; inks.clear(); canvas.width = w; canvas.height = Math.round(H * r); }
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // right to left, so a block's side never covers its neighbour
    for (let i = bars.length - 1; i >= 0; i--) {
      const b = bars[i], p = clamp((t - b.late * 0.032) / 0.4), e = 1 - (1 - p) ** 3;
      const level = Math.round(16 * clamp(p * 1.6));
      if (level) bar(b, b.x + (1 - e) * Math.min(130, W - DX - b.x - b.w), level);
    }
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, running = false, current = 0, before = 0;
  const goalNow = () => {
    const r = canvas.getBoundingClientRect(), from = innerHeight * ENTER, to = innerHeight * SETTLE - r.height / 2;
    return clamp((from - r.top) / (from - to));
  };
  function frame(now) {
    if (!visible) { running = false; return; }
    const goal = calm.matches ? 1 : goalNow();
    current = calm.matches ? 1 : current + (goal - current) * (1 - Math.exp(-Math.min(50, now - before) / GLIDE));
    before = now;
    if (Math.abs(goal - current) < 0.0005) current = goal;
    draw(current);
    if (current !== goal) requestAnimationFrame(frame);
    else running = false;
  }
  const wake = () => {
    if (running || !visible) return;
    running = true;
    before = performance.now();
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(canvas);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  calm.addEventListener('change', wake);
})();
