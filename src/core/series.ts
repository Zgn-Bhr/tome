// Series (owner's request): which books belong together, in what order, and
// what comes next. Read from ComicInfo.xml where a comic has it, else from the
// title Tome stored or the file name, so a library indexed before series
// existed needs no re-indexing. Pure, so the rules are unit-tested.

import type { Book, BookId, ReadingState } from './models';
import { isComicPath } from './comics';
import type { BookView } from './library';

/** A book's place in a series. At least one of `volume` and `number`, unless ComicInfo.xml names only the series. */
export interface SeriesRef {
  key: string;
  name: string;
  volume?: number;
  number?: number;
  /** `number` is a chapter rather than an issue. */
  chapter?: boolean;
  /** Where it came from: names from ComicInfo.xml win over names from files. */
  from: 'info' | 'file';
}

export interface SeriesItem {
  id: BookId;
  ref: SeriesRef;
}

export interface Series {
  key: string;
  name: string;
  /** In reading order. */
  items: SeriesItem[];
}

const YEAR_MIN = 1900;
const YEAR_MAX = 2099;
const isYear = (n: number): boolean => Number.isInteger(n) && n >= YEAR_MIN && n <= YEAR_MAX;

/** Folders that hold comics rather than name a series ("Comics/01.cbz" says nothing). */
const PLAIN_FOLDERS = new Set(['comics', 'comic', 'manga', 'mangas', 'books', 'ebooks', 'documents', 'downloads', 'library', 'cbz', 'cbr', 'pdf', 'pdfs', 'home', 'media', 'reading']);

