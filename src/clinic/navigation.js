// Native details and links also work before the enhancement is ready.
export function initClinicNavigation() {
  const clinic = document.getElementById('ambulancia-web');
  if (!clinic) return;
  const header = clinic.querySelector('.sf-header');
  const menu = header.querySelector('.sf-dropdown');
  const summary = menu.querySelector('summary');
  const links = [...header.querySelectorAll('nav a')];

  function closeMenu() {
    menu.open = false;
  }
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      closeMenu();
      summary.focus();
      event.stopPropagation();
    }
  });
  header.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('pointerdown', (event) => {
    if (menu.open && !menu.contains(event.target)) closeMenu();
  });
  header.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) closeMenu();
  });

  const compact = matchMedia('(max-width: 64rem)');
  compact.addEventListener('change', closeMenu);
  const measure = () => {
    clinic.style.setProperty('--clinic-header-height', `${header.offsetHeight}px`);
  };
  measure();
  new ResizeObserver(measure).observe(header);

  // Keep the link the visitor used current, including native history navigation.
  function markDestination() {
    for (const link of links) {
      if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  markDestination();
  window.addEventListener('hashchange', markDestination);
}
