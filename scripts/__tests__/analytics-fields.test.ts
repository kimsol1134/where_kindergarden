// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { nativeSchema, swiftFields } from '../generate-mixpanel-lexicon';

it('ships only the event fields from the documented Mixpanel vocabulary', () => {
  expect(readFileSync(nativeSchema, 'utf-8')).toBe(swiftFields());
  const vocabulary = readFileSync('docs/mixpanel-lexicon-events.csv', 'utf-8').trim().split(/\r?\n/)
    .slice(1).map(row => row.split(',')[0]);
  const emitted = Array.from(swiftFields().matchAll(/^\s*"([^"]+)": \[/gm), hit => hit[1]);
  expect(emitted.toSorted()).toEqual(vocabulary.toSorted());
});
