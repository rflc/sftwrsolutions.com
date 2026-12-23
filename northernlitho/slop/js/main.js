/* Northern Litho NL‑1 — instrument behaviour.
   Without this file the dial labels (radio buttons) still switch programs and the form still validates natively. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const device = $('[data-device]');
  const radios = $$('input[name="prog"]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEP = 270 / (radios.length - 1);           // degrees between detents
  const store = (k, v) => { try { v === undefined ? (v = localStorage.getItem(k)) : localStorage.setItem(k, v); } catch {} return v; };

  /* ---------------- sound (off by default) ---------------- */
  const soundSw = $('[data-sound]');
  let ac = null;
  const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
  function blip(kind) {
    if (!soundSw.checked) return;
    const ctx = audio(), t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g).connect(ctx.destination);
    if (kind === 'tick') {
      o.type = 'square'; o.frequency.setValueAtTime(2400, t);
      g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .015);
      o.start(t); o.stop(t + .02);
    } else {
      o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + .18);
      g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
      o.start(t); o.stop(t + .25);
    }
  }

  /* ---------------- program selection ---------------- */
  const current = () => radios.findIndex(r => r.checked);
  function select(i, { focusPanel = false } = {}) {
    i = Math.max(0, Math.min(radios.length - 1, i));
    if (i === current()) return;
    radios[i].checked = true;
    blip('tick');
    onProgram();
    if (focusPanel) {
      const h = $(`.pn-${radios[i].value} h2`);
      h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
    }
  }
  radios.forEach(r => r.addEventListener('change', () => { blip('tick'); onProgram(); }));
  $$('[data-step]').forEach(b => b.addEventListener('click', () => select(current() + +b.dataset.step)));

  // ← / → anywhere (except while typing or when a radio already handles it)
  addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowRight') { select(current() + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { select(current() - 1); e.preventDefault(); }
  });

  // scroll wheel over the dial turns it one detent at a time
  const ring = $('.ring');
  let wheelLock = 0;
  ring.addEventListener('wheel', e => {
    if (getComputedStyle($('[data-knob]')).display === 'none') return;   // handheld layout: let it scroll
    e.preventDefault();
    const now = performance.now();
    if (now - wheelLock < 140) return;
    wheelLock = now;
    select(current() + Math.sign(e.deltaY || e.deltaX));
  }, { passive: false });

  // drag the knob
  const knob = $('[data-knob]');
  knob.addEventListener('pointerdown', e => {
    knob.setPointerCapture(e.pointerId);
    knob.classList.add('is-dragging');
    const r = knob.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const move = ev => {
      let a = Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180 / Math.PI;   // 0° = up, clockwise +
      a = Math.max(-135, Math.min(135, a));
      knob.style.setProperty('--knob', a + 'deg');
      select(Math.round((a + 135) / STEP));
    };
    const up = () => {
      knob.classList.remove('is-dragging');
      knob.style.removeProperty('--knob');                                 // spring back to the detent
      knob.removeEventListener('pointermove', move);
      knob.removeEventListener('pointerup', up);
      knob.removeEventListener('pointercancel', up);
    };
    knob.addEventListener('pointermove', move);
    knob.addEventListener('pointerup', up);
    knob.addEventListener('pointercancel', up);
    move(e);
  });

  /* ---------------- per-program setup ---------------- */
  function onProgram() {
    const p = radios[current()].value;
    $(`.pn-${p}`).scrollTop = 0;
    if (location.hash !== '#' + p) history.replaceState(null, '', '#' + p);
  }
  // deep links: index.html#eswt
  const fromHash = radios.findIndex(r => '#' + r.value === location.hash);
  if (fromHash > 0) radios[fromHash].checked = true;

  /* ---------------- FIRE ---------------- */
  const fireBtn = $('[data-fire]');
  const form = $('[data-form]');
  const flash = $('[data-flash]');
  const shotsEl = $('[data-shots]');
  let shots = 0, pendingShock = false;

  function shock() {
    shots++;
    shotsEl.textContent = String(shots).padStart(4, '0');
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    pendingShock = true;
    blip('thump');
  }
  function book(techs) {
    $$('input[name="tech"]', form).forEach(c => { if (techs.includes(c.value)) c.checked = true; });
    select(radios.findIndex(r => r.value === 'contact'), { focusPanel: true });
  }
  const actions = {
    intro:   () => select(1, { focusPanel: true }),
    eswl:    () => book(['ESWL']),
    eswt:    () => book(['ESWT']),
    laser:   () => book(['GreenLight']),
    urs:     () => book(['URS+']),
    data:    () => select(current() + 1, { focusPanel: true }),
    partner: () => book([]),
    contact: () => form.requestSubmit(),
  };
  fireBtn.addEventListener('click', () => {
    shock();
    actions[radios[current()].value]();
  });
  // Enter (with nothing focused) = FIRE
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target !== document.body) return;
    fireBtn.classList.add('is-down'); fireBtn.click();
    setTimeout(() => fireBtn.classList.remove('is-down'), 120);
  });

  /* ---------------- requisition form ---------------- */
  const status = $('.status', form);
  $('[data-reqno]').textContent = 'NL‑' + (1000 + Math.floor(Math.random() * 9000));
  form.addEventListener('submit', e => {
    e.preventDefault();
    form.classList.add('was-submitted');
    if (!form.checkValidity()) {
      status.className = 'status is-err';
      status.textContent = 'ERR: REQUIRED FIELDS EMPTY';
      $(':invalid', form)?.focus();
      return;
    }
    const techs = $$('input[name="tech"]:checked', form).map(c => c.value);
    status.className = 'status is-ok';
    status.textContent = `OK: REQUISITION LOGGED${techs.length ? ' · ' + techs.join(' · ') : ''} (DEMO: NOTHING SENT)`;
  });

  /* ---------------- trial pixels ---------------- */
  $$('[data-px]').forEach(box => {
    const total = +box.dataset.total, hit = +box.dataset.hit;
    box.append(...Array.from({ length: total }, (_, i) => {
      const d = document.createElement('i');
      if (i < hit) d.className = 'hit';
      d.style.setProperty('--i', i);
      return d;
    }));
  });

  /* ---------------- ECG scope with shock trigger ---------------- */
  const trace = $('[data-trace]');
  const N = 300, W = 600, MID = 34;
  const buf = new Float32Array(N);
  const ecg = t => {                       // synthetic ECG, one beat per second
    const p = t % 1;
    const g = (c, w, a) => a * Math.exp(-((p - c) ** 2) / (2 * w * w));
    return g(.18, .025, 3) - g(.36, .008, 3) + g(.4, .01, 24) - g(.44, .01, 7) + g(.68, .045, 5);
  };
  let t = 0, spike = 0;
  const draw = () => {
    let d = '';
    for (let i = 0; i < N; i++) d += (i ? 'L' : 'M') + (i * W / (N - 1)).toFixed(1) + ' ' + (MID - buf[i]).toFixed(1);
    trace.setAttribute('d', d);
  };
  if (reduce) {
    for (let i = 0; i < N; i++) buf[i] = ecg(i / 100);
    draw();
  } else {
    let last = performance.now();
    const frame = now => {
      const steps = Math.min(8, Math.round((now - last) / 8.33)); // ~120 samples/s
      last = now;
      for (let s = 0; s < steps; s++) {
        t += 1 / 120;
        if (pendingShock && (t % 1) > .41 && (t % 1) < .5) { spike = 1; pendingShock = false; }  // fire on the R‑wave
        let v = ecg(t) + (Math.random() - .5) * .8;
        if (spike > 0) { v += Math.sin(spike * 40) * 28 * spike; spike = Math.max(0, spike - .09); }
        buf.copyWithin(0, 1); buf[N - 1] = v;
      }
      draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ---------------- clock, year, preferences ---------------- */
  const clock = $('[data-clock]');
  const tickClock = () => { clock.textContent = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }); };
  tickClock(); setInterval(tickClock, 15000);
  $('[data-year]').textContent = new Date().getFullYear();

  const dark = $('[data-dark]');
  dark.checked = store('nl-dark') === '1';
  dark.addEventListener('change', () => { store('nl-dark', dark.checked ? '1' : '0'); blip('tick'); });
  soundSw.addEventListener('change', () => { if (soundSw.checked) { audio().resume(); blip('tick'); } });
})();
