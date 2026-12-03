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
  const listeners = new AbortController();
  const { signal } = listeners;
  const changedControls = new Set();
  let frame = 0, lastPhase, lastVisible;
  const flight = marker.clinicFlight = { release: 0, approach: 0, progress: 0 };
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
    // Fragment targets round to device pixels. Leave the fully seated smile
    // interactive when its nominal end falls between two CSS pixels.
    const amount = trackRect.height > 2 ? clamp((height - trackRect.top - 1) / (trackRect.height - 2)) : 0;
    const failed = shell.hasAttribute('data-unavailable');
    const stageVisible = stage.getBoundingClientRect().bottom > 1;
    const clinicRect = clinic.getBoundingClientRect();
    const clinicVisible = clinicRect.top < window.innerHeight - 1;
    if (failed) shell.toggleAttribute('data-reading-clinic', clinicVisible);
    const phase = failed ? !stageVisible : amount > 0;
    // Both halves of the flight meet exactly when the clinic reaches the top
    // of the viewport. The six chapters keep their original scroll distance.
    const release = failed ? 0 : amount;
    // Measure travel in stable story viewports. Expanding a question or
    // changing booking steps must not reposition teeth at rest.
    const distance = -clinicRect.top / Math.max(1, 2 * height);
    const progress = clamp(distance);
    const flightChanged = flight.release !== release || flight.progress !== progress ||
      (release > 0 && flight.approach !== distance);
    if (release !== flight.release) {
      stage.style.setProperty('--story-chrome-opacity', String(1 - ease(clamp(release / .18))));
      stage.style.setProperty('--still-smile-opacity', String(1 - ease(clamp((release - .06) / .56))));
    }
    flight.release = release;
    flight.approach = distance;
    flight.progress = progress;
    const entering = marker.hasAttribute('data-clinic-entry');
    if (clinicVisible) awaitingClinic = false;
    const clinicActive = (phase && clinicVisible) || failed || awaitingClinic;
    if (clinic.inert === clinicActive) clinic.inert = !clinicActive;
    if (lastPhase !== phase || lastVisible !== stageVisible) {
      if (phase !== lastPhase) {
        shell.toggleAttribute('data-handoff', phase && !failed);
        if (modelShortcut) modelShortcut.inert = phase;
        if (phase) {
          for (const element of stage.children) {
            if (element.inert) continue;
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
    if (flightChanged || (!failed && (phase || !stageVisible))) {
      marker.dispatchEvent(new Event('clinic-backdrop-scroll'));
    }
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
  continueLink.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    allowClinicEntry();
    // Let the native fragment link play the same release as a swipe, with
    // ordinary history and focus handling. Other chapter links keep their timing.
    document.documentElement.setAttribute('data-follow-clinic', '');
    requestAnimationFrame(() => document.documentElement.removeAttribute('data-follow-clinic'));
  }, { signal });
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
