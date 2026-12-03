import { createClinicTeeth } from './floating-teeth.js';

export function createClinicBackdrop(host, canvas, requestRender, signal) {
  const viewport = canvas.parentElement, next = canvas.nextSibling;
  const normalWidth = canvas.style.width, normalHeight = canvas.style.height;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clinic = document.getElementById('ambulancia-web');
  const controls = 'a, button, input, select, textarea, label, summary, form, [contenteditable="true"]';
  let teeth, previous, lastFrame = 0, moving = false, touchStart;
  function restore() {
    if (canvas.parentElement === host) {
      canvas.style.width = normalWidth;
      canvas.style.height = normalHeight;
      viewport.insertBefore(canvas, next);
    }
    teeth?.reset();
    previous = touchStart = undefined;
    lastFrame = 0; moving = false;
  }
  function dirty() { previous = undefined; requestRender(); }
  motion.addEventListener('change', () => {
    if (motion.matches) restore();
    dirty();
  }, { signal });

  const interactive = event => canvas.parentElement === host && !motion.matches &&
    clinic.contains(event.target) && !event.target.closest?.(controls);
  const clearFocus = () => { if (teeth?.clearFocus()) dirty(); };
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    if (!interactive(event) || event.buttons) { clearFocus(); return; }
    if (teeth?.pointAt(event.clientX,event.clientY)) dirty();
  }, { passive:true, signal });
  document.addEventListener('pointerleave', event => {
    // Touch pointers leave the document on finger-up, immediately after the
    // tap selected a tooth. Only an actual mouse departure ends a hover.
    if (event.pointerType === 'mouse') clearFocus();
  }, { signal });
  clinic.addEventListener('focusin', event => {
    if (event.target.closest?.(controls)) clearFocus();
  }, { signal });
  // An ordinary tap gently turns a nearby tooth. Let the browser own the
  // entire gesture and discard scrolls, text selections and multi-touch.
  clinic.addEventListener('pointerdown', event => {
    touchStart = event.isPrimary && event.pointerType !== 'mouse' && interactive(event)
      ? { id:event.pointerId, x:event.clientX, y:event.clientY, scroll:window.scrollY } : undefined;
  }, { passive:true, signal });
  clinic.addEventListener('pointerup', event => {
    const start = touchStart; touchStart = undefined;
    if (!start || start.id !== event.pointerId || !interactive(event) || !window.getSelection()?.isCollapsed ||
      Math.abs(window.scrollY - start.scroll)>5 || Math.hypot(event.clientX-start.x,event.clientY-start.y)>8) return;
    if (teeth?.pointAt(event.clientX,event.clientY,true)) dirty();
  }, { passive:true, signal });
  clinic.addEventListener('pointercancel', () => { touchStart = undefined; }, { signal });

  function draw(renderer, scene, camera, arch, flight, now) {
    const fullWidth = host.clientWidth, fullHeight = host.clientHeight;
    const storyWidth = viewport.clientWidth, storyHeight = viewport.clientHeight;
    if (!fullWidth || !fullHeight || !storyWidth || !storyHeight) return false;
    teeth ??= createClinicTeeth(arch);
    const { release, progress, approach = progress } = flight;
    // On mobile the sticky 100svh story and the available screen can differ
    // by the height of the browser bars. Grow from the actual story rectangle.
    const grow = release * release * (3 - 2*release);
    const width = storyWidth + (fullWidth-storyWidth)*grow;
    const height = storyHeight + (fullHeight-storyHeight)*grow;
    if (previous && previous.progress !== progress) teeth.clearFocus();
    if (previous && !moving && previous.release === release && previous.approach === approach &&
      previous.width === width && previous.height === height) return false;
    if (canvas.parentElement !== host) host.append(canvas);
    canvas.style.width = width === fullWidth ? normalWidth : width+'px';
    canvas.style.height = height === fullHeight ? normalHeight : height+'px';
    host.style.setProperty('--tooth-opacity', (1 - .16 * release).toFixed(3));
    const dt = lastFrame ? Math.min((now-lastFrame)/1000,.05) : 1/60;
    const projection = camera.projectionMatrix;
    const originalX = projection.elements[0];
    const aspectRatio = (storyWidth / storyHeight) / (width / height);
    if (aspectRatio !== 1) {
      projection.elements[0] *= aspectRatio;
      camera.projectionMatrixInverse.copy(projection).invert();
    }
    try { moving = teeth.render(renderer,scene,camera,release,approach,width,height,dt); }
    finally {
      if (aspectRatio !== 1) {
        projection.elements[0] = originalX;
        camera.projectionMatrixInverse.copy(projection).invert();
      }
    }
    previous = { release, progress, approach, width, height };
    lastFrame = now;
    return moving;
  }
  return {
    enabled: () => !motion.matches, draw, restore, dispose:restore,
    get active() { return canvas.parentElement === host; },
  };
}
