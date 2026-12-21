import { describe, expect, it } from 'vitest';
import { findInPage, fold, foldQuery, indexPage, nearestMatch, queryError, stepMatch } from './find';
import type { PageWord } from './highlights';

/** Lines of text as words on a 10-unit grid; "|" joins two pieces without a space. */
function page(...lines: string[]): PageWord[] {
  const words: PageWord[] = [];
  lines.forEach((line, row) => {
    let x = 0;
    for (const w of line.split(' ')) {
      for (const piece of w.split('|')) {
        words.push({ text: piece, box: { x0: x, y0: row * 14, x1: x + piece.length * 5, y1: row * 14 + 10 } });
        x += piece.length * 5;
      }
      x += 4;
    }
  });
  return words;
}
const find = (q: string, ...lines: string[]) => findInPage(indexPage(3, page(...lines)), foldQuery(q));
const hits = (q: string, ...lines: string[]) => find(q, ...lines).map((m) => m.match);

describe('fold', () => {
  it('drops case, accents, ligatures and punctuation', () => {
    expect(fold('Café,')).toBe('cafe');
    expect(fold('eﬃcient')).toBe('efficient');
    expect(fold('“Don’t”')).toBe('dont');
    expect(fold('Straße')).toBe('strasse');
    expect(fold('ISTANBUL')).toBe(fold('ıstanbul'));
    expect(fold('3.5,')).toBe('3.5');
    expect(foldQuery('  The   Harbour, light ')).toBe('the harbour light');
  });
});

describe('queryError', () => {
  it('asks for something to search', () => {
    expect(queryError('  ,.')).toBe('Type a word first');
    expect(queryError('a')).toBe('Type at least 2 letters');
    expect(queryError('ab')).toBeNull();
    expect(queryError('光')).toBeNull();
  });
});

describe('findInPage', () => {
  it('finds words, parts of words and phrases', () => {
    expect(hits('harbour', 'The Harbour light, and harbours')).toEqual(['Harbour', 'harbours']);
    expect(hits('light and', 'The Harbour light, and harbours')).toEqual(['light, and']);
    expect(hits('lighthouse', 'The light house')).toEqual([]);
  });

  it('finds a phrase that runs over a line end', () => {
    const [m] = find('quiet harbour', 'It was a quiet', 'harbour at night');
    expect(m).toMatchObject({ page: 3, from: 3, to: 4, x: 42, y: 0, match: 'quiet harbour' });
  });

  it('puts words broken by a hyphen back together', () => {
    expect(hits('something', 'there was some-', 'thing odd')).toEqual(['something']);
    expect(hits('well-known', 'a well-known light')).toEqual(['well-known']);
    expect(hits('well-known', 'a well-', 'known light')).toEqual(['wellknown']);
    // A dash before a capital is not a broken word.
    expect(hits('north-east', 'going north-', 'East now')).toEqual([]);
  });

  it('joins pieces of one word', () => {
    expect(hits('the', 'T|he end')).toEqual(['The']);
    expect(hits('lighthouse', 'light|house keeper')).toEqual(['lighthouse']);
  });

  it('counts a word once', () => {
    expect(hits('an', 'banana an')).toEqual(['banana', 'an']);
  });

  it('shows the words around the match', () => {
    const line = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty';
    const [m] = find('nine', line);
    expect(m!.before).toBe('…four five six seven eight');
    expect(m!.after).toBe('ten eleven twelve thirteen fourteen fifteen sixteen…');
    expect(find('one', 'one two')[0]).toMatchObject({ before: '', after: 'two' });
  });

  it('skips marks that are only punctuation, and stops at the limit', () => {
    expect(hits('sea light', 'the sea — light')).toEqual(['sea — light']);
    const ix = indexPage(1, page('ab ab ab ab ab'));
    expect(findInPage(ix, 'ab', 3)).toHaveLength(3);
    expect(findInPage(ix, '')).toEqual([]);
  });
});

describe('nearestMatch', () => {
  it('starts from the page being read', () => {
    const m = [2, 5, 5, 9].map((p) => ({ page: p }) as never);
    expect([nearestMatch(m, 1), nearestMatch(m, 5), nearestMatch(m, 6), nearestMatch(m, 10)]).toEqual([0, 1, 3, 0]);
  });
});

describe('stepMatch', () => {
  const m = [2, 5, 5, 9].map((p) => ({ page: p }) as never);
  it('goes from match to match and round the ends', () => {
    expect(stepMatch(m, 1, 1, [5], true)).toBe(2);
    expect(stepMatch(m, 1, -1, [5], true)).toBe(0);
    expect(stepMatch(m, 3, 1, [9], true)).toBe(0);
    expect(stepMatch(m, 0, -1, [2], true)).toBe(3);
  });
  it('waits at the ends while the search is still running', () => {
    expect(stepMatch(m, 3, 1, [9], false)).toBeNull();
    expect(stepMatch([], null, 1, [1], true)).toBeNull();
  });
  it('goes on from the page shown after turning pages', () => {
    expect(stepMatch(m, 0, 1, [6], true)).toBe(3);
    expect(stepMatch(m, 0, -1, [6, 7], true)).toBe(2);
    expect(stepMatch(m, 0, 1, [4, 5], true)).toBe(1);
    expect(stepMatch(m, 1, 1, [10], true)).toBe(0);
    expect(stepMatch(m, 1, -1, [1], true)).toBe(3);
  });
});
