import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { makePdf } from '../test/helpers/makePdf.js';

const SHELF = path.join(process.env.E2E_DATA_DIR, 'books.json');

const LINES = [
  'Write down three priorities each morning before you open your inbox.',
  'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
  'Schedule one hour of uninterrupted work tomorrow and protect it from meetings.',
];

function pdfFile(lines = LINES) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-pdf-')), 'guide.pdf');
  fs.writeFileSync(file, makePdf(lines));
  return file;
}

async function upload(page, title, lines) {
  await page.setInputFiles('#pdf-input', pdfFile(lines));
  await page.fill('#in-title', title);
  await page.click('#upload-btn');
}

test.beforeEach(async ({ page }) => {
  fs.writeFileSync(SHELF, '[]');
  await page.goto('/');
});

test('uploading a PDF fills the shelf and opens the book', async ({ page }) => {
  await upload(page, 'Field Notes');
  await expect(page.locator('#toast')).toHaveText('Pulled 3 actions from "Field Notes".');
  await expect(page.locator('#shelf-count')).toHaveText('1 book');
  await expect(page.locator('#bd-title')).toHaveText('Field Notes');
  await expect(page.locator('#bd-actions .action-card')).toHaveCount(3);
});

test("marking today's action tried updates the card and the counters", async ({ page }) => {
  await upload(page, 'Field Notes');
  await expect(page.locator('#today-try')).toHaveText('Mark as tried');
  await page.click('#today-try');
  await expect(page.locator('#today-try')).toHaveText('✓ Tried today');
  // The confirmation shows where the user is, not down by the upload form.
  await expect(page.locator('#toast')).toHaveText('Logged. Show up tomorrow and try the next one.');
  await expect(page.locator('#toast')).toBeInViewport();
  await expect(page.locator('#stats-pill')).toHaveText('1/3 tried · 1d');
});

test('a one-sentence book says it pulled 1 action', async ({ page }) => {
  await upload(page, 'Postcard', [LINES[0]]);
  await expect(page.locator('#toast')).toHaveText('Pulled 1 action from "Postcard".');
});

test('removing a book empties the shelf', async ({ page }) => {
  await upload(page, 'Field Notes');
  await expect(page.locator('#bd-title')).toHaveText('Field Notes');
  page.once('dialog', (d) => d.accept());
  await page.click('#bd-remove');
  await expect(page.locator('#toast')).toHaveText('Book removed from shelf.');
  await expect(page.locator('#shelf-count')).toHaveText('0 books');
});

test('a remove the server refuses says so and keeps the book on screen', async ({ page }) => {
  await upload(page, 'Field Notes');
  await expect(page.locator('#bd-title')).toHaveText('Field Notes');
  fs.writeFileSync(SHELF, '[{"id": "half-written",');
  page.once('dialog', (d) => d.accept());
  await page.click('#bd-remove');
  await expect(page.locator('#toast')).toHaveText(
    'books.json is not a valid JSON array. Fix or move it, then retry.',
  );
  await expect(page.locator('#book-detail')).toBeVisible();
});

test('a file that is not a PDF is refused with the server message', async ({ page }) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dailypage-txt-')), 'notes.pdf');
  fs.writeFileSync(file, 'just text');
  await page.setInputFiles('#pdf-input', file);
  await page.click('#upload-btn');
  await expect(page.locator('#toast')).toHaveText('File is not a PDF');
  await expect(page.locator('#shelf-count')).toHaveText('0 books');
});

test('opening the app with a damaged shelf says why the shelf is empty', async ({ page }) => {
  fs.writeFileSync(SHELF, '[{"id": "half-written",');
  await page.reload();
  await expect(page.locator('#toast')).toHaveText(
    'books.json is not a valid JSON array. Fix or move it, then retry.',
  );
  await expect(page.locator('#toast')).toHaveClass(/err/);
  await expect(page.locator('#toast')).toBeInViewport();
});

test('a server error gives the user a reference to quote', async ({ page }) => {
  // A read-only shelf folder makes saving the new book fail with a 500.
  const dir = process.env.E2E_DATA_DIR;
  const mode = fs.statSync(dir).mode;
  fs.chmodSync(dir, 0o555);
  try {
    const response = page.waitForResponse('**/api/books');
    await upload(page, 'Field Notes');
    const { requestId } = await (await response).json();
    await expect(page.locator('#toast')).toHaveText(
      `Failed to process PDF. Reference ${requestId.slice(0, 8)}`,
    );
  } finally {
    fs.chmodSync(dir, mode);
  }
});

test('section headings stay on one line at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await upload(page, 'Field Notes');
  await expect(page.locator('#today-date')).not.toBeEmpty();
  for (const id of ['#today', '#shelf', '#upload']) {
    const heading = page.locator(`${id} .block-head h2`);
    // One line of a 32px heading is about 38px tall, two lines about 78px.
    const fontSize = await heading.evaluate((el) =>
      parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).fontSize),
    );
    const box = await heading.boundingBox();
    expect(box.height, `${id} heading wraps`).toBeLessThan(fontSize * 2);
  }
});
