// Applies a UI theme (docs/themes/THEMES.md §1.2): sets its CSS variables and
// data-theme / data-variant on the root element, after loading its fonts.
// Switching is instant: no reload, no layout change, focus stays put.

import { DEFAULT_THEME, resolveTheme, themeVars, type Theme } from '../core/themes';
import { useMemo } from 'react';
import { useApp } from './store';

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
const FONT_LOADERS: Record<string, () => Promise<unknown>[]> = {
  clay: () => CLAY_FONTS.map((f) => f()),
  'dark-clay': () => CLAY_FONTS.map((f) => f()),
};

/** Themes that are built so far, in the order Settings shows them (docs/themes/THEMES.md §6). */
export const AVAILABLE_THEMES: string[] = ['default', 'true-black', 'clay', 'dark-clay'];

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
  root.style.colorScheme = t.mode;
}

/** At startup, before the first render: the default theme, synchronously. */
export function applyInitialTheme(): void {
  setVars(resolveTheme(DEFAULT_THEME));
  applied = DEFAULT_THEME;
}

/** Switch to a theme: load its fonts (waiting at most 500 ms), then swap the variables. */
export async function applyTheme(id: string, variant?: string): Promise<void> {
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
