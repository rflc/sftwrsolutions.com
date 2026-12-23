// The two circling koi, drawn live with WebGL (no images to download). Same blocks, colors and
// dithered fades as src/res/claude/koi2_gen.js, which this is taken from.
// Scrolling drives them: they fade in as the canvas enters the screen and swim one lap while it
// crosses it. Nothing runs while the canvas is off screen or the page stands still.
(() => {
  const canvas = document.querySelector('canvas.koi');
  if (!canvas) return;
  const W = canvas.width, H = canvas.height, ZOOM = W / 760;
  const ENTER = 0.97;   // the lap starts when the canvas top reaches this share of the screen height
  const FADE = 0.35;    // share of the lap over which they fade in
  const GLIDE = 150;    // ms the koi take to catch up with the scroll
  const APPEAR = 700;   // ms for a soft start when they are already on screen at load

  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = v => (v = clamp(v)) * v * (3 - 2 * v);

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

  for (const fish of koi) for (const L of fish) L.segs = L.segs.map(([s, len, col, h]) => ({
    s, len, h: KOI * h,
    top: mix(col, WHITE, 0.1).map(v => v / 255),
    side: mix(col, SHADE, 0.38).map(v => v / 255),
    end: mix(col, SHADE, 0.22).map(v => v / 255),
  }));

  // ---- camera: above the circle (radius 1), tilted. Returns clip coordinates ----
  const ELEV = 50 * Math.PI / 180, DIST = 6, FOC = 1417 * ZOOM, CY = H / 2 - 40 * ZOOM;
  const SE = Math.sin(ELEV), CE = Math.cos(ELEV);

  let mesh = new Float32Array(7 * 6 * 4096), n = 0;   // per vertex: x y depth opacity r g b
  const vertex = (p, a, c) => {
    const d = DIST + p[1] * CE - p[2] * SE;
    mesh[n++] = 2 * FOC * p[0] / d / W;
    mesh[n++] = 1 - 2 * (CY - FOC * (p[1] * SE + p[2] * CE) / d) / H;
    mesh[n++] = 2 - 10 / d;                            // nearer = smaller
    mesh[n++] = a; mesh[n++] = c[0]; mesh[n++] = c[1]; mesh[n++] = c[2];
  };
  const quad = (p, q, r, s, a, b, c) => {              // p, s have opacity a; q, r have b
    vertex(p, a, c); vertex(q, b, c); vertex(r, b, c);
    vertex(p, a, c); vertex(r, b, c); vertex(s, a, c);
  };

  function build(t) {                                  // t: 0..1, one lap
    n = 0;
    koi.forEach((lanes, k) => {
      const head = -2 * Math.PI * t + k * Math.PI + 0.9;                    // clockwise
      for (const L of lanes) {
        const flap = L.fin ? 0.03 * Math.sin(2 * Math.PI * SWIM * t + (L.fin > 0 ? 0.6 : 2.2)) : 0;
        const at = s => {
          const [u, lat] = L.path(s), r = 1 + KOI * (lat + (L.calm ? 0 : wave(u, t)) + flap * s), a = head + KOI * u;
          return [r * Math.cos(a), r * Math.sin(a)];
        };
        for (const { s, len, h, top, side, end } of L.segs) for (const wrap of [-L.per, 0]) {
          const a = s + ((t * L.flow + L.phase) % 1) * L.per + wrap;
          const sa = Math.max(0, a), sb = Math.min(1, a + len);
          if (sb - sa < 1e-3) continue;
          // one rigid, straight block from A to B; its width comes from the middle
          const A = at(sa), B = at(sb), mid = L.path((sa + sb) / 2), hw = KOI * mid[2], z = KOI * mid[3];
          const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d * hw, ny = dx / d * hw;
          const N = 5;
          if (n + 7 * 6 * (N * 3 + 2) > mesh.length) { const m = new Float32Array(mesh.length * 2); m.set(mesh); mesh = m; }
          let p = null;
          for (let i = 0; i <= N; i++) {
            const e = i / N, x = A[0] + dx * e, y = A[1] + dy * e, al = L.fade(sa + (sb - sa) * e);
            const c = [[x - nx, y - ny, z], [x + nx, y + ny, z], [x + nx, y + ny, z + h], [x - nx, y - ny, z + h]];
            if (p) {
              quad(p.c[3], c[3], c[2], p.c[2], p.al, al, top);
              quad(p.c[0], c[0], c[3], p.c[3], p.al, al, side);
              quad(p.c[1], c[1], c[2], p.c[2], p.al, al, side);
            }
            if (i === 0 || i === N) quad(c[0], c[1], c[2], c[3], al, al, end);
            p = { c, al };
          }
        }
      }
    });
  }

  // ---- WebGL ----
  const VERT = `
    attribute vec4 a; attribute vec3 c; varying float o; varying vec3 k;
    void main() { gl_Position = vec4(a.xyz, 1.0); o = a.w; k = c; }`;
  // the fade is a 4x4 ordered dither fixed to the canvas pixels, as in the images
  const FRAG = `
    precision highp float;
    varying float o; varying vec3 k; uniform float fade; uniform float height;
    float b2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
    void main() {
      vec2 p = mod(floor(vec2(gl_FragCoord.x, height - gl_FragCoord.y)), 4.0);
      if (o * fade <= b2(p * 0.5) * 0.25 + b2(mod(p, 2.0)) + 0.03125) discard;
      gl_FragColor = vec4(k, 1.0);
    }`;
  let gl, fadeAt;
  function setup() {
    gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Koi:', gl.getProgramInfoLog(program));
      return false;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name, size, offset] of [['a', 4, 0], ['c', 3, 16]]) {
      const i = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, offset);
    }
    fadeAt = gl.getUniformLocation(program, 'fade');
    gl.uniform1f(gl.getUniformLocation(program, 'height'), H);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }
  function draw(t, fade) {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (fade <= 0) return;
    build(t);
    gl.uniform1f(fadeAt, fade);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, n), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, n / 7);
  }

  if (!setup()) {                                      // no WebGL: a still picture instead
    const img = new Image(W, H);
    img.src = canvas.dataset.still;
    img.alt = '';
    img.className = 'scroll-art';
    canvas.replaceWith(img);
    return;
  }

  // ---- scroll ----
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, running = false, current = null, appear = 0, before = 0;

  const progress = () => {
    const r = canvas.getBoundingClientRect(), start = innerHeight * ENTER, end = innerHeight * (1 - ENTER) - r.height;
    return clamp((start - r.top) / (start - end));
  };
  function frame(now) {
    if (!visible) { running = false; return; }
    if (calm.matches) { draw(0.5, 1); running = false; return; }
    const dt = Math.min(50, now - before), goal = progress();
    before = now;
    current = current === null ? goal : current + (goal - current) * (1 - Math.exp(-dt / GLIDE));
    if (Math.abs(goal - current) < 0.0002) current = goal;
    appear = Math.min(1, appear + dt / APPEAR);
    draw(current, smooth(current / FADE) * smooth(appear));
    if (current !== goal || appear < 1) requestAnimationFrame(frame);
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
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; });
  canvas.addEventListener('webglcontextrestored', () => { visible = setup(); wake(); });
})();
