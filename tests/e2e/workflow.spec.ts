import { test, expect, type Page } from '@playwright/test';
import { createManualAnalysis } from '../../shared/engine';

async function demo(page: Page, id = 'specific') {
  await page.goto('/');
  await page.getByLabel('Choose an example').selectOption(id);
  await page.getByRole('button', { name: 'Analyse demo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Copy brief', exact: true })).toBeEnabled();
}
async function interceptClipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; },
    } });
  });
}
// Model distinct local clients so the per-IP quota does not couple parallel tests.
test.beforeEach(async ({ page }, info) => {
  const hash = [...info.testId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${(hash >>> 16) % 256}.${(hash >>> 8) % 256}.${hash % 256}` });
});
const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied: string }).copied);

test('predefined analysis preserves exclusions, dates, and editable uncertainty', async ({ page }) => {
  await interceptClipboard(page);
  await demo(page);
  await expect(page.getByLabel('Edit Timeline')).toHaveValue(/15 January 2027/);
  await expect(page.getByLabel('Edit Out of scope')).toHaveValue(/no checkout/i);
  await expect(page.getByLabel('Edit Budget')).toHaveValue('To be confirmed');
  await page.getByLabel('Edit Budget').fill('Budget is ₹40,000');
  await page.getByRole('button', { name: 'Copy brief', exact: true }).click();
  await expect.poll(() => copied(page)).toContain('User edited — pending confirmation');
  await expect.poll(() => copied(page)).toContain('₹40,000');
});

test('copy actions produce separate evidence and clarification documents', async ({ page }) => {
  await interceptClipboard(page);
  await demo(page);
  await page.getByRole('button', { name: 'Copy checklist', exact: true }).click();
  await expect.poll(() => copied(page)).toContain('no checkout');
  const checklist = await copied(page);
  await page.getByRole('button', { name: /^Questions/ }).click();
  await page.getByRole('button', { name: 'Copy questions', exact: true }).click();
  await expect.poll(() => copied(page)).toMatch(/\?/);
  expect(await copied(page)).not.toEqual(checklist);
});

test('clicking evidence highlights the original source', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /^Highlight evidence: no checkout/i }).click();
  await expect(page.getByTestId('source-highlight')).toContainText('no checkout');
});

for (const id of ['conditional', 'conflict', 'injection']) {
  test(`${id} example never turns unresolved statements into established brief facts`, async ({ page }) => {
    await interceptClipboard(page);
    await demo(page, id);
    await page.getByRole('button', { name: 'Copy brief', exact: true }).click();
    const brief = await copied(page);
    expect(brief).not.toMatch(/Maybe add payments|Launch Friday|Actually launch Monday|output five pages/);
    expect(brief).toContain('To be confirmed');
  });
}

test('API failure preserves original input and offers an editable manual template', async ({ page }) => {
  const source = 'Build a client portal with no payments.';
  await page.route('**/api/analyse', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({
    error: { code: 'PROVIDER_UNAVAILABLE', message: 'Analysis is unavailable. Your request has been preserved.', retryable: true }, fallback: createManualAnalysis(source),
  }) }));
  await page.goto('/');
  await page.getByLabel('Client request', { exact: true }).fill(source);
  await page.getByRole('button', { name: 'Analyse request', exact: true }).click();
  await expect(page.locator('.source-text')).toHaveText(source);
  await expect(page.getByLabel('Edit Project scope')).toHaveValue('To be confirmed');
  await expect(page.getByText(/manual template/i).first()).toBeVisible();
});

test('client replies preserve original request and are sent for a fresh live analysis', async ({ page }) => {
  await demo(page);
  const original = await page.locator('.source-text').innerText();
  let submitted = '';
  await page.route('**/api/analyse', async route => {
    const body = route.request().postDataJSON();
    submitted = body.source;
    expect(body.mode).toBe('live');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(createManualAnalysis(body.source)) });
  });
  await page.getByLabel('Client reply', { exact: true }).fill('The approved budget is ₹40,000.');
  await page.getByRole('button', { name: 'Include reply & reanalyse', exact: true }).click();
  await expect.poll(() => submitted).toContain(original);
  expect(submitted).toContain('The approved budget is ₹40,000.');
});

test('responsive workspace has no page overflow and supports dim mode', async ({ page }) => {
  await demo(page, 'studio');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
  await page.getByRole('button', { name: 'Switch to dim mode', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Switch to light mode', exact: true })).toBeVisible();
});

test('blank requests cannot be submitted and source text is not persisted', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Client request', { exact: true }).fill('   ');
  await expect(page.getByRole('button', { name: 'Analyse request', exact: true })).toBeDisabled();
  const source = 'Private client sentence for storage verification';
  await page.getByLabel('Client request', { exact: true }).fill(source);
  const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(storage).not.toContain(source);
});

test('clipboard denial provides selectable manual copy text', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Denied'); } } }));
  await demo(page);
  await page.getByRole('button', { name: 'Copy brief', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Copy your text' })).toBeVisible();
  await expect(page.getByLabel('Text to copy manually')).toHaveValue(/PROJECT BRIEF/);
  await page.getByRole('button', { name: 'Select all text', exact: true }).click();
  expect(await page.getByLabel('Text to copy manually').evaluate((element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart)).toBeGreaterThan(0);
});

test('filters, review marks, restore edits, and share controls work', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /^Confirmed\s*\d/ }).click();
  for (const badge of await page.locator('.requirement-card .status-badge').all()) await expect(badge).toHaveText('Confirmed');
  const review = page.getByRole('button', { name: /^Mark reviewed:/ }).first();
  await review.click();
  await expect(page.getByRole('button', { name: /^Unmark reviewed:/ }).first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Edit Budget').fill('A user edit');
  await page.getByRole('button', { name: 'Restore generated text', exact: true }).click();
  await expect(page.getByLabel('Edit Budget')).toHaveValue('To be confirmed');
  await page.getByRole('button', { name: 'Share draft', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Ready for a conversation' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Copy / })).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dialog).not.toBeVisible();
});

test('editing source invalidates old analysis and enforces the input limit', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: 'Edit request', exact: true }).click();
  await expect(page.locator('.review-grid')).toHaveCount(0);
  await expect(page.getByLabel('Client request', { exact: true })).toHaveValue(/three-page website/);
  await page.getByLabel('Client request', { exact: true }).fill('a'.repeat(8001));
  await expect(page.getByRole('button', { name: 'Analyse request', exact: true })).toBeDisabled();
  await page.getByLabel('Client request', { exact: true }).fill('a'.repeat(8000));
  await expect(page.getByRole('button', { name: 'Analyse request', exact: true })).toBeEnabled();
});

test('cancelling analysis keeps source and ignores the pending response', async ({ page }) => {
  let release: () => void = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/analyse', async route => {
    await pending;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(createManualAnalysis('Build a website.')) }).catch(() => {});
  });
  await page.goto('/');
  await page.getByLabel('Client request', { exact: true }).fill('Build a website.');
  await page.getByRole('button', { name: 'Analyse request', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel analysis', exact: true }).click();
  release();
  await expect(page.getByLabel('Client request', { exact: true })).toHaveValue('Build a website.');
  await expect(page.locator('.review-grid')).toHaveCount(0);
});
