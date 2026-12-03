import assert from 'node:assert/strict';

const group = 'گروه پژوهشی تولید بازی‌های رایانه‌ای جومزی';
const university = 'دانشگاه آزاد اسلامی واحد همدان';
const members = [
  ['shirmohammadi', 'دکتر محمد مهدی شیرمحمدی', 'طراح و مدیر بازی'],
  ['rabiei', 'مهندس امیر پارسا ربیعی', 'برنامه‌نویس ارشد و گیم‌پلی'],
  ['zangeneh', 'مهندس امیر حسین زنگنه', 'برنامه‌نویس و طراح بازی، محتوا و رابط'],
  ['hamzeh', 'مهندس علی حمزه', 'مدیر تست'],
  ['etemadpour', 'مهندس محمد رضا اعتماد پور', 'مدیر انتشار'],
  ['afrough', 'کیارش افروغ', 'دیجیتال مارکتینگ'],
  ['pourshabani', 'سینا پورشعبانی', 'مسئول امنیت اپلیکیشن'],
  ['meyarian', 'مهندس صبا معیاریان', 'تجربه کاربری (UX)'],
];
const contacts = {
  shirmohammadi: [
    ['mailto:Mmshirmohammadi@iau.ac.ir', 'Mmshirmohammadi@iau.ac.ir'],
    ['tel:+989183111302', '۰۹۱۸۳۱۱۱۳۰۲'],
  ],
  rabiei: [
    ['mailto:amirparsarabii@gmail.com', 'amirparsarabii@gmail.com'],
    ['tel:+989018481677', '۰۹۰۱۸۴۸۱۶۷۷'],
  ],
  zangeneh: [
    ['mailto:amirhossein.zangenehh@gmail.com', 'amirhossein.zangenehh@gmail.com'],
    ['tel:+989182226494', '۰۹۱۸۲۲۲۶۴۹۴'],
  ],
};

export async function checkTeamContent(page) {
  const team = page.getByRole('region', { name: group, exact: true });
  assert.equal(await team.getAttribute('id'), 'team');
  assert.equal(await page.locator('main > #faq + #team:last-child').count(), 1);
  assert.equal(await page.locator('main + footer').count(), 1);
  assert.equal(await team.getByRole('heading', { level: 2 }).innerText(), group);
  assert.equal(await team.locator('.team-heading p').innerText(), university);
  const logo = team.getByRole('img', { name: 'نشان جومزی' });
  assert.equal(await logo.getAttribute('src'), './assets/jumzi.webp');
  assert.ok(await logo.evaluate(img => img.getBoundingClientRect().bottom <=
    document.getElementById('team-title').getBoundingClientRect().top));

  const primary = team.getByRole('list', { name: 'تیم اصلی طراحی و توسعه' });
  const supporting = team.getByRole('list', { name: 'همکاران پروژه' });
  assert.equal(await primary.getByRole('listitem').count(), 3);
  assert.equal(await supporting.getByRole('listitem').count(), 5);
  assert.ok(await primary.locator('h4').evaluateAll(names =>
    names.every(n => Number(getComputedStyle(n).fontWeight) >= 700)));
  const boxes = await primary.getByRole('listitem').evaluateAll(items =>
    items.map(i => i.getBoundingClientRect().toJSON()));
  assert.ok((await supporting.boundingBox()).y >= Math.max(...boxes.map(b => b.bottom)));
  if (page.viewportSize().width > 920) {
    assert.ok(boxes[0].x > boxes[1].x && boxes[1].x > boxes[2].x);
    assert.ok(boxes.every(b => b.y === boxes[0].y && b.height === boxes[0].height));
  }
  const cards = team.getByRole('listitem');
  assert.equal(await cards.count(), members.length);
  for (const [index, [slug, name, role]] of members.entries()) {
    const card = cards.nth(index);
    assert.equal(await card.getByRole('heading', { level: 4 }).innerText(), name);
    assert.equal(await card.locator('.team-person p').innerText(), role);
    const avatar = card.locator('img');
    const source = await avatar.getAttribute('src');
    assert.equal(source.slice(0, source.lastIndexOf('.')), './assets/team/' + slug);
    assert.match(source, /\.(svg|webp|png|jpe?g|avif)$/);
    assert.equal(await avatar.getAttribute('loading'), 'lazy');
    await avatar.evaluate(async img => { img.loading = 'eager'; await img.decode(); });
    const expected = contacts[slug] || [];
    assert.equal(await card.locator('.team-contact').count(), expected.length ? 1 : 0);
    assert.equal(await card.getByRole('link').count(), expected.length);
    for (const [href, label] of expected) {
      const link = card.getByRole('link').filter({ hasText: label });
      assert.equal(await link.getAttribute('href'), href);
      assert.equal(await link.locator('bdi[dir="ltr"]').innerText(), label);
    }
    if (!expected.length) {
      assert.equal((await card.innerText()).replace(/\s+/g, ' ').trim(), name + ' ' + role);
    }
  }
  assert.equal(await page.locator('footer strong').innerText(), group);
  assert.equal(await page.locator('.footer-brand p').innerText(), university);
  assert.equal(await page.locator('.footer-brand img').getAttribute('src'), './assets/jumzi.webp');
  assert.equal(await page.getByRole('contentinfo').getByRole('link', { name: 'بایگانی انتشارها' }).getAttribute('href'),
    'https://github.com/Jumzi-Games/pashmak-downloads/releases');
}

export function isTeamAtAnchor() {
  const team = document.getElementById('team');
  const top = team.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(team).scrollMarginTop);
  const end = document.documentElement.scrollHeight - innerHeight;
  return Math.abs(scrollY - Math.min(top, end)) <= 2;
}

export async function checkTeamNavigation(page) {
  const toggle = page.locator('.menu-toggle');
  const mobile = await toggle.isVisible();
  if (mobile) await toggle.click();
  const menu = page.getByRole('navigation');
  assert.deepEqual(await menu.getByRole('link').evaluateAll(links => links.map(a => a.hash)),
    ['#downloads', '#about', '#gallery', '#faq', '#team']);
  const link = menu.getByRole('link', { name: 'تیم جومزی', exact: true });
  assert.equal(await link.getAttribute('href'), '#team');
  await link.click();
  await page.waitForURL(url => url.hash === '#team');
  if (mobile) {
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#menu').isVisible(), false);
  }
  assert.ok(await page.evaluate(isTeamAtAnchor), 'team anchor scroll position');
  for (const [href] of Object.values(contacts).flat()) {
    await page.keyboard.press('Tab');
    const focused = page.locator('a:focus-visible');
    assert.equal(await focused.getAttribute('href'), href);
    assert.notEqual(await focused.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  }
}

export async function checkTeamLayout(page) {
  const clipped = await page.locator('#team h2, #team h4, #team p, .team-contact bdi').evaluateAll(elements =>
    elements.filter(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = [...range.getClientRects()];
      const box = el.getBoundingClientRect();
      const card = el.closest('.team-card, .team-heading').getBoundingClientRect();
      return box.left < card.left - 1 || box.right > card.right + 1 ||
        !lines.length || lines.some(line => line.left < box.left - 1 || line.right > box.right + 1 ||
        line.top < box.top - 1 || line.bottom > box.bottom + 1);
    }).map(el => el.textContent)
  );
  assert.deepEqual(clipped, [], 'all lines of team text fit');
  for (const link of await page.locator('.team-contact a').all()) {
    const { width, height } = await link.boundingBox();
    assert.ok(width >= 44 && height >= 44, 'contact touch target');
  }
}
