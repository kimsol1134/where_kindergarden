/**
 * Offline editorial queue. No crawling, submissions or changes to the catalog.
 * pnpm exec tsx scripts/audit-review-access.ts [output-directory]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ReviewsData } from '../src/types/review';
import { getReviewAccessLabel, presentReviews, referenceNameDiffers, reviewDateLabel, reviewDates, reviewEvidenceLabel, reviewIdentityNote } from '../src/lib/review-presentation';

type School = { kindercode: string; name: string; type: string; address: string; sido_code: string; sigungu_code: string };
const out = path.resolve(process.argv[2] ?? 'scripts/data-output/access');
const read = (file: string) => JSON.parse(readFileSync(path.resolve('public/data', file), 'utf8'));
const schools: School[] = read('kindergartens.json');
const original: ReviewsData = read('reviews.json');
const data = presentReviews(original);
const lookup = new Map(schools.map(item => [item.kindercode, item]));
const rows = schools.map(school => {
  const links = data.reviews[school.kindercode] ?? [];
  const open = links.filter(link => link.accessMode === 'public');
  return {
    ...school, total: links.length, open: open.length,
    login: links.filter(link => link.accessMode === 'login').length,
    unknown: links.filter(link => !link.accessMode).length,
    // A list snippet is weaker evidence than a direct article or experience page.
    direct: open.filter(link => ['native_review_page', 'longform_post'].includes(link.evidenceType ?? '')).length,
  };
});

function summarize(items: typeof rows) {
  return {
    schools: items.length,
    hasLinks: items.filter(row => row.total > 0).length,
    hasPublic: items.filter(row => row.open > 0).length,
    hasDirectPublic: items.filter(row => row.direct > 0).length,
    noPublic: items.filter(row => !row.open).length,
  };
}

function csv(name: string, table: (string | number)[][]) {
  const escape = (cell: string | number) => {
    const text = String(cell).replace(/^[\s\uFEFF]*[=+\-@]/u, value => "'" + value);
    return '"' + text.replaceAll('"', '""') + '"';
  };
  writeFileSync(path.join(out, name), '\uFEFF' + table.map(row => row.map(escape).join(',')).join('\n') + '\n');
}

mkdirSync(out, { recursive: true });
const segments = [...new Set(rows.map(row => row.sido_code + '/' + row.type))].sort();
const pool = Object.values(data.reviews).flat();
const nameOf = (id: string) => lookup.get(id)?.name;
const flagged = pool.filter(link => reviewIdentityNote(link, nameOf(link.kindergartenId)) ||
  !lookup.has(link.kindergartenId) || reviewDates(link).conflict);
csv('review-identity-queue.csv', [
  ['기관 코드', '현재 원', '주소', '출처 내 명칭', '원문 URL', '확인 사유', '표시 시점', '직접 확인일', '결정'],
  ...flagged.map(link => {
    const school = lookup.get(link.kindergartenId);
    const fields = link.structuredFields;
    const names = [fields?.institutionName, fields?.kindergartenName]
      .filter(value => typeof value === 'string' && value.trim()).join(' / ');
    const reason = [!school && '공시 ID 미연결', reviewIdentityNote(link, school?.name),
      reviewDates(link).conflict && '작성일이 수집일보다 늦음'].filter(Boolean).join(' ');
    return [link.kindergartenId, school?.name ?? '', school?.address ?? '', names, link.url, reason,
      reviewDateLabel(link), '', '보류'];
  }),
]);
const report = {
  version: data.version, rawLinks: original.totalCount, distinctVisibleLinks: data.totalCount,
  checks: {
    distinctUrls: new Set(pool.map(link => link.url)).size,
    multiSchoolUrls: new Set(pool.filter(link => link.sharedDestination).map(link => link.url)).size,
    multiSchoolRows: pool.filter(link => link.sharedDestination).length,
    differingNames: pool.filter(link => referenceNameDiffers(link, nameOf(link.kindergartenId))).length,
    conflictingDates: pool.filter(link => reviewDates(link).conflict).length,
    unknownSchools: pool.filter(link => !lookup.has(link.kindergartenId)).length,
    flaggedRows: flagged.length,
  },
  total: summarize(rows), publicSchools: summarize(rows.filter(row => row.type === 'public')),
  segments: Object.fromEntries(segments.map(key => [key, summarize(rows.filter(row => row.sido_code + '/' + row.type === key))])),
};
writeFileSync(path.join(out, 'coverage.json'), JSON.stringify(report, null, 2) + '\n');

const missing = rows.filter(item => !item.open).sort((a, b) =>
  Number(b.type === 'public') - Number(a.type === 'public') || a.total - b.total ||
  a.sigungu_code.localeCompare(b.sigungu_code) || a.kindercode.localeCompare(b.kindercode));
csv('public-link-queue.csv', [
  ['기관 코드', '시군구', '유형', '기관', '주소', '링크 수', '로그인', '접근 미확인', '후보 URL', '이용 조건 확인', '기관·주소 일치', '접근 확인일', '저자 확인', '결정'],
  ...missing.map(row => [row.kindercode, row.sigungu_code, row.type, row.name, row.address, row.total, row.login, row.unknown, '', '', '', '', '', '보류']),
]);

// A reproducible simple random sample without replacement, never a claim of manual verification.
let seed = 20261226;
for (let i = pool.length - 1; i > 0; i--) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  const j = Math.floor(seed / 2 ** 32 * (i + 1));
  [pool[i], pool[j]] = [pool[j], pool[i]];
}
csv('review-qa-100.csv', [
  ['기관 코드', '기관', '주소', '원문 URL', '접근 표시', '시점 표시', '근거 표시', '기관 확인 안내', '직접 확인일', '기관 일치', '시점 일치', '비로그인 열람', '정정 필요'],
  ...pool.slice(0, 100).map(link => {
    const school = lookup.get(link.kindergartenId);
    return [link.kindergartenId, school?.name ?? '', school?.address ?? '', link.url,
      getReviewAccessLabel(link), reviewDateLabel(link), reviewEvidenceLabel(link),
      reviewIdentityNote(link, school?.name) ?? '', '', '', '', '', ''];
  }),
]);
console.log(JSON.stringify({ total: report.total, publicSchools: report.publicSchools, queue: missing.length, checks: report.checks }));
