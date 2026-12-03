import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { enterStory, nativeJump } from './browser-camera-probes.mjs';

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const base = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const safari = process.env.CLINIC_TEST_WEBKIT === '1';
const browser = safari ? await webkit.launch() : await chromium.launch({channel: 'chrome'});

function track() {
  const stage = document.querySelector('#journey-stage');
  const story = document.querySelector('#dental-journey');
  return {
    base: scrollY + story.getBoundingClientRect().top,
    height: stage.clientHeight,
    travel: story.offsetHeight - stage.clientHeight,
    screens: parseFloat(getComputedStyle(story).getPropertyValue('--journey-screens')),
  };
}

async function handoff(viewport, reducedMotion) {
  const context = await browser.newContext({viewport, reducedMotion, hasTouch: viewport.width < 1024});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(new URL('?qa=1&pohlad=usmev', base).href);
    await enterStory(page);
    await page.waitForFunction(() => window.__dentalExperience?.report().assetsReady);
    await nativeJump(page, 1);
    await page.getByRole('button', {name:'Vybrať kapitolu · Záverečný úsmev'}).waitFor();
    const bounds = await page.evaluate(track);
    assert.ok(Math.abs(bounds.height * bounds.screens - bounds.travel) < 2, 'Only the six authored chapters contribute to 3D progress');
    const clinic = page.locator('#ambulancia-web');
    const name = clinic.locator('#sf-name');
    const isInert = el => Boolean(el.closest('[inert]'));
    assert.ok(await clinic.evaluate(isInert), 'Clinic controls are outside the focus order during the story');
    assert.equal(await name.innerText().then(text => text.replace(/\s+/g,' ').trim()), 'MUDr. Simona Fabian');
    assert.equal(await page.locator('#clinic-story #sf-name, #clinic-handoff h2, .sf-portrait, .sf-room').count(), 0);
    const oldCanvas = await page.locator('#journey-canvas').elementHandle();
    const tail = await page.locator('#clinic-handoff-track').evaluate(el => el.offsetHeight);
    assert.ok(tail > 0);
    await page.evaluate(y => scrollTo({top:y,behavior:'instant'}), bounds.base + bounds.travel + tail * .8);
    await page.waitForFunction(() => {
      const release = document.querySelector('#dental-journey').clinicFlight?.release;
      return release > .1 && release < 1;
    });
    await nativeJump(page,1);
    await page.evaluate(() => {
      const marker = document.getElementById('dental-journey');
      window.linkRelease = [];
      marker.addEventListener('clinic-backdrop-scroll', () => window.linkRelease.push(marker.clinicFlight.release));
    });
    await page.getByRole('link',{name:'K Simone'}).click();
    await page.waitForURL(/#ambulancia-web$/);
    await page.waitForFunction(() => Math.abs(document.getElementById('ambulancia-web').getBoundingClientRect().top) < 3);
    if (!safari && reducedMotion==='no-preference') {
      assert.ok(await page.evaluate(() => window.linkRelease.some(r => r>.01 && r<.99)),
        'The explicit K Simone action traverses the release instead of skipping it');
    }
    await page.waitForFunction(() => !document.querySelector('#ambulancia-web').inert);
    const nameReadable = await name.evaluate(el => {
      const rect=el.getBoundingClientRect();
      const hit=document.elementFromPoint(rect.left+rect.width/2, rect.top+rect.height/2);
      return rect.width>0 && rect.top>=-1 && rect.bottom<innerHeight && getComputedStyle(el).visibility==='visible' && (el.contains(hit)||hit?.contains(el));
    });
    assert.ok(nameReadable, 'The actual personal introduction is in view and unobscured as the smile opens');
    await page.locator('#objednanie').evaluate(el => el.scrollIntoView({block:'start'}));
    await page.waitForTimeout(300);
    const count = () => page.locator('#journey-canvas').getAttribute('data-frame-count');
    const frames = await count();
    await page.waitForTimeout(450);
    assert.equal(await count(), frames, 'Offscreen WebGL stops drawing');
    await page.setViewportSize({width: viewport.width, height: viewport.height - 110});
    await page.waitForTimeout(300);
    assert.ok(await clinic.evaluate(el => el.getBoundingClientRect().top < 0), 'Viewport resize keeps the visitor in the clinic');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await nativeJump(page, 1);
    await page.getByRole('button', {name:'Vybrať kapitolu · Záverečný úsmev'}).waitFor();
    assert.ok(await clinic.evaluate(isInert));
    assert.ok(await oldCanvas.evaluate(el => el === document.getElementById('journey-canvas')));
    assert.deepEqual(errors, []);
    console.log(`Smile → introduction → booking → same smile, ${viewport.width} × ${viewport.height}, ${reducedMotion}.`);
  } finally { await context.close(); }
}

async function fallback() {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const page = await context.newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
      return type.startsWith('webgl') ? null : original.call(this, type, ...rest);
    };
  });
  try {
    await page.goto(base.href);
    await page.locator('#journey-clinic-fallback').click();
    assert.ok(await page.locator('#ambulancia-web').evaluate(el => !el.inert && el.getBoundingClientRect().top < innerHeight));
    await page.locator('#objednanie').scrollIntoViewIfNeeded();
    assert.equal(await page.locator('#journey-startup').isVisible(), false);
    console.log('WebGL unavailable → usable clinic.');
  } finally { await context.close(); }
}

try {
  await handoff({width:390,height:844}, 'no-preference');
  await handoff({width:820,height:1180}, 'reduce');
  await handoff({width:1440,height:900}, 'no-preference');
  await handoff({width:1280,height:800}, 'reduce');
  await fallback();
  const context = await browser.newContext({javaScriptEnabled:false});
  try {
    const page = await context.newPage();
    await page.goto(base.href);
    await page.getByRole('link', {name:'Prejsť k ambulancii'}).click();
    assert.equal(await page.locator('#o-simone').isVisible(), true);
    assert.equal(await page.locator('#journey-startup').isVisible(), false);
    console.log('Static clinic HTML and navigation available with JavaScript disabled.');
  } finally { await context.close(); }
} finally { await browser.close(); }
