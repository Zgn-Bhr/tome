import { describe, expect, it } from 'vitest';
import type { Book, ReadingState } from './models';
import type { BookView } from './library';
import { buildSeries, isFinished, missingBetween, nextInSeries, nextUp, placeLabel, refLabel, seriesFromPath, seriesOf, startOfSeries } from './series';

let n = 0;
function book(path: string, extra: Partial<Book> = {}): Book {
  const id = extra.id ?? `b${++n}`;
  const title = path.split('/').pop()!.replace(/\.\w+$/, '');
  return {
    id, path, title, available: true, pageCount: 20, kind: /\.pdf$/.test(path) ? 'book' : 'comic',
    hasTextLayer: false, isTwoColumn: false, addedAt: 0, stageSource: 'even', fileSize: 1, ...extra,
  };
}
const read = (path: string) => {
  const r = seriesFromPath(path);
  return r ? [r.name, refLabel(r)] : null;
};

describe('seriesFromPath', () => {
  it('reads the usual comic file names', () => {
    expect(read('/c/Saga 012 (2014) (Digital) (Zone-Empire).cbr')).toEqual(['Saga', '#12']);
    expect(read('/c/Saga #12.cbz')).toEqual(['Saga', '#12']);
    expect(read('/c/Saga 012 - The Will (2014).cbz')).toEqual(['Saga', '#12']);
    expect(read('/c/Tide Blade v03 (2019) [Digital].cb7')).toEqual(['Tide Blade', 'Vol. 3']);
    expect(read('/c/Tide Blade, Vol. 3.cbz')).toEqual(['Tide Blade', 'Vol. 3']);
    expect(read('/c/tide_blade_vol_10.cbz')).toEqual(['Tide blade', 'Vol. 10']);
    expect(read('/c/tide-blade-vol1.cb7')).toEqual(['Tide blade', 'Vol. 1']);
    expect(read('/c/harbour-patrol-01.cbz')).toEqual(['Harbour patrol', '#1']);
    expect(read('/c/One Piece - Chapter 1001.cbz')).toEqual(['One Piece', 'Ch. 1001']);
    expect(read('/c/One Piece c1001.5.cbz')).toEqual(['One Piece', 'Ch. 1001.5']);
    expect(read('/c/Berserk v02 c010.cbz')).toEqual(['Berserk', 'Vol. 2 Ch. 10']);
    expect(read('/c/Lost Harbour 01 (of 06) (2012).cbz')).toEqual(['Lost Harbour', '#1']);
    expect(read('/c/100 Lanterns 005.cbz')).toEqual(['100 Lanterns', '#5']);
  });

  it('uses the folder when the file is only a number', () => {
    expect(read('/comics/Harbour Patrol/03.cbz')).toEqual(['Harbour Patrol', '#3']);
    expect(read('/comics/Tide Blade/Vol. 2.cbz')).toEqual(['Tide Blade', 'Vol. 2']);
    expect(read('/home/deck/Comics/03.cbz')).toBeNull();
  });

  it('tells runs from different years apart', () => {
    expect(read('/c/Night Watch (2011) 001.cbz')).toEqual(['Night Watch (2011)', '#1']);
    expect(read('/c/Night Watch v2016 001.cbz')).toEqual(['Night Watch (2016)', '#1']);
  });

  it('leaves out what is not numbered', () => {
    expect(read('/c/Lighthouse Strips.cbt')).toBeNull();
    expect(read('/c/Neon City 2049.cbz')).toBeNull();
    expect(read('/c/Lighthouse Strips (2014).cbz')).toBeNull();
  });

  it('needs the word "volume" for PDFs', () => {
    expect(read('/d/Sea Charts, Volume 2.pdf')).toEqual(['Sea Charts', 'Vol. 2']);
    expect(read('/d/report 2.pdf')).toBeNull();
    expect(read('/d/draft v02.pdf')).toBeNull();
    expect(read('/d/chapter 3.pdf')).toBeNull();
  });
});

describe('seriesOf', () => {
  it('prefers ComicInfo.xml, then the title Tome stored, then the file name', () => {
    expect(seriesOf(book('/c/x01.cbz', { series: { name: 'Tide Blade', volume: '2' } }))).toMatchObject({ name: 'Tide Blade', volume: 2, from: 'info' });
    expect(seriesOf(book('/c/x01.cbz', { title: 'Harbour Patrol #1: The Fog Signal' }))).toMatchObject({ name: 'Harbour Patrol', number: 1 });
    expect(seriesOf(book('/c/x01.cbz', { title: 'Tide Blade Vol. 1' }))).toMatchObject({ name: 'Tide Blade', volume: 1 });
    expect(seriesOf(book('/c/Tide Blade v04.cbz'))).toMatchObject({ name: 'Tide Blade', volume: 4, from: 'file' });
  });

  it('ignores papers and game manuals', () => {
    expect(seriesOf(book('/d/Sea Charts Vol 2.pdf', { kind: 'paper' }))).toBeNull();
    expect(seriesOf(book('/d/Sea Charts Vol 2.pdf', { kind: 'manual' }))).toBeNull();
  });
});

const order = (books: Book[]) => [...buildSeries(books).values()].map((s) => [s.name, s.items.map((i) => refLabel(i.ref))]);

