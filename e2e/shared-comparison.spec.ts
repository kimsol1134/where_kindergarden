import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '../src/stores/kindergartenStore';

const schools: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
const saved = schools[1];
const received = [schools[35], schools[11], schools[70]];
const ids = received.map(item => item.kindercode);

async function storedIDs(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('kindergarten-compare') ?? '{}').state.items
    .map((item: { kindercode: string }) => item.kindercode));
}

test.beforeEach(async ({ page }) => {
  // Simulate a previous visit on this isolated browser. No live external requests.
  await page.route('https://**', route => route.abort());
  await page.addInitScript(item => {
    if (!localStorage.getItem('kindergarten-compare')) {
      localStorage.setItem('kindergarten-compare', JSON.stringify({
        state: { items: [{ name: item.name, kindercode: item.kindercode, distance: 1.3 }] }, version: 0,
      }));
    }
  }, { name: saved.name, kindercode: saved.kindercode });
});

test('shared comparison is separate, ordered and only replaces personal choices after consent', async ({ page }) => {
  await page.goto('/compare/?ids=' + ids.join('%2C') + '&memo=not-shared&lat=37.88888');
  await expect(page.getByRole('heading', { name: '공유받은 비교표' })).toBeVisible();
  const matrix = page.getByRole('region', { name: /기관별 비교표/ });
  await expect(matrix.locator('h3')).toHaveText(received.map(item => item.name));
  await expect(matrix.getByText('위치 비공유')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '전체 삭제' })).toHaveCount(0);
  expect(await storedIDs(page)).toEqual([saved.kindercode]);

  await page.getByRole('button', { name: '공유하기', exact: true }).click();
  const shareDialog = page.getByRole('dialog', { name: '공유할 비교표 미리보기' });
  await expect(shareDialog).toBeVisible();
  await expect(shareDialog.getByLabel('공유할 비교 링크')).toHaveValue(
    'https://where-kindergarden.vercel.app/compare?ids=' + ids.join(',')
  );
  await page.keyboard.press('Escape');
  await expect(shareDialog).toBeHidden();

  const importButton = page.getByRole('button', { name: '내 비교 목록으로 가져오기' });
  page.once('dialog', dialog => dialog.dismiss());
  await importButton.click();
  expect(await storedIDs(page)).toEqual([saved.kindercode]);
  page.once('dialog', dialog => dialog.accept());
  await importButton.click();
  await expect(page).toHaveURL(/\/compare\/?$/);
  expect(await storedIDs(page)).toEqual(ids);
  await expect(page.getByRole('button', { name: '전체 삭제' })).toBeVisible();
});

test('invalid, absent and stale school links never overwrite the personal comparison', async ({ page }) => {
  await page.goto('/compare/?ids=A,A');
  await expect(page.getByText('비교 링크를 확인해 주세요')).toBeVisible();
  await page.goto('/compare/?ids=' + ids[0] + ',retired');
  await expect(page.getByText(/현재 공시 목록에서 1곳/)).toBeVisible();
  await expect(page.getByRole('button', { name: '내 비교 목록으로 가져오기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '공유하기' })).toHaveCount(0);
  expect(await storedIDs(page)).toEqual([saved.kindercode]);
});

test('full comparison in detail supports cancel, explicit replacement in place and undo', async ({ page }) => {
  await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
  await page.evaluate(items => localStorage.setItem('kindergarten-compare', JSON.stringify({ state: { items }, version: 0 })),
    received.map(row => ({ kindercode: row.kindercode, name: row.name })));
  await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
  const first = schools.find(row => row.name === '21세기유치원' && row.address.includes('부산광역시 북구'))!;
  await page.getByRole('button', { name: first.name, exact: true }).first().click();
  const detail = page.getByRole('dialog', { name: first.name + ' 상세 정보' });
  await detail.getByRole('button', { name: '비교할 원 교체하기' }).click();
  const swap = page.getByRole('dialog', { name: '교체할 원을 선택해 주세요' });
  await expect(swap).toBeVisible();
  await expect(swap.getByRole('button', { name: '교체하기' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(swap).toBeHidden();
  await expect(detail).toBeVisible();
  expect(await storedIDs(page)).toEqual(ids);
  await detail.getByRole('button', { name: '비교할 원 교체하기' }).click();
  await swap.getByRole('radio').nth(1).check();
  await swap.getByRole('button', { name: '교체하기' }).click();
  expect(await storedIDs(page)).toEqual([ids[0], first.kindercode, ids[2]]);
  await detail.getByRole('button', { name: '교체 취소' }).click();
  expect(await storedIDs(page)).toEqual(ids);
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();
});

test('one school recommends a second explicitly, then permits an accessible difference view', async ({ page }) => {
  await page.goto('/compare/');
  const suggestions = page.getByRole('region', { name: '둘째 원 찾기' });
  await expect(suggestions.getByText(/담은 원에서 직선/).first()).toBeVisible();
  expect(await storedIDs(page)).toEqual([saved.kindercode]);
  await suggestions.getByRole('button', { name: /비교에 담기/ }).first().click();
  await expect(suggestions).toBeHidden();
  expect(await storedIDs(page)).toHaveLength(2);
  await page.getByLabel('차이만 보기').check();
  for (const metric of ['공시 운영시간', '통학차량', '공식 결원']) {
    await expect(page.getByRole('rowheader', { name: new RegExp(metric) })).toBeVisible();
  }
  await page.getByRole('button', { name: '원별로 읽기' }).click();
  await expect(page.getByRole('region', { name: '원별 비교 정보' }).getByRole('article')).toHaveCount(2);
});
