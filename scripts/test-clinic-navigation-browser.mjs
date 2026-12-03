import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, webkit } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const url = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
url.hash = 'o-simone';
const browser = process.env.CLINIC_TEST_WEBKIT === '1' ? await webkit.launch() : await chromium.launch({channel: 'chrome'});

async function check(width) {
  const page = await browser.newPage({viewport: {width, height: 844}, hasTouch: width < 800});
  const header = page.locator('.sf-header');
  const menu = header.locator('summary');
  async function active(id) {
    await page.waitForFunction(id => {
      const current = [...document.querySelectorAll('.sf-header [aria-current="location"]')];
      return current.length && current.every(link => link.hash === '#' + id);
    }, id);
  }
  async function clickSection(name) {
    if (await menu.isVisible()) await menu.click();
    await header.getByRole('link', {name, exact: true}).click();
  }
  try {
    await page.goto(url.href);
    await active('o-simone');
    const brand = page.locator('#o-simone .sf-signature img');
    await brand.evaluate(image => image.decode());
    assert.equal(await brand.evaluate(image => image.currentSrc.split('/').pop()), 'molar-symbol.svg');
    assert.ok(await header.evaluate(el => el.closest('#o-simone') && !['fixed','sticky'].includes(getComputedStyle(el).position)),
      'Navigation belongs to the introduction without a second viewport header');
    const contents = await menu.boundingBox();
    const cta = await header.locator('.sf-cta').boundingBox();
    assert.ok(contents.width >= 44 && contents.height >= 44 && cta.width >= 44 && cta.height >= 44);
    assert.ok(contents.x+contents.width <= cta.x+1 || cta.x+cta.width <= contents.x+1 ||
      contents.y+contents.height <= cta.y+1 || cta.y+cta.height <= contents.y+1, 'Controls never overlap');
    if (await menu.isVisible()) {
      await menu.focus();
      await page.keyboard.press('Enter');
      assert.equal(await header.locator('details').getAttribute('open'), '');
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate(el => !el.parentElement.open && document.activeElement === el));
    }
    await clickSection('Cenník');
    await active('cennik');
    assert.ok(await page.locator('#cennik details').evaluate(el=>el.open), 'A direct menu action opens the requested information');
    const startingHistory = await page.evaluate(() => history.length);
    await page.locator('#starostlivost').evaluate(el => el.scrollIntoView({block: 'start'}));
    await active('starostlivost');
    assert.equal(new URL(page.url()).hash, '#cennik');
    assert.equal(await page.evaluate(() => history.length), startingHistory);
    await header.locator('.sf-cta').click();
    await active('objednanie');
    await clickSection('Kontakt');
    await active('kontakt');
    await page.goBack();
    await active('objednanie');
    await page.goForward();
    await active('kontakt');
    if (width === 390 && browser.browserType().name() === 'chromium') {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 2});
      await menu.focus();
      await menu.press('Enter');
      await header.locator('.sf-dropdown a[href="#cennik"]').press('Enter');
      await active('cennik');
      const visible = await page.evaluate(() => {
        const top = document.getElementById('sf-prices-title').getBoundingClientRect().top - visualViewport.offsetTop;
        return visualViewport.scale > 1.8 && top >= 0 && top < visualViewport.height;
      });
      assert.ok(visible, 'Magnified native anchor lands in the visible viewport');
      await session.detach();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    console.log(`${width}px – inline clinic navigation, disclosures, native anchors, history and active section passed.`);
  } finally { await page.close(); }
}

try {
  for (const width of [320, 360, 390, 430, 820, 1440]) await check(width);
} finally { await browser.close(); }
