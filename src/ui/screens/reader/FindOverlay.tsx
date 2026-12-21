// Find in this book (owner's request): the list of matches, by page, filling up
// while the book is searched. A goes to one, Y searches for something else.

import { useMemo, useRef, useState } from 'react';
import { FIND_MAX, nearestMatch, type FindMatch } from '../../../core/find';
import { excerpt } from '../../../core/highlights';
import type { Stage } from '../../../core/models';
import { stageForPage, stageTitle } from '../../../core/stages/derive';
import { useInput } from '../../input/InputProvider';
import { Dialog, MenuList, type MenuRow } from '../../components/Overlay';
import type { Prompt } from '../../components/Glyph';
import { C } from '../../tokens';

/** Rows shown at once; the window follows the focus and L1/R1 move by this many. */
const VISIBLE = 7;

const count = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`;

export function FindOverlay({
  query,
  matches,
  scanned,
  pageCount,
  done,
  capped,
  current,
  page,
  stages,
  backTo,
  onJump,
  onNew,
  onBackTo,
  onClose,
}: {
  query: string;
  matches: readonly FindMatch[];
  scanned: number;
  pageCount: number;
  done: boolean;
  capped: boolean;
  /** The match the reader is at, if it went to one. */
  current: number | null;
  /** The page being read: the list starts at the nearest match from there. */
  page: number;
  stages: Stage[];
  /** Where the reader was before the search, when that's another page. */
  backTo: number | null;
  onJump: (i: number) => void;
  onNew: () => void;
  onBackTo: () => void;
  onClose: () => void;
}) {
  // Until the D-pad moves, the focus is the nearest match found so far.
  const [picked, setPicked] = useState<number | null>(current);
  const at = Math.min(picked ?? nearestMatch(matches, page), Math.max(0, matches.length - 1));
  const atRef = useRef(at);
  atRef.current = at;
  const move = (d: number) => {
    if (!matches.length) return;
    const next = Math.max(0, Math.min(matches.length - 1, atRef.current + d));
    atRef.current = next;
    setPicked(next);
  };

  useInput({
    context: 'overlay',
    onAction: (e) => {
      switch (e.action) {
        case 'nav_up':
          return move(-1);
        case 'nav_down':
          return move(1);
        case 'tab_prev':
          return move(-VISIBLE);
        case 'tab_next':
          return move(VISIBLE);
        case 'confirm':
          return matches[atRef.current] ? onJump(atRef.current) : undefined;
        case 'secondary':
          return backTo !== null ? onBackTo() : undefined;
        case 'tertiary':
          return onNew();
        case 'back':
          return onClose();
      }
    },
  });

  const start = Math.max(0, Math.min(at - Math.floor(VISIBLE / 2), matches.length - VISIBLE));
  const rows = useMemo(
    () =>
      matches.slice(start, start + VISIBLE).map((m, i): MenuRow => {
        const s = stageForPage(stages, m.page);
        return {
          id: String(start + i),
          label: (
            <>
              <span style={{ fontWeight: 400 }}>{m.before} </span>
              <span style={{ color: C.gold }}>{m.match}</span>
              <span style={{ fontWeight: 400 }}> {m.after}</span>
            </>
          ),
          hint: `Page ${m.page}${s ? ` · Stage ${s.index + 1} · ${stageTitle(s)}` : ''}`,
        };
      }),
    [matches, start, stages],
  );

  const prompts: Prompt[] = [
    ...(matches.length ? [{ glyphs: ['A' as const], label: 'Go' }] : []),
    ...(matches.length > VISIBLE ? [{ glyphs: ['L1' as const, 'R1' as const], label: `±${VISIBLE}` }] : []),
    ...(backTo !== null ? [{ glyphs: ['X' as const], label: `Back to p. ${backTo}` }] : []),
    { glyphs: ['Y'], label: 'New search' },
    { glyphs: ['B'], label: 'Close' },
  ];

  return (
    <Dialog title="Find in this book" width={680} prompts={prompts}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: 14, color: C.textMuted }}>
        <span className="ellipsis" style={{ minWidth: 0, color: C.textPrimary }}>
          “{excerpt(query, 40)}”
        </span>
        <span style={{ flex: 'none' }}>
          {matches.length > 1 ? `${at + 1} of ` : ''}
          {capped ? `the first ${FIND_MAX} matches` : done && !matches.length ? '' : count(matches.length)}
          {done ? '' : ` · searching page ${scanned} of ${pageCount}`}
        </span>
      </div>
      {matches.length ? (
        <MenuList rows={rows} focused={String(at)} />
      ) : (
        <span style={{ fontSize: 15, color: C.textMuted }}>{done ? 'No matches in this book. Try fewer letters, or just one word.' : 'Searching…'}</span>
      )}
    </Dialog>
  );
}
