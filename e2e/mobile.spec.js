import { expect, test } from '@playwright/test';

function localDay(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Starts the app as a returning user with the given localStorage entries.
async function openWith(page, entries) {
  await page.addInitScript((e) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('dailypage:onboarded:v1', '{"at":"2026-01-01T00:00:00Z"}');
    for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v);
  }, entries);
  await page.goto('/');
}

const SHELF = JSON.stringify([
  { id: 'b1', title: 'The Art of War', author: 'Sun Tzu', pages: 130, coverUrl: '', indexed: true },
]);

test('onboarding installs the prebuilt starter book without a Gemini key', async ({ page }) => {
  await page.goto('/');
  await page.click('#onb-next');
  await page.click('#onb-skip');
  await expect(page.locator('.onb-row[data-slug="art-of-war"]')).toBeVisible();
  if (
    !(await page.locator('.onb-row[data-slug="art-of-war"]').getAttribute('class')).includes(
      'is-on',
    )
  ) {
    await page.click('.onb-row[data-slug="art-of-war"]');
  }
  await page.click('#onb-install');
  await page.click('#onb-finish', { timeout: 30_000 });
  await page.click('[data-tab="library"]');
  await expect(page.locator('.book-list')).toContainText('The Art of War');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dailypage:books:v1')));
  expect(stored).toEqual([
    expect.objectContaining({ seedSlug: 'art-of-war', chunks: 471, indexed: true }),
  ]);
});

test("the Stats tab counts yesterday's plan once after the day rolls over", async ({ page }) => {
  const item = (id, status) => ({ id, action: `Do ${id}.`, bookId: 'b1', status });
  await openWith(page, {
    'dailypage:books:v1': SHELF,
    'dailypage:plan:v2': JSON.stringify({
      date: localDay(-1),
      items: [item('a', 'done'), item('b', 'done'), item('c', 'skipped')],
    }),
  });
  await page.click('[data-tab="stats"]');
  await expect(page.locator('.stat-note')).toContainText(
    "You've completed 2 actions across 1 day.",
  );
});

test('Profile describes the number of actions the user picked', async ({ page }) => {
  await openWith(page, { 'dailypage:books:v1': SHELF, 'dailypage:actions-per-day:v1': '7' });
  await page.click('[data-tab="profile"]');
  await expect(page.locator('.prof-about').first()).toContainText(
    'pulls 7 tiny actions every morning',
  );
  await page.locator('#apd-slider').fill('4');
  await page.locator('#apd-slider').dispatchEvent('change');
  await expect(page.locator('.prof-about').first()).toContainText(
    'pulls 4 tiny actions every morning',
  );
});
