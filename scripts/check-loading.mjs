// Run against Expo web with "CI=1 npx expo start --web --port 8099".
// Like screenshot-read-tab.mjs, this uses the sibling web client's Playwright.
import assert from 'node:assert/strict';
import { chromium } from '../../almonium-fe/node_modules/playwright/index.mjs';

const browser = await chromium.launch();
try {
  for (const reduced of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      colorScheme: reduced ? 'dark' : 'light',
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    let release;
    const waiting = new Promise(resolve => { release = resolve; });
    await page.route('**/v1/public/library', route => route.fulfill({ json: { authors: [], series: [] } }));
    await page.route('**/v1/public/books', async route => {
      await waiting;
      await route.fulfill({ status: reduced ? 400 : 200, json: [] });
    });

    // A cold link to /read must survive the session check just like a launch at /.
    await page.goto(reduced ? 'http://localhost:8099/' : 'http://localhost:8099/read', {
      waitUntil: 'domcontentloaded', timeout: 90000,
    });
    await page.getByText('Authors', { exact: true }).waitFor();
    const mark = page.getByRole('progressbar', { name: 'Loading…' });
    await checkLogo(mark, reduced);

    release();
    await mark.waitFor({ state: 'hidden', timeout: 5000 });
    await page.getByText(reduced ? 'Try again' : 'No published books yet.', { exact: true }).waitFor();

    // Hold the book open long enough to check the logo and caption together.
    let releaseBook;
    const bookPending = new Promise(resolve => { releaseBook = resolve; });
    await page.route('**/v1/public/books/test-en**', async route => {
      await bookPending;
      await route.fulfill({ status: 400, json: {} });
    });
    await page.goto('http://localhost:8099/reader/11111111-1111-4111-8111-111111111111?slug=test-en&language=EN');
    const caption = page.getByText('Opening at your last page…', { exact: true });
    await caption.waitFor();
    await checkLogo(mark, reduced);
    assert.ok(await caption.isVisible());
    releaseBook();
    await page.getByText('This page would not open.', { exact: true }).waitFor();
    assert.ok(await mark.isHidden());
    assert.ok(await caption.isHidden());
    await page.close();
  }
} finally {
  await browser.close();
}

async function checkLogo(mark, reduced) {
  await mark.waitFor();
  const counts = [];
  for (let sample = 0; sample < 16; sample++) {
    counts.push(await mark.evaluate(element => Array.from(element.querySelectorAll('svg'))
      .filter(blade => getComputedStyle(blade.parentElement).opacity === '1').length));
    await mark.page().waitForTimeout(140);
  }
  assert.equal(Math.max(...counts), 10);
  assert.equal(Math.min(...counts) === 10, reduced);
}
