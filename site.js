const menu = document.getElementById('menu');
const toggle = document.querySelector('.menu-toggle');

function setMenu(open) {
  menu.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'بستن منو' : 'باز کردن منو');
}

toggle.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
menu.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {
    setMenu(false);
    toggle.focus();
  }
});

const lightbox = document.getElementById('lightbox');
const viewer = document.getElementById('shot-view');
const caption = document.getElementById('shot-caption');
document.querySelector('.gallery').addEventListener('click', (event) => {
  const button = event.target.closest('[data-shot]');
  if (!button) return;
  const thumbnail = button.querySelector('img');
  viewer.src = thumbnail.currentSrc;
  viewer.alt = thumbnail.alt;
  caption.textContent = button.closest('figure').querySelector('figcaption').textContent;
  lightbox.showModal();
});
document.querySelector('.close-gallery').addEventListener('click', () => lightbox.close());
lightbox.addEventListener('click', (event) => {
  if (event.target !== lightbox) return;
  const bounds = lightbox.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  ) {
    lightbox.close();
  }
});

// A direct visit starts at the team before the release details above it expand.
if (location.hash === '#team' && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
  document.getElementById('team')?.scrollIntoView({ behavior: 'instant' });
}
