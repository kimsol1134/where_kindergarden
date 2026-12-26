import { NextResponse } from 'next/server';
import { submitSuggestion } from '@/lib/supabase';
import { schoolPages } from '@/lib/school-pages';
import { loadReviewLinkItems } from '@/lib/review-link-index';
import type { ReviewSource, ReviewSuggestion } from '@/types';
import { isSafeReviewUrl } from '@/lib/review-presentation';

const maxBytes = 16_384;
const sources: ReadonlySet<string> = new Set<ReviewSource>([
  'studyholic', 'learns', 'naver_blog', 'naver_cafe', 'google', 'naver_place',
  'starteacher', 'instagram', 'threads', 'x', 'facebook', 'other',
]);

function clean(value: unknown, max: number) {
  if (typeof value !== 'string' || value.length > max || value.includes('\0')) return '';
  return value.trim();
}

let reviews: ReturnType<typeof loadReviewLinkItems>['reviewsData'] | undefined;

function validate(input: unknown): ReviewSuggestion | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const row = input as Record<string, unknown>;
  const kindergartenId = clean(row.kindergartenId, 50);
  if (!kindergartenId || !schoolPages().has(kindergartenId)) return null;
  const submitterEmail = clean(row.submitterEmail, 100);
  if (row.submitterEmail !== undefined && row.submitterEmail !== '' &&
      (!submitterEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submitterEmail))) return null;
  const base = { kindergartenId, submitterEmail: submitterEmail || undefined };
  if (row.type === 'add') {
    const url = clean(row.url, 2048);
    const title = clean(row.title, 200);
    const source = clean(row.source, 20);
    if (!title || !sources.has(source) || /\s/.test(url) || !isSafeReviewUrl(url)) return null;
    return { type: 'add', ...base, url, title, source: source as ReviewSource };
  }
  if (row.type === 'delete') {
    const reviewId = clean(row.reviewId, 50);
    const reason = clean(row.reason, 1000);
    if (!reason || !reviewId) return null;
    reviews ??= loadReviewLinkItems().reviewsData;
    if (!reviews.reviews[kindergartenId]?.some(item => item.id === reviewId)) return null;
    return { type: 'delete', ...base, reviewId, reason };
  }
  return null;
}

function failure(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > maxBytes) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_REVIEW_SUGGESTIONS_API !== 'enabled') {
    return failure(503, '웹 내 제안 접수를 사용할 수 없습니다.');
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return failure(415, '요청 형식을 확인해 주세요.');
  }
  if (Number(request.headers.get('content-length')) > maxBytes) return failure(413, '요청이 너무 큽니다.');
  try {
    const body = validate(await readBody(request));
    if (!body) return failure(400, '대상 원과 후기, 필수 입력 항목을 확인해 주세요.');
    const result = await submitSuggestion(request, body);
    const headers = { 'X-RateLimit-Remaining': String(result.remaining), 'X-RateLimit-Reset': result.resetAt.toISOString() };
    if (!result.accepted) {
      return NextResponse.json({
        error: '제안 요청이 너무 많습니다. 다음 정각 이후 다시 시도해 주세요.',
        retryAfter: result.resetAt.toISOString(),
      }, { status: 429, headers });
    }
    return NextResponse.json({ success: true, message: '제안이 접수되었습니다. 검토 후 처리됩니다.' },
      { status: 201, headers });
  } catch {
    return failure(503, '제안 접수를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }
}
