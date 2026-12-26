import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '../src/stores/kindergartenStore';

const catalog: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: () => {
      document.documentElement.dataset.prompted = 'true';
    } });
  });
  await page.goto('/');
});

test('a city selector counts wards correctly, starts search without GPS and keeps the choice local', async ({ page }, info) => {
  if (process.env.JOURNEY_SCREENSHOTS) await page.screenshot({ path: info.outputPath('top.png'), scale: 'css' });
  await page.getByRole('link', { name: '위치 권한 없이 동네 선택' }).click();
  const region = page.getByRole('region', { name: '동네 직접 선택' });
  const status = region.getByRole('status');
  await expect(status).toContainText(catalog.length.toLocaleString('ko-KR') + '곳');
  await region.getByRole('combobox', { name: '시·도' }).selectOption({ label: '경기도' });
  await expect(status).toContainText(catalog.filter(row => row.sido_code === '41').length.toLocaleString('ko-KR') + '곳');
  await region.getByRole('combobox', { name: '시·군·구' }).selectOption('41110');
  await expect(status).toContainText(catalog.filter(row => row.sigungu_code.startsWith('4111')).length + '곳');
  await expect(page.locator('img[src*="screenshot-search"],img[src*="screenshot-detail"]')).toHaveCount(0);
  const links = await page.locator('a[href*="apps.apple.com"]').evaluateAll(nodes => nodes.map(link => link.getAttribute('href')));
  expect([...new Set(links)]).toEqual(['https://apps.apple.com/kr/app/id6758149645']);
  if (process.env.JOURNEY_SCREENSHOTS) {
    await page.screenshot({ path: info.outputPath('home.png'), scale: 'css' });
    await region.screenshot({ path: info.outputPath('selector.png'), scale: 'css' });
  }
  await region.getByRole('button', { name: '수원시 주변 검색' }).click();
  await expect(page.getByTitle(/^경기도 수원시 · .* 부근$/)).toBeVisible();
  await expect(page.getByText('위치 권한 허용')).toHaveCount(0);
  expect(await page.locator('html').getAttribute('data-prompted')).toBeNull();
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => localStorage.getItem('kindergarten.recent-districts'))).toBe('["41110"]');
  await page.getByRole('button', { name: '다른 동네 찾기' }).click();
  await expect(page.getByRole('button', { name: '경기도 수원시', exact: true })).toBeVisible();
});

test('a schedule example can be inspected and opened without saving a comparison or times', async ({ page }) => {
  const sample = page.getByRole('region', { name: '공시 운영시간 비교 예시' });
  const schools = await sample.locator('li a').allTextContents();
  expect(schools).toHaveLength(2);
  await sample.getByRole('button', { name: '20:30' }).click();
  await expect(sample.getByRole('button', { name: '20:30' })).toHaveAttribute('aria-pressed', 'true');
  await sample.getByRole('link', { name: '예시 두 곳의 비교표 열기' }).click();
  await expect(page.getByRole('button', { name: '내 비교 목록으로 가져오기' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '예시 비교표' })).toBeVisible();
  for (const school of schools) await expect(page.getByRole('columnheader', { name: new RegExp(school) })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kindergarten-compare'))).toBeNull();
  expect(new URL(page.url()).search).toMatch(/^\?example=1&ids=[a-zA-Z0-9_-]+,[a-zA-Z0-9_-]+$/);
});

test('the area picker and time controls fit a compact screen with enlarged text', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  const region = page.getByRole('region', { name: '동네 직접 선택' });
  await region.getByRole('combobox', { name: '시·도' }).selectOption({ label: '경상남도' });
  await region.getByRole('combobox', { name: '시·군·구' }).selectOption('48125');
  const sample = page.getByRole('region', { name: '공시 운영시간 비교 예시' });
  const clipped = await page.locator('body').evaluate(root => Array.from(root.querySelectorAll<HTMLElement>('header *,main *,footer *'))
    .filter(node => node.offsetWidth && !node.closest('[aria-hidden="true"],svg') &&
      (node.getBoundingClientRect().right > innerWidth + 1 ||
        (node.clientWidth && node.scrollWidth > node.clientWidth + 1 && !['SELECT', 'INPUT'].includes(node.tagName))))
    .map(node => [node.tagName, node.className.toString().slice(0, 54), node.getBoundingClientRect().right.toFixed(1), node.scrollWidth - node.clientWidth]).slice(0, 12));
  expect.soft(clipped, 'No home control extends past the viewport').toEqual([]);
  for (const element of [page.locator('body'), region, sample]) {
    const overflow = await element.evaluate(node => ({ extra: node.scrollWidth - node.clientWidth,
      outOfPage: node.getBoundingClientRect().right - innerWidth }));
    expect.soft(overflow.extra, await element.evaluate(node => node.tagName + node.className.slice(0, 20))).toBeLessThanOrEqual(1);
    expect.soft(overflow.outOfPage).toBeLessThanOrEqual(1);
  }
  if (process.env.JOURNEY_SCREENSHOTS) await region.screenshot({ path: info.outputPath('zoom.png'), scale: 'css' });
});
