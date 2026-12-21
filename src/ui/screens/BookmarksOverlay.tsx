// Bookmarks and highlights of one book (§7.8, plus highlights): A jump, X delete,
// B close. One list, by page; a highlight shows its text. Page thumbnails come later.

import { useMemo } from 'react';
import { columnGraph } from '../../core/input/focus';
import { excerpt } from '../../core/highlights';
import { stageForPage, stageTitle } from '../../core/stages/derive';
import { removeBookmark, removeHighlight } from '../actions';
import { useInput } from '../input/InputProvider';
import { useFocus } from '../focus/useFocus';
import { useApp } from '../store';
import { C } from '../tokens';
import { Dialog, MenuList, type MenuRow } from '../components/Overlay';

const EMPTY: never[] = [];
/** Rows shown at once; the window follows the focus. */
const VISIBLE = 7;

interface Mark {
  id: string;
  kind: 'bookmark' | 'highlight';
  page: number;
  /** Highlights: where on the page (page units), to scroll it into view. */
  y?: number;
  x?: number;
  row: MenuRow;
}

export function BookmarksOverlay({
  bookId,
  onJump,
  onClose,
}: {
  bookId: string;
  onJump: (page: number, y?: number, x?: number) => void;
  onClose: () => void;
}) {
  const bookmarks = useApp((s) => s.bookmarks[bookId]) ?? EMPTY;
  const highlights = useApp((s) => s.highlights[bookId]) ?? EMPTY;
  const stages = useApp((s) => s.stages[bookId]) ?? EMPTY;
  const marks = useMemo(() => {
    const stageHint = (page: number) => {
      const st = stageForPage(stages, page);
      return st ? ` · Stage ${st.index + 1} · ${stageTitle(st)}` : '';
    };
    const list: Mark[] = [
      ...bookmarks.map((b): Mark => ({ id: b.id, kind: 'bookmark', page: b.page, row: { id: b.id, label: `Page ${b.page}`, hint: `Bookmark${stageHint(b.page)}` } })),
      ...highlights.map(
        (h): Mark => ({
          id: h.id,
          kind: 'highlight',
          page: h.page,
          y: h.rects[0]?.y0,
          x: h.rects[0]?.x0,
          row: { id: h.id, label: `“${excerpt(h.text, 70)}”`, hint: `Highlight · page ${h.page}${stageHint(h.page)}` },
        }),
      ),
    ];
    // By page; on one page the bookmark first, then highlights top to bottom.
    return list.sort((a, b) => a.page - b.page || Number(a.kind === 'highlight') - Number(b.kind === 'highlight') || (a.y ?? 0) - (b.y ?? 0));
  }, [bookmarks, highlights, stages]);
  const ids = useMemo(() => marks.map((m) => m.id), [marks]);
  const graph = useMemo(() => columnGraph(ids), [ids]);
  const { focused, navigate } = useFocus(`marks:${bookId}`, graph, ids[0]);
  const at = Math.max(0, ids.indexOf(focused));
  const current = marks[at];
  const start = Math.max(0, Math.min(at - Math.floor(VISIBLE / 2), marks.length - VISIBLE));

  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (navigate(e.action)) return;
      if (e.action === 'confirm' && current) onJump(current.page, current.y, current.x);
      if (e.action === 'secondary' && current) void (current.kind === 'bookmark' ? removeBookmark(bookId, current.id) : removeHighlight(bookId, current.id));
      if (e.action === 'back') onClose();
    },
  });

  return (
    <Dialog
      title={highlights.length ? 'Bookmarks & highlights' : 'Bookmarks'}
      width={620}
      prompts={[
        ...(current
          ? [
              { glyphs: ['A' as const], label: 'Jump' },
              { glyphs: ['X' as const], label: 'Delete' },
            ]
          : []),
        { glyphs: ['B'], label: 'Close' },
      ]}
    >
      {marks.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {marks.length > VISIBLE ? (
            <span style={{ fontSize: 12, color: C.textDim }}>
              {at + 1} of {marks.length}
            </span>
          ) : null}
          <MenuList rows={marks.slice(start, start + VISIBLE).map((m) => m.row)} focused={focused} />
        </div>
      ) : (
        <span style={{ fontSize: 15, color: C.textMuted }}>
          Nothing yet. Press X while reading to bookmark a page. To highlight, touch the right trackpad, hold R2 and move over the text, then press A.
        </span>
      )}
    </Dialog>
  );
}
