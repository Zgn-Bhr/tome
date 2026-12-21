// Display menu (§7.8): a 360 px right-side sheet. ←/→ change values in place.

import { useMemo, useState } from 'react';
import { PAGE_THEME_IDS, type FitMode, type Orientation, type PageTheme } from '../../../core/models';
import { columnGraph } from '../../../core/input/focus';
import { excerpt } from '../../../core/highlights';
import { FIT_LABEL } from '../../../core/reader/viewport';
import { ORIENTATION_LABEL, isPortrait } from '../../../core/reader/orientation';
import { updateSettings } from '../../actions';
import { useInput } from '../../input/InputProvider';
import { useFocus } from '../../focus/useFocus';
import { useApp } from '../../store';
import { MenuList, Sheet, type MenuRow } from '../../components/Overlay';
import { PAGE_THEMES, cap } from '../../tokens';
import { isDarkPage } from '../../../pdf/themes';

const THEMES = PAGE_THEME_IDS;
const FITS: FitMode[] = ['width', 'page', 'spread', 'column'];
const GUTTERS = ['wide', 'narrow', 'none'] as const;
/** Rows that fit an 800 px high sheet. */
const VISIBLE = 10;

const FIT_HINT: Partial<Record<FitMode, string>> = {
  column: 'Column: read one column at a time',
  spread: 'Facing pages, edge to edge',
};

