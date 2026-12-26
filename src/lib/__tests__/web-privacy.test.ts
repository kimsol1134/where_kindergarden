import { expect, it } from 'vitest';
import { analyticsRoute } from '../web-privacy';

it('never sends free text, identifiers, fragments or coordinates from 30 representative URLs', () => {
  for (let i = 0; i < 30; i++) {
    const kind = ['search', 'compare', 'kindergarten'][i % 3];
    expect(analyticsRoute('https://example.org/' + kind + '/K' + i +
      '?ids=AAA,BBB&lat=37.12345&lng=127.8910&address=동네&q=상담#메모'))
      .toBe('https://example.org/' + kind + '/');
  }
  for (const value of ['https://example.org/상담', 'javascript:alert(1)', 'https://user@example.org/search', 'not-url']) {
    expect(analyticsRoute(value)).toBeNull();
  }
});
