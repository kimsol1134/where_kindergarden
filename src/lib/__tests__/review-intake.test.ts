// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/review-suggestions/route';
import { rateKey } from '@/lib/supabase';
import { loadReviewLinkItems } from '@/lib/review-link-index';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc }) }));

const [item] = loadReviewLinkItems().items;
const kindergartenId = item.review.kindergartenId;
const add = { type: 'add', kindergartenId, url: 'https://example.org/review', title: ' 좋은 글 ', source: 'other' };
const remove = { type: 'delete', kindergartenId, reviewId: item.review.id, reason: '기관이 다릅니다' };
const secret = 'test-only-'.repeat(4);
const ip = '192.0.2.7';
function submit(row: unknown, headers: Record<string, string> = {}) {
  return POST(new Request('https://example.org/api/review-suggestions/', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip, ...headers },
    body: typeof row === 'string' ? row : JSON.stringify(row),
  }));
}

describe('optional review intake', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_REVIEW_SUGGESTIONS_API', 'enabled');
    vi.stubEnv('SUPABASE_URL', 'https://example.org');
    vi.stubEnv('SUPABASE_REVIEW_SERVER_KEY', 'test-on-server');
    vi.stubEnv('REVIEW_RATE_LIMIT_SECRET', secret);
    rpc.mockReset().mockResolvedValue({ data: 4, error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('defaults off and requires the trusted proxy and server credentials', async () => {
    expect((await submit(add, { 'x-real-ip': 'bad' })).status).toBe(503);
    vi.stubEnv('SUPABASE_REVIEW_SERVER_KEY', '');
    expect((await submit(add)).status).toBe(503);
    vi.stubEnv('SUPABASE_REVIEW_SERVER_KEY', 'test');
    vi.stubEnv('NEXT_PUBLIC_REVIEW_SUGGESTIONS_API', '');
    expect((await submit(add)).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects invalid and mismatched proposals before storage', async () => {
    for (const row of [null, [], '{', { ...add, kindergartenId: 'missing' },
      { ...add, url: 'javascript:void(0)' }, { ...add, url: 'https://user:secret@example.org' },
      { ...add, source: 'invalid' }, { ...add, title: '  ' }, { ...add, title: 'a'.repeat(201) },
      { ...add, submitterEmail: ['name@example.org'] }, { ...add, submitterEmail: 'bad' },
      { ...remove, reviewId: 'missing' }, { ...remove, reason: '' }, { ...remove, reason: 'a'.repeat(1001) },
      { ...remove, kindergartenId: loadReviewLinkItems().items.find(other =>
        other.review.kindergartenId !== kindergartenId)!.review.kindergartenId },
      ' '.repeat(17000) + JSON.stringify(add)]) {
      expect((await submit(row)).status).toBe(400);
    }
    expect((await submit(add, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await submit(add, { 'content-length': '20000' })).status).toBe(413);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('keeps raw network identifiers, unknown fields and the unrelated form out of the record', async () => {
    const response = await submit({ ...add, reason: 'ignored', status: 'approved', submitterEmail: 'me@example.org' });
    expect(response.status).toBe(201);
    expect(await response.text()).not.toContain('me@example.org');
    expect(response.headers.get('x-ratelimit-remaining')).toBe('4');
    const params = rpc.mock.calls[0][1];
    expect(params).toMatchObject({ p_type: 'add', p_email: 'me@example.org', p_title: '좋은 글',
      p_reason: null, p_review: null, p_token: expect.stringMatching(/^[a-f0-9]{64}$/) });
    for (const value of [ip, secret, 'approved', 'ignored']) expect(JSON.stringify(params)).not.toContain(value);
    expect((await submit({ ...remove, url: 'https://example.org' })).status).toBe(201);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_reason: remove.reason, p_review: remove.reviewId, p_url: null });
  });
  it('rotates network tokens at the hour and normalizes IPv6', () => {
    const token = (addr: string, at: number) => rateKey(addr, secret, at).token;
    expect(token(ip, 1)).toBe(token(ip, 3_599_999));
    expect(token(ip, 1)).not.toBe(token(ip, 3_600_000));
    expect(token('::1', 1)).toBe(token('0:0:0:0:0:0:0:1', 1));
    expect(token('::1', 1)).not.toBe(token('::2', 1));
  });
  it('separates quota exhaustion from database failure without echoing errors', async () => {
    rpc.mockResolvedValueOnce({ data: -1 });
    expect((await submit(remove)).status).toBe(429);
    rpc.mockResolvedValueOnce({ error: 'me@example.org' });
    const result = await submit(remove);
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain('me@example.org');
    rpc.mockResolvedValueOnce({ data: null });
    expect((await submit(remove)).status).toBe(503);
  });
});