export function DisplaySheet({
  theme,
  fit,
  hasColumns,
  spreadCover,
  rtl,
  comic,
  orientation,
  onOrientation,
  bookOnly,
  onTheme,
  onBookOnly,
  onFit,
  onSpreadCover,
  onRtl,
  marks,
  onMarks,
  find,
  hasText,
  onFind,
  onClose,
}: {
  theme: PageTheme;
  fit: FitMode;
  /** Column fit is offered only when the page has columns (§8.3). */
  hasColumns: boolean;
  /** Two pages: page 1 stands alone (this book). */
  spreadCover: boolean;
  /** Right to left (manga), this book. */
  rtl: boolean;
  /** A comic: no auto-crop, and themes don't invert. */
  comic: boolean;
  /** Portrait (§7.6), this book. */
  orientation: Orientation;
  onOrientation: (o: Orientation) => void;
  bookOnly: boolean;
  onTheme: (t: PageTheme, bookOnly: boolean) => void;
  onBookOnly: (on: boolean) => void;
  onFit: (f: FitMode) => void;
  onSpreadCover: (on: boolean) => void;
  onRtl: (on: boolean) => void;
  /** Bookmarks and highlights in this book; A opens the list. */
  marks: number;
  onMarks: () => void;
  /** What's being looked for in this book, if anything. */
  find: string | null;
  /** False for scans: no text to search. */
  hasText: boolean;
  onFind: () => void;
  onClose: () => void;
}) {
  const gutters = useApp((s) => s.settings.gutters);
  const zen = useApp((s) => s.settings.zen);
  const autoCrop = useApp((s) => s.settings.autoCrop);
  // The side used last comes first; fixed while the menu is open, so ←/→ always reach all three.
  const hand = useApp((s) => s.settings.tateHand);
  const [turns] = useState<Orientation[]>(() => (hand === 'right' ? ['landscape', 'tate-right', 'tate-left'] : ['landscape', 'tate-left', 'tate-right']));
  const portrait = isPortrait(orientation);
  const fits = hasColumns ? FITS : FITS.filter((f) => f !== 'column');
  const spread = fit === 'spread';
  // "Cover page alone" only matters in Two pages, so it appears right under Fit then.
  // Comics are pictures: auto-crop doesn't apply to them.
  const ids = useMemo(
    () => [...(comic ? [] : ['find']), 'theme', 'bookOnly', 'fit', ...(spread ? ['cover'] : []), 'portrait', 'rtl', ...(comic ? [] : ['autoCrop']), 'gutters', 'zen', 'marks', 'done'],
    [spread, comic],
  );
  const graph = useMemo(() => columnGraph(ids), [ids]);
  const { focused, navigate } = useFocus('display-sheet', graph, 'theme');

  const cycle = <T,>(list: readonly T[], cur: T, d: number): T => list[(list.indexOf(cur) + d + list.length) % list.length]!;
  const change = (d: 1 | -1) => {
    switch (focused) {
      case 'theme':
        return onTheme(cycle(THEMES, theme, d), bookOnly);
      case 'bookOnly':
        return onBookOnly(!bookOnly);
      case 'fit':
        return onFit(cycle(fits, fits.includes(fit) ? fit : 'width', d));
      case 'cover':
        return onSpreadCover(!spreadCover);
      case 'portrait':
        return onOrientation(cycle(turns, orientation, d));
      case 'rtl':
        return onRtl(!rtl);
      case 'autoCrop':
        return void updateSettings({ autoCrop: !autoCrop });
      case 'gutters':
        return void updateSettings({ gutters: cycle(GUTTERS, gutters, d) });
      case 'zen':
        return void updateSettings({ zen: !zen });
    }
  };

  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (e.action === 'nav_left') return change(-1);
      if (e.action === 'nav_right') return change(1);
      if (navigate(e.action)) return;
      if (e.action === 'confirm') {
        if (focused === 'done') return onClose();
        if (focused === 'marks') return onMarks();
        if (focused === 'find') return hasText ? onFind() : undefined;
        return change(1);
      }
      if (e.action === 'back' || e.action === 'menu') onClose();
    },
  });

  // The rows that fit; the list follows the focus (portrait has room for all of them).
  const fitting = portrait ? ids.length : VISIBLE;
  const start = Math.max(0, Math.min(ids.length - fitting, ids.indexOf(focused) - Math.floor(fitting / 2)));

  const all: Record<string, MenuRow> = {
    find: {
      id: 'find',
      label: 'Find in this book',
      ...(!hasText
        ? { disabled: true, hint: 'These pages are pictures: no text to search' }
        : find !== null
          ? { value: `“${excerpt(find, 12)}”`, tag: true, plain: true, hint: 'A: the matches' }
          : { hint: 'A: search the text' }),
    },
    theme: {
      id: 'theme',
      label: 'Page theme',
      value: PAGE_THEMES[theme].label,
      ...(isDarkPage(theme) && theme !== 'dim' ? { hint: comic ? 'Darkens the art without inverting it' : 'Inverts figures too — try Dim for figure-heavy PDFs' } : {}),
    },
    bookOnly: { id: 'bookOnly', label: 'Apply to this book only', value: bookOnly ? 'On' : 'Off' },
    fit: { id: 'fit', label: 'Fit', value: FIT_LABEL[fit], ...(FIT_HINT[fit] ? { hint: FIT_HINT[fit] } : hasColumns ? { hint: FIT_HINT.column! } : {}) },
    cover: {
      id: 'cover',
      label: 'Cover page alone',
      value: spreadCover ? 'On' : 'Off',
      hint: rtl ? (spreadCover ? 'This book: 1 | 3–2 | 5–4' : 'This book: 2–1 | 4–3') : spreadCover ? 'This book: 1 | 2–3 | 4–5' : 'This book: 1–2 | 3–4',
    },
    portrait: {
      id: 'portrait',
      label: 'Portrait',
      value: ORIENTATION_LABEL[orientation],
      hint: portrait ? 'View swaps sides' : 'Turn the Deck: a page fills the screen',
    },
    rtl: {
      id: 'rtl',
      label: 'Right to left (manga)',
      value: rtl ? 'On' : 'Off',
      hint: rtl ? 'This book: ← and L1 turn forward' : 'This book: → and R1 turn forward',
    },
    autoCrop: { id: 'autoCrop', label: 'Auto-crop margins', value: autoCrop ? 'On' : 'Off', ...(spread ? { hint: 'Two pages always show whole pages' } : {}) },
    gutters: { id: 'gutters', label: 'Gutters', value: cap(gutters) },
    zen: { id: 'zen', label: 'Zen (hide counter and line)', value: zen ? 'On' : 'Off' },
    marks: { id: 'marks', label: 'Bookmarks & highlights', value: String(marks), tag: true, hint: 'A: list, jump or delete' },
    done: { id: 'done', label: 'Back to reading' },
  };

  return (
    <Sheet
      title="Display"
      prompts={[
        { glyphs: ['Dpad'], label: 'Change' },
        { glyphs: ['B'], label: 'Close' },
      ]}
    >
      <MenuList rows={ids.slice(start, start + fitting).map((id) => all[id]!)} focused={focused} />
    </Sheet>
  );
}
