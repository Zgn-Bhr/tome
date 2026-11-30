// Highlights (owner's request; the spec's §2 listed them as a non-goal): words
// on a page, the word under the cursor, a selection between two words, and the
// boxes that draw it. Everything is in page units at scale 1, y down.
// Pure, so the rules are unit-tested; pdf/words.ts reads the words.

import type { Box } from './layout/box';
import type { BookId } from './models';

export interface PageWord {
  text: string;
  box: Box;
}

export interface Highlight {
  id: string;
  bookId: BookId;
  page: number;
  /** One box per line of the selection, in page units. */
  rects: Box[];
  text: string;
  createdAt: number;
}

/**
 * Split one run of text (a pdf.js item) into words. With `measure` (the
 * natural width of a piece of text in the run's font), words keep their real
 * widths and a justified line's extra width goes to the spaces, as justification
 * does. Without it, the width is shared out by character count.
 */
export function splitRun(str: string, box: Box, measure?: (text: string) => number): PageWord[] {
  if (!str.length) return [];
  const width = box.x1 - box.x0;
  const tokens = str.match(/\s+|\S+/g) ?? [];
  const natural = measure ? tokens.map(measure) : tokens.map((t) => t.length);
  const total = natural.reduce((a, b) => a + b, 0);
  if (total <= 0) return [];
  const spaces = tokens.filter((t) => !t.trim()).length;
  // Wider than its natural width with spaces to stretch: justified. Otherwise scale evenly.
  const justify = !!measure && spaces > 0 && width > total;
  const scale = justify ? 1 : width / total;
  const extra = justify ? (width - total) / spaces : 0;
  const out: PageWord[] = [];
  let x = box.x0;
  tokens.forEach((t, i) => {
    const space = !t.trim();
    const w = natural[i]! * scale + (space ? extra : 0);
    if (!space) out.push({ text: t, box: { x0: x, y0: box.y0, x1: x + w, y1: box.y1 } });
    x += w;
  });
  return out;
}

const height = (b: Box) => b.y1 - b.y0;
/** Share of the shorter box's height that the two boxes overlap vertically. */
function vOverlap(a: Box, b: Box): number {
  const o = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return o / Math.max(1e-6, Math.min(height(a), height(b)));
}

/**
 * The word at `p`: one whose box (padded a little) holds it; else the nearest
 * word on the same line; else, with `nearest`, the closest word anywhere
 * (used while dragging past the end of a line or off the text).
 */
export function wordAt(words: readonly PageWord[], p: { x: number; y: number }, nearest = false): number | null {
  if (!words.length) return null;
  const pad = 2;
  let best: number | null = null;
  let bestD = Infinity;
  for (const [i, w] of words.entries()) {
    const b = w.box;
    if (p.x >= b.x0 - pad && p.x <= b.x1 + pad && p.y >= b.y0 - pad && p.y <= b.y1 + pad) return i;
    // Same line: the point is within the word's vertical span (with half a line of slack).
    const slack = height(b) / 2;
    if (p.y >= b.y0 - slack && p.y <= b.y1 + slack) {
      const dx = p.x < b.x0 ? b.x0 - p.x : p.x - b.x1;
      if (dx < bestD) {
        bestD = dx;
        best = i;
      }
    }
  }
  // Beside a line counts up to a few word-heights away; farther is empty space.
  if (best !== null && bestD <= height(words[best]!.box) * 4) return best;
  if (!nearest) return null;
  for (const [i, w] of words.entries()) {
    const b = w.box;
    const dx = p.x < b.x0 ? b.x0 - p.x : p.x > b.x1 ? p.x - b.x1 : 0;
    const dy = p.y < b.y0 ? b.y0 - p.y : p.y > b.y1 ? p.y - b.y1 : 0;
    const d = Math.hypot(dx, dy * 2); // lines matter more than columns
    if (d < bestD || best === null) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Words `a`…`b` in reading order, whichever came first. */
export function range(a: number, b: number): [number, number] {
  return a <= b ? [a, b] : [b, a];
}

/** One box per line for words `from`…`to`: neighbours on the same line merge. */
export function selectionRects(words: readonly PageWord[], from: number, to: number): Box[] {
  const rects: Box[] = [];
  for (let i = from; i <= to; i++) {
    const w = words[i];
    if (!w) continue;
    const last = rects[rects.length - 1];
    if (last && vOverlap(last, w.box) >= 0.5 && w.box.x0 >= last.x0 - height(w.box)) {
      rects[rects.length - 1] = { x0: Math.min(last.x0, w.box.x0), y0: Math.min(last.y0, w.box.y0), x1: Math.max(last.x1, w.box.x1), y1: Math.max(last.y1, w.box.y1) };
    } else rects.push({ ...w.box });
  }
  return rects;
}

/** The selected text, words joined by spaces; a word broken by a hyphen at a line end is rejoined. */
export function selectionText(words: readonly PageWord[], from: number, to: number): string {
  let out = '';
  for (let i = from; i <= to; i++) {
    const w = words[i];
    if (!w) continue;
    const prev = words[i - 1];
    if (!out) out = w.text;
    else if (prev && /[a-z]-$/i.test(prev.text) && vOverlap(prev.box, w.box) < 0.5 && /^[a-z]/.test(w.text)) out = out.slice(0, -1) + w.text;
    else out += ` ${w.text}`;
  }
  return out;
}

/** The highlight on `page` under `p`, if any (the newest wins where they overlap). */
export function highlightAt(list: readonly Highlight[], page: number, p: { x: number; y: number }): Highlight | null {
  const pad = 1.5;
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i]!;
    if (h.page !== page) continue;
    if (h.rects.some((r) => p.x >= r.x0 - pad && p.x <= r.x1 + pad && p.y >= r.y0 - pad && p.y <= r.y1 + pad)) return h;
  }
  return null;
}

/** For lists: the text cut to `max` characters at a word boundary. */
export function excerpt(text: string, max = 90): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,.;:!?-]+$/, '')}…`;
}
