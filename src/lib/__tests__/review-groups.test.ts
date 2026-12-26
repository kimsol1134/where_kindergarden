// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { presentReviews, reviewDateLabel, reviewEvidenceLabel, reviewIdentityNote } from '../review-presentation';
import { checkedGroup, groupFor, REVIEW_GROUPS, validateCounts } from '../review-groups';
import { exportReviewGroups, publishedGroups } from '../review-export';
import { loadReviewLinkItems } from '../review-link-index';
import { useReviewStore } from '@/stores/reviewStore';
import type { ReviewLink } from '@/types/review';

const item: ReviewLink = { id: 'r1', kindergartenId: 'a', url: 'https://example.org/post',
  date: null, collectedAt: '2026-03-01', source: 'other', sourceName: '원문', title: '출처', snippet: '안내' };
const archive = { version: '2026-03-01', kindergartenCount: 2, totalCount: 2,
  reviews: { a: [item], b: [{ ...item, id: 'r2', kindergartenId: 'b' }] } };
const bundle = exportReviewGroups(presentReviews(archive));
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

afterEach(() => {
  vi.restoreAllMocks();
  useReviewStore.setState(useReviewStore.getInitialState(), true);
});

describe('review groups', () => {
  it('preserves the public archive, access, date, identity and evidence labels for every school', async () => {
    const { index, groups } = publishedGroups();
    const { items, reviewsData } = loadReviewLinkItems();
    const schools = new Map(items.map(item => [item.review.kindergartenId, item.kindergarten?.name]));
    const label = (row: ReviewLink) => [row.id, row.url, row.title, row.source, row.snippet, row.accessMode,
      reviewDateLabel(row), reviewEvidenceLabel(row), reviewIdentityNote(row, schools.get(row.kindergartenId))];
    expect(groups).toHaveLength(REVIEW_GROUPS);
    expect(validateCounts(clone(index)).totalCount).toBe(items.length);
    const found = await Promise.all(groups.map((group, number) => checkedGroup(clone(group), number, index)));
    const combined = Object.assign({}, ...found);
    expect(Object.keys(combined).length).toBe(reviewsData.kindergartenCount);
    let differences = 0;
    for (const [id, source] of Object.entries(reviewsData.reviews)) {
      if (JSON.stringify(combined[id].map(label)) !== JSON.stringify(source.map(label))) ++differences;
    }
    expect(differences).toBe(0);
  }, 30_000);

  it('rejects partial counts, a different day, an incorrect group and same-size corruption', async () => {
    const { groups, index } = bundle;
    const group = groupFor('a');
    expect(() => validateCounts({ ...index, counts: { a: 1 } })).toThrow();
    expect(() => validateCounts({ ...index, version: '9999-01-01' })).toThrow();
    await expect(checkedGroup({ ...groups[group], version: '2026-03-02' }, group, index)).rejects.toThrow();
    await expect(checkedGroup(groups[group], groupFor('b'), index)).rejects.toThrow();
    const tampered = clone(groups[group]);
    tampered.reviews.a[0].title = '수정';
    await expect(checkedGroup(tampered, group, index)).rejects.toThrow();
  });

  it('deduplicates simultaneous loads, preserves cross-group notes, and requests no chunk for a missing ID', async () => {
    const { groups, index } = bundle;
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(index))
      .mockResolvedValueOnce(Response.json(groups[groupFor('a')]));
    const state = useReviewStore.getState();
    await Promise.all([state.loadCounts(), state.loadSchool('a'), state.loadSchool('a'), state.loadSchool('missing')]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(state.hasSchool('missing')).toBe(true);
    expect(state.getByKindergartenId('a')[0].sharedDestination).toBe(true);
    expect(state.getCountByKindergartenId('b')).toBe(1);
    expect(state.hasSchool('b')).toBe(false);
    expect(fetcher.mock.calls[1][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('a slow group cannot override a complete newer fallback after a different group failed', async () => {
    const { groups, index } = bundle;
    let resume!: (value: Response) => void;
    const delayed: Promise<Response> = new Promise(resolve => { resume = resolve; });
    const next = { ...archive, version: '2026-04-30', reviews: { a: [{ ...item, title: '최신' }], b: archive.reviews.b } };
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(index))
      .mockImplementationOnce(() => delayed)
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json(next));
    const state = useReviewStore.getState();
    await state.loadCounts();
    const slow = state.loadSchool('a');
    await state.loadSchool('b');
    resume(Response.json(groups[groupFor('a')]));
    await slow;
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(state.getByKindergartenId('a')[0].title).toBe('최신');
    expect(useReviewStore.getState().groups).toEqual({});
  });

  it('an older fallback does not erase existing counts and retry can load the expected group', async () => {
    const { groups, index } = bundle;
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(index))
      .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({ ...archive, version: '2025-02-02' }))
      .mockResolvedValueOnce(Response.json(groups[groupFor('b')]));
    const state = useReviewStore.getState();
    await state.loadSchool('b');
    expect(useReviewStore.getState().error).toBeTruthy();
    expect(state.hasSchool('b')).toBe(false);
    expect(state.getCountByKindergartenId('b')).toBe(1);
    await state.loadSchool('b');
    expect(useReviewStore.getState().error).toBeNull();
    expect(state.hasSchool('b')).toBe(true);
  });
});
