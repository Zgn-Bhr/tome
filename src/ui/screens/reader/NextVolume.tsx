// The end of a volume (owner's request): turning past the last page offers the
// next one in the series, saying so when there's a gap in between.

import { isFinished, missingBetween, placeLabel, refLabel, seriesOf, type SeriesItem } from '../../../core/series';
import type { Book } from '../../../core/models';
import { carryView } from '../../actions';
import { useInput } from '../../input/InputProvider';
import { useNav } from '../../nav';
import { useApp, useLedgerFacts, useSeries } from '../../store';
import { C } from '../../tokens';
import { Cover } from '../../components/Cover';
import { Eyebrow } from '../../components/Game';
import { Dialog } from '../../components/Overlay';

/** The next volume and what to say about it, or null. */
export function useNextVolume(bookId: string): { book: Book; place: string | null; missing: string | null } | null {
  const { series, next } = useSeries(bookId);
  const from = useApp((s) => s.books[bookId]);
  const book = useApp((s) => (next ? s.books[next.id] : undefined));
  if (!series || !next || !book || !from) return null;
  return { book, place: placeLabel(series, next.id), missing: gap(from, next) };
}

function gap(from: Book, next: SeriesItem): string | null {
  const a = seriesOf(from);
  const m = a ? missingBetween(a, next.ref) : null;
  return m ? `${m} isn't in your library` : null;
}

/** Opens the next volume in place of this screen, from page 1 if it was finished before. */
export function useOpenNext(bookId: string): (next: Book, rtl: boolean) => void {
  const nav = useNav();
  const game = useLedgerFacts();
  const states = useApp((s) => s.states);
  return (next, rtl) => {
    const state = states[next.id];
    const again = isFinished({ book: next, cleared: game.clearedBooks.has(next.id), ...(state ? { state } : {}) });
    carryView(bookId, next.id, rtl);
    nav.replace({ name: 'reader', bookId: next.id, ...(again ? { jumpTo: 1 } : {}) });
  };
}

/** Cover, title and place of the next volume; used here and on Session complete. */
export function NextVolumeCard({ next, eyebrow }: { next: NonNullable<ReturnType<typeof useNextVolume>>; eyebrow?: string }) {
  const { book, place, missing } = next;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
      <Cover book={book} width={60} height={84} radius={6} lift={false} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
        {eyebrow ? <Eyebrow size={12}>{eyebrow}</Eyebrow> : null}
        <span className="clamp2" style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.25 }}>
          {book.title}
        </span>
        <span style={{ fontSize: 13, color: C.textMuted }}>{[place, book.pageCount ? `${book.pageCount} pages` : null].filter(Boolean).join(' · ')}</span>
        {missing ? <span style={{ fontSize: 13, color: C.goldText }}>{missing}</span> : null}
      </div>
    </div>
  );
}

export function NextVolumeDialog({ bookId, rtl, onClose }: { bookId: string; rtl: boolean; onClose: () => void }) {
  const openNext = useOpenNext(bookId);
  const next = useNextVolume(bookId);
  const book = useApp((s) => s.books[bookId]);
  const ref = book ? seriesOf(book) : null;
  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (e.action === 'confirm' && next) openNext(next.book, rtl);
      else if (e.action === 'back') onClose();
    },
  });
  if (!next) return null;
  return (
    <Dialog
      title={`End of ${(ref && refLabel(ref)) || 'this book'}`}
      width={520}
      prompts={[
        { glyphs: ['A'], label: 'Read next' },
        { glyphs: ['B'], label: 'Stay here' },
      ]}
    >
      <NextVolumeCard next={next} eyebrow="Next in series" />
    </Dialog>
  );
}
