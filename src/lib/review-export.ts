import { createHash } from 'node:crypto';
import type { ReviewLink, ReviewsData, ReviewStructuredFields } from '@/types/review';
import { groupFor, REVIEW_GROUPS, type ReviewCounts } from './review-groups';
import { loadReviewLinkItems } from './review-link-index';

// Only fields the school preview, source labels and correction flow use.
function preview(row: ReviewLink): ReviewLink {
  const { id, kindergartenId, title, url, source, sourceName, snippet, date, collectedAt, accessMode, evidenceType } = row;
  const fields: ReviewStructuredFields = {};
  for (const key of ['institutionName', 'kindergartenName', 'attendanceYear', 'snippetOnly', 'verifiedAuthorType']) {
    const value = row.structuredFields?.[key];
    if (value != null) fields[key] = value;
  }
  return { id, kindergartenId, title, url, source, sourceName, snippet, date, collectedAt, accessMode, evidenceType,
    structuredFields: Object.keys(fields).length ? fields : undefined };
}

export function exportReviewGroups(data: ReviewsData) {
  const counts: Record<string, number> = Object.create(null);
  const shared = new Set<string>();
  const groups: ReviewsData[] = Array.from({ length: REVIEW_GROUPS }, () => ({
    version: data.version, totalCount: 0, kindergartenCount: 0, reviews: Object.create(null),
  }));
  for (const [school, rows] of Object.entries(data.reviews)) {
    counts[school] = rows.length;
    const group = groups[groupFor(school)];
    group.kindergartenCount += 1;
    group.totalCount += rows.length;
    group.reviews[school] = rows.map(preview);
    for (const row of rows) if (row.sharedDestination) shared.add(row.url);
  }
  const digests = groups.map(group => createHash('sha256').update(JSON.stringify(group)).digest('hex'));
  const index: ReviewCounts = { schema: 1, version: data.version, totalCount: data.totalCount,
    counts, sharedUrls: Array.from(shared), digests };
  return { index, groups };
}

let cached: { raw: ReviewsData; compact: ReturnType<typeof exportReviewGroups> } | undefined;
export function publishedGroups() {
  const { reviewsData } = loadReviewLinkItems();
  if (cached?.raw !== reviewsData) cached = { raw: reviewsData, compact: exportReviewGroups(reviewsData) };
  return cached.compact;
}
