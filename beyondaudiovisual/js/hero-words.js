// Home hero: "your production’s / event’s / building’s finished vision".
// In index.html, data-words lists the words shown first; the word inside the element
// is the last one, which stays. The hero pictures change along with the words.
(() => {
  const HOLD = 3000;   // ms each word stays before the next one
  const SETTLE = 1500; // ms for the last fade to finish before the button appears

  const slot = document.querySelector('[data-words]');
  if (!slot || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const sentence = slot.closest('p');
  const hero = slot.closest('.hero');
  const lastWord = slot.firstElementChild; // the only one screen readers get

  const firstWords = slot.dataset.words.split(',').map((text) => {
    const word = document.createElement('strong');
    word.textContent = text.trim();
    word.setAttribute('aria-hidden', 'true');
    lastWord.before(word);
    return word;
  });
  const words = [...firstWords, lastWord];

  const scenes = hero.querySelector('.hero__scenes');

  const show = (index) => {
    words.forEach((word, i) => word.classList.toggle('is-current', i === index));
    [...scenes.children].forEach((scene, i) => {
      scene.classList.toggle('is-current', i === index);
      scene.classList.toggle('is-shown', i <= index); // earlier pictures stay underneath
    });
  };

  let started = false;
  const start = (event) => {
    if (started || event.target !== sentence) return;
    started = true;
    let index = 0;
    const timer = setInterval(() => {
      show(++index);
      if (words[index] !== lastWord) return;
      clearInterval(timer);
      setTimeout(() => hero.classList.add('is-complete'), SETTLE); // button appears
    }, HOLD);
  };

  slot.classList.add('is-cycling');
  scenes.classList.add('is-cycling');
  show(0);
  // Begin once the sentence has faded in (animationend covers the 4s fallback)
  sentence.addEventListener('transitionend', start);
  sentence.addEventListener('animationend', start);
})();
