import { describe, it, expect } from 'vitest';
import { schoolDial, schoolHomepage } from '../school-contact';

describe('public contact actions', () => {
  it('accepts a single complete number and preserves the area code', () => {
    for (const [raw, dial] of [['(02) 123-4567', '021234567'], ['02)1234-5678', '0212345678'],
      [' 031-234-5678 ', '0312345678'], ['07012345678', '07012345678']]) {
      expect(schoolDial(raw)).toBe(dial);
    }
    for (const raw of [undefined, null, '123-4567', '.02-123-4567', '02-123-4567~8', '02-123-4567/8',
      '031-222-3333,2', '031-222-3333-4', '02-1234-567', '#113', '02-1234-5678#', '031-2345-6789 내선 12', '000-000-0000']) {
      expect(schoolDial(raw)).toBeUndefined();
    }
  });

  it('limits school websites to credential-free HTTP(S) destinations', () => {
    expect(schoolHomepage(' school.example.org ')).toBe('https://school.example.org/');
    expect(schoolHomepage('http://school.example.org/intro')).toBe('http://school.example.org/intro');
    for (const raw of ['file:///tmp/x', 'kakaotalk://school.example.com', 'http://user:pass@example.com',
      'javascript:alert(1)', 'htp://school.example.org', 'http://localhost', '//site.com', 'https://127.0.0.1',
      '학교 홈페이지', 'http://', 'https://bad.com\\text']) expect(schoolHomepage(raw)).toBeUndefined();
  });
});
