import { describe, expect, it } from 'vitest';
import { excerpt, highlightAt, range, selectionRects, selectionText, splitRun, wordAt, type Highlight, type PageWord } from './highlights';

/** Two lines of text, 10 units per character, lines 20 units apart. */
function page(): PageWord[] {
  return [
    ...splitRun('The quick brown fox', { x0: 100, y0: 100, x1: 290, y1: 112 }),
    ...splitRun('jumps over the lazy dog.', { x0: 100, y0: 120, x1: 340, y1: 132 }),
  ];
}

describe('highlights', () => {
  it('splits a run of text into words by character share', () => {
    const w = splitRun('The quick', { x0: 0, y0: 0, x1: 90, y1: 10 });
    expect(w.map((x) => x.text)).toEqual(['The', 'quick']);
    expect(w[0]!.box).toEqual({ x0: 0, y0: 0, x1: 30, y1: 10 });
    expect(w[1]!.box).toEqual({ x0: 40, y0: 0, x1: 90, y1: 10 });
    expect(splitRun('   ', { x0: 0, y0: 0, x1: 30, y1: 10 })).toEqual([]);
  });

  it("keeps measured word widths and gives a justified line's extra width to its spaces", () => {
    // "mm" is twice as wide as "ii" in this font; a space is 4.
    const measure = (t: string) => [...t].reduce((a, c) => a + (c === 'm' ? 10 : c === 'i' ? 5 : 4), 0);
    const natural = splitRun('ii mm', { x0: 0, y0: 0, x1: 34, y1: 10 }, measure);
    expect(natural.map((w) => [w.box.x0, w.box.x1])).toEqual([
      [0, 10],
      [14, 34],
    ]);
    const justified = splitRun('ii mm', { x0: 0, y0: 0, x1: 54, y1: 10 }, measure); // 20 extra, one space
    expect(justified.map((w) => [w.box.x0, w.box.x1])).toEqual([
      [0, 10],
      [34, 54],
    ]);
    const tight = splitRun('iimm', { x0: 0, y0: 0, x1: 15, y1: 10 }, measure); // no spaces: scaled
    expect(tight[0]!.box.x1).toBe(15);
  });

  it('finds the word under the cursor, then the nearest one on the line', () => {
    const w = page();
    expect(w[wordAt(w, { x: 145, y: 106 })!]!.text).toBe('quick');
    expect(w[wordAt(w, { x: 136, y: 106 })!]!.text).toBe('quick'); // the gap between words
    expect(w[wordAt(w, { x: 330, y: 107 })!]!.text).toBe('fox'); // past the line end
    expect(wordAt(w, { x: 900, y: 107 })).toBeNull(); // far beside the line
    expect(wordAt(w, { x: 150, y: 400 })).toBeNull(); // empty space below
    expect(w[wordAt(w, { x: 175, y: 400 }, true)!]!.text).toBe('over'); // while dragging: nearest
    expect(wordAt([], { x: 0, y: 0 }, true)).toBeNull();
  });

  it('turns a selection into one box per line and its text', () => {
    const w = page();
    const [a, b] = range(5, 2); // dragged backwards: "fox" back to "brown"
    expect([a, b]).toEqual([2, 5]);
    expect(selectionRects(w, 2, 5)).toEqual([
      { x0: 200, y0: 100, x1: 290, y1: 112 },
      { x0: 100, y0: 120, x1: 200, y1: 132 },
    ]);
    expect(selectionText(w, 2, 5)).toBe('brown fox jumps over');
  });

  it('rejoins a word hyphenated across a line break', () => {
    const w = [...splitRun('a well-known exam-', { x0: 0, y0: 0, x1: 180, y1: 10 }), ...splitRun('ple here', { x0: 0, y0: 20, x1: 80, y1: 30 })];
    expect(selectionText(w, 0, w.length - 1)).toBe('a well-known example here');
  });

  it('finds the highlight under the cursor', () => {
    const h = (id: string, pageNo: number, x0: number): Highlight => ({ id, bookId: 'b', page: pageNo, rects: [{ x0, y0: 100, x1: x0 + 50, y1: 112 }], text: id, createdAt: 0 });
    const list = [h('one', 3, 100), h('two', 3, 130), h('other', 4, 100)];
    expect(highlightAt(list, 3, { x: 110, y: 105 })?.id).toBe('one');
    expect(highlightAt(list, 3, { x: 140, y: 105 })?.id).toBe('two'); // overlap: newest wins
    expect(highlightAt(list, 3, { x: 110, y: 200 })).toBeNull();
    expect(highlightAt(list, 5, { x: 110, y: 105 })).toBeNull();
  });

  it('shortens long text for lists', () => {
    expect(excerpt('short')).toBe('short');
    expect(excerpt('one two three four five six seven', 20)).toBe('one two three four…');
  });
});
