// Native details and links also work before the enhancement is ready.
export function initClinicNavigation() {
  const clinic = document.getElementById('ambulancia-web');
  if (!clinic) return;
  const header = clinic.querySelector('.sf-header');
  const menu = header.querySelector('.sf-dropdown');
  const summary = menu.querySelector('summary');
  const links = [...header.querySelectorAll('nav a, .sf-cta')];
  const targets = new Set(links.map(link => link.hash.slice(1)));
  const sections = [...clinic.querySelectorAll('section[id], footer[id]')].filter(section => targets.has(section.id));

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
  const viewport = window.visualViewport;
  let visible = false;
  let frame = 0;
  let marked;
  let headerHeight = 0;
  function measureHeader() {
    const height = header.offsetHeight;
    if (headerHeight === height) return;
    headerHeight = height;
    clinic.style.setProperty('--clinic-header-height', `${height}px`);
  }
  function mark(id) {
    if (marked === id) return;
    marked = id;
    for (const link of links) {
      if (id && link.hash === '#' + id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  function readPosition() {
    frame = 0;
    measureHeader();
    if (!visible) return;
    // Pinch zoom and the on-screen keyboard can move just the visible
    // viewport. Native anchors still reserve the sticky header's height.
    const top = viewport?.offsetTop ?? 0;
    const height = viewport?.height ?? innerHeight;
    const readingLine = Math.max(header.getBoundingClientRect().bottom, top + headerHeight)
      + Math.max(24, Math.min(64, height * .1));
    const atEnd = scrollY + top + height >= document.documentElement.scrollHeight - 2;
    const current = atEnd ? sections.at(-1) : sections.findLast(section => section.getBoundingClientRect().top <= readingLine);
    mark(current?.id);
  }
  function scheduleRead() {
    if (!frame) frame = requestAnimationFrame(readPosition);
  }
  measureHeader();
  const sizes = new ResizeObserver(scheduleRead);
  sizes.observe(header);
  sizes.observe(clinic);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      window.addEventListener('scroll', scheduleRead, { passive: true });
      viewport?.addEventListener('scroll', scheduleRead, { passive: true });
      scheduleRead();
    } else {
      window.removeEventListener('scroll', scheduleRead);
      viewport?.removeEventListener('scroll', scheduleRead);
      closeMenu();
      mark(null);
    }
  }).observe(clinic);
  window.addEventListener('resize', scheduleRead);
  viewport?.addEventListener('resize', scheduleRead);
  window.addEventListener('hashchange', scheduleRead);
  window.addEventListener('pageshow', scheduleRead);
}
