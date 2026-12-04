import { createClinicTeeth } from './floating-teeth.js';

export function createClinicBackdrop(host, canvas, requestRender, signal) {
  const viewport = canvas.parentElement, next = canvas.nextSibling;
  const normalWidth = canvas.style.width, normalHeight = canvas.style.height;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clinic = document.getElementById('ambulancia-web');
  const controls = 'a, button, input, select, textarea, label, summary, form, [contenteditable="true"]';
  // Fill the gaps between native scroll samples on the display clock. All
  // poses reach their exact target within this window after the last input.
  const followMs = 48;
  let teeth, previous, quality, touchStart, settleBy = 0;
  let focusMoving = false, invalidated = true;
  let fullWidth, fullHeight, storyWidth, storyHeight;
  const sizes = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) {
      const {width, height} = contentRect;
      if (target === host) { fullWidth = Math.round(width); fullHeight = Math.round(height); }
      else { storyWidth = Math.round(width); storyHeight = Math.round(height); }
    }
    if (canvas.parentElement === host) dirty();
  });
  sizes.observe(host); sizes.observe(viewport);
  signal.addEventListener('abort', () => sizes.disconnect(), { once:true });
  function restore() {
    if (canvas.parentElement === host) {
      canvas.style.width = normalWidth;
      canvas.style.height = normalHeight;
      host.style.removeProperty('opacity');
      viewport.insertBefore(canvas, next);
      quality?.endInteraction();
    }
    teeth?.reset();
    previous = touchStart = undefined;
    settleBy = 0; focusMoving = false; invalidated = true;
  }
  function dirty() { invalidated = true; requestRender(); }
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

  function draw(renderer, scene, camera, arch, flight, now, adaptive) {
    fullWidth ??= host.clientWidth; fullHeight ??= host.clientHeight;
    storyWidth ??= viewport.clientWidth; storyHeight ??= viewport.clientHeight;
    if (!fullWidth || !fullHeight || !storyWidth || !storyHeight) return false;
    teeth ??= createClinicTeeth(arch);
    const targetRelease = flight.release, targetApproach = flight.approach;
    const changed = previous && (previous.targetRelease !== targetRelease || previous.targetApproach !== targetApproach);
    const elapsed = previous ? now - previous.time : 0;
    const dt = previous?.animating ? Math.max(0,elapsed) : Math.min(Math.max(0,elapsed),1000/60);
    if (changed) {
      teeth.clearFocus();
      // Hash links, history restoration and large jumps go straight to
      // their destination. Do not fly through a screen the reader skipped.
      settleBy = Math.abs(targetApproach - previous.targetApproach) >= .5 ? now : now - dt + followMs;
    }
    const blend = previous && now < settleBy ? dt / (settleBy - now + dt) : 1;
    const release = blend === 1 ? targetRelease : previous.release + (targetRelease - previous.release)*blend;
    const approach = blend === 1 ? targetApproach : previous.approach + (targetApproach - previous.approach)*blend;
    const following = release !== targetRelease || approach !== targetApproach;
    // On mobile the sticky 100svh story and the available screen can differ
    // by the height of the browser bars. Grow from the actual story rectangle.
    const grow = release * release * (3 - 2*release);
    const width = storyWidth + (fullWidth-storyWidth)*grow;
    const height = storyHeight + (fullHeight-storyHeight)*grow;
    if (previous && !invalidated && !focusMoving && !following && !changed &&
      previous.release === release && previous.approach === approach && previous.width === width &&
      previous.height === height && previous.bufferWidth === canvas.width && previous.bufferHeight === canvas.height) return false;
    // The clinic shares the story renderer. Keep its motion budget across
    // short pauses so the GPU doesn't reallocate a Retina buffer per swipe.
    quality = adaptive;
    adaptive.beginInteraction();
    if (previous?.animating && elapsed > 0) adaptive.recordFrame(elapsed);
    if (canvas.parentElement !== host) host.append(canvas);
    const cssWidth = width === fullWidth ? normalWidth : width+'px';
    const cssHeight = height === fullHeight ? normalHeight : height+'px';
    if (canvas.style.width !== cssWidth) canvas.style.width = cssWidth;
    if (canvas.style.height !== cssHeight) canvas.style.height = cssHeight;
    if (previous?.release !== release) host.style.opacity = String(1 - .16 * release);
    const projection = camera.projectionMatrix;
    const originalX = projection.elements[0];
    const aspectRatio = (storyWidth / storyHeight) / (width / height);
    if (aspectRatio !== 1) {
      projection.elements[0] *= aspectRatio;
      camera.projectionMatrixInverse.copy(projection).invert();
    }
    try { focusMoving = teeth.render(renderer,scene,camera,release,approach,width,height,Math.min(dt/1000,.05)); }
    finally {
      if (aspectRatio !== 1) {
        projection.elements[0] = originalX;
        camera.projectionMatrixInverse.copy(projection).invert();
      }
    }
    const animating = following || focusMoving;
    previous = { release, approach, targetRelease, targetApproach, width, height,
      bufferWidth:canvas.width, bufferHeight:canvas.height, time:now, animating };
    invalidated = false;
    return animating;
  }
  return {
    enabled: () => !motion.matches, draw, restore, dispose:restore,
    get active() { return canvas.parentElement === host; },
  };
}
