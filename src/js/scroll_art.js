// Plays an image sequence with the scroll position instead of time.
// Markup: <canvas class="scroll-art" width height data-frames="dir/" data-first data-last data-still>
// The sequence starts as the canvas enters the viewport, is halfway (data-still, the assembled
// picture) when the canvas is centered, and ends as it leaves. Scrolling up plays it in reverse.
(() => {
  const ENTER = 0.88;   // starts when the canvas top reaches this share of the viewport height;
                        // ends, mirrored, when its bottom reaches 1 - ENTER
  const GLIDE = 90;     // ms the picture takes to catch up with the scroll
  const NEAR = 4;       // how far off a stand-in may be while the wanted picture is still loading

  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  for (const canvas of document.querySelectorAll('canvas.scroll-art[data-frames]')) {
    const ctx = canvas.getContext('2d');
    const { frames: dir, first, last, still } = canvas.dataset;
    const FIRST = +first, LAST = +last, MID = +still;
    const images = [];
    let current = FIRST, shown = null, ticking = false, before = 0;

    const target = () => {
      if (calm.matches) return MID;
      const r = canvas.getBoundingClientRect(), vh = window.innerHeight;
      const start = vh * ENTER, end = vh * (1 - ENTER) - r.height;      // canvas top at start / end
      const t = Math.min(1, Math.max(0, (start - r.top) / (start - end)));
      return FIRST + t * (LAST - FIRST);
    };

    const nearest = i => {
      for (let d = 0; d <= NEAR; d++)
        for (const k of [i - d, i + d]) if (images[k]?.ready) return images[k];
      return null;
    };

    const tick = now => {
      const goal = target(), dt = Math.min(50, now - before);
      before = now;
      let next = calm.matches ? goal : current + (goal - current) * (1 - Math.exp(-dt / GLIDE));
      if (Math.abs(goal - next) < 0.3) next = goal;
      const img = nearest(Math.round(next));
      if (!img) { ticking = false; return; }           // wait here; the next loaded image resumes
      current = next;
      if (img !== shown) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        shown = img;
      }
      if (current !== goal) requestAnimationFrame(tick);
      else ticking = false;
    };
    const update = () => {
      if (ticking) return;
      ticking = true;
      before = performance.now();
      requestAnimationFrame(tick);
    };

    const load = i => {
      if (images[i]) return;
      const img = images[i] = new Image();
      img.src = `${dir}${String(i).padStart(3, '0')}.png`;
      // decoded in the background, so drawing it never holds up the scroll
      img.decode().then(() => { img.ready = true; update(); }, () => {});
    };
    // every 8th picture first, then the ones between, so the whole range works early
    const loadAll = () => {
      if (calm.matches) return load(MID);
      for (let step = 8; step >= 1; step /= 2) for (let i = FIRST; i <= LAST; i += step) load(i);
    };

    // fetch the images only when the section is getting close
    new IntersectionObserver((entries, io) => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); loadAll(); }
    }, { rootMargin: '100% 0px' }).observe(canvas);

    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    calm.addEventListener('change', () => { loadAll(); update(); });
  }
})();
