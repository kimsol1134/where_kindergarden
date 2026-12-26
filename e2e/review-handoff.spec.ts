import { expect, test } from '@playwright/test';

test('external suggestions ask before opening and preserve the current school without a POST', async ({ page }) => {
  const id = '1ecec08d-02d5-b044-e053-0a32095ab044';
  const post: string[] = [];
  page.on('request', request => { if (request.method() === 'POST') post.push(request.url()); });
  await page.route('https://**', route => route.abort());
  await page.goto('/search/?school=' + id);
  const detail = page.getByRole('dialog', { name: '한빛유치원 상세 정보' });
  await detail.getByRole('tab', { name: /후기/ }).click();
  await detail.getByRole('button', { name: '후기 추가 제안하기' }).click();
  const form = page.getByRole('dialog', { name: '후기 추가 제안' });
  const url = new URL((await form.getByRole('link', { name: /Google 제보/ }).getAttribute('href'))!);
  expect(url.hostname).toBe('docs.google.com');
  expect([...url.searchParams.values()]).toEqual(['pp_url', '한빛유치원', id]);
  await page.keyboard.press('Escape');
  await expect(form).not.toBeVisible();
  await expect(detail).toBeVisible();
  await detail.getByRole('button', { name: /잘못된 정보/ }).first().click();
  const correction = page.getByRole('dialog', { name: '후기 정정·삭제 요청' });
  const draft = await correction.getByRole('link', { name: /메일 앱/ }).getAttribute('href');
  expect(draft).toMatch(/^mailto:/);
  expect(draft).toContain(id);
  await correction.getByRole('button', { name: '닫기' }).click();
  await expect(detail.getByRole('tab', { name: /후기/ })).toHaveAttribute('aria-selected', 'true');
  expect(post.filter(url => url.includes('review-suggestions'))).toEqual([]);
});
