// Contact form (contact.html, and inside the "Contact Us" button on the home page).
// Messages are sent in the background through Web3Forms, which emails them to the address its
// access key (a hidden field in the form, public by design) belongs to.
for (const form of document.querySelectorAll('form.contact')) {
  const status = form.querySelector('.contact-status');

  form.addEventListener('submit', async e => {
    e.preventDefault();                               // the browser has already checked the fields
    const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
    const blank = ['name', 'message'].find(k => !data[k]);               // only spaces
    if (blank) {
      status.textContent = `Please fill in your ${blank}.`;
      form.elements[blank].focus();
      return;
    }
    const send = form.querySelector('.contact-submit');
    send.disabled = true;
    status.textContent = 'Sending\u2026';
    try {
      const reply = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...data, subject: `Website message from ${data.name}`, from_name: data.name }),
        signal: AbortSignal.timeout(20000),
      });
      const result = await reply.json();
      if (!reply.ok || !result.success) throw new Error(result.message);
      form.reset();
      // the button version handles 'sent' itself; anywhere else a message appears below the form
      const handled = !form.dispatchEvent(new CustomEvent('sent', { cancelable: true }));
      status.textContent = handled ? '' : 'Thank you! Your message has been sent.';
    } catch (err) {
      console.error('Contact form:', err);
      status.textContent = 'Sorry, your message could not be sent. Please try again, or write to hello@sftwrsolutions.com.';
    }
    send.disabled = false;
  });
}

// Home page: the border of the "Contact Us" button grows into a panel that holds the form.
(() => {
  const box = document.querySelector('.cta-box');
  if (!box) return;
  const intro = box.closest('.intro'), wrap = box.parentElement;
  const button = box.querySelector('.cta'), form = box.querySelector('.contact');
  const status = form.querySelector('.contact-status');
  const isOpen = () => box.classList.contains('open');
  let timer, closedWidth;

  // size the border, and the space it needs, to the form
  const fit = () => {
    const h = form.offsetHeight;
    box.style.width = `${form.offsetWidth}px`;
    box.style.height = `${h}px`;
    intro.style.setProperty('--grow', `${h - wrap.offsetHeight}px`);
    return h;
  };

  // hide overflow only while the border is moving
  const moving = done => {
    box.classList.add('moving');
    clearTimeout(timer);
    timer = setTimeout(() => {
      box.classList.remove('moving');
      done?.();
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600);
  };

  const open = () => {
    if (isOpen()) return;
    closedWidth = box.offsetWidth;
    box.style.width = `${closedWidth}px`;             // a fixed start, so the width can animate
    box.offsetWidth;                                  // apply it before changing it
    box.classList.add('open');
    form.inert = false;
    button.setAttribute('aria-expanded', 'true');
    const h = fit();
    moving();
    form.elements.name.focus({ preventScroll: true });
    // bring the whole panel into view when it ends below the screen
    const top = wrap.getBoundingClientRect().top, below = top + h + 24 - innerHeight;
    if (below > 0) scrollBy({ top: Math.min(below, top - 16), behavior: 'smooth' });
  };

  const close = (refocus = true) => {
    if (!isOpen()) return;
    box.classList.remove('open');
    form.inert = true;
    button.setAttribute('aria-expanded', 'false');
    status.textContent = '';
    box.style.width = `${closedWidth}px`;
    box.style.height = '';
    intro.style.removeProperty('--grow');
    moving(() => { if (!isOpen()) box.style.width = ''; });
    if (refocus) button.focus({ preventScroll: true });
  };

  button.addEventListener('click', open);
  form.querySelector('.contact-close').addEventListener('click', () => close());
  box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // a click outside the panel closes it; what was typed is kept. Where the press started counts,
  // so selecting text and letting go outside doesn't close it, and neither does scrolling by touch
  let pressedInside = false;
  document.addEventListener('pointerdown', e => { pressedInside = box.contains(e.target); });
  document.addEventListener('click', e => {
    if (isOpen() && !pressedInside && !box.contains(e.target)) close(false);
  });
  addEventListener('resize', () => { if (isOpen()) fit(); });
  // the message box can be resized and the status line appears: keep the border around it all
  new ResizeObserver(() => { if (isOpen()) fit(); }).observe(form);

  // sent: back to the button, same size, now only saying that it's done
  form.addEventListener('sent', e => {
    e.preventDefault();
    button.textContent = 'Sent';
    button.style.minWidth = `${closedWidth}px`;
    button.disabled = true;
    close();
  });
})();
