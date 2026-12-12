const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const pageUrl = process.env.PAGE_URL;
if (!pageUrl) throw new Error('PAGE_URL is required');
const outDir = 'browser-report';
fs.mkdirSync(outDir, { recursive: true });

async function checkViewport(browser, name, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const outsideRequests = [];
  const origin = new URL(pageUrl).origin;
  page.on('request', request => {
    const url = new URL(request.url());
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== origin) outsideRequests.push(url.origin);
  });
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => pageErrors.push(String(err)));

  const response = await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (!response || !response.ok()) throw new Error(`${name}: page returned ${response?.status()}`);
  await page.waitForSelector('h1', { state: 'visible' });
  await page.waitForFunction(() => document.querySelectorAll('#demoTable tr').length === 3);

  const title = await page.title();
  if (title !== 'AI Data Guard｜架空データで試す') throw new Error(`${name}: unexpected title: ${title}`);
  if ((await page.locator('h1').innerText()).trim() !== 'AI Data Guard') throw new Error(`${name}: h1 mismatch`);
  if (!await page.getByText('架空データ専用です', { exact: true }).isVisible()) throw new Error(`${name}: dummy-only notice missing`);
  if (await page.locator('input, textarea, form').count()) throw new Error(`${name}: public demo must not accept real data`);

  const scan = page.locator('[data-action="scan"]');
  const mask = page.locator('[data-action="mask"]');
  const prompt = page.locator('[data-action="prompt"]');
  if (!await mask.isDisabled() || !await prompt.isDisabled()) throw new Error(`${name}: steps not gated`);

  await scan.click();
  if (await page.locator('#demoTable .flagged').count() !== 12) throw new Error(`${name}: scan did not flag all demo cells`);
  await mask.click();
  const rows = page.locator('#demoTable');
  if (await rows.locator('td.masked').count() !== 12 || !await rows.getByText('顧客-001', { exact: true }).isVisible()) throw new Error(`${name}: mask did not replace all cells`);
  if (/000-|¥|架空顧客/.test(await rows.innerText())) throw new Error(`${name}: mask exposed a demo source value`);
  await prompt.click();
  if (!await page.locator('#draftBox').isVisible() || !/未収/.test(await page.locator('#draftText').innerText())) throw new Error(`${name}: draft did not appear`);
  if (/000-|¥|架空顧客/.test(await rows.innerText()) || /000-|¥|架空顧客/.test(await page.locator('#draftText').innerText())) throw new Error(`${name}: draft exposed a demo source value`);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
  await page.locator('#resetDemo').click();
  if (await page.locator('#draftBox').isVisible() || !await rows.getByText('000-0000-0001', { exact: true }).isVisible()) throw new Error(`${name}: reset did not restore initial demo`);

  const geometry = await page.evaluate(() => ({
    bodyWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth,
    rows: document.querySelectorAll('#demoTable tr').length,
    actions: document.querySelectorAll('[data-action]').length,
    serviceWorker: 'serviceWorker' in navigator
  }));
  if (geometry.bodyWidth > geometry.viewportWidth + 4) {
    throw new Error(`${name}: body overflows viewport (${geometry.bodyWidth} > ${geometry.viewportWidth})`);
  }
  if (outsideRequests.length) throw new Error(`${name}: third-party requests: ${JSON.stringify(outsideRequests)}`);
  if (consoleErrors.length || pageErrors.length) {
    throw new Error(`${name}: runtime errors: ${JSON.stringify({ consoleErrors, pageErrors })}`);
  }

  await context.close();
  return geometry;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const mobile = await checkViewport(browser, 'mobile-390', { width: 390, height: 844 });
    const desktop = await checkViewport(browser, 'desktop-1280', { width: 1280, height: 900 });
    const report = { ok: true, pageUrl, checkedAt: new Date().toISOString(), mobile, desktop };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
})().catch(err => {
  fs.writeFileSync(path.join(outDir, 'failure.txt'), String(err?.stack || err));
  console.error(err);
  process.exit(1);
});
