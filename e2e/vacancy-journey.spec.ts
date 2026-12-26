import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { KindergartenRaw } from '../src/stores/kindergartenStore';
import { SIGUNGU_CODES } from '../scripts/data/sigungu-codes';
import { scheduleUrl } from '../scripts/data/vacancy-publication-periods';

const schools: KindergartenRaw[] = JSON.parse(readFileSync('public/data/kindergartens.json', 'utf8'));
const school = schools.find(row => row.name === '21세기유치원' && row.current_count < row.capacity)!;
const other = schools.find(row => row.kindercode !== school.kindercode)!;
const date = '2027-03-04T00:00:00.000Z';

function active(vacancyCount: number) {
  const positive = Number(vacancyCount > 0);
  return {
    version: date, source: 'portal', aidYear: '2027', totalCount: 1, positiveCount: positive,
    publicationPeriod: { opensOn: '2027-03-03', closesOn: '2027-10-08', source: scheduleUrl },
    quality: {
      status: 'complete', startedAt: '2027-03-03T23:30:00Z', completedAt: date,
      regionsRequested: SIGUNGU_CODES.length, regionsSucceeded: SIGUNGU_CODES.length,
      regionsFailed: 0, listCompleteness: 1, detailCoverage: 1, failures: [],
      detailRequested: positive, detailSucceeded: positive, detailFailed: 0,
    },
    items: { [school.kindercode]: {
      kindercode: school.kindercode, name: school.name, address: school.address, aidYear: '2027', vacancyCount,
      updatedAt: '2027-03-04', detail: positive ? [{ rowNo: 1, vacancyCount, age: '3세', course: '일반' }] : [],
    } },
  };
}

const closure = {
  version: '2026-10-08T00:00:00Z', source: 'portal', aidYear: '2026', totalCount: 0, positiveCount: 0, items: {},
  availability: { status: 'outside_publication_period', nextOpensOn: '2027-03-05' },
};

for (const [state, detailMessage, comparison] of [
  ['closed', '지금은 공식 결원정보 공개 기간이 아닙니다.', '공개 기간 종료'],
  ['zero', '공시 결원 0명', '공시 0명'],
  ['positive', '총 결원 3명', '공시 3명'],
  ['failed', '공식 결원 자료를 확인하지 못했어요.', '확인 필요'],
] as const) {
  test(state + ' stays consistent in list, capacity filter, detail and shared comparison', async ({ page }) => {
    // Illustrative publication only. Intercept both remote and bundled paths.
    await page.clock.setFixedTime(new Date('2027-03-04T03:00:00Z'));
    await page.route('https://**', route => route.abort());
    let attempts = 0;
    let recovered = false;
    await page.route('**/data/vacancy.json*', route => {
      attempts++;
      if (state === 'failed' && !recovered) return route.fulfill({ status: 503, body: 'unavailable' });
      return route.fulfill({ json: state === 'closed' ? closure : active(state === 'positive' ? 3 : 0) });
    });
    await page.goto('/search/?lat=' + school.lat + '&lng=' + school.lng);
    const card = page.getByRole('button', { name: school.name, exact: true }).first();
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => attempts).toBeGreaterThan(0);
    const badge = page.getByText('공식 결원 3명', { exact: true }).first();
    if (state === 'positive') await expect(badge).toBeVisible();
    else await expect(badge).toHaveCount(0);
    const capacity = page.getByRole('button', { name: '공시 현원 < 정원', exact: true });
    await capacity.click();
    await expect(capacity).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/공시 당시 현원이 정원보다 적었던 곳/)).toBeVisible();
    await expect(card).toBeVisible();
    await card.click();
    const panel = page.getByRole('dialog', { name: school.name + ' 상세 정보' });
    await expect(panel.getByText(detailMessage)).toBeVisible();
    if (state !== 'zero') await expect(panel.getByText('공시 결원 0명')).toHaveCount(0);
    await expect(panel.getByRole('link', { name: '모집 여부 전화 확인' })).toBeVisible();
    if (state === 'failed') {
      recovered = true;
      await panel.getByRole('button', { name: '결원 정보 다시 확인' }).click();
      await expect(panel.getByText('공시 결원 0명')).toBeVisible();
      recovered = false;
    }
    await page.goto('/compare/?ids=' + [school.kindercode, other.kindercode].join(','));
    const matrix = page.getByRole('region', { name: /기관별 비교표/ });
    const row = matrix.getByRole('row').filter({ hasText: '공식 결원' });
    await expect(row.getByText(comparison, { exact: true }).first()).toBeVisible();
    if (state !== 'zero') await expect(row.getByText('공시 0명')).toHaveCount(0);
  });
}
