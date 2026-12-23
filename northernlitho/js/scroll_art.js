/*
 * Scroll-scrubbed frame sequence in a sticky panel.
 *
 * Markup:
 *   <section class="scroll-art" data-frames="res/kidney-stone/frame-{i}.webp" data-count="7"
 *            data-weights="1.4 .8 1 .8 2.2 .8 1.4" data-zoom="0.04" aria-label="...">
 *     <div class="scroll-art__sticky"><canvas class="scroll-art__canvas"></canvas></div>
 *   </section>
 * The section's height sets the scroll distance (see main.css); progress runs 0→1 while it is pinned.
 * Optional data-autoplay="3" plays the whole sequence once on load (over that many seconds) so the
 * animation is visible without scrolling; the first scroll hands control back to the scroll position.
 *
 * Performance:
 *  - frames are decoded up front (ImageBitmap) so a scroll step is a single drawImage, no decode jank
 *  - frames are hard-swapped, never blended (blending two poses shows ghost limbs)
 *  - layout is measured only on resize; the scroll path does no layout reads and runs at most once per rAF
 *  - the scroll listener is only attached while the section is near the viewport
 *  - zoom is a CSS transform on the canvas, which the compositor handles without repainting
 */
(() => {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = t => t * t * (3 - 2 * t); // smoothstep
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function init(section) {
    const canvas = section.querySelector('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const count = +section.dataset.count;
    const pattern = section.dataset.frames;
    const zoom = +(section.dataset.zoom || 0);
    // Relative screen-time per frame (lets the peak hold longer). Cumulative edges in 0..1.
    const w = (section.dataset.weights || '').trim().split(/\s+/).map(Number);
    const weights = w.length === count ? w : Array(count).fill(1);
    const sum = weights.reduce((a, b) => a + b, 0);
    const edges = []; let acc = 0;
    for (const x of weights) edges.push((acc += x) / sum);

    const frames = new Array(count);
    let loaded = 0;
    const sticky = canvas.parentElement;
    let top = 0, range = 1;
    let drawn = -1, lastScale = -1, ticking = false, active = false;
    let bg = '#ffffff';

    function measure() {
      const r = section.getBoundingClientRect();
      // a sticky panel with top:T starts pinning when the section top reaches T, not 0
      const stickTop = parseFloat(getComputedStyle(sticky).top) || 0;
      const pinStart = r.top + scrollY - stickTop;
      // the panel stays pinned for (section height − panel height) px of scrolling
      const pinEnd = pinStart + section.offsetHeight - sticky.offsetHeight;
      // ...but clamp to what the page can actually scroll, so the first and last frames are always reachable
      const maxScroll = document.documentElement.scrollHeight - innerHeight;
      top = Math.max(0, pinStart);
      range = Math.max(1, Math.min(pinEnd, maxScroll) - top);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
      if (cw && ch && (canvas.width !== cw || canvas.height !== ch)) {
        canvas.width = cw; canvas.height = ch; drawn = -1; // resizing clears the canvas
      }
      bg = getComputedStyle(canvas).backgroundColor || bg;
      update();
    }

    function frameAt(p) {
      for (let i = 0; i < count; i++) if (p <= edges[i]) return i;
      return count - 1;
    }

    function draw(i) {
      // fall back to the nearest frame that has finished loading
      let j = i;
      for (let d = 1; !frames[j] && d < count; d++) j = frames[i - d] ? i - d : frames[i + d] ? i + d : j;
      const img = frames[j];
      if (!img || j === drawn) return;
      const cw = canvas.width, ch = canvas.height, iw = img.width, ih = img.height;
      const s = Math.min(cw / iw, ch / ih), dw = iw * s, dh = ih * s;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      drawn = j;
    }

    // Intro: time-driven progress until the user scrolls or it finishes.
    const autoplay = +(section.dataset.autoplay || 0) * 1000;
    let introStart = 0, introOn = autoplay > 0 && !reduceMotion.matches;
    function intro(now) {
      if (!introOn) return;
      if (loaded < count) return requestAnimationFrame(intro); // start once every frame is decoded
      if (!introStart) introStart = now;
      const t = (now - introStart) / autoplay;
      if (t >= 1) { introOn = false; drawn = -1; update(); return; }
      render(t);
      requestAnimationFrame(intro);
    }
    function stopIntro() { if (introOn) { introOn = false; drawn = -1; } }

    function update() {
      ticking = false;
      if (introOn) return;
      render(clamp((scrollY - top) / range, 0, 1));
    }

    function render(p) {
      draw(frameAt(p));
      if (zoom && !reduceMotion.matches) {
        // gentle push-in that peaks mid-sequence and eases back out
        const sc = 1 + zoom * ease(clamp(1 - Math.abs(p - 0.55) / 0.45, 0, 1));
        if (Math.abs(sc - lastScale) > 1e-4) { canvas.style.transform = `scale(${sc})`; lastScale = sc; }
      } else if (lastScale !== 1) { canvas.style.transform = ''; lastScale = 1; }
    }

    function onScroll() { stopIntro(); if (!ticking) { ticking = true; requestAnimationFrame(update); } }

    new IntersectionObserver(([e]) => {
      if (e.isIntersecting === active) return;
      active = e.isIntersecting;
      if (active) { addEventListener('scroll', onScroll, { passive: true }); measure(); }
      else removeEventListener('scroll', onScroll);
    }, { rootMargin: '50% 0px' }).observe(section);

    const ro = new ResizeObserver(() => measure());
    ro.observe(section); ro.observe(sticky);
    addEventListener('load', measure, { once: true });

    // Load frame 0 first so something shows immediately, then the rest in parallel.
    const load = i => {
      const img = new Image();
      img.decoding = 'async';
      if (i === 0) img.fetchPriority = 'high';
      img.src = pattern.replace('{i}', i);
      return img.decode()
        .then(() => (self.createImageBitmap ? createImageBitmap(img) : img))
        .then(bmp => { frames[i] = bmp; loaded++; if (active || i === 0) { drawn = -1; update(); } })
        .catch(() => { loaded++; });
    };
    load(0).then(() => { for (let i = 1; i < count; i++) load(i); });
    if (introOn) requestAnimationFrame(intro);
  }

  const start = () => document.querySelectorAll('.scroll-art').forEach(init);
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
