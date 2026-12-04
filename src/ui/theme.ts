// Applies a UI theme (docs/themes/THEMES.md §1.2): sets its CSS variables and
// data-theme / data-variant on the root element, after loading its fonts.
// Switching is instant: no reload, no layout change, focus stays put.

import { DEFAULT_THEME, resolveTheme, themeVars, type Theme } from '../core/themes';
import { useMemo } from 'react';
import { useApp } from './store';
import { setPhosphorPage } from '../pdf/themes';

/**
 * Fonts each theme needs beyond the default's (Chakra Petch, Inter, Literata,
 * always loaded from styles.css). Only the weights themes.json lists.
 */
type UrlModule = { default: string };
const faces = new Map<string, Promise<void>>();
/** Register one font file under a family and weight range (loaded once). */
function face(family: string, weight: string, url: () => Promise<UrlModule>): () => Promise<void> {
  return () => {
    const key = `${family}/${weight}`;
    let p = faces.get(key);
    if (!p) {
      p = url().then(async (m) => {
        const f = new FontFace(family, `url(${m.default}) format('woff2')`, { weight, display: 'swap' });
        document.fonts.add(f);
        await f.load();
      });
      faces.set(key, p);
    }
    return p;
  };
}

// Clay and Dark Clay: Source Serif 4 (headings) under the alias "Tome Serif",
// so the UI's 600/700 heading weights map to the moderate 500 (§3.5); DM Sans for the UI.
const CLAY_FONTS = [
  face('Tome Serif', '100 450', () => import('@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff2?url')),
  face('Tome Serif', '451 900', () => import('@fontsource/source-serif-4/files/source-serif-4-latin-500-normal.woff2?url')),
  face('DM Sans', '400', () => import('@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2?url')),
  face('DM Sans', '500', () => import('@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff2?url')),
  face('DM Sans', '600', () => import('@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2?url')),
  face('DM Sans', '700', () => import('@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff2?url')),
];
// Single-weight faces are registered for every weight (100–900), so bold
// requests use the real file instead of a smeared synthetic bold.
const ALL = '100 900';
const SHARE_TECH_MONO = face('Share Tech Mono', ALL, () => import('@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2?url'));
const OCEAN_FONTS = [
  face('Monoton', ALL, () => import('@fontsource/monoton/files/monoton-latin-400-normal.woff2?url')),
  face('Yellowtail', ALL, () => import('@fontsource/yellowtail/files/yellowtail-latin-400-normal.woff2?url')),
  face('Rubik', '100 449', () => import('@fontsource/rubik/files/rubik-latin-400-normal.woff2?url')),
  face('Rubik', '450 549', () => import('@fontsource/rubik/files/rubik-latin-500-normal.woff2?url')),
  face('Rubik', '550 649', () => import('@fontsource/rubik/files/rubik-latin-600-normal.woff2?url')),
  face('Rubik', '650 900', () => import('@fontsource/rubik/files/rubik-latin-700-normal.woff2?url')),
];
const NEON_FONTS = [
  face('Oxanium', '100 649', () => import('@fontsource/oxanium/files/oxanium-latin-600-normal.woff2?url')),
  face('Oxanium', '650 900', () => import('@fontsource/oxanium/files/oxanium-latin-700-normal.woff2?url')),
  face('Rajdhani', '100 549', () => import('@fontsource/rajdhani/files/rajdhani-latin-500-normal.woff2?url')),
  face('Rajdhani', '550 649', () => import('@fontsource/rajdhani/files/rajdhani-latin-600-normal.woff2?url')),
  face('Rajdhani', '650 900', () => import('@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2?url')),
  SHARE_TECH_MONO,
];
const PHOSPHOR_FONTS = [face('VT323', ALL, () => import('@fontsource/vt323/files/vt323-latin-400-normal.woff2?url')), SHARE_TECH_MONO];
const SUPER16_FONTS = [
  face('Press Start 2P', ALL, () => import('@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2?url')),
  face('M PLUS Rounded 1c', '100 599', () => import('@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-500-normal.woff2?url')),
  face('M PLUS Rounded 1c', '600 749', () => import('@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-700-normal.woff2?url')),
  face('M PLUS Rounded 1c', '750 900', () => import('@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-800-normal.woff2?url')),
  // Japanese companion labels: every kana in labelsJa is in this one file of
  // DotGothic16 (core/themes/themes.test.ts checks), so only it is bundled (§1.5).
  face('DotGothic16', ALL, () => import('@fontsource/dotgothic16/files/dotgothic16-119-400-normal.woff2?url')),
];
const FONT_LOADERS: Record<string, () => Promise<unknown>[]> = {
  clay: () => CLAY_FONTS.map((f) => f()),
  'dark-clay': () => CLAY_FONTS.map((f) => f()),
  'ocean-drive': () => OCEAN_FONTS.map((f) => f()),
  'neon-noir': () => NEON_FONTS.map((f) => f()),
  phosphor: () => PHOSPHOR_FONTS.map((f) => f()),
  'super-16': () => SUPER16_FONTS.map((f) => f()),
};

