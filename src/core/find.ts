// Find in a book (owner's request): matching a query against the words of a
// page, and the bit of text shown for each match. Case, accents, ligatures and
// punctuation don't matter; words broken by a hyphen at a line end are whole
// again. Pure, so it's unit-tested; pdf/find.ts reads the pages.

import type { PageWord } from './highlights';

/** One page, ready to search. Word numbers are those of pdf/words.ts, so matches can be drawn. */
export interface PageIndex {
  page: number;
  words: readonly PageWord[];
  /** The page's words, folded and joined. */
  text: string;
  /** Where each word starts in `text`. */
  starts: readonly number[];
}

export interface FindMatch {
  page: number;
  /** First and last word. */
  from: number;
  to: number;
  /** Top left of the first word, in page units. */
  x: number;
  y: number;
  before: string;
  match: string;
  after: string;
}

/** Searching stops here; a query this common needs another word. */
export const FIND_MAX = 500;
const SNIPPET_BEFORE = 28;
const SNIPPET_AFTER = 60;

/** Letters and digits only, lower case, no accents; points and commas stay inside numbers. */
export function fold(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/ı/g, 'i')
    .replace(/(?<=\d)([.,])(?=\d)|[^\p{L}\p{N}]+/gu, (_, point?: string) => point ?? '');
}

export function foldQuery(q: string): string {
  return q.split(/\s+/).map(fold).filter(Boolean).join(' ');
}

/** Why a query can't be searched, or null. One letter is only enough in scripts where it can be a word. */
export function queryError(q: string): string | null {
  const f = foldQuery(q);
  if (!f) return 'Type a word first';
  return f.length < 2 && /^[a-z0-9]$/.test(f) ? 'Type at least 2 letters' : null;
}

/** Do these two neighbours belong to one word? */
function joined(a: PageWord, b: PageWord): boolean {
  const h = Math.min(a.box.y1 - a.box.y0, b.box.y1 - b.box.y0);
  const sameLine = Math.min(a.box.y1, b.box.y1) - Math.max(a.box.y0, b.box.y0) >= h * 0.5;
  if (sameLine) {
    // Two pieces of text set against each other: "T" + "he", or a change of font inside a word.
    const gap = b.box.x0 - a.box.x1;
    return gap < h * 0.1 && gap > -h * 0.5;
  }
  return /\p{L}[-\u00AD\u2010]$/u.test(a.text) && /^\p{Ll}/u.test(b.text);
}

export function indexPage(page: number, words: readonly PageWord[]): PageIndex {
  let text = '';
  const starts: number[] = [];
  words.forEach((w, i) => {
    const f = fold(w.text);
    if (f && text && !text.endsWith(' ') && !joined(words[i - 1]!, w)) text += ' ';
    starts.push(text.length);
    text += f;
  });
  return { page, words, text, starts };
}

/** The word that holds position `at` of the text. */
function wordOf(ix: PageIndex, at: number): number {
  let lo = 0;
  let hi = ix.starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ix.starts[mid]! <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Words `from`…`to` as they read on the page. */
function readable(ix: PageIndex, from: number, to: number): string {
  let out = '';
  for (let i = from; i <= to; i++) {
    const w = ix.words[i]!;
    const prev = ix.words[i - 1];
    if (i > from && prev && joined(prev, w)) out = out.replace(/[-\u00AD\u2010]$/, w.box.y0 >= prev.box.y1 - (prev.box.y1 - prev.box.y0) / 2 ? '' : '$&') + w.text;
    else out += (out ? ' ' : '') + w.text;
  }
  return out;
}

/** Every match of a folded query on the page, top to bottom as the text runs. */
export function findInPage(ix: PageIndex, folded: string, max = FIND_MAX): FindMatch[] {
  const out: FindMatch[] = [];
  if (!folded) return out;
  let last = -1;
  for (let at = ix.text.indexOf(folded); at >= 0 && out.length < max; at = ix.text.indexOf(folded, at + folded.length)) {
    const from = wordOf(ix, at);
    const to = wordOf(ix, at + folded.length - 1);
    if (from === last) continue; // twice in one word: one match
    last = from;
    const w = ix.words[from]!;
    let a = from;
    while (a > 0 && readable(ix, a - 1, from - 1).length <= SNIPPET_BEFORE) a--;
    let b = to;
    while (b < ix.words.length - 1 && readable(ix, to + 1, b + 1).length <= SNIPPET_AFTER) b++;
    out.push({
      page: ix.page,
      from,
      to,
      x: w.box.x0,
      y: w.box.y0,
      before: a < from ? `${a > 0 ? '…' : ''}${readable(ix, a, from - 1)}` : '',
      match: readable(ix, from, to),
      after: b > to ? `${readable(ix, to + 1, b)}${b < ix.words.length - 1 ? '…' : ''}` : '',
    });
  }
  return out;
}

/** The first match on or after `page` (where the reader is), else the first one. */
export function nearestMatch(matches: readonly FindMatch[], page: number): number {
  const i = matches.findIndex((m) => m.page >= page);
  return i < 0 ? 0 : i;
}

/**
 * The match one step away, or null when there's none that way yet. From a match
 * on a page being shown it's simply the next one; after turning pages it's the
 * nearest from there. `wrap` (the whole book has been searched): goes round.
 */
export function stepMatch(matches: readonly FindMatch[], at: number | null, d: -1 | 1, shown: readonly number[], wrap: boolean): number | null {
  if (!matches.length) return null;
  const first = Math.min(...shown);
  const last = Math.max(...shown);
  const here = at !== null && matches[at] && matches[at].page >= first && matches[at].page <= last;
  let next: number;
  if (here) next = at + d;
  else if (d > 0) {
    next = matches.findIndex((m) => m.page >= first);
    if (next < 0) next = matches.length;
  } else next = matches.findLastIndex((m) => m.page <= last);
  if (next >= 0 && next < matches.length) return next;
  if (!wrap) return null;
  return next < 0 ? matches.length - 1 : 0;
}
