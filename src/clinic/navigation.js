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
  let tabbing = false;

  function revealTopic(hash) {
    const section = document.getElementById(hash.slice(1));
    const disclosure = section?.matches('.sf-topic') && section.querySelector('.sf-fold');
    if (disclosure) disclosure.open = true;
  }
  revealTopic(location.hash);
  function closeMenu() {
    menu.open = false;
  }
  menu.addEventListener('keydown', (event) => {
    tabbing = event.key === 'Tab';
    if (event.key === 'Escape' && menu.open) {
      closeMenu();
      summary.focus();
      event.stopPropagation();
    }
  });
  header.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link) {
      revealTopic(link.hash);
      closeMenu();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    tabbing = false;
    if (menu.open && !menu.contains(event.target)) closeMenu();
  });
  menu.addEventListener('focusout', (event) => {
    // WebKit can focus the enclosing section on pointerdown before the
    // anchor's click. Only dismiss on focus exit during keyboard traversal.
    if (tabbing && event.relatedTarget && !menu.contains(event.relatedTarget)) closeMenu();
  });

  const viewport = window.visualViewport;
  let visible = false;
  let frame = 0;
  let marked;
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
    if (!visible) return;
    // At pinch zoom the visible top can move independently of the layout viewport.
    const top = viewport?.offsetTop ?? 0;
    const height = viewport?.height ?? innerHeight;
    const readingLine = top + Math.max(24, Math.min(48, height * .08));
    const atEnd = scrollY + top + height >= document.documentElement.scrollHeight - 2;
    const anchored = document.getElementById(location.hash.slice(1));
    const anchorOffset = anchored && targets.has(anchored.id) ?
      anchored.getBoundingClientRect().top - top - parseFloat(getComputedStyle(anchored).scrollMarginBlockStart) : -Infinity;
    // At the end of a short document the browser cannot align the chosen
    // anchor to the top. Keep that visible destination marked in the menu.
    const atAnchor = Math.abs(anchorOffset) < 3 || (atEnd && anchorOffset >= 0);
    const current = atAnchor ? anchored : atEnd ? sections.at(-1) :
      sections.findLast(section => section.getBoundingClientRect().top <= readingLine);
    mark(current?.id);
  }
  function scheduleRead() {
    if (!frame) frame = requestAnimationFrame(readPosition);
  }
  const sizes = new ResizeObserver(scheduleRead);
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
  window.addEventListener('hashchange', () => {
    const hash = location.hash;
    revealTopic(hash);
    const target = document.getElementById(hash.slice(1));
    if (sections.includes(target)) {
      // Back/Forward can restore the inline menu's old position after
      // navigating to a fragment. Align the selected clinic destination
      // once native history has finished, then let reading scroll freely.
      requestAnimationFrame(() => {
        if (hash === location.hash) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
    }
    scheduleRead();
  });
  window.addEventListener('pageshow', scheduleRead);
}
