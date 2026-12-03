import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const url = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
url.hash = 'objednanie';
const engine = process.env.CLINIC_TEST_WEBKIT === '1' ? 'WebKit' : 'Chromium';
const browser = engine === 'WebKit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });

async function exerciseDemo(mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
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
    await use(next);
    assert.match(await error.innerText(), /deň/);
    const monday = booking.getByRole('radio', { name: 'Pondelok' });
    await use(monday);
    await use(next);
    assert.match(await error.innerText(), /čas/);
    await use(booking.getByRole('radio', { name: '09:00' }));
    await use(next);
    await use(back);
    assert.ok(await monday.isChecked());
    assert.ok(await booking.getByRole('radio', { name: '09:00' }).isChecked());
    await use(booking.getByRole('radio', { name: 'Streda' }));
    assert.equal(await booking.locator('[data-times] :checked').count(), 0);
    await use(booking.getByRole('radio', { name: '14:00' }));
    await use(next);

    const person = booking.getByRole('textbox', { name: 'Meno a priezvisko' });
    const contact = booking.getByRole('textbox', { name: 'E-mail' });
    await use(next);
    assert.equal(await person.getAttribute('aria-invalid'), 'true');
    await person.pressSequentially('Test');
    await person.press('Space');
    assert.equal(await person.inputValue(), 'Test ');
    await person.fill(name);
    await contact.fill('ukazka');
    await contact.press('Enter');
    assert.equal(await contact.getAttribute('aria-invalid'), 'true');
    await contact.fill(email);
    await contact.press('Enter');
    assert.ok(await booking.getByRole('heading', { name: 'Rekapitulácia ukážky' }).isVisible());
    for (const value of ['Streda o 14:00', 'Úvodná návšteva', name, email]) {
      assert.ok(await booking.locator('.booking-review').getByText(value, { exact: true }).isVisible());
    }
    await use(back);
    assert.equal(await person.inputValue(), name);
    assert.equal(await contact.inputValue(), email);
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
