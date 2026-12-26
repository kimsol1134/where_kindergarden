import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
  await expect(page.getByRole('button', { name: '21세기유치원', exact: true }).first()).toBeVisible();
});

test('boundary hours, saving once, returning and undoing a completion keep questions local', async ({ page }) => {
  await page.getByRole('button', { name: '우리 집 시간으로 찾기' }).click();
  const time = page.getByRole('dialog', { name: '우리 집 시간으로 찾기' });
  await time.getByLabel('등원 시각').fill('07:00');
  await time.getByLabel('하원 시각').fill('21:00');
  await time.getByRole('button', { name: /이 시간으로 \d+곳 보기/ }).click();
  await expect(page.getByText(/등원과 하원이 모두 공시 경계/).first()).toBeVisible();
  await page.getByRole('button', { name: '21세기유치원', exact: true }).first().click();
  const detail = page.getByRole('dialog', { name: '21세기유치원 상세 정보' });
  const choose = detail.getByRole('button', { name: '21세기유치원 상담 질문 고르기' });
  await choose.click();
  const options = page.getByRole('dialog', { name: '상담 질문 고르기' });
  await options.getByRole('checkbox', { name: /^21:00 하원은/ }).check();
  await options.getByRole('button', { name: '질문 1개 저장' }).click();
  const list = page.getByRole('dialog', { name: '내 상담 질문' });
  await expect(list.getByRole('status')).toContainText('새 질문 1개');
  await expect(list.getByRole('link', { name: /전화 앱 열기/ })).toHaveAttribute('href', 'tel:0513435200');
  await list.getByRole('button', { name: '닫기' }).click();
  await choose.click();
  await expect(options.getByRole('checkbox', { name: /^21:00 하원은/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(detail).toBeVisible();
  await page.keyboard.press('Escape');
  expect(new URL(page.url()).search).toBe('');
  await page.reload();
  await page.getByRole('button', { name: '미확인 질문 1' }).click();
  await list.getByRole('button', { name: '확인 완료' }).click();
  await expect(list.getByText('미확인 0개 · 완료 1개')).toBeVisible();
  await list.getByRole('button', { name: /완료 취소/ }).click();
  await expect(list.getByText('미확인 1개 · 완료 0개')).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await list.getByRole('button', { name: '모든 질문 삭제' }).click();
  await expect(list.getByText('미확인 0개 · 완료 0개')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '내 상담 질문' }).click();
  await expect(list.getByText('미확인 0개 · 완료 0개')).toBeVisible();
});

test('invalid time prevents submission and a zero-result preview leaves all existing filters intact', async ({ page }) => {
  const start = page.getByRole('button', { name: '우리 집 시간으로 찾기' });
  await start.click();
  const time = page.getByRole('dialog', { name: '우리 집 시간으로 찾기' });
  await time.getByLabel('하원 시각').fill('08:30');
  await expect(time.getByRole('alert')).toBeVisible();
  await time.getByLabel('등원 시각').fill('01:00');
  await time.getByLabel('하원 시각').fill('23:59');
  await expect(time.getByRole('button', { name: /분 늦게|분 일찍|분씩 조정/ })).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(start).toBeVisible();
  await expect(page.getByRole('button', { name: '21세기유치원', exact: true }).first()).toBeVisible();
});

test('a second tab can check off and delete questions without leaving a stale first tab', async ({ context, page }) => {
  const other = await context.newPage();
  await other.route('https://**', route => route.abort());
  await other.goto('/search/');
  await expect(other.getByRole('button', { name: '내 상담 질문' })).toBeVisible();
  await page.getByRole('button', { name: '21세기유치원', exact: true }).first().click();
  await page.getByRole('button', { name: '21세기유치원 상담 질문 고르기' }).click();
  const picker = page.getByRole('dialog', { name: '상담 질문 고르기' });
  await picker.getByRole('checkbox').first().check();
  await picker.getByRole('button', { name: '질문 1개 저장' }).click();
  const original = page.getByRole('dialog', { name: '내 상담 질문' });
  await expect(original.getByText('미확인 1개 · 완료 0개')).toBeVisible();
  await other.getByRole('button', { name: '미확인 질문 1' }).click();
  const list = other.getByRole('dialog', { name: '내 상담 질문' });
  await list.getByRole('button', { name: '확인 완료' }).click();
  await expect(original.getByText('미확인 0개 · 완료 1개')).toBeVisible();
  other.once('dialog', dialog => dialog.accept());
  await list.getByRole('button', { name: '모든 질문 삭제' }).click();
  await expect(original.getByText('미확인 0개 · 완료 0개')).toBeVisible();
  expect(await page.evaluate(() => ['kindergarten-questions:v1', 'kindergarten-questions:v1.mirror']
    .every(key => JSON.parse(localStorage.getItem(key) ?? 'null')?.state.items.length === 0))).toBe(true);
  await other.close();
});
