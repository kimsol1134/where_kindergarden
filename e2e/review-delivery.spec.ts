import { expect, test } from '@playwright/test';

test('search transfers counts, then the selected school group without a school-specific URL', async ({ page }) => {
  test.setTimeout(75_000);
  const requested: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/data/review')) requested.push(url.pathname + url.search);
  });
  await page.route('https://**', route => route.abort());
  const index = page.waitForResponse('**/data/review-counts.json');
  await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
  const school = page.getByRole('button', { name: '21세기유치원', exact: true }).first();
  await expect(school).toBeVisible({ timeout: 20_000 });
  expect((await index).ok()).toBe(true);
  expect(requested).toEqual(['/data/review-counts.json']);
  await school.click();
  const detail = page.getByRole('dialog', { name: '21세기유치원 상세 정보' });
  await detail.getByRole('tab', { name: /후기/ }).click();
  await expect(detail.getByText(/목록 기준/)).toBeVisible({ timeout: 20_000 });
  await expect(detail.getByText('원문 확인', { exact: true }).first()).toBeVisible();
  expect(requested).toEqual(['/data/review-counts.json', expect.stringMatching(/^\/data\/review-groups\/\d+\.json$/)]);
  await detail.getByRole('tab', { name: /기본정보/ }).click();
  await detail.getByRole('tab', { name: /후기/ }).click();
  await expect(detail.getByText(/목록 기준/)).toBeVisible();
  expect(requested).toHaveLength(2);
});

test('a damaged school group falls back to the same-origin full archive', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route('https://**', route => route.abort());
  let failures = 0;
  await page.route('**/data/review-groups/*.json', route => {
    ++failures;
    return route.fulfill({ json: { reviews: {}, version: '2020-12-21' } });
  });
  const fallback = page.waitForResponse('**/data/reviews.json');
  await page.goto('/search/?school=1ecec08d-0f45-b044-e053-0a32095ab044');
  const detail = page.getByRole('dialog', { name: '21세기유치원 상세 정보' });
  await detail.getByRole('tab', { name: /후기/ }).click({ timeout: 20_000 });
  expect((await fallback).ok()).toBe(true);
  await expect(detail.getByText('원문 확인', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  expect(failures).toBe(1);
});