/** Themes that are built so far, in the order Settings shows them (docs/themes/THEMES.md §6). */
export const AVAILABLE_THEMES: string[] = ['default', 'true-black', 'clay', 'dark-clay', 'ocean-drive', 'neon-noir', 'phosphor', 'super-16'];

/** Load the fonts of several themes (the picker's previews). */
export function preloadThemeFonts(ids: readonly string[]): void {
  for (const id of ids) void Promise.allSettled(FONT_LOADERS[id]?.() ?? []);
}

let applied = '';

function setVars(t: Theme): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(t))) root.style.setProperty(k, v);
  root.dataset.theme = t.id;
  if (t.variant) root.dataset.variant = t.variant;
  else delete root.dataset.variant;
  root.dataset.mode = t.mode;
  root.dataset.casing = t.casing;
  // Variant axes (§1.3): styles switch on these, never on the theme id.
  root.dataset.panel = t.shape.panelStyle;
  root.dataset.focus = t.shape.focusStyle;
  root.dataset.glyphs = t.glyphs.style;
  root.dataset.motion = t.motion;
  const flag = (name: string, on: boolean) => (on ? (root.dataset[name] = '') : delete root.dataset[name]);
  flag('grid', t.effects.some((e) => e.type === 'hairlineGrid'));
  flag('duotone', t.effects.some((e) => e.type === 'duotoneCovers'));
  flag('chrome', !!t.extra.chrome);
  root.style.colorScheme = t.mode;
}

/** At startup, before the first render: the default theme, synchronously. */
export function applyInitialTheme(): void {
  setVars(resolveTheme(DEFAULT_THEME));
  applied = DEFAULT_THEME;
}

/** Switch to a theme: load its fonts (waiting at most 500 ms), then swap the variables. */
export async function applyTheme(id: string, variant?: string): Promise<void> {
  // The Phosphor page follows the chosen variant, whichever UI theme is on.
  const ph = resolveTheme('phosphor', variant).colors;
  if (ph.bg && ph.text) setPhosphorPage(ph.bg, ph.text);
  const key = `${id}/${variant ?? ''}`;
  if (key === applied) return;
  applied = key;
  const t = resolveTheme(id, variant);
  const loads = FONT_LOADERS[t.id]?.() ?? [];
  if (loads.length) {
    await Promise.race([Promise.allSettled(loads).then(() => document.fonts.ready), new Promise((r) => setTimeout(r, 500))]);
    if (applied !== key) return; // another switch came in meanwhile
  }
  setVars(t);
}

/** The active theme, for components that switch on its variant axes (§1.3). */
export function useTheme(): Theme {
  const id = useApp((s) => s.settings.appearance.theme);
  const variant = useApp((s) => s.settings.appearance.variant);
  return useMemo(() => resolveTheme(id, variant), [id, variant]);
}