/** Same series however it's written: case, accents, punctuation and a leading "The" don't matter. */
export function seriesKey(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/^\s*the\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const cleanName = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s\-–—:,.#]+|[\s\-–—:,.#]+$/g, '').trim();
const capitalised = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function ref(name: string, pos: { volume?: number; number?: number; chapter?: boolean }, from: SeriesRef['from']): SeriesRef | null {
  let n = cleanName(name);
  let volume = pos.volume;
  // "Volume 2016" is the run that started in 2016, not the 2016th volume.
  if (volume !== undefined && isYear(volume)) {
    if (!n.includes(String(volume))) n = `${n} (${volume})`;
    volume = undefined;
  }
  const key = seriesKey(n);
  if (!key) return null;
  return {
    key,
    name: capitalised(n),
    ...(volume !== undefined ? { volume } : {}),
    ...(pos.number !== undefined ? { number: pos.number } : {}),
    ...(pos.chapter && pos.number !== undefined ? { chapter: true } : {}),
    from,
  };
}

const toNumber = (s: string | undefined): number | undefined => {
  const m = /^\s*(\d+(?:\.\d+)?)/.exec(s ?? '');
  return m ? Number(m[1]) : undefined;
};

/** The titles comicTitle() writes: "Saga #12: The Will", "Tide Blade Vol. 1". */
function fromTitle(title: string): SeriesRef | null {
  const m = /^(.+?)\s+(?:Vol\. (\d+(?:\.\d+)?)|#(\d+(?:\.\d+)?))(?:: .*)?$/.exec(title);
  if (!m) return null;
  return ref(m[1]!, { ...(m[2] ? { volume: Number(m[2]) } : {}), ...(m[3] ? { number: Number(m[3]) } : {}) }, 'info');
}

const VOLUME_WORD = /(?:^|[\s\-(])(?:volume|vol|tome|tomo|band)(?=[\s.\d])[\s.]*(\d+(?:\.\d+)?)(?![\d.]*\p{L})/iu;
const VOLUME_SHORT = /(?:^|\s)v(\d+(?:\.\d+)?)(?=\s|$|-)/i;
const CHAPTER = /(?:^|\s)(?:(?:chapter|chap|ch)\b[\s.]*|c(?=\d{2}))(\d+(?:\.\d+)?)(?=\s|$|-)/i;
const ISSUE = /#\s*(\d+(?:\.\d+)?)/;
/** A bare number at the end, or before " - Title" or "(2014)". */
const BARE = /(?:^|\s)(\d{1,4}(?:\.\d+)?)(?=\s*$|\s+[-–—]\s|\s*\(\d{4}\))/g;

/**
 * Series and number from a file name: "Saga 012 (2014).cbz", "Tide Blade v03.cb7",
 * "One Piece - Chapter 1001.cbz", or "03.cbz" in a folder named after the series.
 * PDFs need the word: "Volume 2" or "Vol. 2", since "report 2.pdf" isn't a series.
 */
export function seriesFromPath(path: string): SeriesRef | null {
  const comic = isComicPath(path);
  const parts = path.split(/[\\/]/);
  let s = (parts.pop() ?? '').replace(/\.(pdf|cbz|cbr|cb7|cbt)$/i, '').replace(/_+/g, ' ');
  if (!/\s/.test(s)) s = s.replace(/-+/g, ' ').replace(/\.(?!\d)|(?<!\d)\./g, ' ');
  // Scan and release tags go; a year stays, because it can tell two runs apart.
  s = s
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/\((?!\d{4}\))[^)]*\)/g, ' ')
    .replace(/\b(\d+)\s+of\s+\d+\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  let first = s.length;
  const take = (m: RegExpExecArray | null): number | undefined => {
    if (!m) return undefined;
    first = Math.min(first, m.index);
    return Number(m[1]);
  };
  const volume = take(VOLUME_WORD.exec(s) ?? (comic ? VOLUME_SHORT.exec(s) : null));
  const chapter = comic ? take(CHAPTER.exec(s)) : undefined;
  let number = chapter ?? take(ISSUE.exec(s));
  if (comic && number === undefined && (volume === undefined || isYear(volume))) {
    for (const m of s.matchAll(BARE)) {
      if (isYear(Number(m[1]))) continue; // "Blade Runner 2049"
      number = take(m as RegExpExecArray);
      break;
    }
  }
  if (volume === undefined && number === undefined) return null;

  let name = s.slice(0, first);
  if (!seriesKey(name.replace(/\(\d{4}\)/g, ''))) {
    const folder = (parts.pop() ?? '').replace(/_+/g, ' ');
    if (PLAIN_FOLDERS.has(folder.trim().toLowerCase())) return null;
    name = folder;
  }
  return ref(name, { ...(volume !== undefined ? { volume } : {}), ...(number !== undefined ? { number } : {}), chapter: chapter !== undefined }, 'file');
}

const cache = new WeakMap<Book, SeriesRef | null>();

/** Where a book sits in a series, or null. Papers and game manuals never do. */
export function seriesOf(book: Book): SeriesRef | null {
  const known = cache.get(book);
  if (known !== undefined) return known;
  let r: SeriesRef | null = null;
  if (book.kind === 'comic' && book.series) {
    const volume = toNumber(book.series.volume);
    const number = toNumber(book.series.number);
    r = ref(book.series.name, { ...(volume ? { volume } : {}), ...(number !== undefined ? { number } : {}) }, 'info');
  } else if (book.kind === 'comic') r = fromTitle(book.title) ?? seriesFromPath(book.path);
  else if (book.kind === 'book') r = seriesFromPath(book.path);
  cache.set(book, r);
  return r;
}

/** Negative, zero (the same volume twice, say as CBZ and CBR) or positive. */
function compareRefs(a: SeriesRef, b: SeriesRef, byNumber: boolean): number {
  const end = Number.MAX_SAFE_INTEGER;
  if (!byNumber) {
    // Volumes first, then loose chapters that aren't collected yet.
    const v = (a.volume ?? end) - (b.volume ?? end);
    if (v) return v;
  }
  return (a.number ?? (a.volume !== undefined ? -1 : end)) - (b.number ?? (b.volume !== undefined ? -1 : end));
}

/** One volume number (or none) and every book numbered: the numbers alone give the order. */
function numbersOnly(refs: readonly SeriesRef[]): boolean {
  return refs.every((r) => r.number !== undefined) && new Set(refs.flatMap((r) => (r.volume !== undefined ? [r.volume] : []))).size <= 1;
}

/** Every series with at least two different books in it, by name. */
export function buildSeries(books: readonly Book[]): Map<string, Series> {
  const groups = new Map<string, { book: Book; ref: SeriesRef }[]>();
  for (const book of books) {
    const r = seriesOf(book);
    if (!r) continue;
    const g = groups.get(r.key);
    if (g) g.push({ book, ref: r });
    else groups.set(r.key, [{ book, ref: r }]);
  }
  const out: Series[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const refs = list.map((x) => x.ref);
    const byNumber = numbersOnly(refs);
    const sorted = [...list].sort((a, b) => compareRefs(a.ref, b.ref, byNumber) || byTitle(a.book.title, b.book.title));
    const numbered = refs.filter((r) => r.volume !== undefined || r.number !== undefined);
    const distinct = new Set(numbered.map((r) => `${byNumber ? '' : (r.volume ?? '')}|${r.number ?? ''}`)).size + (refs.length - numbered.length);
    if (distinct < 2) continue;
    out.push({ key, name: (refs.find((r) => r.from === 'info') ?? refs[0]!).name, items: sorted.map((x) => ({ id: x.book.id, ref: x.ref })) });
  }
  return new Map(out.sort((a, b) => byTitle(a.name, b.name)).map((s) => [s.key, s]));
}

const byTitle = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** "Vol. 3", "#12", "Ch. 1001", "Vol. 2 #5"; empty when the series has no numbers. */
export function refLabel(r: SeriesRef): string {
  const n = r.number !== undefined ? `${r.chapter ? 'Ch. ' : '#'}${r.number}` : '';
  return [r.volume !== undefined ? `Vol. ${r.volume}` : '', n].filter(Boolean).join(' ');
}

/** The book after `id` that `ok` accepts, skipping other copies of the same volume. */
export function nextInSeries(series: Series | undefined, id: BookId, ok: (id: BookId) => boolean = () => true): SeriesItem | undefined {
  if (!series) return undefined;
  const at = series.items.findIndex((x) => x.id === id);
  if (at < 0) return undefined;
  const cur = series.items[at]!.ref;
  const label = refLabel(cur);
  return series.items.slice(at + 1).find((x) => (!label || refLabel(x.ref) !== label) && ok(x.id));
}

/** What's missing between two neighbours: "Vol. 2", "#4–6", or null when nothing is. */
export function missingBetween(a: SeriesRef, b: SeriesRef): string | null {
  const gap = (x: number | undefined, y: number | undefined, prefix: string): string | null => {
    if (x === undefined || y === undefined || !Number.isInteger(x) || !Number.isInteger(y) || y - x < 2) return null;
    return y - x === 2 ? `${prefix}${x + 1}` : `${prefix}${x + 1}–${y - 1}`;
  };
  if (a.volume !== b.volume) return a.number === undefined && b.number === undefined ? gap(a.volume, b.volume, 'Vol. ') : null;
  return !!a.chapter === !!b.chapter ? gap(a.number, b.number, a.chapter ? 'Ch. ' : '#') : null;
}

/** Read to the end: cleared, or left on the last page (or the last pair in Two pages). */
export function isFinished(v: { book: Pick<Book, 'pageCount'>; state?: Pick<ReadingState, 'page' | 'fit'>; cleared: boolean }): boolean {
  if (v.cleared) return true;
  const n = v.book.pageCount;
  if (!v.state || n <= 0) return false;
  return v.state.page >= n - (v.state.fit === 'spread' && n > 1 ? 1 : 0);
}

/** Home: the last book opened is finished, and its series goes on with one that isn't. */
export function nextUp(views: readonly BookView[], series: ReadonlyMap<string, Series>): BookView | undefined {
  let latest: BookView | undefined;
  for (const v of views) {
    if (!v.book.available || v.book.lastOpenedAt === undefined || v.book.kind === 'manual') continue;
    if (!latest || v.book.lastOpenedAt > latest.book.lastOpenedAt!) latest = v;
  }
  if (!latest || !isFinished(latest)) return undefined;
  const r = seriesOf(latest.book);
  if (!r) return undefined;
  const byId = new Map(views.map((v) => [v.book.id, v]));
  const next = nextInSeries(series.get(r.key), latest.book.id, (id) => {
    const v = byId.get(id);
    return !!v && v.book.available && !isFinished(v);
  });
  return next ? byId.get(next.id) : undefined;
}

/** Home: a book to start is the first unopened volume of its series, not the one added last. */
export function startOfSeries(v: BookView, views: readonly BookView[], series: ReadonlyMap<string, Series>): BookView {
  const r = seriesOf(v.book);
  const s = r ? series.get(r.key) : undefined;
  if (!s) return v;
  const byId = new Map(views.map((x) => [x.book.id, x]));
  for (const item of s.items) {
    const x = byId.get(item.id);
    if (x?.book.available && x.book.lastOpenedAt === undefined && !x.cleared) return x;
  }
  return v;
}

/**
 * A book's place, for labels: "Vol. 3 of 12" when the library has every one
 * from 1 up, else "Vol. 3 · 2 of 5 in library".
 */
export function placeLabel(series: Series | undefined, id: BookId): string | null {
  const item = series?.items.find((x) => x.id === id);
  if (!series || !item) return null;
  const label = refLabel(item.ref);
  // Copies of one volume (CBZ and CBR) share a place; books without a number each have their own.
  const places = [...new Set(series.items.map((x) => refLabel(x.ref) || x.id))];
  const whole = series.items.every(({ ref: r }) => (item.ref.volume !== undefined ? r.volume !== undefined && r.number === undefined : r.volume === undefined && !!r.chapter === !!item.ref.chapter));
  const values = places.length === new Set(series.items.map((x) => x.ref.volume ?? x.ref.number)).size ? series.items.map((x) => x.ref.volume ?? x.ref.number ?? 0) : [];
  const complete = whole && values.length > 0 && values.every((v) => Number.isInteger(v) && v >= 1 && v <= places.length);
  if (label && complete) return `${label} of ${places.length}`;
  return [label, `${places.indexOf(label || id) + 1} of ${places.length} in library`].filter(Boolean).join(' · ');
}
