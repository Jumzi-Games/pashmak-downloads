import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const prefix = '/pashmak-downloads/';
const root = new URL('../', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json',
  webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const name = path.slice(prefix.length) || 'index.html';
  if (!path.startsWith(prefix) || !/^(?:index\.html|site\.(?:css|js)|release\.(?:js|json)|assets\/(?:fonts\/)?[\w.-]+)$/.test(name)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(new URL(name, root));
    res.writeHead(200, { 'Content-Type': types[name.split('.').pop()] || 'text/plain' }).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const local = 'http://127.0.0.1:' + server.address().port + prefix;
const publicApi = 'https://api.github.com/repos/Jumzi-Games/pashmak-downloads/releases/latest';
const browser = await chromium.launch();
const sample = { version: 'v8.7.6', schema: 1, channel: 'stable', published_at: '2025-01-02T03:04:05Z',
  notes: 'یادداشت آزمایشی', assets: {} };
const versionBase = 'https://github.com/Jumzi-Games/pashmak-downloads/releases/download/' + sample.version + '/';
for (const [platform, suffix] of Object.entries({ android: 'android.apk', windows: 'windows-x86_64.zip', linux: 'linux-x86_64.zip' })) {
  const name = 'pashmak-' + suffix;
  sample.assets[platform] = { name, url: versionBase + name, size: 1250000, sha256: '1'.repeat(64),
    architectures: [platform === 'android' ? 'arm64-v8a' : 'x86_64'] };
}
const assets = [...Object.values(sample.assets), { name: 'manifest.json', size: 480 }, { name: 'SHA256SUMS', size: 150 }]
  .map(file => ({ ...file, state: 'uploaded', digest: 'sha256:' + file.sha256, browser_download_url: versionBase + file.name }));
const published = { draft: false, prerelease: false, tag_name: sample.version, published_at: sample.published_at,
  body: '<!-- pashmak-manifest\n' + JSON.stringify(sample) + '\n-->', assets };
async function checkPage(viewport, url, scenario) {
  const context = await browser.newContext({ viewport, locale: 'fa-IR', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text());
  });
  if (scenario) {
    await page.route('**/release.json', route => route.fulfill({ json: scenario === 'empty' ? null : sample }));
    await page.route(publicApi, route => route.fulfill({ status: scenario === 'live' ? 200 : 403,
      json: scenario === 'live' ? published : {} }));
  }
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  await page.waitForFunction(() => {
    const status = document.querySelector('[data-release-status]').textContent;
    return /در دسترس نیست|آمادهٔ دانلود|ذخیره‌شده/.test(status);
  });
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  const links = page.locator('[data-download]');
  assert.equal(await links.count(), 3);
  if (scenario === 'empty') {
    assert.equal(await page.locator('[data-download][href]').count(), 0);
  } else if (scenario) {
    assert.equal(await page.locator('[data-version]').first().textContent(), sample.version);
    assert.equal(await links.first().getAttribute('href'), sample.assets.android.url);
    assert.match(await page.locator('[data-size]').first().textContent(), /۱٫۳/);
    assert.match(await page.locator('[data-install]').last().textContent(), /pashmak-v8\.7\.6\.x86_64/);
    if (scenario === 'cached') assert.match(await page.locator('[data-release-status]').textContent(), /ذخیره‌شده/);
  }
  if (!scenario && process.env.PASHMAK_EXPECT_TAG) {
    const apiResponse = await context.request.get(publicApi);
    assert.equal(apiResponse.status(), 200);
    const release = await apiResponse.json();
    assert.equal(release.tag_name, process.env.PASHMAK_EXPECT_TAG);
    assert.equal(await page.locator('[data-version]').first().textContent(), release.tag_name);
    const cards = await page.locator('[data-platform]').all();
    for (const card of cards) {
      const url = await card.locator('[data-download]').getAttribute('href');
      const remote = release.assets.find(asset => asset.browser_download_url === url);
      assert.ok(remote, 'tag-specific download');
      assert.equal(await card.locator('[data-sha256]').textContent(), remote.digest.slice(7));
      assert.equal(await card.locator('[data-size]').getAttribute('title'), remote.size.toLocaleString('fa-IR') + ' بایت');
    }
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const imagesOk = await page.evaluate(async () => {
    const images = [...document.images].filter(el => el.hasAttribute('src'));
    await Promise.all(images.map(el => { el.loading = 'eager'; return el.decode(); }));
    return images.every(el => el.naturalWidth > 0) && document.fonts.check('16px Vazirmatn');
  });
  assert.ok(imagesOk, 'images and font decode');
  await page.keyboard.press('Tab');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /محتوا/);
  if (viewport.width < 600) {
    const menu = page.locator('.menu-toggle');
    await menu.click();
    assert.equal(await menu.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  }
  const gallery = page.locator('[data-shot]').first();
  await gallery.focus();
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('dialog').evaluate(el => el.open));
  await page.keyboard.press('Escape');
  assert.ok(await gallery.evaluate(el => document.activeElement === el));
  const summary = page.locator('#faq details summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  assert.ok(await summary.evaluate(el => el.parentElement.open));
  await page.keyboard.press('Enter');
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(scan.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
  assert.deepEqual(errors, []);
  if (!scenario && process.env.CAPTURE_DIR) {
    await mkdir(process.env.CAPTURE_DIR, { recursive: true });
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
    const suffix = viewport.width < 600 ? 'mobile' : 'desktop';
    await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + suffix + '.png', fullPage: true });
    await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + suffix + '-home.png' });
  }
  console.log(viewport.width, url, scenario || await page.locator('[data-release-status]').textContent());
  await context.close();
}
try {
  const desktop = { width: 1440, height: 980 }, mobile = { width: 390, height: 844 };
  if (process.env.PASHMAK_SITE_URL) {
    for (const viewport of [desktop, mobile]) await checkPage(viewport, process.env.PASHMAK_SITE_URL);
  } else {
    await checkPage(desktop, local, 'live');
    await checkPage(mobile, local, 'cached');
    await checkPage({ width: 320, height: 667 }, local, 'empty');
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
