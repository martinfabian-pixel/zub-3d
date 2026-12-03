// The canvas returns to the same viewport and camera when the reader scrolls
// back. Its drawing buffer keeps the story resolution throughout the handoff.
export function createClinicBackdrop(host, canvas, requestRender, signal) {
  const viewport = canvas.parentElement;
  const next = canvas.nextSibling;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let teeth, loading, failed = false, previous;

  function restore() {
    if (canvas.parentElement === host) viewport.insertBefore(canvas, next);
    previous = undefined;
  }
  function enabled() {
    return !motion.matches && !failed;
  }
  motion.addEventListener('change', () => {
    if (motion.matches) restore();
    requestRender();
  }, { signal });

  function draw(renderer, arch) {
    if (!teeth) {
      loading ??= import('./floating-teeth.js').then(({ createClinicTeeth }) => {
        if (signal.aborted) return;
        teeth = createClinicTeeth();
        requestRender();
      }).catch(() => { failed = true; });
      return;
    }
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    const clinic = host.parentElement.getBoundingClientRect();
    const distance = Math.max(0, -clinic.top);
    const progress = Math.min(1, distance / Math.max(1, clinic.height - height));
    const atlasReady = arch.assetsReady;
    if (previous && previous.progress === progress && previous.width === width &&
        previous.height === height && previous.atlasReady === atlasReady) return;
    if (canvas.parentElement !== host) host.append(canvas);
    host.style.setProperty('--tooth-opacity', (Math.min(1, distance / 140) * .68).toFixed(3));
    teeth.render(renderer, arch, progress, width, height);
    previous = { progress, width, height, atlasReady };
  }
  function dispose() {
    restore();
    teeth?.dispose();
  }
  return { enabled, draw, restore, dispose };
}