describe('buildSeries', () => {
  it('groups files and ComicInfo.xml, in number order', () => {
    expect(
      order([book('/c/tide-blade-v10.cbz'), book('/c/Tide Blade v02.cbz'), book('/c/a.cbz', { series: { name: 'The Tide Blade', volume: '1' } }), book('/c/Saga 1.cbz')]),
    ).toEqual([['The Tide Blade', ['Vol. 1', 'Vol. 2', 'Vol. 10']]]);
  });

  it('goes by issue number when there is only one volume', () => {
    const info = (number: string) => book(`/c/${number}.cbz`, { series: { name: 'Saga', volume: '1', number } });
    expect(order([info('3'), book('/c/Saga 002.cbz'), info('1')])[0]![1]).toEqual(['Vol. 1 #1', '#2', 'Vol. 1 #3']);
  });

  it('puts loose chapters after the volumes', () => {
    expect(order([book('/c/One Piece c1001.cbz'), book('/c/One Piece v02.cbz'), book('/c/One Piece v01.cbz')])[0]![1]).toEqual(['Vol. 1', 'Vol. 2', 'Ch. 1001']);
  });

  it('is not a series when it is the same volume twice', () => {
    expect(order([book('/c/Tide Blade v01.cbz'), book('/c/Tide Blade v01.cbr')])).toEqual([]);
  });
});

describe('placeLabel', () => {
  const place = (books: Book[], id: string) => placeLabel([...buildSeries(books).values()][0], id);
  it('says "of N" only when none are missing', () => {
    const v = (i: number) => book(`/c/Tide Blade v0${i}.cbz`, { id: `p${i}` });
    expect(place([v(1), v(2), v(3)], 'p2')).toBe('Vol. 2 of 3');
    expect(place([v(1), v(2), v(5)], 'p5')).toBe('Vol. 5 · 3 of 3 in library');
    expect(place([v(1), v(2), book('/c/Tide Blade v01.cbr')], 'p2')).toBe('Vol. 2 of 2');
    expect(place([v(1), v(2), book('/c/Tide Blade c009.cbz', { id: 'c9' })], 'c9')).toBe('Ch. 9 · 3 of 3 in library');
    expect(place([book('/c/Saga 1.cbz', { id: 's1' }), book('/c/Saga 2.cbz')], 's1')).toBe('#1 of 2');
    expect(placeLabel(undefined, 'p1')).toBeNull();
  });
});

describe('what comes next', () => {
  const v1 = book('/c/Tide Blade v01.cbz', { id: 'v1' });
  const v1b = book('/c/Tide Blade v01.cbr', { id: 'v1b' });
  const v2 = book('/c/Tide Blade v02.cbz', { id: 'v2' });
  const v5 = book('/c/Tide Blade v05.cbz', { id: 'v5' });
  const map = buildSeries([v5, v2, v1b, v1]);
  const s = [...map.values()][0]!;

  it('skips other copies of the same volume and ones that are gone', () => {
    expect(nextInSeries(s, 'v1')?.id).toBe('v2');
    expect(nextInSeries(s, 'v1b')?.id).toBe('v2');
    expect(nextInSeries(s, 'v1', (id) => id !== 'v2')?.id).toBe('v5');
    expect(nextInSeries(s, 'v5')).toBeUndefined();
    expect(nextInSeries(undefined, 'v1')).toBeUndefined();
  });

  it('says what is missing in between', () => {
    const at = (b: Book) => seriesOf(b)!;
    expect(missingBetween(at(v1), at(v2))).toBeNull();
    expect(missingBetween(at(v2), at(v5))).toBe('Vol. 3–4');
    expect(missingBetween(at(book('/c/Saga 1.cbz')), at(book('/c/Saga 3.cbz')))).toBe('#2');
  });

  it('counts the last page, or the last pair, as finished', () => {
    const at = (page: number, fit: ReadingState['fit'] = 'page') => isFinished({ book: { pageCount: 20 }, state: { page, fit }, cleared: false });
    expect([at(19), at(20), at(19, 'spread'), at(18, 'spread')]).toEqual([false, true, true, false]);
    expect(isFinished({ book: { pageCount: 20 }, cleared: true })).toBe(true);
    expect(isFinished({ book: { pageCount: 0 }, cleared: false })).toBe(false);
  });

  it('starts a series at its first unopened volume', () => {
    const view = (b: Book, opened = false): BookView => ({ book: { ...b, ...(opened ? { lastOpenedAt: 5 } : {}) }, progress: 0, cleared: false });
    const pick = (views: BookView[], i: number) => startOfSeries(views[i]!, views, map).book.id;
    expect(pick([view(v5), view(v2), view(v1)], 0)).toBe('v1');
    expect(pick([view(v5), view(v2), view(v1, true), view(v1b, true)], 0)).toBe('v2');
    expect(pick([view(book('/c/Alone.cbz', { id: 'alone' }))], 0)).toBe('alone');
  });

  it('offers the next volume on Home once the last book opened is finished', () => {
    const view = (b: Book, lastOpenedAt?: number, page?: number): BookView => ({
      book: { ...b, ...(lastOpenedAt ? { lastOpenedAt } : {}) },
      ...(page ? { state: { bookId: b.id, page, scrollY: 0, zoom: 1, fit: 'page', orientation: 'landscape' } } : {}),
      progress: 0,
      cleared: false,
    });
    expect(nextUp([view(v1, 10, 20), view(v2), view(v5)], map)?.book.id).toBe('v2');
    expect(nextUp([view(v1, 10, 4), view(v2), view(v5)], map)).toBeUndefined();
    expect(nextUp([view(v1, 10, 20), view(v2, 5, 20), view(v5)], map)?.book.id).toBe('v5');
    // Another book opened since: that one is what's being read.
    expect(nextUp([view(v1, 10, 20), view(v2), view(book('/c/Other.cbz'), 20, 3)], map)).toBeUndefined();
  });
});
