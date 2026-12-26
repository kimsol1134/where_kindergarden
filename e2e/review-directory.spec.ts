import { expect, test } from '@playwright/test';
import { loadReviewLinkItems } from '../src/lib/review-link-index';

test('conditions, source warnings, search and school identity agree with the published directory', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route('https://**', route => route.abort());
  const { items, publicCount } = loadReviewLinkItems();
  await page.goto('/reviews/');
  const condition = page.getByRole('combobox', { name: '접근 조건' });
  await expect(page.getByText(/목록 기준 \d{4}-/)).toBeVisible({ timeout: 25_000 });
  await condition.selectOption('public');
  const results = page.getByRole('status');
  await expect(results).toContainText(/건 중/);
  expect((await results.innerText()).replaceAll(',', '')).toContain(publicCount + '건 중');
  const first = page.getByRole('article').first();
  await expect(first.getByText('공개 표시', { exact: true })).toBeVisible();
  await expect(first.getByRole('link', { name: /상세 정보 보기/ })).toHaveAttribute('href',
    '/search/?school=' + items.find(row => row.review.accessMode === 'public')!.review.kindergartenId);
  await page.getByRole('button', { name: '초기화' }).click();
  const flagged = items.find(row => row.identityNote && row.review.snippet);
  expect(flagged).toBeDefined();
  await page.getByRole('textbox', { name: '후기 검색' }).fill(flagged!.review.kindergartenId);
  const article = page.getByRole('article').filter({ hasText: flagged!.review.title }).first();
  await expect(article.getByText(/원문에서 기관명과 주소/)).toBeVisible();
  expect(await article.textContent()).not.toContain(flagged!.review.snippet);
  await page.getByRole('combobox', { name: '정렬' }).selectOption('oldest');
  await expect(condition).toHaveValue('all');
  await page.getByRole('button', { name: '초기화' }).click();
  await condition.selectOption('login');
  await expect(first.getByText('로그인 필요', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '전체 링크 보기' }).click();
  await expect(page.getByRole('heading', { name: '전체 후기 원문 링크' })).toBeVisible({ timeout: 20_000 });
  await expect(first.getByRole('link', { name: /상세 정보 보기/ })).toHaveAttribute('href',
    '/search/?school=' + items[0].review.kindergartenId);
  await expect(page.getByText(/목록 기준 \d{4}-/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a failed directory request has an accessible retry without losing the query', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route('https://**', route => route.abort());
  await page.route('**/data/reviews.json', route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto('/reviews/');
  await expect(page.getByText(/후기 목록을 확인할 수 없어요/)).toBeVisible({ timeout: 15_000 });
  const input = page.getByRole('textbox', { name: '후기 검색' });
  await input.fill('한빛유치원');
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByRole('article').first()).toBeVisible({ timeout: 20_000 });
  await expect(input).toHaveValue('한빛유치원');
});
