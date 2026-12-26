// @vitest-environment node
import { expect, it } from 'vitest';
import { inspectStoreListing, storeReviewPage } from '../prepare-store-experiment';

const listing = {
  name: '우리동네 유치원', subtitle: '가까운 곳부터', keywords: '유치원,비교',
  promotional_text: '주변 기관 비교', description: '공공데이터를 사용하는 민간 서비스입니다.', release_notes: '변경 내용',
};
const slides = [{ screen: 'first', headline_ko: '내 주변 유치원 찾기', subtitle_ko: '공시 정보' }];

it('separates metadata character limits from multibyte keyword length', () => {
  const data = inspectStoreListing({ ...listing, name: '가'.repeat(30), keywords: '가'.repeat(34) }, slides);
  expect(data.issues).toEqual(['keywords length']);
  expect(data.checks.find(check => check.key === 'keywords')?.length).toBe(102);
  expect(inspectStoreListing({ ...listing, keywords: '가'.repeat(33) + 'a' }, slides).issues).toEqual([]);
});

it('refuses misleading or identical variants and ambiguous official branding', () => {
  expect(() => storeReviewPage(listing, [{ ...slides[0], headline_ko: '등·하원 시간 비교' }])).toThrow('identical variants');
  expect(() => storeReviewPage(listing, [{ ...slides[0], headline_ko: '실시간 빈자리' }])).toThrow('unverified');
  expect(() => storeReviewPage({ ...listing, name: '교육부 공식 앱' }, slides)).toThrow('ambiguous');
  expect(() => storeReviewPage({ ...listing, description: '교육부 자료' }, slides)).toThrow('independent');
});

it('uses a single local image selection, no remote assets and identical subtitles', () => {
  const html = storeReviewPage(listing, [{ ...slides[0], subtitle_ko: '공시 <script>보기</script>' }]);
  expect(html.match(/type="file"/g)).toHaveLength(1);
  expect(html.match(/공시 &lt;script&gt;보기/g)).toHaveLength(2);
  expect(html).toContain("default-src 'none'");
  expect(html).not.toMatch(/https?:\/\/|fetch\(|XMLHttpRequest|localStorage|<script>보기/);
});
