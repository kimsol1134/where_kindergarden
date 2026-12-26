import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';
import { readFileSync } from 'node:fs';

async function checkAccessibility(page: Page, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().filter(anim =>
      Number.isFinite(anim.effect?.getComputedTiming().endTime)).map(anim => anim.finished));
  });
  await page.addScriptTag({ content: axe.source });
  const failures = await page.evaluate(async () => {
    const engine = (window as Window & { axe?: typeof axe }).axe!;
    const { violations } = await engine.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return violations.map(issue => ({ rule: issue.id, count: issue.nodes.length,
      sample: issue.nodes.slice(0, 6).map(node => [node.target, node.failureSummary]) }));
  });
  expect.soft(failures, name).toEqual([]);
}

test('core discovery and consultation tasks meet automated WCAG A and AA checks', async ({ page }) => {
  test.setTimeout(75_000);
  await page.route('https://**', route => route.abort());
  await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
  const school = page.getByRole('button', { name: '21세기유치원', exact: true }).first();
  await expect(school).toBeVisible({ timeout: 15_000 });
  await checkAccessibility(page, 'Search');
  await school.click();
  const detail = page.getByRole('dialog', { name: '21세기유치원 상세 정보' });
  await expect(detail).toBeVisible();
  await checkAccessibility(page, 'Detail');
  await detail.getByRole('button', { name: '21세기유치원 상담 질문 고르기' }).click();
  await expect(page.getByRole('dialog', { name: '상담 질문 고르기' })).toBeVisible();
  await checkAccessibility(page, 'Questions');
});

test('permission, manual area and time filters meet automated WCAG A and AA checks', async ({ page }) => {
  test.setTimeout(75_000);
  await page.route('https://**', route => route.abort());
  await page.goto('/search/?mode=location');
  const choice = page.getByRole('button', { name: '위치 없이 동네 선택' });
  await expect(choice).toBeVisible({ timeout: 15_000 });
  await checkAccessibility(page, 'Permission');
  await choice.click();
  const district = page.getByRole('dialog', { name: '다른 동네 찾기' });
  await expect(district).toBeVisible();
  await checkAccessibility(page, 'District');
  await district.getByRole('button', { name: '닫기' }).click();
  await page.getByRole('button', { name: '우리 집 시간으로 찾기' }).click();
  await expect(page.getByRole('dialog', { name: '우리 집 시간으로 찾기' })).toBeVisible();
  await checkAccessibility(page, 'Time');
});

test('school page and comparison are accessible before and during sharing', async ({ page }) => {
  test.setTimeout(75_000);
  await page.route('https://**', route => route.abort());
  const schools = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8')) as { kindercode: string; name: string }[];
  const [first, second] = schools;
  await page.goto('/kindergarten/' + first.kindercode + '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(first.name);
  await checkAccessibility(page, 'Public school page');
  await page.goto('/compare/?ids=' + first.kindercode + ',' + second.kindercode);
  await expect(page.getByRole('region', { name: /기관별 비교표/ })).toBeVisible({ timeout: 15_000 });
  await checkAccessibility(page, 'Comparison');
  await page.getByRole('button', { name: '공유하기', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '공유할 비교표 미리보기' })).toBeVisible();
  await checkAccessibility(page, 'Share');
});

test('review and saved-school controls meet automated WCAG A and AA checks', async ({ page }) => {
  test.setTimeout(75_000);
  await page.route('https://**', route => route.abort());
  await page.goto('/search/?school=1ecec08d-02d5-b044-e053-0a32095ab044');
  const detail = page.getByRole('dialog', { name: '한빛유치원 상세 정보' });
  await expect(detail).toBeVisible({ timeout: 15_000 });
  const save = detail.getByTitle('찜하기');
  // The Next development badge overlaps the bottom corner on small screens.
  if (process.env.PLAYWRIGHT_STATIC_EXPORT === '1') await save.click();
  else await save.press('Enter');
  await expect(detail.getByTitle('찜 해제')).toBeVisible();
  await detail.getByRole('tab', { name: /후기/ }).click();
  await expect(detail.getByRole('button', { name: '후기 추가 제안하기' })).toBeVisible();
  await checkAccessibility(page, 'Review');
  await detail.getByRole('button', { name: '상세 정보 닫기' }).click();
  await page.getByRole('button', { name: /찜한 유치원|찜한 목록/ }).first().click();
  await expect(page.getByRole('dialog', { name: '찜한 목록' })).toBeVisible();
  await checkAccessibility(page, 'Favorites');
});

test('landing and privacy pages meet automated WCAG A and AA checks', async ({ page }) => {
  test.setTimeout(75_000);
  await page.route('https://**', route => route.abort());
  for (const path of ['/', '/privacy/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await checkAccessibility(page, path);
  }
});

test('home area picker and interactive hours example meet automated WCAG A and AA checks', async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/');
  const region = page.getByRole('region', { name: '동네 직접 선택' });
  await region.getByRole('combobox', { name: '시·도' }).selectOption({ label: '경기도' });
  await region.getByRole('combobox', { name: '시·군·구' }).selectOption('41110');
  await expect(region.getByRole('button', { name: '수원시 주변 검색' })).toBeEnabled();
  await checkAccessibility(page, 'Home');
});
