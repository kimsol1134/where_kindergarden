import { presentReviews } from './review-presentation';

export async function getReviewFile(path: string, timeout = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(path, {
      signal: controller.signal, cache: 'no-cache', referrerPolicy: 'no-referrer', credentials: 'omit',
    });
    if (!response.ok) throw new Error('후기 데이터 로드 실패: ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function readReviewArchive() {
  const raw = await getReviewFile('/data/reviews.json');
  return presentReviews(raw);
}
