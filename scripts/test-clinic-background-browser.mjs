import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { enterStory, nativeJump } from './browser-camera-probes.mjs';

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const url = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const safari = process.env.CLINIC_TEST_WEBKIT === '1';
const browser = safari ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const surface = '.clinic-backdrop #journey-canvas';

// Count actual GPU draws and distinct contexts, including any renderer created
// on a detached canvas. A document canvas count alone would miss the latter.
function observeWebGL() {
  const original = HTMLCanvasElement.prototype.getContext;
  const contexts = new Set();
  window.clinicGraphics = { contexts: 0, draws: 0 };
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const gl = original.call(this, type, ...args);
    if (gl && /webgl/.test(type) && !contexts.has(gl)) {
      contexts.add(gl);
      window.clinicGraphics.contexts = contexts.size;
      for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        if (!gl[method]) continue;
        const draw = gl[method].bind(gl);
        gl[method] = (...params) => {
          window.clinicGraphics.draws++;
          return draw(...params);
        };
      }
    }
    return gl;
  };
}

// Difference two composited browser screenshots at exactly the same document
// position. This measures teeth actually visible behind the clinic content.
async function pixels(page) {
  const visible = await page.screenshot();
  const style = await page.addStyleTag({ content: '#journey-canvas { visibility:hidden !important }' });
  let hidden;
  try { hidden = await page.screenshot(); }
  finally { await style.evaluate(el => el.remove()); }
  return page.evaluate(async images => {
    const samples = await Promise.all(images.map(async source => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + source;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 120;
      canvas.height = Math.round(120 * img.height / img.width);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }));
    const diff = [];
    for (let i = 0; i < samples[0].length; i += 4) {
      diff.push(Math.max(...[0, 1, 2].map(c => Math.abs(samples[0][i+c] - samples[1][i+c]))));
    }
    return diff;
  }, [visible, hidden].map(buffer => buffer.toString('base64')));
}

async function scrollPage(page, top) {
  await page.evaluate(y => scrollTo({ top:y, behavior:'instant' }), top);
  // The bridge and renderer coalesce native scroll in separate callbacks.
  // Compare settled output even when a test host is running WebGL slowly.
  await page.evaluate(async () => {
    let last = window.clinicGraphics.draws, still = performance.now();
    const start = still;
    for (;;) {
      const now = await new Promise(requestAnimationFrame);
      if (last !== window.clinicGraphics.draws) { last = window.clinicGraphics.draws; still = now; }
      if (now-still > 150) return;
      if (now-start > 4500) throw new Error('Clinic rendering did not settle after scrolling');
    }
  });
}

// Observe projected centres of the original crown/root objects that reach the
// renderer. The production code can restore their poses immediately after a draw.
function observeSmile() {
  const {arch, renderer, rig} = window.__dentalExperience;
  const byMesh = new Map();
  for (const [fdi,item] of arch.teeth) {
    byMesh.set(item.crown, [fdi, 'crowns']);
    byMesh.set(item.mesh, [fdi, 'roots']);
  }
  const point = rig.camera.position.clone();
  function centre(mesh, camera) {
    const r = renderer.domElement.getBoundingClientRect();
    mesh.geometry.boundingBox.getCenter(point).applyMatrix4(mesh.matrixWorld).project(camera);
    return [r.left + (point.x + 1) * r.width / 2, r.top + (1 - point.y) * r.height / 2];
  }
  const seats = Object.fromEntries([...arch.teeth].map(([fdi,item]) => [fdi,centre(item.crown,rig.camera)]));
  const drawMesh = renderer.renderBufferDirect;
  const render = renderer.render;
  let sample;
  renderer.renderBufferDirect = function(camera, scene, geometry, material, object, group) {
    const id = byMesh.get(object);
    if (sample && id) {
      sample[id[1]][id[0]] = centre(object,camera);
      if (id[1]==='roots') sample.directions[id[0]] = point.set(0,0,1).transformDirection(object.matrixWorld).toArray();
    }
    return drawMesh.call(this,camera,scene,geometry,material,object,group);
  };
  renderer.render = function(...args) {
    sample = { crowns:{}, roots:{}, directions:{} };
    const output = render.apply(this,args);
    if (Object.keys(sample.crowns).length || Object.keys(sample.roots).length) window.clinicProjection = sample;
    sample = undefined;
    return output;
  };
  return seats;
}

