// @vitest-environment node
import { expect, it } from 'vitest';
import { releasedBuild, missingReceipts, receiptFilter, totalForEvent } from '../check-ios-receipts';

it('checks the published build instead of the latest submitted candidate', () => {
  const target = releasedBuild({
    data: [
      { attributes: { platform: 'IOS', versionString: '2.3.1', appVersionState: 'IN_REVIEW' } },
      { attributes: { platform: 'IOS', versionString: '2.3.0', appVersionState: 'READY_FOR_DISTRIBUTION' },
        relationships: { build: { data: { id: 'live' } } } },
    ],
    included: [{ type: 'builds', id: 'live', attributes: { version: '14' } }],
  });
  expect(target).toEqual({ version: '2.3.0', build: '14' });
  expect(receiptFilter(target)).toContain('properties["is_testflight"] == false');
  expect(receiptFilter(target, true)).toContain('properties["build_number"] == "14"');
  expect(() => releasedBuild({ data: [] })).toThrow();
});

it('flags missing receipts and never substitutes a different event', () => {
  const counts = { 'App Launched': 2, 'Search Executed': 2, 'Detail Opened': 1, 'Compare Viewed': 0 };
  expect(missingReceipts(counts)).toEqual(['Compare Viewed']);
  expect(missingReceipts(counts, 2)).toEqual(['Detail Opened', 'Compare Viewed']);
  expect(totalForEvent({ data: { values: { Example: { day1: 1, day2: 3 } } } }, 'Example')).toBe(4);
  expect(totalForEvent({ data: { values: { Example: { day1: 2 } } } }, 'Missing')).toBe(0);
  expect(() => totalForEvent({}, 'Missing')).toThrow();
});
