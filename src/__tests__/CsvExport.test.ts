import { describe, expect, it } from 'vitest';
import { toCsv } from '@/core/utils/csv';

describe('toCsv', () => {
  it('joins rows with CRLF and cells with commas', () => {
    expect(toCsv([['id', 'title'], ['l1', 'Dars']])).toBe('id,title\r\nl1,Dars');
  });

  it('quotes cells containing commas, quotes or newlines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'two\nlines']])).toBe('"a,b","say ""hi""","two\nlines"');
  });

  it('writes empty cells for null and undefined', () => {
    expect(toCsv([[null, undefined, 0, false]])).toBe(',,0,false');
  });
});
