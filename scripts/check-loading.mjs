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
    await mark.waitFor();
    const counts = [];
    for (let sample = 0; sample < 16; sample++) {
      counts.push(await mark.evaluate(element => Array.from(element.querySelectorAll('svg'))
        .filter(blade => getComputedStyle(blade.parentElement).opacity === '1').length));
      await page.waitForTimeout(140);
    }
    assert.equal(Math.max(...counts), 10);
    assert.equal(Math.min(...counts) === 10, reduced);

    release();
    await mark.waitFor({ state: 'hidden', timeout: 5000 });
    await page.getByText(reduced ? 'Try again' : 'No published books yet.', { exact: true }).waitFor();
    await page.close();
  }
} finally {
  await browser.close();
}
