// Our Technologies: devices appear one after another, left to right, as the visitor scrolls.
// Side by side, each needs a bit more scrolling than the one before; stacked, each appears as it is reached.
(() => {
  const row = document.querySelector('.technology .columns');
  if (!row || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const FIRST = 0.8;     // first device appears when its top is 80% of the way down the screen
  const STEP = 0.18;     // each following device needs this much more of a screen of scrolling
  const MIN_GAP = 250;   // ms between devices, so a fast scroll or a menu jump still shows them in turn
  const items = [...row.children];
  let next = 0;
  let last = -Infinity;
  let timer = 0;

  // Hidden only from here, so the devices still show if this script does not run
  row.classList.add('is-staged');

  const check = () => {
    if (timer || next === items.length) return;
    const top = items[next].getBoundingClientRect().top;
    const place = items.slice(0, next).filter((el) => el.offsetTop === items[next].offsetTop).length;
    if (top > innerHeight * (FIRST - STEP * place)) return;
    const show = () => {
      timer = 0;
      last = performance.now();
      items[next].classList.add('is-visible');
      next += 1;
      if (next === items.length) {
        removeEventListener('scroll', check);
        removeEventListener('resize', check);
      } else check();
    };
    const pause = last + MIN_GAP - performance.now();
    if (pause > 0) timer = setTimeout(show, pause); else show();
  };

  addEventListener('scroll', check, { passive: true });
  addEventListener('resize', check);
  check();
})();
