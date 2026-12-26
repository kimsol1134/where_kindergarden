import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

test('legacy coordinates are consumed once and a typed match outside the radius moves only on selection', async ({ page }) => {
  await page.goto('/search/?lat=37.5665&lng=126.978&address=private-marker&radius=2');
  await expect(page.getByText('private-marker', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/search\/?\?radius=2$/);
  const input = page.getByRole('searchbox');
  await input.fill('21 세기 유 치 원');
  const outside = page.getByRole('button', { name: /21세기유치원.*부산.*현재 반경 밖/ }).first();
  await expect(outside).toBeVisible();
  await expect(page.getByText('private-marker', { exact: true })).toBeVisible();
  await input.press('Enter');
  await expect(page.getByRole('heading', { name: /현재 반경 밖/ })).toBeVisible();
  await expect(input).toHaveValue('21 세기 유 치 원');
  await page.getByRole('button', { name: /21세기유치원.*부산/ }).first().click();
  await expect(page.getByRole('dialog', { name: '21세기유치원 상세 정보' })).toBeVisible();
  await expect(page).toHaveURL(/\/search\/?\?radius=2$/);
  await page.keyboard.press('Escape');
  await expect(page.getByText(/부산광역시 북구 금곡대로330번길 20/).first()).toBeVisible();
});

test('a delayed GPS result cannot replace the chosen district, and its coarse history can be deleted', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { get: () => ({
      getCurrentPosition: (accept: PositionCallback) => {
        window.addEventListener('test-position', () => accept({ coords: {
          latitude: 37.123456, longitude: 127.654321,
        }} as GeolocationPosition), { once: true });
      },
    }) });
  });
  await page.goto('/search/?mode=location');
  await page.getByRole('button', { name: '위치 허용하기' }).click();
  await expect(page.getByTitle('내 위치 찾기')).toBeDisabled();
  const change = page.getByRole('button', { name: '다른 동네 찾기' });
  await change.click();
  const picker = page.getByRole('dialog', { name: '다른 동네 찾기' });
  await picker.getByRole('button', { name: /^강남구 \d+곳/ }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('test-position')));
  await expect(page.getByTitle('내 위치 찾기')).toBeEnabled();
  await expect(page.getByText(/^서울특별시 강남구 · .* 부근$/)).toBeVisible();
  await expect(page).toHaveURL(/\/search\/?$/);
  expect(await page.evaluate(() => localStorage.getItem('kindergarten.recent-districts'))).toBe('["11680"]');
  await change.click();
  await picker.getByRole('button', { name: '기록 지우기' }).click();
  expect(await page.evaluate(() => localStorage.getItem('kindergarten.recent-districts'))).toBeNull();
  await page.keyboard.press('Escape');
  await expect(change).toBeFocused();
});

test('single filter preview and undo keep the search area and show the predicted actual total', async ({ page }) => {
  await page.goto('/search/');
  const heading = page.getByRole('heading', { name: /주변 유치원/ });
  await expect(heading).toHaveText(/주변 유치원 [1-9]\d*곳/);
  const initial = await heading.innerText();
  const bus = page.getByRole('button', { name: '셔틀버스', exact: true });
  await bus.click();
  const filtered = await heading.innerText();
  const preview = page.getByRole('button', { name: /통학차량 해제 시/ });
  await expect(preview).toContainText(initial.match(/\d+곳/)![0]);
  await preview.click();
  await expect(heading).toHaveText(initial);
  await page.getByRole('button', { name: '조건 되돌리기' }).click();
  await expect(heading).toHaveText(filtered);
  await expect(bus).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('기본 지역 · 서울시청')).toBeVisible();
});

test('same-size corruption cannot replace a verified public snapshot and retry restores online mode', async ({ page }) => {
  await page.goto('/search/');
  await expect(page.getByRole('heading', { name: /주변 유치원 [1-9]/ })).toBeVisible();
  await expect.poll(() => page.evaluate(async () =>
    !!(await (await caches.open('where-kindergarten-public-v1')).match('/data/kindergartens.json')))).toBe(true);
  await page.route('**/data/kindergartens.json', async route => {
    const response = await route.fetch();
    const text = await response.text();
    await route.fulfill({ response, body: text.replace('21세기유치원', '22세기유치원') });
  });
  await page.reload();
  await expect(page.getByText(/저장한 기관 자료를 보여드려요/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /주변 유치원 [1-9]/ })).toBeVisible();
  await page.unroute('**/data/kindergartens.json');
  await page.getByRole('button', { name: '다시 확인', exact: true }).click();
  await expect(page.getByText(/저장한 기관 자료를 보여드려요/)).toBeHidden();
});

test('a first failed fetch shows explicit retry and does not enter a retry loop', async ({ page }) => {
  let requests = 0;
  await page.route('**/data/kindergartens.json', route => { ++requests; return route.abort(); });
  await page.goto('/search/');
  await expect(page.getByRole('button', { name: '기관 자료 다시 확인' })).toBeVisible();
  expect(requests).toBe(1);
  await page.unroute('**/data/kindergartens.json');
  await page.getByRole('button', { name: '기관 자료 다시 확인' }).click();
  await expect(page.getByRole('heading', { name: /주변 유치원 [1-9]/ })).toBeVisible();
});

test('choosing a district from the initial prompt never requests GPS', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { get: () => ({
      getCurrentPosition: () => { sessionStorage.setItem('position-requested', 'true'); },
    }) });
  });
  await page.goto('/search/?mode=location');
  await page.addStyleTag({ content: 'html{font-size:200%!important}' });
  await page.getByRole('button', { name: '위치 없이 동네 선택' }).click();
  const dialog = page.getByRole('dialog', { name: '다른 동네 찾기' });
  await dialog.getByRole('button', { name: /^강남구 \d+곳/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^서울특별시 강남구 · .* 부근$/)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('position-requested'))).toBeNull();
});

test('a distant suggestion keeps the whole address readable and dismisses without moving or clearing text', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/search/?lat=37.5665&lng=126.978&address=origin&radius=2');
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
  const input = page.getByRole('searchbox');
  await expect(page.getByText('origin', { exact: true })).toBeVisible();
  const menu = page.getByRole('region', { name: '검색 제안' });
  const match = menu.getByRole('button', { name: /21세기유치원.*부산.*현재 반경 밖/ }).first();
  await input.fill('21세기유치원');
  await expect(match).toBeVisible();
  await expect(menu.getByText('주소도 확인 중이에요')).toBeHidden();
  await match.evaluate(button => button.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => document.fonts.ready);
  expect(await match.evaluate(el => [...el.querySelectorAll('div,span')].every(n =>
    !n.clientWidth || (n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)
  ))).toBe(true);
  const text = match.getByText(/부산광역시 북구/).first();
  await expect(text).toBeInViewport({ ratio: 1 });
  expect(await text.evaluate(el => el.clientWidth)).toBeGreaterThan(225);
  if (process.env.JOURNEY_SCREENSHOTS) {
    await page.screenshot({ path: info.outputPath('suggestion.png'), scale: 'css', animations: 'disabled' });
  }
  await match.focus();
  await page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('21세기유치원');
  await input.press('ArrowDown');
  await expect(match).toBeVisible();
  await input.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(input).toHaveValue('21세기유치원');
  await input.fill('a'.repeat(120));
  await expect(menu.getByRole('button', { name: /현재 반경에서/ })).toBeVisible();
  expect(await menu.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: '찜한 유치원' }).focus();
  await expect(menu).not.toBeVisible();
  await expect(page.getByText('origin', { exact: true })).toBeVisible();
});
