// Settings (§11), first pass: the rows that work today. A edits; ←/→ change
// enum values in place.

import { useMemo } from 'react';
import { PAGE_THEME_IDS, type Settings } from '../../core/models';
import { columnGraph } from '../../core/input/focus';
import { checkForUpdates, downloadUpdate, rescan, restartToUpdate, updateSettings } from '../actions';
import { compactSince } from '../../core/time';
import { formatMegabytes } from '../../core/update';
import { themeName } from '../../core/themes';
import { FIT_LABEL } from '../../core/reader/viewport';
import type { UpdateState } from '../../shared/api';
import { useInput } from '../input/InputProvider';
import { useFocus } from '../focus/useFocus';
import { useApp } from '../store';
import { C, PAGE_THEMES, cap, chakra, shade } from '../tokens';
import { useTheme } from '../theme';
import { PromptItem } from '../components/Glyph';
import { MenuList, Scrim, type MenuRow } from '../components/Overlay';
import { useToast } from '../components/Toast';

type EnumKey = 'pageTheme' | 'gutters' | 'defaultFit' | 'pageTransition' | 'gameIntensity';
type BoolKey =
  | 'zen'
  | 'haptics'
  | 'reduceMotion'
  | 'debugOverlay'
  | 'rescanOnLaunch'
  | 'includeSdCards'
  | 'gameManuals'
  | 'autoCrop'
  | 'resetZoomOnTurn'
  | 'checkUpdates';

const ENUMS: Record<EnumKey, { label: string; options: string[] }> = {
  pageTheme: { label: 'Page theme', options: [...PAGE_THEME_IDS] },
  gutters: { label: 'Gutters', options: ['wide', 'narrow', 'none'] },
  defaultFit: { label: 'Default fit', options: ['auto', 'width', 'page', 'spread', 'column'] },
  pageTransition: { label: 'Page transition', options: ['slide', 'instant'] },
  gameIntensity: { label: 'Game layer', options: ['full', 'light', 'off'] },
};
const BOOLS: Record<BoolKey, string> = {
  zen: 'Zen focus mode (hide counter and line)',
  autoCrop: 'Auto-crop margins',
  resetZoomOnTurn: 'Fit each new page',
  haptics: 'Haptics',
  reduceMotion: 'Reduce motion',
  rescanOnLaunch: 'Rescan on launch',
  includeSdCards: 'Include SD cards',
  gameManuals: 'Game manuals (ES-DE)',
  checkUpdates: 'Check for updates automatically',
  debugOverlay: 'Debug overlay',
};

type RowKey = EnumKey | BoolKey | 'update' | 'folders' | 'rescan' | 'dailyGoal' | 'grips' | 'theme' | 'variant' | 'jpLabels' | 'effects' | 'burnIn';
const EFFECTS = ['full', 'reduced', 'off'] as const;
const ORDER: RowKey[] = [
  'update',
  'folders',
  'rescan',
  'includeSdCards',
  'gameManuals',
  'rescanOnLaunch',
  'theme',
  'variant',
  'jpLabels',
  'effects',
  'burnIn',
  'pageTheme',
  'defaultFit',
  'autoCrop',
  'resetZoomOnTurn',
  'gutters',
  'pageTransition',
  'zen',
  'gameIntensity',
  'dailyGoal',
  'haptics',
  'grips',
  'reduceMotion',
  'checkUpdates',
  'debugOverlay',
];

/** The Software update row: what A does is in the value on the right. */
function updateRow(u: UpdateState, version: string, now: number): MenuRow {
  const since = (t: number) => {
    const s = compactSince(t, now);
    return s === 'now' ? 'just now' : `${s} ago`;
  };
  const row = (label: string, value: string, hint: string): MenuRow => ({ id: 'update', label, value, tag: true, hint });
  switch (u.kind) {
    case 'unsupported':
      return { ...row('Software update', `v${version}`, 'Only the AppImage (Steam Deck, Linux) updates itself'), plain: true };
    case 'idle':
      return row('Software update', 'Check now', `Version ${version}${u.checkedAt ? ` · checked ${since(u.checkedAt)}` : ''}`);
    case 'checking':
      return row('Software update', 'Checking…', `Version ${version}`);
    case 'current':
      return row('Software update', 'Up to date', `Version ${version} · checked ${since(u.checkedAt)} · A checks again`);
    case 'available':
      return row(`Update to ${u.version}`, `Install · ${formatMegabytes(u.size)}`, `${u.title} · you have ${version}`);
    case 'downloading':
      return row(`Downloading ${u.version}`, `${Math.floor((u.received / u.size) * 100)}%`, 'Keep reading: it installs itself when done');
    case 'ready':
      return row(`Tome ${u.version} is installed`, 'Restart now', 'Or it starts with the new version next time');
    case 'error':
      return row(u.version ? `Update to ${u.version}` : 'Software update', 'Try again', u.message);
  }
}

