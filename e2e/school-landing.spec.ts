import { expect, test } from '@playwright/test';

const id = '1ecec08d-02d5-b044-e053-0a32095ab044';
const path = '/kindergarten/' + id + '/';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('a school URL keeps the Busan campus among same-name schools through app and web links', async ({ page }) => {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('한빛유치원');
  await expect(page).toHaveTitle(/한빛유치원.*부산광역시 사상구/);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://where-kindergarden.vercel.app' + path);
  await expect(page.getByRole('link', { name: /앱에서 열기/ })).toHaveAttribute('href', 'wherekindergarten://school?id=' + id);
  await expect(page.locator('time')).toContainText(/\d{4}-\d{2}-\d{2}/);
  await page.getByRole('link', { name: /이 유치원 상세 보기/ }).click();
  const detail = page.getByRole('dialog', { name: '한빛유치원 상세 정보' });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('부산광역시 사상구 엄궁중로 20', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/search\/?$/);
  await expect(detail.getByRole('link', { name: /공시 요약과 앱 링크/ })).toHaveAttribute('href', path);
});

test('unknown and repeated IDs open no arbitrary school or location prompt', async ({ page }) => {
  for (const query of ['school=removed', 'school=' + id + '&school=' + id, 'school=' + id + '&q=other']) {
    await page.goto('/search/?mode=location&lat=37&lng=127&address=private&' + query);
    await expect(page.getByText(/이 링크의 유치원을 찾을 수 없어요/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('private', { exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/\/search\/?$/);
  }
});

test('a manual search overrides a school link while the catalog is loading', async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/data/kindergartens.json', async route => { await hold; await route.continue(); });
  await page.goto('/search/?school=' + id, { waitUntil: 'domcontentloaded' });
  try {
    await expect(page).toHaveURL(/\/search\/?$/);
    const input = page.getByRole('searchbox');
    await input.fill('21세기유치원');
    await input.press('Enter');
  } finally { release(); }
  await expect(page.getByRole('heading', { name: /현재 반경 밖/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /21세기유치원.*부산광역시 북구/ }).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
