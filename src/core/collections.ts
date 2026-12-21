// Collections (spec §7.8): user shelves plus read-only smart ones.

import type { Book, BookId, Collection } from './models';
import { gameManual, systemName } from './manuals';
import { buildSeries } from './series';

export const NAME_MAX = 40;

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/**
 * Smart collections are computed, never stored; their ids start with "smart:".
 * Papers, Books, Comics, one shelf per series in reading order (core/series.ts), then one
 * "Game manuals · <system>" shelf per ES-DE system. Series and systems go by name.
 */
export function smartCollections(books: readonly Book[]): Collection[] {
  const sorted = [...books].sort((a, b) => byName(a.title, b.title));
  const bySystem = new Map<string, BookId[]>();
  for (const b of sorted) {
    if (b.kind !== 'manual') continue;
    const name = systemName(gameManual(b.path)?.system ?? 'other');
    bySystem.set(name, [...(bySystem.get(name) ?? []), b.id]);
  }
  return [
    { id: 'smart:papers', name: 'Papers', smart: 'papers', bookIds: sorted.filter((b) => b.kind === 'paper').map((b) => b.id) },
    { id: 'smart:books', name: 'Books', smart: 'books', bookIds: sorted.filter((b) => b.kind === 'book').map((b) => b.id) },
    { id: 'smart:comics', name: 'Comics', smart: 'comics', bookIds: sorted.filter((b) => b.kind === 'comic').map((b) => b.id) },
    ...[...buildSeries(sorted).values()].map((s): Collection => ({ id: `smart:series:${s.key}`, name: s.name, smart: 'series', bookIds: s.items.map((x) => x.id) })),
    ...[...bySystem.keys()].sort(byName).map(
      (name): Collection => ({ id: `smart:manuals:${name}`, name: `Game manuals · ${name}`, smart: 'manuals', bookIds: bySystem.get(name)! }),
    ),
  ];
}

export const isSmart = (c: Collection): boolean => c.smart !== undefined;

/** Add the book if missing, remove it if present. New books go first. */
export function toggleBook(c: Collection, bookId: BookId): Collection {
  return c.bookIds.includes(bookId) ? { ...c, bookIds: c.bookIds.filter((id) => id !== bookId) } : { ...c, bookIds: [bookId, ...c.bookIds] };
}

/** Trim, collapse spaces and cap the length; empty means invalid. */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** Drop ids of books that are no longer in the library. */
export function visibleBooks(c: Collection, known: ReadonlySet<BookId>): BookId[] {
  return c.bookIds.filter((id) => known.has(id));
}
