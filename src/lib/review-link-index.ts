import fs from 'node:fs';
import path from 'node:path';
import type { ReviewsData } from '@/types/review';
import { presentReviews } from './review-presentation';
import {
  compareDirectory, REVIEW_LINK_PAGE_SIZE, reviewDirectory, type FlatReviewLinkItem, type KindergartenLookupItem,
} from './review-directory';

export { getReviewAccessLabel } from './review-presentation';
export * from './review-directory';

const REVIEWS_DATA_PATH = path.join(process.cwd(), 'public', 'data', 'reviews.json');
const KINDERGARTENS_DATA_PATH = path.join(process.cwd(), 'public', 'data', 'kindergartens.json');

interface ReviewIndex {
  items: FlatReviewLinkItem[];
  reviewsData: ReviewsData;
  publicCount: number;
}

// Static export reads the same large files for every links page. Invalidate on either replacement.
let latest: { version: string; result: ReviewIndex } | undefined;

export function loadReviewLinkItems(): ReviewIndex {
  const version = [
    fs.statSync(REVIEWS_DATA_PATH, { bigint: true }),
    fs.statSync(KINDERGARTENS_DATA_PATH, { bigint: true }),
  ].map(stat => [stat.ino, stat.mtimeNs, stat.size].join('/')).join('|');
  if (latest?.version === version) return latest.result;
  const reviewsData = presentReviews(JSON.parse(fs.readFileSync(REVIEWS_DATA_PATH, 'utf8')));
  const schools = JSON.parse(fs.readFileSync(KINDERGARTENS_DATA_PATH, 'utf8')) as KindergartenLookupItem[];
  const items = reviewDirectory(reviewsData, schools).sort(compareDirectory);
  const publicCount = items.filter(item => item.review.accessMode === 'public').length;
  const result = { items, reviewsData, publicCount };
  latest = { version, result };
  return result;
}

export function getReviewLinkPageCount(): number {
  const { items } = loadReviewLinkItems();
  return Math.max(1, Math.ceil(items.length / REVIEW_LINK_PAGE_SIZE));
}