const VISIBLE = 8;

export function SettingsOverlay({ onClose, onAddFolder, onThemes }: { onClose: () => void; onAddFolder: () => void; onThemes: () => void }) {
  const s = useApp((st) => st.settings);
  const override = useApp((st) => st.env?.libraryOverride);
  const version = useApp((st) => st.env?.version ?? '');
  const update = useApp((st) => st.update);
  const toast = useToast();
  // Burn-in protection only means something for themes that dim their chrome (True Black).
  // Rows that only some themes have: Phosphor's colour variant, Super 16's Japanese labels.
  const theme = useTheme();
  const burnInTheme = theme.effects.some((e) => e.type === 'idleDim');
  const variants = theme.variants;
  const hasJa = !!theme.extra.labelsJa;
  const order = useMemo(
    () => ORDER.filter((k) => (k !== 'burnIn' || burnInTheme) && (k !== 'variant' || variants.length > 1) && (k !== 'jpLabels' || hasJa)),
    [burnInTheme, variants, hasJa],
  );
  const graph = useMemo(() => columnGraph(order), [order]);
  const { focused, navigate } = useFocus('settings', graph, update.kind === 'available' || update.kind === 'ready' ? 'update' : 'folders');

  const updateAction = () => {
    switch (update.kind) {
      case 'idle':
      case 'current':
        return checkForUpdates();
      case 'available':
        return downloadUpdate();
      case 'ready':
        return restartToUpdate();
      case 'error':
        return update.version ? downloadUpdate() : checkForUpdates();
      default:
        return; // unsupported, checking, downloading
    }
  };

  const set = (patch: Partial<Settings>) => void updateSettings(patch);
  const step = (key: string, d: 1 | -1) => {
    const a = s.appearance;
    if (key === 'effects') return set({ appearance: { ...a, effects: EFFECTS[(EFFECTS.indexOf(a.effects) + d + EFFECTS.length) % EFFECTS.length]! } });
    if (key === 'burnIn') return set({ appearance: { ...a, burnIn: !a.burnIn } });
    if (key === 'jpLabels') return set({ appearance: { ...a, jpLabels: !a.jpLabels } });
    if (key === 'variant') {
      const cur = Math.max(0, variants.indexOf(theme.variant ?? ''));
      return set({ appearance: { ...a, variant: variants[(cur + d + variants.length) % variants.length]! } });
    }
    if (key === 'gameManuals') {
      // Off hides manuals at once; the rescan then stops reading them (or, turned on, finds them).
      const on = !s.gameManuals;
      toast.show({ kind: 'neutral', eyebrow: 'Game manuals', line: on ? 'Looking for ES-DE manuals…' : 'Hidden, and skipped when scanning' });
      return void updateSettings({ gameManuals: on }).then(rescan);
    }
    if (key in ENUMS) {
      const e = ENUMS[key as EnumKey];
      const cur = e.options.indexOf(s[key as EnumKey]);
      set({ [key]: e.options[(cur + d + e.options.length) % e.options.length] } as Partial<Settings>);
    } else if (key in BOOLS) set({ [key]: !s[key as BoolKey] } as Partial<Settings>);
    else if (key === 'dailyGoal') set({ dailyGoal: Math.min(100, Math.max(10, s.dailyGoal + d * 5)) });
  };

  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (e.action === 'nav_left') return step(focused, -1);
      if (e.action === 'nav_right') return step(focused, 1);
      if (navigate(e.action)) return;
      if (e.action === 'confirm') {
        if (focused === 'update') return updateAction();
        if (focused === 'folders') return onAddFolder();
        if (focused === 'theme') return onThemes();
        if (focused === 'rescan') {
          toast.show({ kind: 'neutral', eyebrow: 'Library', line: 'Rescanning folders…' });
          return void rescan();
        }
        if (focused === 'grips') return;
        return step(focused, 1);
      }
      if (e.action === 'back' || e.action === 'menu') onClose();
    },
  });

  const rows: MenuRow[] = order.map((k) => {
    if (k === 'effects')
      return {
        id: k,
        label: 'Visual effects',
        value: cap(s.appearance.effects),
        hint: s.appearance.effects === 'full' ? "The theme's glows and decorations" : s.appearance.effects === 'reduced' ? 'Glows halved; no scanlines or flicker' : 'Colours and type only',
      };
    if (k === 'variant') return { id: k, label: 'Colour', value: cap(theme.variant ?? variants[0] ?? ''), hint: `${theme.name} comes in ${variants.map(cap).join(' and ')}` };
    if (k === 'jpLabels')
      return { id: k, label: 'Japanese labels', value: s.appearance.jpLabels ? 'On' : 'Off', hint: 'Small Japanese captions under tabs, prompts and headings' };
    if (k === 'burnIn')
      return {
        id: k,
        label: 'Burn-in protection',
        value: s.appearance.burnIn ? 'On' : 'Off',
        hint: 'Dims the header and prompt bar after 10 s idle, and shifts them a pixel now and then',
      };
    if (k === 'update') return updateRow(update, version, Date.now());
    if (k === 'folders')
      return { id: k, label: 'Library folders', value: `${s.folders.length} · Add`, tag: true, hint: override ? 'Overridden by TOME_LIBRARY_DIRS (development)' : s.folders.join(' · ') };
    if (k === 'theme') return { id: k, label: 'Theme', value: themeName(s.appearance.theme), tag: true, hint: 'A: choose · the whole app switches live' };
    if (k === 'rescan') return { id: k, label: 'Rescan now', hint: 'Look for new, moved and removed PDFs and comics' };
    if (k === 'dailyGoal') return { id: k, label: 'Daily goal', value: `${s.dailyGoal} pages` };
    if (k === 'grips') {
      const g = s.backGripKeys;
      return { id: k, label: 'Back-grip keys (Steam Input)', hint: `R4 ${g.r4} · L4 ${g.l4} · R5 ${g.r5} · L5 ${g.l5}` };
    }
    if (k === 'gameManuals')
      return {
        id: k,
        label: BOOLS.gameManuals,
        value: s.gameManuals ? 'On' : 'Off',
        hint: s.gameManuals ? 'Manuals from downloaded_media, shelved by system in Collections' : 'Off: manuals are skipped when scanning and hidden',
      };
    if (k === 'resetZoomOnTurn')
      return {
        id: k,
        label: BOOLS.resetZoomOnTurn,
        value: s.resetZoomOnTurn ? 'On' : 'Off',
        hint: s.resetZoomOnTurn ? 'Turning the page undoes zoom, as if opening the book there' : 'Off: zoom stays as you turn pages',
      };
    if (k === 'defaultFit') return { id: k, label: ENUMS.defaultFit.label, value: s.defaultFit === 'auto' ? 'Auto' : FIT_LABEL[s.defaultFit] };
    if (k in ENUMS) return { id: k, label: ENUMS[k as EnumKey].label, value: k === 'pageTheme' ? PAGE_THEMES[s.pageTheme].label : cap(String(s[k as EnumKey])) };
    return { id: k, label: BOOLS[k as BoolKey], value: s[k as BoolKey] ? 'On' : 'Off' };
  });
  const idx = order.indexOf(focused as RowKey);
  const start = Math.max(0, Math.min(rows.length - VISIBLE, idx - Math.floor(VISIBLE / 2)));

  return (
    <Scrim dim={0.6} onTop={60}>
      <div
        role="dialog"
        aria-label="Settings"
        style={{
          position: 'absolute',
          left: '50%',
          top: 40,
          bottom: 40,
          width: 680,
          transform: 'translateX(-50%)',
          padding: '26px 28px 20px',
          borderRadius: 24,
          background: C.surfaceModal,
          border: `1px solid ${C.line3}`,
          boxShadow: `0 30px 80px ${shade(0.6)}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <h2 className="label" style={{ margin: 0, font: chakra(700, 22), letterSpacing: '0.1em' }}>
            Settings
          </h2>
          <span style={{ fontSize: 13, color: C.textDim }}>More settings arrive in a later build</span>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', margin: '0 -14px', padding: '12px 14px' }}>
          <MenuList rows={rows.slice(start, start + VISIBLE)} focused={focused} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 22 }}>
          <PromptItem p={{ glyphs: ['Dpad'], label: 'Change' }} size={14} gap={9} />
          <PromptItem p={{ glyphs: ['A'], label: 'Edit' }} size={14} gap={9} />
          <PromptItem p={{ glyphs: ['B'], label: 'Close' }} size={14} gap={9} />
        </div>
      </div>
    </Scrim>
  );
}
