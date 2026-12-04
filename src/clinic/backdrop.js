import { createClinicTeeth } from './floating-teeth.js';

// On entry the field inherits the speed of the opening arches. As the text
// reaches the reading area, the more distant teeth travel a fraction of its
// distance. Both sides meet at zero with the same position and slope.
function clinicDistance(scroll) {
  if (scroll <= 0) return scroll;
  const pace = .26, entry = .055;
  return pace * scroll - (1 - pace) * entry * Math.expm1(-scroll / entry);
}

export function createClinicBackdrop(host, canvas, requestRender, signal) {
  const viewport = canvas.parentElement, next = canvas.nextSibling;
  const normalWidth = canvas.style.width, normalHeight = canvas.style.height;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clinic = document.getElementById('ambulancia-web');
  const controls = 'a, button, input, select, textarea, label, summary, form, [contenteditable="true"]';
  // Keep the assembling smile close to the finger. Once the arches are
  // open, the decorative field carries its own velocity between samples.
  const followMs = 48;
  let teeth, previous, quality, touchStart, lastTouch, settleBy = 0;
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
    previous = touchStart = lastTouch = undefined;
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
    // WebKit can replay the last tap as a mouse move when scrolling settles.
    // A real mouse can take over as soon as it moves away from that point.
    if (lastTouch && Math.abs(event.clientX - lastTouch.x) < 1 && Math.abs(event.clientY - lastTouch.y) < 1) return;
    lastTouch = undefined;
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
    if (event.isPrimary && event.pointerType !== 'mouse') lastTouch = { x:event.clientX, y:event.clientY };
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
    teeth ??= createClinicTeeth(arch,signal);
    const targetRelease = flight.release, targetApproach = clinicDistance(flight.approach);
    const changed = previous && (previous.targetRelease !== targetRelease || previous.scroll !== flight.approach);
    const jump = previous && Math.abs(flight.approach - previous.scroll) >= .5;
    const elapsed = previous ? now - previous.time : 0;
    const dt = previous?.animating ? Math.max(0,elapsed) : Math.min(Math.max(0,elapsed),1000/60);
    if (changed) {
      teeth.clearFocus();
      // Hash links, history restoration and large jumps go straight to
      // their destination. Do not fly through a screen the reader skipped.
      settleBy = jump ? now : now - dt + followMs;
    }
    const blend = previous && now < settleBy ? dt / (settleBy - now + dt) : 1;
    const release = blend === 1 ? targetRelease : previous.release + (targetRelease - previous.release)*blend;
    let approach = blend === 1 ? targetApproach : previous.approach + (targetApproach - previous.approach)*blend;
    let velocity = 0;
    if (previous && !jump && targetRelease >= .94 && previous.release >= .94) {
      // Exact critically damped response: a later scroll sample changes the
      // destination without restarting the motion or dropping its velocity.
      const seconds = dt / 1000, rate = 23;
      const offset = previous.approach - targetApproach;
      const travel = (previous.velocity + rate * offset) * seconds;
      const decay = Math.exp(-rate * seconds);
      approach = targetApproach + (offset + travel) * decay;
      velocity = (previous.velocity - rate * travel) * decay;
      const error = .08 / (3 * storyHeight);
      if (Math.abs(approach - targetApproach) < error && Math.abs(velocity) < error * rate) {
        approach = targetApproach;
        velocity = 0;
      }
    } else if (previous && !jump && dt > 0 && approach !== targetApproach) {
      velocity = (approach - previous.approach) * 1000 / dt;
    }
    const following = release !== targetRelease || approach !== targetApproach || velocity !== 0;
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
    previous = { release, approach, targetRelease, scroll:flight.approach, velocity, width, height,
      bufferWidth:canvas.width, bufferHeight:canvas.height, time:now, animating };
    invalidated = false;
    return animating;
  }
  return {
    enabled: () => !motion.matches, draw, restore, dispose:restore,
    get active() { return canvas.parentElement === host; },
  };
}
