import './bridge.css';
import { down } from './icons.js';

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);

/** Native scroll supplies both timelines. Crossing this boundary never seeks
 * the document or creates a new WebGL view. */
export function initClinicBridge() {
  const shell = document.getElementById('clinic-story');
  const marker = document.getElementById('dental-journey');
  const stage = document.getElementById('journey-stage');
  const track = document.getElementById('clinic-handoff-track');
  const title = document.getElementById('clinic-handoff');
  const clinic = document.getElementById('ambulancia-web');
  const fallback = document.getElementById('journey-clinic-fallback');
  const modelShortcut = document.querySelector('.skip-link[href="#journey-canvas"]');
  const next = document.getElementById('journey-mobile-next');
  const continueLink = document.createElement('a');
  continueLink.id = 'journey-to-clinic';
  continueLink.href = '#ambulancia-web';
  continueLink.innerHTML = `K Simone ${down}`;
  continueLink.hidden = true;
  next.after(continueLink);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px), (orientation: portrait)');
  const listeners = new AbortController();
  const { signal } = listeners;
  const changedControls = new Set();
  let frame = 0, lastPhase, lastVisible, lastAmount, lastCompact;
  const hashTarget = () => document.getElementById(location.hash.slice(1));
  const restored = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
  let awaitingClinic = clinic.contains(hashTarget()) || (restored && history.state?.zubClinicDocument);
  if (awaitingClinic) {
    marker.dataset.clinicEntry = '';
    document.body.removeAttribute('data-journey-loading');
    history.scrollRestoration = 'auto';
  }

  function update() {
    frame = 0;
    const height = stage.offsetHeight;
    const trackRect = track.getBoundingClientRect();
    const amount = trackRect.height ? clamp((height - trackRect.top) / trackRect.height) : 0;
    const failed = shell.hasAttribute('data-unavailable');
    const stageVisible = stage.getBoundingClientRect().bottom > 1;
    const clinicVisible = clinic.getBoundingClientRect().top < window.innerHeight - 1;
    const phase = failed ? !stageVisible : amount > .002;
    const entering = marker.hasAttribute('data-clinic-entry');
    if (clinicVisible) awaitingClinic = false;
    const clinicActive = clinicVisible || failed || awaitingClinic;
    if (clinic.inert === clinicActive) clinic.inert = !clinicActive;
    if (title.inert !== (amount < .36 || failed)) title.inert = amount < .36 || failed;
    if (!failed && amount > 0 && (amount !== lastAmount || compact.matches !== lastCompact)) {
      const progress = ease(amount);
      stage.style.setProperty('--story-chrome-opacity', String(1 - ease(clamp(amount / .27))));
      stage.style.setProperty('--name-opacity', String(ease(clamp((amount - .24) / .56))));
      stage.style.setProperty('--name-offset', (motion.matches ? 0 : (1 - progress) * 28) + 'px');
      stage.style.setProperty('--smile-scale', String(1 - progress * (compact.matches ? .15 : .22)));
      stage.style.setProperty('--smile-x', (compact.matches ? 0 : progress * 2) + '%');
      stage.style.setProperty('--smile-y', (progress * (compact.matches ? 4 : -1.5)) + '%');
    }
    lastAmount = amount; lastCompact = compact.matches;
    if (lastPhase !== phase || lastVisible !== stageVisible) {
      if (phase !== lastPhase) {
        shell.toggleAttribute('data-handoff', phase && !failed);
        if (modelShortcut) modelShortcut.inert = phase;
        if (phase) {
          for (const element of stage.children) {
            if (element === title || element.inert) continue;
            element.inert = true;
            changedControls.add(element);
          }
        } else {
          for (const element of changedControls) element.inert = false;
          changedControls.clear();
        }
      }
      shell.toggleAttribute('data-offscreen', !stageVisible);
      history.scrollRestoration = phase || entering ? 'auto' : 'manual';
      lastPhase = phase; lastVisible = stageVisible;
      marker.dispatchEvent(new CustomEvent('clinic-boundary'));
    }
    if (!stageVisible && !failed) marker.dispatchEvent(new Event('clinic-backdrop-scroll'));
    // Let native scrolling and the browser's Back/Forward cache restore
    // reading positions in the clinic, including during mobile keyboard resize.
    if (entering && stageVisible && !phase && !clinicVisible && !awaitingClinic) {
      marker.removeAttribute('data-clinic-entry');
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function showFallback(event) {
    if (!event?.detail?.recoverable) {
      // Collapsing unloaded chapters is useful at startup. Keep all existing
      // space if a context fails after a reader has already reached the clinic.
      shell.dataset.unavailable = clinic.getBoundingClientRect().top < window.innerHeight ? 'preserve' : 'compact';
    }
    fallback.hidden = false;
    update();
  }
  marker.addEventListener('clinic-fallback', showFallback, { signal });
  const slow = document.createElement('a');
  slow.id = 'clinic-slow-access';
  slow.href = '#ambulancia-web';
  slow.textContent = 'Pokračovať bez 3D';
  slow.hidden = true;
  stage.append(slow);
  const slowTimer = setTimeout(() => {
    slow.hidden = !document.body.hasAttribute('data-journey-loading');
  }, 20000);
  const loading = new MutationObserver(() => {
    if (!document.body.hasAttribute('data-journey-loading')) {
      clearTimeout(slowTimer);
      slow.hidden = true;
      loading.disconnect();
    }
  });
  loading.observe(document.body, { attributes: true, attributeFilter: ['data-journey-loading'] });
  function allowClinicEntry() {
    awaitingClinic = true;
    marker.dataset.clinicEntry = '';
    clinic.inert = false;
    document.body.removeAttribute('data-journey-loading');
    marker.dispatchEvent(new CustomEvent('clinic-boundary'));
  }
  slow.addEventListener('click', allowClinicEntry, { signal });
  fallback.addEventListener('click', allowClinicEntry, { signal });
  continueLink.addEventListener('click', allowClinicEntry, { signal });
  window.addEventListener('hashchange', () => {
    if (clinic.contains(hashTarget())) allowClinicEntry();
    schedule();
  }, { signal });
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { signal });
  window.addEventListener('pageshow', schedule, { signal });
  const observer = new ResizeObserver(schedule);
  observer.observe(stage); observer.observe(track); observer.observe(clinic);
  function dispose() {
    listeners.abort(); observer.disconnect(); loading.disconnect();
    clearTimeout(slowTimer); cancelAnimationFrame(frame);
  }
  update();
  if (import.meta.hot) import.meta.hot.dispose(dispose);
  return { showFallback, dispose };
}
