// Only imported by the optional server route. The exported site uses the external form.
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import type { ReviewSuggestion } from '@/types';

const hour = 3_600_000;

export function rateKey(ip: string, secret: string, now: number) {
  const kind = isIP(ip);
  if (!kind || secret.length < 32) throw new Error('Missing trusted network identity or secret');
  const normalized = kind === 6 ? new URL('http://[' + ip + ']/').hostname : ip;
  const period = Math.floor(now / hour);
  const token = createHmac('sha256', secret).update(String(period) + ':' + normalized).digest('hex');
  return { period, token, resetAt: new Date((period + 1) * hour) };
}

/** Requires a trusted reverse proxy that overwrites this header. Never store a raw address. */
export async function submitSuggestion(request: Request, body: ReviewSuggestion) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_REVIEW_SERVER_KEY;
  const secret = process.env.REVIEW_RATE_LIMIT_SECRET;
  const address = request.headers.get('x-real-ip');
  if (!url || !key || !secret || !address || secret === key) throw new Error('Submission unavailable');
  const { period, token, resetAt } = rateKey(address.trim(), secret, Date.now());
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.rpc('submit_review_suggestion', {
    p_period: period, p_token: token,
    p_type: body.type, p_kindergarten: body.kindergartenId,
    p_url: body.type === 'add' ? body.url : null,
    p_title: body.type === 'add' ? body.title : null,
    p_source: body.type === 'add' ? body.source : null,
    p_review: body.type === 'delete' ? body.reviewId : null,
    p_reason: body.type === 'delete' ? body.reason : null,
    p_email: body.submitterEmail || null,
  });
  if (error || !Number.isInteger(data) || data < -1 || data > 4) throw new Error('Unable to receive suggestion');
  return { accepted: data >= 0, remaining: Math.max(0, data), resetAt };
}
