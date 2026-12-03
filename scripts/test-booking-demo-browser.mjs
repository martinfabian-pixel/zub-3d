import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const url = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
url.hash = 'objednanie';
const engine = process.env.CLINIC_TEST_WEBKIT === '1' ? 'WebKit' : 'Chromium';
const browser = engine === 'WebKit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });

async function exerciseCalendar(page, booking, use, next, back) {
  const date = key => booking.locator(`button[data-date="${key}"]`);
  const heading = booking.locator('[data-month-heading]');
  const nextMonth = booking.getByRole('button', { name: 'Nasledujúci mesiac' });
  const prevMonth = booking.getByRole('button', { name: 'Predchádzajúci mesiac' });
  const error = booking.getByRole('alert');
  const time = label => booking.getByRole('radio', { name: label });
  const focusIsOn = locator => locator.evaluate(el => el === document.activeElement);

  await use(next);
  assert.match(await error.innerText(), /deň|dátum/i);
  assert.match(await heading.innerText(), /december 2027/i);
  const today = date('2027-12-30');
  assert.equal(await today.getAttribute('aria-current'), 'date');
  assert.ok(await today.getByText('Dnes', { exact: true }).isVisible(),
    'Today stays visibly labelled even when it offers no times');
  assert.equal(await today.isEnabled(), false);
  // It is still Wednesday in California, but Wednesday's illustrative slots have expired in Bratislava.
  const yesterday = date('2027-12-29');
  assert.equal(await yesterday.isEnabled(), false);
  await yesterday.focus();
  await page.keyboard.press('Enter');
  assert.equal(await booking.locator('[data-date][aria-pressed="true"]').count(), 0);

  const friday = date('2027-12-31');
  assert.match(await friday.getAttribute('aria-label'), /31\. decembra 2027/i);
  await use(friday);
  assert.equal(await friday.getAttribute('aria-pressed'), 'true');
  await use(next);
  assert.match(await error.innerText(), /čas/);
  await use(time('08:30'));
  await use(next);
  await use(back);
  assert.equal(await friday.getAttribute('aria-pressed'), 'true');
  assert.ok(await time('08:30').isChecked());

  await use(nextMonth);
  assert.match(await heading.innerText(), /január 2028/i);
  assert.equal(await booking.locator('[data-date][aria-pressed="true"]').count(), 0);
  const saturday = date('2028-01-01');
  const monday = date('2028-01-03');
  assert.equal(await saturday.isEnabled(), false);
  assert.ok(await monday.isEnabled());
  const firstDay = await saturday.boundingBox();
  const firstMonday = await monday.boundingBox();
  const tuesday = await date('2028-01-04').boundingBox();
  assert.ok(Math.abs(firstDay.x - firstMonday.x - 5 * (tuesday.x - firstMonday.x)) < 3,
    'Saturday and Monday occupy columns six and one');

  await date('2028-01-31').focus();
  await page.keyboard.press('PageDown');
  assert.match(await heading.innerText(), /február 2028/i);
  const leapDay = date('2028-02-29');
  assert.ok(await focusIsOn(leapDay));
  assert.equal(await leapDay.isEnabled(), false);
  assert.equal(await date('2028-02-30').count(), 0);
  await page.keyboard.press('ArrowRight');
  assert.ok(await focusIsOn(date('2028-03-01')));
  await use(prevMonth);
  await use(prevMonth);
  assert.match(await heading.innerText(), /január 2028/i);

  await use(monday);
  assert.equal(await booking.locator('[data-times] :checked').count(), 0);
  await use(time('09:00'));
  await monday.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const wednesday = date('2028-01-05');
  assert.ok(await focusIsOn(wednesday));
  await page.keyboard.press('Space');
  assert.equal(await wednesday.getAttribute('aria-pressed'), 'true');
  assert.equal(await booking.locator('[data-times] :checked').count(), 0);
  await use(time('14:00'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await use(next);
}

async function exerciseDemo(mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles',
  });
  try {
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2027-12-29T23:30:00Z'));
    const unexpected = [];
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    const booking = page.locator('[data-booking-demo]');
    const visit = booking.getByRole('radio', { name: 'Úvodná návšteva' });
    const next = booking.getByRole('button', { name: 'Pokračovať' });
    const back = booking.getByRole('button', { name: 'Späť' });
    const error = booking.getByRole('alert');
    const use = mobile ? locator => locator.tap() : locator => locator.click();
    await booking.scrollIntoViewIfNeeded();
    await visit.waitFor({ timeout: 60000 });
    const notice = 'Ukážka objednávania. Termín sa neodošle a rezervácia nevznikne.';
    assert.ok(await page.locator('#objednanie').getByText(notice, { exact: true }).isVisible());
    const baseline = await context.storageState();
    // The existing 3D story may write its numeric scroll position after settling.
    const sessionData = () => Object.entries(sessionStorage).filter(([key, value]) =>
      !key.startsWith('zub-story-2-atlas-first:') || !Number.isFinite(Number(value)));
    const session = await page.evaluate(sessionData);
    const name = 'Testovací Pacient';
    const email = 'ukazka@example.invalid';
    page.on('request', request => {
      const requestUrl = new URL(request.url());
      const text = decodeURIComponent(request.url()) + (request.postData() || '');
      if (!['GET', 'HEAD'].includes(request.method())
        || (requestUrl.protocol.startsWith('http') && requestUrl.origin !== url.origin)
        || text.includes(email) || text.includes(name)) unexpected.push(request.url());
    });

    await use(next);
    assert.match(await error.innerText(), /Vyberte typ/);
    assert.equal(await visit.getAttribute('aria-invalid'), 'true');
    await page.keyboard.press('Space');
    assert.equal(await visit.isChecked(), true);
    await use(next);
    await exerciseCalendar(page, booking, use, next, back);

    const person = booking.getByRole('textbox', { name: 'Meno a priezvisko' });
    const contact = booking.getByRole('textbox', { name: 'E-mail' });
    await use(next);
    assert.equal(await person.getAttribute('aria-invalid'), 'true');
    await person.pressSequentially('Test');
    await person.press('Space');
    assert.equal(await person.inputValue(), 'Test ');
    await person.fill(name);
    await contact.fill('ukazka');
    if (mobile) {
      await page.setViewportSize({ width: 390, height: 540 });
      await page.waitForFunction(() => innerHeight === 540);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await contact.evaluate(el => document.activeElement === el && !el.closest('[inert]')));
      assert.ok(await page.locator('#ambulancia-web').evaluate(el => el.getBoundingClientRect().top < 0));
    }
    await contact.press('Enter');
    assert.equal(await contact.getAttribute('aria-invalid'), 'true');
    await contact.fill(email);
    await contact.press('Enter');
    assert.ok(await booking.getByRole('heading', { name: 'Rekapitulácia ukážky' }).isVisible());
    assert.match(await booking.locator('[data-review="slot"]').innerText(), /5\. januára 2028.*14:00/i);
    for (const value of ['Úvodná návšteva', name, email]) {
      assert.ok(await booking.locator('.booking-review').getByText(value, { exact: true }).isVisible());
    }
    await use(back);
    assert.equal(await person.inputValue(), name);
    assert.equal(await contact.inputValue(), email);
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await use(next);
    await use(booking.getByRole('button', { name: 'Dokončiť ukážku' }));
    assert.ok(await booking.getByText('Údaje sa neodoslali a rezervácia nevznikla.').isVisible());
    assert.equal(await booking.getByText(email).count(), 0);
    await use(booking.getByRole('button', { name: 'Zopakovať ukážku' }));
    assert.equal(await visit.isChecked(), false);
    assert.equal(await booking.locator('[data-person]').inputValue(), '');
    assert.equal(await booking.locator('[data-email]').inputValue(), '');
    assert.deepEqual(await context.storageState(), baseline);
    assert.deepEqual(await page.evaluate(sessionData), session);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(failures, []);
    console.log(`Booking demo passed at ${mobile ? '390 × 844' : '1280 × 860'} (${engine}).`);
  } finally {
    await context.close();
  }
}

try {
  await exerciseDemo(true);
  await exerciseDemo(false);
} finally {
  await browser.close();
}
