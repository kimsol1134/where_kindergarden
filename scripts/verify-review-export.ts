/** Validate the generated files as served by the static host. No network requests. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkedGroup, REVIEW_GROUPS, validateCounts } from '../src/lib/review-groups';
import { loadReviewLinkItems, REVIEW_LINK_PAGE_SIZE } from '../src/lib/review-link-index';

async function verify() {
  const read = (name: string) => readFileSync(join('out', name));
  const counts = read('data/review-counts.json');
  const index = validateCounts(JSON.parse(counts.toString()));
  const { items, reviewsData, publicCount } = loadReviewLinkItems();
  assert.equal(index.version, reviewsData.version);
  assert.equal(items.length, index.totalCount);
  assert(items.every(({ review }) => new URL(review.url).protocol === 'https:'));
  let groupBytes = 0, maxGroupBytes = 0, schools = 0, links = 0, shared = 0;
  for (let i = 0; i < REVIEW_GROUPS; i++) {
    const file = read('data/review-groups/' + i + '.json');
    const reviews = await checkedGroup(JSON.parse(file.toString()), i, index);
    groupBytes += file.length;
    maxGroupBytes = Math.max(maxGroupBytes, file.length);
    for (const [id, rows] of Object.entries(reviews)) {
      const source = reviewsData.reviews[id];
      assert.equal(source.length, rows.length);
      assert(rows.every((row, n) => row.id === source[n].id && row.url === source[n].url &&
        row.accessMode === source[n].accessMode && row.sharedDestination === source[n].sharedDestination));
      schools++;
      links += rows.length;
      shared += rows.filter(row => row.sharedDestination).length;
    }
  }
  assert.equal(links, items.length);
  assert.equal(schools, reviewsData.kindergartenCount);
  const pages = Math.ceil(items.length / REVIEW_LINK_PAGE_SIZE);
  let rendered = 0;
  for (let i = 1; i <= pages; i++) {
    const page = read('reviews/all/' + (i > 1 ? 'page/' + i + '/' : '') + 'index.html').toString();
    assert(!page.includes('href="http://'), 'Unsecured destination on review page ' + i);
    assert(!/https:\/\/(?:m\.)?cafe\.naver\.com\/[^\s"<>]*[?&](?:amp;)?art=/i.test(page),
      'Cafe search context on review page ' + i);
    const articles = page.match(/<article\b/g)?.length ?? 0;
    assert.equal(articles, Math.min(items.length - rendered, REVIEW_LINK_PAGE_SIZE));
    rendered += articles;
  }
  assert.equal(rendered, items.length);
  const fullBytes = read('data/reviews.json').length;
  console.log(JSON.stringify({ pages, rendered, schools, links, shared, publicCount, fullBytes,
    countsBytes: counts.length, groups: REVIEW_GROUPS, groupBytes, maxGroupBytes,
    largestDetailWithCountsBytes: counts.length + maxGroupBytes,
    initialReductionPercentBeforeCompression: +(100 * (1 - counts.length / fullBytes)).toFixed(2) }, null, 2));
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
