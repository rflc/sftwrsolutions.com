/* Page behavior: form handling and the project filter. */

// Forms have no backend yet. Replace this handler when one is chosen.
document.querySelectorAll('form[data-form]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    form.querySelector('[role="status"]').textContent =
      'This form is not connected yet, so nothing was sent.';
  });
});

// Project filter (projects/index.html)
const filter = document.querySelector('[data-project-filter]');
if (filter) {
  const cards = [...document.querySelectorAll('[data-sectors]')];
  const count = filter.querySelector('[role="status"]');
  const apply = () => {
    const { sector, tag } = filter.elements;
    let shown = 0;
    cards.forEach((card) => {
      const match =
        (!sector.value || card.dataset.sectors.split('|').includes(sector.value)) &&
        (!tag.value || card.dataset.tags.split('|').includes(tag.value));
      card.hidden = !match;
      if (match) shown += 1;
    });
    count.textContent = `${shown} of ${cards.length} projects`;
  };
  filter.hidden = false;
  filter.addEventListener('change', apply);
  apply();
}
