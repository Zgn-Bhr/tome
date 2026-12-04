// Design tokens (spec §10). Gold = earned/done. Cyan = here/now/focus. Never swap them.

import { TOKENS, type TokenName } from '../core/themes';

/**
 * Colour tokens, as CSS variables set by the active UI theme (ui/theme.ts):
 * `C.gold` is `var(--c-gold)`, which the theme points at its reward colour.
 * Use them in styles; on a canvas, resolve them with `cssColor()` first.
 */
export const C = Object.fromEntries(Object.keys(TOKENS).map((k) => [k, `var(--c-${k})`])) as { readonly [K in TokenName]: string };

let probe: HTMLElement | null = null;
/** The current computed colour of a token or any CSS colour, for canvas drawing. */
export function cssColor(value: string): string {
  if (typeof document === 'undefined') return value;
  if (!probe) {
    probe = document.createElement('span');
    probe.style.display = 'none';
    document.body.appendChild(probe);
  }
  probe.style.color = '';
  probe.style.color = value;
  return getComputedStyle(probe).color || value;
}

export const PAGE_THEMES = {
  paper: { bg: '#F4EEE1', label: 'Paper' },
  sepia: { bg: '#E9D9BC', label: 'Sepia' },
  night: { bg: '#171A22', label: 'Night', ink: '#D8D2C4' },
  dim: { bg: '#999999', label: 'Dim' },
  black: { bg: '#000000', label: 'Black' },
  ivory: { bg: '#FAF9F5', label: 'Ivory' },
  warmNight: { bg: '#1F1E1D', label: 'Warm night' },
  phosphor: { bg: '#04140A', label: 'Phosphor' },
} as const;

/** Display and UI fonts follow the theme; Literata (reading) and mono stay. */
export const FONT = {
  chakra: 'var(--font-label)',
  inter: 'var(--font-ui)',
  literata: 'Literata, Georgia, serif',
  mono: 'ui-monospace, Menlo, monospace',
} as const;

/** A shadow colour at `alpha` (black on dark themes, softer on light ones). */
export const shade = (alpha: number): string => `rgba(var(--shadow-rgb), calc(${alpha} * var(--shadow-k)))`;
/** The dimming layer behind dialogs at `alpha`. */
export const scrim = (alpha: number): string => `rgba(var(--scrim-rgb), calc(${alpha} * var(--scrim-k)))`;
/** A theme colour (a C token) at `pct` % opacity, for glows and halos. */
export const glow = (color: string, pct: number): string => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** "paper" → "Paper": enum values shown as labels. */
export const cap = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** CSS `font` shorthand in the theme's label font (Chakra Petch by default): tabs, numbers, buttons, eyebrows. */
export const chakra = (weight: 500 | 600 | 700, size: number, lineHeight: number | string = 1) =>
  `${weight} ${size}px/${lineHeight} var(--font-label)`;

/** CSS `font` shorthand in the theme's heading font (Chakra Petch by default): titles. */
export const heading = (weight: 500 | 600 | 700, size: number, lineHeight: number | string = 1) =>
  `${weight} ${size}px/${lineHeight} var(--font-heading)`;

export const HEX = 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)';
export const VHEX = 'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)';

export const STAGE_W = 1280;
export const STAGE_H = 800;
