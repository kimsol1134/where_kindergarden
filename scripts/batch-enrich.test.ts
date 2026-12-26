import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReview, enrichFile } from './batch-enrich';

const html = '<p>우리 아이가 다니는 유치원에서 매일 아침 놀이 활동을 해요. 010-1234-5678</p>';
const valid = { summary: '아침 놀이 활동이 있어요.', pros: [], cons: [], sentiment: 'neutral', tags: ['활동'] };

test('drop unexpected keys and reject malformed review fields', () => {
  assert.deepEqual(parseReview({...valid, url: 'other.html', method: 'fake'}), valid);
  for (const fields of [{sentiment: 'ok'}, {pros: [1]}, {cons: ['']}, {summary: ' '}, {tags: {}}]) {
    assert.throws(() => parseReview({...valid, ...fields}));
  }
});

test('skip empty and excluded content, mark local summaries and redact contacts', async () => {
  assert.equal(await enrichFile('a.html', '<p>짧음</p>'), null);
  assert.equal(await enrichFile('a.html', html + '<p>비트코인</p>'), null);
  const result = await enrichFile('a.html', html);
  assert.equal(result?.method, 'fallback');
  assert.doesNotMatch(result!.summary, /010/);
  assert.equal(result!.sourceHash.length, 64);
});

test('model cannot overwrite the source identity, version or method', async t => {
  let raw: unknown = {...valid, url: 'other.html', version: 9, method: 'fake'};
  let finish = 'stop';
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.doesNotMatch(String(options.body), /010-1234/);
    return Response.json({choices: [{finish_reason: finish, message: {content: JSON.stringify(raw)}}]});
  });
  const result = await enrichFile('a.html', html, 'fixture');
  assert.equal(result?.url, 'a.html');
  assert.equal(result?.version, 2);
  assert.equal(result?.method, 'openai');
  raw = {skip: true};
  assert.equal(await enrichFile('a.html', html, 'fixture'), null);
  finish = 'length';
  await assert.rejects(enrichFile('a.html', html, 'fixture'), /Incomplete/);
});
