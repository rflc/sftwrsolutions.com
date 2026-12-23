// Facts strip: reveal items one after another; numbers count up as they appear.
// Starts on load, or when the strip first scrolls into view on small screens.
(() => {
  const list = document.querySelector('.facts__list');
  if (!list) return;
  const COUNT_MS = 1400;  // length of the count-up
  const STEP = 20;        // count in steps of this size: 20 = 20, 40, 60…
  const FADE_MS = 700;    // keep in step with the transition in home.css
  const items = [...list.children];
  const showAll = () => items.forEach((li) => li.classList.add('is-visible'));

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
    showAll();
    return;
  }

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  // Counts from 0 to the number in the text, in even steps, keeping any prefix or suffix ("150+", "98.4%")
  const countUp = (el) => new Promise((done) => {
    const text = el.textContent;
    const match = text.match(/\d+(?:\.(\d+))?/);
    const target = Number(match[0]);
    const decimals = (String(STEP).split('.')[1] || '').length;
    const steps = Math.ceil(target / STEP);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(Math.max((now - start) / COUNT_MS, 0), 1);
      const value = Math.min(Math.floor(t * steps) * STEP, target);
      el.textContent = t < 1 ? text.replace(match[0], value.toFixed(decimals)) : text;
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    tick(start);
  });

  const play = async () => {
    for (const li of items) {
      const lead = li.querySelector('strong');
      li.classList.add('is-visible');
      await (lead && /\d/.test(lead.textContent) ? countUp(lead) : wait(FADE_MS));
    }
  };

  new IntersectionObserver((entries, observer) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    play();
  }, { threshold: 0.3 }).observe(list);
})();
