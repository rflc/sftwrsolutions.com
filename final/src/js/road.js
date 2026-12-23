// The data-traffic road of the intro, drawn live with WebGL (replaces the 7.5 MB traffic7.gif).
// Same lanes, colors, speeds and dithered fades as src/res/claude/traffic7_gen.js.
// It only runs while it is on screen, and stands still for visitors who prefer reduced motion.
(() => {
  const canvas = document.querySelector('canvas.traffic');
  if (!canvas) return;
  const W = 1248, H = 240, LOOP = 9000;               // picture size in its own units; ms per loop
  const XS = 1.3, CX = W / 2, HY = 6, CAMH = H - HY, F = 560, D0 = 560, P = 2000;
  const FADE0 = 0.17, FADE1 = 0.06, MED = 48, EDGE = 505, LW = 1.4, ZFAR = F / FADE1 + 50;

  const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  const C = {
    orange: hex('#e17a3e'), navy: hex('#3d52a6'), cyan: hex('#24addc'), indigo: hex('#3d50a5'),
    flame: hex('#e85f29'), red: hex('#f02623'), blue: hex('#2c58aa'), sky: hex('#00bbed'),
  };
  const SHADE = mix(C.navy, BLACK, 0.55);
  const WARM = [C.orange, C.flame, C.orange, C.flame, C.red, mix(C.orange, WHITE, 0.7)];
  const COOL = [C.navy, C.cyan, C.blue, C.sky, C.indigo, mix(C.sky, WHITE, 0.72), mix(C.navy, WHITE, 0.68), mix(C.navy, BLACK, 0.45)];

  // the same random sequences as the generator, so it is the same road
  const random = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rnd = random(20261214), rnd2 = random(4242), rnd3 = random(777);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const range = (a, b) => a + rnd() * (b - a);
  const taper = () => 140 + 620 * rnd3();
  const nearCut = x => Math.max(D0 * 1.03, F * XS * x / (W / 2) * 1.03) + 8 + 300 * rnd2() ** 1.8;

  const KINDS = {
    thick: { w: [16, 36], h: [10, 18], a: [0.84, 0.95], k: [1], seg: [760, 1600], gap: [50, 180] },
    mid: { w: [6, 13], h: [5, 9], a: [0.88, 0.97], k: [1, 2], seg: [360, 1040], gap: [60, 280] },
    thin: { w: [2, 4], h: [2, 4], a: [0.9, 1], k: [2, 2], seg: [40, 520], gap: [50, 260] },
  };
  const unit = c => c.map(v => v / 255);
  const paint = c => ({ top: unit(mix(c, WHITE, 0.12)), front: unit(mix(c, SHADE, 0.22)), side: unit(mix(c, SHADE, 0.38)) });
  const lanes = [];
  function addLane(kind, side) {
    const K = KINDS[kind], w = range(...K.w) * LW, h = range(...K.h);
    let x;
    for (let tries = 0; ; tries++) {
      if (tries > 40) return;
      x = side * range(MED + 12 + w / 2, EDGE - 14 - w / 2);
      if (lanes.every(o => Math.min(x + w / 2, o.x1) - Math.max(x - w / 2, o.x0) < 0.4 * Math.min(w, o.x1 - o.x0))) break;
    }
    const warm = side < 0, pool = () => (rnd() < 0.7) === warm ? WARM : COOL;
    const col = pick(warm ? WARM : COOL);
    range(...K.a);                                    // unused here; keeps the sequence in step
    const k = pick(K.k), segs = [];
    for (let u = rnd() * 100; ;) {
      const len = range(...K.seg), gap = range(...K.gap);
      if (u + len + 40 > P) break;
      segs.push([u, len, paint(rnd() < 0.4 ? pick(pool()) : col)]);
      u += len + gap;
    }
    lanes.push({ x0: x - w / 2, x1: x + w / 2, h, k, dir: warm ? -1 : 1, segs, cut: nearCut(Math.abs(x) + w / 2), len: taper() });
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) addLane('thick', side);
    for (let i = 0; i < 14; i++) addLane('mid', side);
    for (let i = 0; i < 18; i++) addLane('thin', side);
  }
  const marks = [[-EDGE - 6, -EDGE, C.navy], [EDGE, EDGE + 6, C.navy], [-16, -9, C.orange], [9, 16, C.orange]]
    .map(([x0, x1, c]) => ({ x0, x1, color: unit(c), cut: nearCut(Math.max(Math.abs(x0), Math.abs(x1))), len: taper() }));

  // per vertex: x y 1/z, where the lane ends and how long it fades, r g b
  const SIZE = 8;
  let mesh = new Float32Array(SIZE * 6 * 2048), n = 0;
  const vertex = (x, y, z, L, c) => {
    mesh[n++] = 2 * (CX + XS * F * x / z) / W - 1;
    mesh[n++] = 1 - 2 * (HY + F * (CAMH - y) / z) / H;
    mesh[n++] = 100 / z; mesh[n++] = L.cut / 1000; mesh[n++] = L.len / 1000;
    mesh[n++] = c[0]; mesh[n++] = c[1]; mesh[n++] = c[2];
  };
  const quad = (p, q, r, s, L, c) => {
    if (n + 6 * SIZE > mesh.length) { const m = new Float32Array(mesh.length * 2); m.set(mesh); mesh = m; }
    for (const v of [p, q, r, p, r, s]) vertex(v[0], v[1], v[2], L, c);
  };
  const mod = (a, m) => ((a % m) + m) % m;
  function build(t) {
    n = 0;
    for (const m of marks) quad([m.x0, 0, m.cut], [m.x1, 0, m.cut], [m.x1, 0, ZFAR], [m.x0, 0, ZFAR], m, m.color);
    for (const L of lanes) {
      const shift = mod(L.dir * t * L.k * P, P), { x0, x1, h } = L;
      for (const [p, len, c] of L.segs) for (let s = mod(p + shift, P) - P; s < ZFAR - D0; s += P) {
        const z0 = Math.max(D0 + s, L.cut), z1 = Math.min(D0 + s + len, ZFAR);
        if (z1 <= z0) continue;
        if (x1 < 0) quad([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0], L, c.side);
        if (x0 > 0) quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], L, c.side);
        quad([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], L, c.top);
        quad([x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0], L, c.front);
      }
    }
  }

  const VERT = `
    attribute vec3 a; attribute vec2 b; attribute vec3 c;
    varying float iz; varying vec2 lane; varying vec3 k;
    void main() { gl_Position = vec4(a.xy, 1.0 - 5.0 * a.z, 1.0); iz = a.z; lane = b; k = c; }`;
  // fades at the horizon and at the lane's own end, as a 4x4 ordered dither fixed to the screen
  const FRAG = `
    precision highp float;
    varying float iz; varying vec2 lane; varying vec3 k; uniform vec2 size; uniform float cell;
    float b2(vec2 p) { p = floor(p); return fract(p.x * 0.5 + p.y * p.y * 0.75); }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      float y = (at.y / size.y * ${H}.0 - ${HY}.0) / ${CAMH}.0;
      float far = pow(clamp((y - ${FADE1}) / ${FADE0 - FADE1}, 0.0, 1.0), 1.6);
      float near = smoothstep(0.0, 1.0, (0.1 / iz - lane.x) / lane.y);
      vec2 p = mod(floor(at / cell), 4.0);
      if (far * near <= b2(p * 0.5) * 0.25 + b2(mod(p, 2.0)) + 0.03125) discard;
      gl_FragColor = vec4(k, 1.0);
    }`;
  let gl, at = {};
  function setup() {
    gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'low-power' });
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
      console.error('Road:', gl.getProgramInfoLog(program));
      return false;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name, count, offset] of [['a', 3, 0], ['b', 2, 12], ['c', 3, 20]]) {
      const i = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, count, gl.FLOAT, false, SIZE * 4, offset);
    }
    at = { size: gl.getUniformLocation(program, 'size'), cell: gl.getUniformLocation(program, 'cell') };
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }
  function fit() {                                    // as sharp as the screen, up to 2x
    const ratio = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * ratio);
    if (!w || w === canvas.width) return;
    canvas.width = w;
    canvas.height = Math.round(w * H / W);
  }
  function draw(t) {
    fit();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.cell, Math.max(1, Math.round(Math.min(devicePixelRatio || 1, 2))));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    build(t);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, n), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, n / SIZE);
  }

  if (!setup()) {                                     // no WebGL: a still picture instead
    const img = new Image(W, H);
    img.src = canvas.dataset.still;
    img.alt = '';
    img.className = 'traffic';
    canvas.replaceWith(img);
    return;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, running = false;
  function frame(now) {
    if (!visible) { running = false; return; }
    draw(calm.matches ? 0 : now / LOOP % 1);
    if (calm.matches) running = false;
    else requestAnimationFrame(frame);
  }
  const wake = () => {
    if (running || !visible) return;
    running = true;
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(canvas);
  addEventListener('resize', wake);
  calm.addEventListener('change', wake);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; });
  canvas.addEventListener('webglcontextrestored', () => { visible = setup(); wake(); });
})();