async function visit(viewport) {
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, reducedMotion:'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(observeWebGL);
  try {
    await page.goto(new URL('?qa=1&pohlad=usmev', url).href);
    await enterStory(page);
    await page.waitForFunction(() => window.__dentalExperience?.report().assetsReady);
    await nativeJump(page, 1);
    const smile = page.getByRole('button', { name:'Vybrať kapitolu · Záverečný úsmev' });
    await smile.waitFor();
    const canvas = await page.locator('#journey-canvas').elementHandle();
    const initial = await page.evaluate(() => ({...window.clinicGraphics}));
    assert.ok(initial.draws > 0, 'WebGL rendered the story before entering the clinic');
    assert.equal(await page.locator(surface).count(), 0);

    const energy = samples => samples.reduce((sum,value)=>sum+value,0);
    const seatedPixels = await pixels(page);
    const seats = await page.evaluate(observeSmile);
    assert.equal(Object.keys(seats).length,28);
    const tail = await page.locator('#clinic-handoff-track').evaluate(el => ({
      start: scrollY + el.getBoundingClientRect().top - document.querySelector('#journey-stage').offsetHeight,
      length: el.offsetHeight,
    }));
    await scrollPage(page, tail.start + tail.length * .035);
    await page.waitForFunction(() => Object.keys(window.clinicProjection?.crowns ?? {}).length === 28);
    const firstCrowns = await page.evaluate(() => window.clinicProjection.crowns);
    const shift = (point, other) => Math.hypot(point[0]-other[0], point[1]-other[1]);
    const shortSide = Math.min(viewport.width,viewport.height);
    assert.ok(Object.entries(firstCrowns).every(([fdi,p]) => shift(p,seats[fdi]) < shortSide * .065),
      'The opening flight begins at the screen position of every seated crown');
    assert.ok(energy(await pixels(page)) > energy(seatedPixels) * .78,
      'The first crown frame stays visibly lit when ownership of the canvas changes');
    const middle = tail.start + tail.length * .55;
    const drawnPositions = () => ({...window.clinicProjection.roots, ...window.clinicProjection.crowns});
    await scrollPage(page,middle);
    const release = await page.evaluate(drawnPositions);
    const moved = Object.entries(release).filter(([fdi,p]) => shift(p,seats[fdi]) > shortSide * .08);
    assert.ok(moved.length >= 8,'The actual teeth separate before entering the clinic');

    const start = await page.locator('#ambulancia-web').evaluate(el => scrollY + el.getBoundingClientRect().top);
    const first = start + Math.round(viewport.height * .45);
    await scrollPage(page, first);
    await page.locator(surface).waitFor();
    assert.ok(await canvas.evaluate(el => el === document.querySelector('.clinic-backdrop canvas')));
    assert.ok(await canvas.evaluate(el => Boolean(el.closest('[inert]')) || el.tabIndex < 0),
      'The decorative background never receives a keyboard stop');
    const visibleRoots = await page.evaluate(() => Object.values(window.clinicProjection.roots)
      .filter(([x,y]) => x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight).length);
    assert.ok(visibleRoots >= (viewport.width < 680 ? 5 : 7), 'A field of original rooted teeth remains visible inside the clinic viewport');
    const firstPixels = await pixels(page);
    const coverage = firstPixels.filter(d => d > 2).length;
    assert.ok(coverage > 25, 'Real teeth visibly change the composited background');
    await scrollPage(page, first + viewport.height);
    const nextPixels = await pixels(page);
    assert.ok(nextPixels.filter(d => d > 2).length > 25, 'Teeth stay visible further down the page');
    assert.ok(nextPixels.filter((d,i) => Math.abs(d-firstPixels[i]) > 2).length > 25, 'Flight responds to document scroll');
    await scrollPage(page, first);
    const back = await pixels(page);
    const changed = back.filter((d,i) => Math.abs(d-firstPixels[i]) > 2).length;
    assert.ok(changed <= Math.max(12, coverage * .025), 'Reverse scrolling restores the same visible pose');
    const idle = await page.evaluate(() => window.clinicGraphics.draws);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.clinicGraphics.draws), idle, 'Stationary clinic issues no GPU draws');
    assert.equal(await page.evaluate(() => window.clinicGraphics.contexts), initial.contexts, 'Clinic reuses the story WebGL context');
    assert.equal(await page.locator('.clinic-backdrop').evaluate(el => getComputedStyle(el).pointerEvents), 'none');

    if (viewport.width < 680) {
      const target = await page.evaluate(() => {
        for (const [id,[x,y]] of Object.entries(window.clinicProjection.roots)) {
          if (x < 8 || x > innerWidth-8 || y < 8 || y > innerHeight-8) continue;
          const el = document.elementFromPoint(x,y);
          if (el?.closest('#ambulancia-web') && !el.closest('a,button,input,label,summary,form')) {
            return {id,x,y,before:window.clinicProjection.directions[id]};
          }
        }
      });
      assert.ok(target,'A visible rooted tooth can be tapped outside clinic controls');
      await page.touchscreen.tap(target.x,target.y);
      await page.waitForFunction(({id,before}) => {
        const now = window.clinicProjection.directions[id];
        return now && Math.hypot(...now.map((n,i)=>n-before[i]))>.08;
      },target);
      await page.touchscreen.tap(target.x,target.y);
      await page.waitForFunction(({id,before}) => {
        const now = window.clinicProjection.directions[id];
        return now && Math.hypot(...now.map((n,i)=>n-before[i]))<.01;
      },target);
    }

    await scrollPage(page,middle);
    const reverse = await page.evaluate(drawnPositions);
    assert.deepEqual(Object.keys(reverse).sort(),Object.keys(release).sort());
    assert.ok(Object.entries(reverse).every(([fdi,p])=>shift(p,release[fdi])<1.5),
      'Returning into the release reconstructs the projected positions of the same teeth');
    await scrollPage(page,first);
    await page.locator('.sf-header-actions a[href="#objednanie"]').click();
    await page.waitForURL(/#objednanie$/);
    const visit = page.locator('[data-visits] label').first();
    await visit.click();
    assert.equal(await visit.locator('input').isChecked(), true, 'Booking remains directly usable');
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.clinic-backdrop')).visibility === 'hidden');
    await scrollPage(page, first);
    const reducedDraws = await page.evaluate(() => window.clinicGraphics.draws);
    await scrollPage(page, first + viewport.height);
    assert.equal(await page.evaluate(() => window.clinicGraphics.draws), reducedDraws,
      'Reduced motion leaves the gradient visible without drawing the decorative flight');
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await nativeJump(page, 1);
    await smile.waitFor();
    assert.ok(await canvas.evaluate(el => Boolean(el.closest('#journey-stage'))));
    assert.deepEqual(errors, []);
    console.log(`${Object.keys(firstCrowns).length} original crowns released, ${visibleRoots} rooted centres in view. Reversible scroll, idle GPU, booking, reduced motion and return to smile at ${viewport.width} × ${viewport.height}.`);
  } finally { await context.close(); }
}

try {
  await visit({width:390,height:844});
  await visit({width:1440,height:900});
} finally { await browser.close(); }
