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
  const style = await page.addStyleTag({ content: '.clinic-backdrop canvas { visibility:hidden !important }' });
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
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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

    const start = await page.locator('#ambulancia-web').evaluate(el => scrollY + el.getBoundingClientRect().top);
    const first = start + Math.round(viewport.height * .45);
    await scrollPage(page, first);
    await page.locator(surface).waitFor();
    assert.ok(await canvas.evaluate(el => el === document.querySelector('.clinic-backdrop canvas')));
    assert.ok(await canvas.evaluate(el => Boolean(el.closest('[inert]')) || el.tabIndex < 0),
      'The decorative background never receives a keyboard stop');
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
    console.log(`Rendered teeth, reversible scroll, idle GPU, booking, reduced motion and return to smile at ${viewport.width} × ${viewport.height}.`);
  } finally { await context.close(); }
}

try {
  await visit({width:390,height:844});
  await visit({width:1440,height:900});
} finally { await browser.close(); }
