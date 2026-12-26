// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { correctionContact, correctionDraft, submissionLink } from '../review-submission';

it('matches the iOS submission form and shares exactly two public fields', () => {
  const ios = readFileSync('ios/NativeApp/Sources/Services/ReviewSubmissionLink.swift', 'utf8');
  const link = new URL(submissionLink('A-B', '푸른 & 해빛유치원')!);
  expect(link.origin).toBe('https://docs.google.com');
  expect(ios).toContain('"' + link.pathname.split('/').at(-2) + '"');
  expect([...link.searchParams.values()]).toEqual(['pp_url', '푸른 & 해빛유치원', 'A-B']);
  for (const key of [...link.searchParams.keys()].slice(1)) expect(ios).toContain('"' + key + '"');
  expect(submissionLink('A?private=true', '학교')).toBeNull();
  expect(submissionLink('A-B', ' ')).toBeNull();
});

it('provides a user-controlled mail draft for correction only and rejects header injection', () => {
  const draft = new URL(correctionDraft('A-B', 'review/42')!);
  expect(draft.protocol).toBe('mailto:');
  expect(draft.pathname).toBe(correctionContact);
  expect(draft.searchParams.get('body')).toContain('review/42');
  expect([...draft.searchParams.keys()]).toEqual(['subject', 'body']);
  expect(correctionDraft('A', 'B\r\nbcc:test@example.org')).toBeNull();
  expect(correctionDraft('A')).toBeNull();
});
