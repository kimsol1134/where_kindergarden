import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '../src/stores/kindergartenStore';
import { test, expect, type Locator } from '@playwright/test';

for (const viewport of [{ width: 320, height: 568 }, { width: 414, height: 896 }]) {
  for (const percentage of [100, 200]) {
    test('search, compare, consultation and family preview at ' + viewport.width + 'px / ' + percentage + '%', async ({ page }, info) => {
      test.setTimeout(45_000);
      page.setDefaultTimeout(8_000);
      await page.setViewportSize(viewport);
      await page.route('https://**', route => route.abort());
      await page.addInitScript(size => {
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.setProperty('font-size', size + '%', 'important');
        });
      }, percentage);
      const check = async (step: string, content: Locator) => {
        await expect(content).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        if (process.env.JOURNEY_SCREENSHOTS) {
          await page.screenshot({ path: info.outputPath(step + '.png'), animations: 'disabled', scale: 'css' });
        }
        const overflow = await content.evaluate(el => ({
          page: document.documentElement.scrollWidth - innerWidth,
          content: el.scrollWidth - el.clientWidth,
        }));
        expect.soft(overflow.page, step + ' must fit the page').toBeLessThanOrEqual(1);
        expect.soft(overflow.content, step + ' must fit its parent').toBeLessThanOrEqual(1);
      };
      await page.goto('/search/?lat=35.2377227705893&lng=129.015079597986');
      const school = page.getByRole('button', { name: '21세기유치원', exact: true }).first();
      await expect(school).toBeVisible({ timeout: 15_000 });
      await check('01-search', page.locator('body'));
      await school.click();
      const detail = page.getByRole('dialog', { name: '21세기유치원 상세 정보' });
      await check('02-detail', detail);
      await detail.getByRole('button', { name: '이 원 비교에 담기' }).click();
      await detail.getByRole('button', { name: '21세기유치원 상담 질문 고르기' }).click();
      const picker = page.getByRole('dialog', { name: '상담 질문 고르기' });
      await check('03-picker', picker);
      await picker.getByRole('checkbox').first().check();
      await picker.getByRole('button', { name: '질문 1개 저장' }).click();
      const list = page.getByRole('dialog', { name: '내 상담 질문' });
      await expect(list.getByRole('status')).toContainText('새 질문 1개');
      await check('04-questions', list);
      await list.getByRole('button', { name: '닫기' }).click();
      await detail.getByRole('button', { name: '상세 정보 닫기' }).click();
      const second = page.getByRole('link', { name: '둘째 원 찾기' });
      await check('05-selection', second);
      await second.click();
      const recommendations = page.getByRole('region', { name: '둘째 원 찾기' });
      await check('06-suggestions', recommendations);
      await recommendations.getByRole('button', { name: /비교에 담기/ }).first().click();
      await page.getByRole('button', { name: '원별로 읽기' }).click();
      const comparison = page.getByRole('region', { name: '원별 비교 정보' });
      await expect(comparison.getByRole('article')).toHaveCount(2);
      await check('07-compare', comparison);
      await page.getByRole('button', { name: '공유하기', exact: true }).click();
      const preview = page.getByRole('dialog', { name: '공유할 비교표 미리보기' });
      await check('08-preview', preview);
      await expect(preview.getByRole('listitem')).toHaveCount(2);
      const link = new URL(await preview.getByLabel('공유할 비교 링크').inputValue());
      expect([...link.searchParams.keys()]).toEqual(['ids']);
      expect(link.searchParams.get('ids')?.split(',')).toHaveLength(2);
      await preview.getByRole('button', { name: '닫기' }).click();
      await expect(preview).toBeHidden();
    });
  }
}

test('large text keeps search, time, radius and district controls usable without applying cancelled changes', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route('https://**', route => route.abort());
  await page.goto('/search/');
  await page.addStyleTag({ content: 'html{font-size:200%!important}' });
  await expect(page.getByRole('heading', { name: /주변 유치원 [1-9]/ })).toBeVisible();
  const radius = page.getByRole('button', { name: '검색 반경 3km' });
  await radius.click();
  const range = page.getByRole('slider', { name: '검색 반경' });
  await range.press('ArrowRight');
  await expect(range).toHaveValue('4');
  await page.keyboard.press('Escape');
  await expect(radius).toBeFocused();
  await radius.click();
  await expect(range).toHaveValue('3');
  await range.press('ArrowRight');
  await page.getByRole('button', { name: '4km 적용' }).click();
  await expect(page.getByRole('button', { name: '검색 반경 4km' })).toBeVisible();
  await page.getByRole('button', { name: '설립 유형 전체' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '국공립' }).click();
  await expect(page.getByRole('button', { name: '설립 유형 국공립' })).toBeVisible();
  for (const name of ['다른 동네 찾기', '우리 집 시간으로 찾기']) {
    await page.getByRole('button', { name }).first().click();
    const dialog = page.getByRole('dialog', { name });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(box => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(1);
    if (name.startsWith('우리')) {
      await dialog.getByLabel('등원 시각').fill('07:00');
      await dialog.getByLabel('하원 시각').fill('18:00');
      await expect(dialog.getByRole('status')).toContainText('07:00');
    }
    if (process.env.JOURNEY_SCREENSHOTS) await page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
    await dialog.getByRole('button', { name: '닫기' }).click();
  }
  await page.getByRole('searchbox').fill('21세기유치원');
  await expect(page.getByRole('button', { name: /21세기유치원.*부산/ }).first()).toBeVisible();
  await page.getByRole('button', { name: '검색 제안 닫기' }).click();
  await page.getByTitle('지우기').click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

test('large type keeps chart explanations, enrollment and mixed classes in the detail flow', async ({ page }) => {
  const catalog: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
  const school = catalog.find(row => row.class_count_mix > 0 && row.current_special > 0 && row.teacher_count > 0);
  if (!school) throw new Error('No school with mixed and special classes in the current data');
  await page.route('https://**', route => route.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/search/?school=' + school.kindercode);
  await page.addStyleTag({ content: 'html{font-size:200%!important}' });
  const detail = page.getByRole('dialog', { name: school.name + ' 상세 정보' });
  await expect(detail).toBeVisible({ timeout: 15_000 });
  await expect(detail.getByText('학급 합계', { exact: true })).toBeVisible();
  await expect(detail.getByText('총 원아', { exact: true })).toBeVisible();
  const note = detail.getByText(/학급 수와 학급당 원아 수에는 특수학급/);
  const total = detail.getByText('공시 현원', { exact: true });
  const mixed = detail.getByText('혼합 ' + school.class_count_mix + '학급', { exact: true });
  const special = detail.getByText('특수교육 대상자', { exact: true });
  for (const control of [note, total, mixed, special]) {
    await expect(control).toBeVisible();
    expect(await control.evaluate(element => {
      for (let node: HTMLElement | null = element as HTMLElement; node && node.getAttribute('role') !== 'dialog'; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (/^(hidden|clip)$/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2) return true;
      }
      return false;
    })).toBe(false);
  }
  const bottom = await note.evaluate(el => el.getBoundingClientRect().bottom);
  expect(await total.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThan(bottom);
  expect(await detail.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
