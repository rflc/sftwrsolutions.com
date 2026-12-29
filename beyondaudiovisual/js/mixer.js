/* Hero animation: a mixing desk whose faders rise to the maximum level.
   A small 3D model drawn on a transparent 2D canvas, no libraries.
   World units: 1 = one channel width. x = right, v = away from viewer, h = up. */
(() => {
  const canvas = document.querySelector('[data-mixer]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  // Starts the mixer's fade and slide, then the text fades (see .hero-intro in styles.css)
  const hero = canvas.closest('.hero');
  const reveal = () => hero.classList.add('is-revealed');

  // ---- Settings ----------------------------------------------------------
  const CHANNELS = [[1000, 13], [640, 10], [0, 6]]; // [min canvas px, channel count]
  // Timing in ms. Faders rise to max one after another and ease to a stop.
  const START_DELAY = 25;
  const STAGGER = 750;  // first to last fader
  const RISE = 800;     // travel time of each fader
  const LIGHT_UP = 200; // button fades on once its fader arrives

  // Camera angle matched to res/mixer.jpg, set back slightly so the end channels don't stretch
  const PITCH = 50 * Math.PI / 180;
  const CAM = { back: 3.5, up: 7.75, focal: 1525 };

  // Desk layout, front to back
  const DEPTH = 5.95;
  const SLOT = [0.3, 3.0];
  const TRAVEL = [0.62, 2.62];
  const MARKS = [['10', 2.62], ['5', 2.42], ['0', 2.2], ['5', 1.98], ['10', 1.76], ['20', 1.5], ['30', 1.27], ['40', 1.05], ['50', 0.84], ['60', 0.62]];
  const BAND = [3.92, 4.44];

  const gray = (n, a = 1) => `rgba(${n},${n},${n},${a})`;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (n) => Math.min(1, Math.max(0, n));

  // ---- Projection --------------------------------------------------------
  const COS = Math.cos(PITCH), SIN = Math.sin(PITCH);
  const view = { scale: 1, x: 0, y: 0 };
  const raw = (x, v, h = 0) => {
    const dv = v + CAM.back, dh = h - CAM.up;
    const z = dv * COS - dh * SIN;
    return [CAM.focal * x / z, -CAM.focal * (dv * SIN + dh * COS) / z];
  };
  const P = (x, v, h) => {
    const p = raw(x, v, h);
    return [p[0] * view.scale + view.x, p[1] * view.scale + view.y];
  };

  // ---- Drawing helpers ---------------------------------------------------
  const trace = (c, pts) => {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
  };
  // Stroking in the same color hides hairline seams between neighboring faces.
  const poly = (c, pts, fill, seam) => {
    trace(c, pts);
    c.fillStyle = fill;
    c.fill();
    if (seam) { c.strokeStyle = fill; c.lineWidth = 0.6; c.stroke(); }
  };
  const line = (c, a, b, color, width) => {
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  };
  const unit = (v) => { const a = P(-0.5, v, 0), b = P(0.5, v, 0); return b[0] - a[0]; };
  const fade = (c, a, b, from, to) => {
    const g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, from); g.addColorStop(1, to);
    return g;
  };

  // Rounded rectangle on the desk plane, counterclockwise seen from above
  const rrect = (x0, v0, x1, v1, r, steps = 6) => {
    const pts = [];
    [[x1 - r, v0 + r, -90], [x1 - r, v1 - r, 0], [x0 + r, v1 - r, 90], [x0 + r, v0 + r, 180]].forEach(([cx, cv, a]) => {
      for (let i = 0; i <= steps; i++) {
        const t = (a + 90 * i / steps) * Math.PI / 180;
        pts.push([cx + r * Math.cos(t), cv + r * Math.sin(t)]);
      }
    });
    return pts;
  };
  const circle = (cx, cv, r, n = 36) => Array.from({ length: n }, (_, i) => {
    const t = i / n * Math.PI * 2;
    return [cx + r * Math.cos(t), cv + r * Math.sin(t)];
  });
  const flat = (pts, h = 0) => pts.map(([x, v]) => P(x, v, h));

  // Extruded shape. Walls facing the viewer are shaded by their direction.
  const prism = (c, base, top, h0, h1, wall, topFill) => {
    const lo = flat(base, h0), hi = flat(top, h1);
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length;
      const q = [lo[i], lo[j], hi[j], hi[i]];
      let area = 0;
      q.forEach((p, k) => { const n = q[(k + 1) % 4]; area += p[0] * n[1] - n[0] * p[1]; });
      if (area >= 0) continue;
      const dx = base[j][0] - base[i][0], dv = base[j][1] - base[i][1];
      const facing = Math.max(0, dx / Math.hypot(dx, dv)); // 1 = toward viewer
      poly(c, q, gray(Math.round(wall * (0.55 + 0.45 * facing))), true);
    }
    poly(c, hi, topFill);
    return hi;
  };

  // Text lying on the desk surface
  const label = (c, text, x, v, size, color) => {
    const o = P(x, v), dx = P(x + 0.01, v), dv = P(x, v - 0.01);
    c.save();
    c.transform((dx[0] - o[0]) * 100, (dx[1] - o[1]) * 100, (dv[0] - o[0]) * 100, (dv[1] - o[1]) * 100, o[0], o[1]);
    c.scale(size / 100, size / 100);
    c.font = '600 100px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  };

  // ---- Static desk -------------------------------------------------------
  // There is no enclosure: the controls float on the page background.
  // The outermost channels are left unfinished: faders only, no upper controls.
  const isWhole = (i, n) => i > 0 && i < n - 1;

  const drawDesk = (c, n) => {
    const half = n / 2;

    // Recessed display per channel
    for (let i = 0; i < n; i++) {
      if (!isWhole(i, n)) continue;
      const x = i - half + 0.5;
      poly(c, flat(rrect(x - 0.47, BAND[0], x + 0.47, BAND[1], 0.05)), gray(4));
    }

    for (let i = 0; i < n; i++) {
      const x = i - half + 0.5;

      // Channel dividers, tapered with distance
      if (i > 1 && i < n - 1) {
        [[0.08, BAND[0] - 0.06], [BAND[1] + 0.06, DEPTH - 0.22]].forEach(([a, b]) => {
          const w = 0.011, d = x - 0.5;
          poly(c, [P(d - w, a), P(d + w, a), P(d + w, b), P(d - w, b)], gray(84));
        });
      }

      // Level marks
      MARKS.forEach(([text, v]) => {
        const t = 0.009, color = gray(text === '0' ? 40 : 110);
        [[-0.36, -0.09], [0.09, 0.22]].forEach(([a, b]) =>
          poly(c, [P(x + a, v - t), P(x + b, v - t), P(x + b, v + t), P(x + a, v + t)], color));
        label(c, text, x + 0.26, v, 0.125, gray(70));
      });

      // Fader slot: far-side lip catches light
      poly(c, flat(rrect(x - 0.068, SLOT[0] - 0.02, x + 0.068, SLOT[1] + 0.02, 0.05)), gray(52));
      poly(c, flat(rrect(x - 0.054, SLOT[0], x + 0.054, SLOT[1], 0.045)), gray(3));

      if (!isWhole(i, n)) continue;

      // Upper button
      button(c, x, 4.56, 4.76, 0.24, 0);

      // Slide switch and indicator lines
      poly(c, flat(rrect(x - 0.27, 4.88, x - 0.05, 5.18, 0.06)), gray(5));
      prism(c, rrect(x - 0.24, 4.91, x - 0.08, 5.03, 0.03), rrect(x - 0.24, 4.91, x - 0.08, 5.03, 0.03), 0, 0.03, 44, gray(88));
      for (let k = 0; k < 5; k++) {
        const v = 4.91 + k * 0.062;
        poly(c, [P(x + 0.05, v), P(x + 0.22 + k * 0.012, v), P(x + 0.22 + k * 0.012, v + 0.022), P(x + 0.05, v + 0.022)], gray(96));
      }

      // Rotary knob with tick ring
      const kv = 5.5;
      poly(c, flat(circle(x, kv, 0.33)), gray(8));
      for (let k = 0; k <= 10; k++) {
        const a = (-240 + k * 30) * Math.PI / 180, ca = Math.cos(a), sa = -Math.sin(a);
        line(c, P(x + ca * 0.255, kv + sa * 0.255), P(x + ca * 0.31, kv + sa * 0.31), gray(112), unit(kv) * 0.014);
      }
      prism(c, circle(x, kv, 0.215), circle(x, kv, 0.165), 0, 0.36, 40, gray(104));
      poly(c, flat(circle(x, kv, 0.135), 0.36), gray(30));
      line(c, P(x, kv + 0.04, 0.361), P(x, kv + 0.155, 0.361), gray(225), unit(kv) * 0.03);
    }
  };

  function button(c, x, v0, v1, w, lit) {
    poly(c, flat(rrect(x - w - 0.03, v0 - 0.05, x + w + 0.03, v1 + 0.02, 0.06)), gray(5));
    const r = rrect(x - w, v0, x + w, v1, 0.045);
    prism(c, r, r, 0, 0.055, lerp(50, 110, lit), gray(Math.round(lerp(82, 216, lit))));
  }

  // ---- Moving parts ------------------------------------------------------
  const drawDisplay = (c, x, level) => {
    const x0 = x - 0.42, x1 = x + 0.42, v0 = BAND[0] + 0.07, v1 = BAND[1] - 0.07;
    poly(c, flat(rrect(x0, v0, x1, v1, 0.05)), gray(26));
    const count = 10, pad = 0.05, step = (x1 - x0 - pad * 2) / count;
    [0, 1].forEach((row) => {
      const a = v0 + 0.07 + row * 0.13, b = a + 0.09;
      for (let k = 0; k < count; k++) {
        const on = clamp(level * count - k), s = x0 + pad + k * step;
        poly(c, [P(s, a), P(s + step * 0.72, a), P(s + step * 0.72, b), P(s, b)], gray(Math.round(lerp(46, 150 + k * 9, on))));
      }
    });
  };

  // Fader cap side profile, front to back: [v, h]
  const SCOOP = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, lip = lerp(0.31, 0.37, t);
    return [lerp(-0.2, 0.36, t), lip - 0.15 * Math.sin(Math.PI * Math.pow(t, 0.85))];
  });
  const capHalf = (h) => 0.275 - 0.05 * (h / 0.37); // narrows toward the top

  const drawCap = (c, x, v) => {
    const at = (s, [dv, h]) => P(x + s * capHalf(h), v + dv, h);

    // Contact shadow
    [0.09, 0.06, 0.03].forEach((g) =>
      poly(c, flat(rrect(x - 0.27 - g, v - 0.36 - g * 1.4, x + 0.27 + g, v + 0.38 + g, 0.08)), gray(0, 0.12)));

    // Side wall that faces the center of the desk
    const profile = [[-0.34, 0], [-0.33, 0.1], ...SCOOP, [0.4, 0]];
    const s = x > 0 ? -1 : 1;
    if (Math.abs(x) > 0.28) {
      poly(c, profile.map((p) => at(s, p)), fade(c, at(s, SCOOP[12]), at(s, [-0.34, 0]), gray(74), gray(34)));
    }

    // Scooped finger rest, back to front
    for (let i = SCOOP.length - 2; i >= 0; i--) {
      const a = SCOOP[i], b = SCOOP[i + 1];
      const slope = Math.atan2(b[1] - a[1], b[0] - a[0]); // rising away = faces viewer
      poly(c, [at(-1, a), at(1, a), at(1, b), at(-1, b)], gray(Math.round(48 + slope * 34)), true);
    }
    // Raised lips along both sides
    const lipWidth = unit(v) * 0.02;
    c.lineJoin = 'round';
    [-1, 1].forEach((k) => {
      c.beginPath();
      SCOOP.forEach((p, i) => { const q = at(k, p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
      c.strokeStyle = gray(116); c.lineWidth = lipWidth; c.stroke();
    });
    line(c, at(-1, SCOOP[12]), at(1, SCOOP[12]), gray(150), lipWidth);
    // Position line
    const m = SCOOP[6], q = SCOOP[7];
    poly(c, [at(-0.92, m), at(0.92, m), at(0.92, q), at(-0.92, q)], gray(222));

    // Front: dark skirt, then the bright face
    const skirt = [-0.33, 0.1], ridge = SCOOP[0], foot = [-0.34, 0];
    poly(c, [at(-1, foot), at(1, foot), at(1, skirt), at(-1, skirt)], gray(36), true);
    const face = [at(-1, skirt), at(1, skirt), at(1, ridge), at(-1, ridge)];
    poly(c, face, fade(c, at(0, ridge), at(0, skirt), gray(128), gray(82)));
    line(c, face[3], face[2], gray(205), lipWidth);
  };

  // ---- Animation ---------------------------------------------------------
  // Levels run from 0 (bottom mark) to 1 (max).
  const JITTER = [0, 0.05, -0.04, 0.06, 0, -0.05, 0.05, -0.03, 0.04, -0.05, 0.03, -0.04, 0];
  const allAtTop = START_DELAY + STAGGER + RISE;
  const total = allAtTop + LIGHT_UP;

  const landing = (i, n) =>
    START_DELAY + STAGGER * clamp(i / Math.max(1, n - 1) + JITTER[i % JITTER.length]) + RISE;
  // Quick, confident start with a long smooth stop
  const ease = (t) => (t < 0.35 ? Math.pow(t / 0.35, 2) * 0.35 : 1 - 0.65 * Math.pow((1 - t) / 0.65, 2));
  const levelAt = (i, n, ms) => ease(clamp(1 + (ms - landing(i, n)) / RISE));

  let count = 0, desk = null, elapsed = 0, last = null, playing = false;

  const render = () => {
    if (!desk) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(desk, 0, 0);
    const items = Array.from({ length: count }, (_, i) => ({ x: i - count / 2 + 0.5, level: levelAt(i, count, elapsed) }));
    items.forEach(({ x, level }, i) => {
      if (!isWhole(i, count)) return;
      drawDisplay(ctx, x, level);
      button(ctx, x, 3.54, 3.76, 0.27, clamp((elapsed - landing(i, count)) / LIGHT_UP));
    });
    // Outer caps first so nearer ones overlap correctly
    items.sort((a, b) => Math.abs(b.x) - Math.abs(a.x))
      .forEach(({ x, level }) => drawCap(ctx, x, lerp(TRAVEL[0], TRAVEL[1], level)));
  };

  const layout = () => {
    const cssWidth = canvas.clientWidth;
    if (!cssWidth) return;
    count = CHANNELS.find(([min]) => cssWidth >= min)[1];
    // Outermost visible points: end faders and scale marks, dividers, rotary knobs
    const half = count / 2;
    const pts = [[half - 0.08, TRAVEL[0], 0], [half - 0.1, TRAVEL[0] - 0.44, 0], [0, 0.05, 0], [0, 5.72, 0.37]].map((p) => raw(...p));
    const w = Math.max(...pts.map((p) => p[0])) * 2;
    const top = Math.min(...pts.map((p) => p[1])), bottom = Math.max(...pts.map((p) => p[1]));
    const dpr = Math.min(window.devicePixelRatio || 1, 2), pad = 2;
    canvas.width = Math.round(cssWidth * dpr);
    view.scale = (canvas.width - pad * 2) / w;
    canvas.height = Math.ceil((bottom - top) * view.scale + pad * 2);
    canvas.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
    view.x = canvas.width / 2;
    view.y = pad - top * view.scale;
    desk = document.createElement('canvas');
    desk.width = canvas.width; desk.height = canvas.height;
    drawDesk(desk.getContext('2d'), count);
    render();
  };

  // The mixer's stage slides out of view after .is-revealed and is then removed
  const stage = canvas.parentElement;
  const remove = () => stage.remove();
  stage.addEventListener('transitionend', (event) => { if (event.target === stage) remove(); });

  const tick = (now) => {
    if (last !== null) elapsed += Math.min(now - last, 100);
    last = now;
    render();
    if (elapsed >= allAtTop) reveal();
    if (elapsed < total && canvas.isConnected) requestAnimationFrame(tick);
  };
  const play = () => {
    if (playing) return;
    playing = true;
    requestAnimationFrame(tick);
  };

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    remove(); // go straight to the finished hero
    return;
  } else {
    new IntersectionObserver((entries, observer) => {
      observer.disconnect();
      if (entries.some((e) => e.isIntersecting)) { play(); return; }
      reveal(); // mixer is off screen: skip to the finished hero
    }, { threshold: 0.4 }).observe(canvas);
  }
  let laidOut = 0;
  new ResizeObserver(() => {
    if (canvas.isConnected && canvas.clientWidth !== laidOut) { laidOut = canvas.clientWidth; layout(); }
  }).observe(canvas);
})();
