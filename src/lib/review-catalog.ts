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
  // A legacy installed wrapper can have older bundled files. On the web, stay on this release's origin.
  if (typeof window !== 'undefined' && window.location.protocol === 'capacitor:') {
    try {
      return presentReviews(await getReviewFile('https://where-kindergarden.vercel.app/data/reviews.json', 8_000));
    } catch { /* Try its local snapshot once. */ }
  }
  return presentReviews(await getReviewFile('/data/reviews.json'));
}
