// UI themes (docs/themes/THEMES.md): the data in themes.json, resolved (a theme
// can say "same as clay"), and turned into CSS custom properties.
//
// Components read colour *roles* (--color-bg, --color-reward…) through the
// tokens in ui/tokens.ts. The older, finer tokens (goldSurface, line1…) are
// derived from the roles with color-mix(), except in the default theme, which
// keeps its exact original values so it looks the same pixel for pixel.
// Pure, so the rules are unit-tested; ui/theme.ts applies the result.

import data from './themes.json';

export const COLOR_ROLES = [
  'bg',
  'bgReader',
  'bgFooter',
  'surface',
  'surfaceRaised',
  'line',
  'lineStrong',
  'track',
  'text',
  'textSecondary',
  'textMuted',
  'textDim',
  'reward',
  'onReward',
  'rewardText',
  'focus',
  'onFocus',
  'focusHalo',
  'glyphBg',
  'glyphText',
  'glyphBorder',
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export interface FontSpec {
  family: string;
  weights: number[];
  npm?: string;
}

export interface ThemeShape {
  radius: Record<string, number>;
  panelStyle: string;
  focusStyle: string;
  progressStyle: string;
  nodeStyle: string;
  finalNode: string;
  [key: string]: unknown;
}

export interface Theme {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  /** The variant these colours come from (Phosphor: green / amber). */
  variant?: string;
  variants: string[];
  colors: Record<ColorRole, string | null>;
  accents: Record<string, string>;
  fonts: Record<string, FontSpec>;
  /** UI font role → font slot (wordmark, heading, label, eyebrow, heroEyebrow); missing roles use "display". */
  fontRoles: Record<string, string>;
  shape: ThemeShape;
  glyphs: { style: string; [key: string]: unknown };
  effects: { type: string; [key: string]: unknown }[];
  pageTheme: string;
  casing: string;
  motion: string;
  /** Everything else in themes.json for this theme (chrome, labelsJa, buttonColors…). */
  extra: Record<string, unknown>;
}

type Raw = Record<string, unknown> & { id: string; name: string };
const RAW = (data as unknown as { themes: Raw[] }).themes;

export const THEME_IDS: readonly string[] = RAW.map((t) => t.id);
export const DEFAULT_THEME = 'default';

const SAME = /^same as (.+)$/i;

function rawTheme(key: string): Raw | undefined {
  const k = key.trim().toLowerCase();
  return RAW.find((t) => t.id === k || t.name.toLowerCase() === k);
}

/** A field, following "same as <theme>" references (to that theme's same field). */
function field(t: Raw, name: string, depth = 0): unknown {
  const v = t[name];
  const m = typeof v === 'string' ? SAME.exec(v) : null;
  if (!m || depth > 4) return v;
  const other = rawTheme(m[1]!);
  return other ? field(other, name, depth + 1) : undefined;
}

export function themeName(id: string): string {
  return rawTheme(id)?.name ?? id;
}

/** The theme with every reference resolved; unknown ids fall back to the default. */
export function resolveTheme(id: string, variant?: string): Theme {
  const t = rawTheme(id) ?? rawTheme(DEFAULT_THEME)!;
  const base = rawTheme(DEFAULT_THEME)!;
  const variants = (t.variants ?? {}) as Record<string, { colors: Record<string, string | null> }>;
  const variantIds = Object.keys(variants);
  const chosen = variantIds.length ? (variant && variants[variant] ? variant : variantIds[0]!) : undefined;
  const colors = (chosen ? variants[chosen]!.colors : (field(t, 'colors') as Record<string, string | null>)) ?? {};
  const shapeRaw = (field(t, 'shape') as Record<string, unknown>) ?? {};
  const radiusRaw = shapeRaw.radius;
  const radius =
    typeof radiusRaw === 'object' && radiusRaw
      ? (radiusRaw as Record<string, number>)
      : ((field(base, 'shape') as { radius: Record<string, number> }).radius ?? {});
  const known = new Set(['id', 'name', 'mode', 'reference', 'source', 'colors', 'variants', 'accents', 'fonts', 'fontRoles', 'shape', 'glyphs', 'effects', 'pageTheme', 'casing', 'motion']);
  return {
    id: t.id,
    name: t.name,
    mode: (t.mode as 'dark' | 'light') ?? 'dark',
    ...(chosen ? { variant: chosen } : {}),
    variants: variantIds,
    colors: Object.fromEntries(COLOR_ROLES.map((r) => [r, colors[r] ?? null])) as Record<ColorRole, string | null>,
    accents: (field(t, 'accents') as Record<string, string>) ?? {},
    fonts: (field(t, 'fonts') as Record<string, FontSpec>) ?? {},
    fontRoles: (field(t, 'fontRoles') as Record<string, string>) ?? {},
    shape: { ...(shapeRaw as object), radius } as ThemeShape,
    glyphs: (field(t, 'glyphs') as Theme['glyphs']) ?? { style: 'filled' },
    effects: (field(t, 'effects') as Theme['effects']) ?? [],
    pageTheme: String(field(t, 'pageTheme') ?? 'paper'),
    casing: String(field(t, 'casing') ?? 'uppercase-labels'),
    motion: String(field(t, 'motion') ?? 'standard'),
    extra: Object.fromEntries(Object.entries(t).filter(([k]) => !known.has(k))),
  };
}

// ── CSS custom properties ────────────────────────────────────────────────

const role = (r: ColorRole) => `var(--color-${r})`;
const mix = (a: string, pct: number, b: string) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;

/** The UI's own colour tokens (ui/tokens.ts `C`), as roles or mixes of roles. */
export const TOKENS = {
  bgBase: role('bg'),
  bgReader: role('bgReader'),
  bgFooter: role('bgFooter'),
  surface1: role('surface'),
  surfaceTile: role('surfaceRaised'),
  surfaceModal: mix(role('surface'), 55, role('bg')),
  surfaceInset: mix(role('surface'), 35, role('bg')),
  surfaceNode: mix(role('line'), 35, role('surface')),
  surfaceHexInner: mix(role('line'), 50, role('surface')),
  surfaceButton2: mix(role('line'), 80, role('surface')),
  surfaceDot: role('line'),
  lineTile: mix(role('lineStrong'), 80, role('surfaceRaised')),
  glyphBg: role('glyphBg'),
  glyphRing: mix(role('glyphText'), 15, role('lineStrong')),
  glyphOutline: mix(role('textDim'), 45, role('lineStrong')),
  glyphText: role('glyphText'),
  /** The letter on the primary button's glyph (A in a gold button). */
  glyphPrimaryText: role('reward'),
  /** The primary button (gold by default; Super 16 uses its red A button). */
  buttonPrimary: role('reward'),
  buttonPrimaryText: role('onReward'),
  line1: mix(role('line'), 60, role('surface')),
  line2: role('line'),
  line3: role('lineStrong'),
  line4: role('lineStrong'),
  track: role('track'),
  /** Outlined stages still ahead (True Black's accents.futureOutline, else the strong line). */
  futureOutline: role('lineStrong'),
  textPrimary: role('text'),
  textSecondary: role('textSecondary'),
  textMuted: role('textMuted'),
  textDim: role('textDim'),
  gold: role('reward'),
  goldText: role('rewardText'),
  goldOn: role('onReward'),
  goldDeep: mix(role('reward'), 55, role('bg')),
  goldBorder: mix(role('reward'), 30, role('bg')),
  goldBorder2: mix(role('reward'), 50, role('bg')),
  goldSurface: mix(role('reward'), 12, role('bg')),
  goldSurface2: mix(role('reward'), 7, role('bg')),
  goldTextSoft: mix(role('rewardText'), 60, role('text')),
  goldToastBorder: mix(role('reward'), 25, role('bg')),
  cyan: role('focus'),
  onCyan: role('onFocus'),
  focusHalo: role('focusHalo'),
  focusHaloSoft: mix(role('focusHalo'), 88, 'transparent'),
  readerTrack: mix(role('track'), 45, role('bgReader')),
  readerProgressTrack: mix(role('track'), 30, role('bgReader')),
  hudBar: mix(role('bgFooter'), 95, 'transparent'),
  hudPanel: mix(role('bgFooter'), 96, 'transparent'),
  toastBg: mix(role('bg'), 95, 'transparent'),
} as const;
export type TokenName = keyof typeof TOKENS;

/** The default theme's original values (spec §10.1), kept exactly. */
const DEFAULT_EXACT: Partial<Record<TokenName, string>> = {
  surfaceModal: '#121729',
  surfaceInset: '#10162A',
  surfaceNode: '#1A2038',
  surfaceHexInner: '#1E2238',
  surfaceButton2: '#212946',
  lineTile: '#262E50',
  glyphRing: '#333D66',
  glyphOutline: '#4A5478',
  line1: '#1D2440',
  line4: '#2C3558',
  goldDeep: '#9C7A35',
  goldBorder: '#5B4A22',
  goldBorder2: '#8A6A2C',
  goldSurface: '#2A2312',
  goldSurface2: '#1E1A10',
  goldTextSoft: '#D9C08A',
  goldToastBorder: '#4A3E1C',
  focusHaloSoft: 'rgba(88,199,230,0.14)',
  readerTrack: '#1C2133',
  readerProgressTrack: '#161B2B',
  hudBar: 'rgba(10,13,24,0.95)',
  hudPanel: 'rgba(10,13,24,0.96)',
  toastBg: 'rgba(13,17,32,0.95)',
};

/**
 * Families registered under another name: Source Serif 4 is loaded as "Tome
 * Serif" so the 600/700 weights the UI asks for map to its 500 (Clay wants
 * moderate serif headings, and only 400/500 are bundled).
 */
const FAMILY_ALIAS: Record<string, string> = { 'Source Serif 4': 'Tome Serif' };
const GENERIC: Record<string, string> = {
  'Source Serif 4': 'Georgia, serif',
  Literata: 'Georgia, serif',
  VT323: 'monospace',
  'Share Tech Mono': 'ui-monospace, monospace',
  'Press Start 2P': 'monospace',
  Inter: 'system-ui, sans-serif',
};
export const fontStack = (family: string) =>
  FAMILY_ALIAS[family] ? `'${FAMILY_ALIAS[family]}', '${family}', ${GENERIC[family] ?? 'sans-serif'}` : `'${family}', ${GENERIC[family] ?? 'sans-serif'}`;

export const FONT_ROLES = ['wordmark', 'heading', 'label', 'eyebrow', 'heroEyebrow'] as const;

const isColor = (v: string | null): v is string => !!v && /^(#[0-9a-f]{3,8}$|rgba?\(|hsla?\(|transparent$|color-mix\()/i.test(v);
/** Roles a theme describes in words instead (Super 16's glyphs are coloured per letter). */
const FALLBACK: Partial<Record<ColorRole, ColorRole>> = { glyphBg: 'lineStrong', glyphText: 'text', glyphBorder: 'lineStrong' };

/** Every custom property a theme sets on the root element. */
export function themeVars(t: Theme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const r of COLOR_ROLES) {
    const v = t.colors[r];
    vars[`--color-${r}`] = isColor(v) ? v : FALLBACK[r] && isColor(t.colors[FALLBACK[r]]) ? t.colors[FALLBACK[r]]! : 'transparent';
  }
  for (const [name, value] of Object.entries(TOKENS)) {
    const exact = t.id === DEFAULT_THEME ? DEFAULT_EXACT[name as TokenName] : undefined;
    vars[`--c-${name}`] = exact ?? value;
  }
  for (const [slot, f] of Object.entries(t.fonts)) if (f?.family) vars[`--font-${slot}`] = fontStack(f.family);
  vars['--font-ui'] ??= fontStack('Inter');
  vars['--font-display'] ??= vars['--font-ui'];
  vars['--font-data'] ??= vars['--font-ui'];
  // The roles the UI uses, each mapped to one of the theme's fonts (themes.json fontRoles).
  for (const r of FONT_ROLES) vars[`--font-${r}`] = vars[`--font-${t.fontRoles[r] ?? 'display'}`] ?? vars['--font-display']!;
  // Script eyebrows (Ocean Drive's Yellowtail) are set larger and as written.
  const script = t.fontRoles.heroEyebrow === 'accent';
  vars['--hero-eyebrow-size'] = script ? '24px' : '13px';
  vars['--hero-eyebrow-case'] = script ? 'none' : 'uppercase';
  // Focus ring (§2.2): 3 px with a halo by default; 2 px for ringNoHalo and Clay's ring.
  const thin = t.shape.focusStyle === 'ringNoHalo' || String(t.shape.focusRing ?? '').startsWith('2px');
  vars['--focus-width'] = thin ? '2px' : '3px';
  vars['--panel-shadow'] = typeof t.shape.cardShadow === 'string' ? t.shape.cardShadow : 'none';
  // Shadows and scrims: black on dark themes; a soft warm ink on light ones.
  const light = t.mode === 'light';
  vars['--shadow-rgb'] = light ? '20,20,19' : '0,0,0';
  vars['--shadow-k'] = light ? '0.3' : '1';
  vars['--scrim-rgb'] = light ? '20,20,19' : '7,9,15';
  vars['--scrim-k'] = light ? '0.5' : '1';
  if (t.accents.futureOutline) vars['--c-futureOutline'] = t.accents.futureOutline;
  // Gradients (Ocean Drive): primary button, level badge, the progress ramp.
  for (const [k, v] of Object.entries((t.extra.gradients as Record<string, string>) ?? {})) vars[`--gradient-${k}`] = v;
  // Display-text effects on the wordmark: neon glow, RGB split, phosphor bloom.
  const fx = (type: string) => t.effects.find((e) => e.type === type);
  const glowFx = fx('neonTextGlow') ?? fx('rgbSplit');
  vars['--wordmark-shadow'] = glowFx ? String(glowFx.shadow) : fx('bloom') ? `0 0 8px ${t.colors.focusHalo ?? 'transparent'}` : 'none';
  // Neon Noir's hairline grid behind the screens; the space the hero art needs.
  const grid = fx('hairlineGrid');
  vars['--grid-color'] = grid ? String(grid.color) : 'transparent';
  vars['--grid-size'] = `${Number(grid?.size ?? 40)}px`;
  vars['--hero-art-space'] = fx('retroSun') ? '120px' : '0px';
  // Super 16's dark chrome and four-colour stripe.
  const chrome = t.extra.chrome as Record<string, string> | undefined;
  if (chrome) {
    vars['--chrome-bg'] = chrome.headerBg ?? role('surface');
    vars['--chrome-text'] = chrome.headerText ?? role('text');
    vars['--chrome-muted'] = chrome.headerMuted ?? role('textMuted');
    vars['--chrome-shoulder'] = chrome.shoulderBg ?? chrome.headerBg ?? role('lineStrong');
  }
  const stripe = fx('fourColourStripe')?.colors as string[] | undefined;
  if (stripe?.length) {
    const step = 100 / stripe.length;
    vars['--chrome-stripe'] = `linear-gradient(90deg, ${stripe.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
  }
  // Per-letter buttons (Super 16): the primary button takes the A button's colour.
  const buttons = t.extra.buttonColors as Record<string, { bg: string; fg: string }> | undefined;
  if (buttons?.A) {
    vars['--c-buttonPrimary'] = buttons.A.bg;
    vars['--c-buttonPrimaryText'] = buttons.A.fg;
  }
  // Light themes: secondary buttons are white cards, not grey pills.
  if (light) vars['--c-surfaceButton2'] = role('surfaceRaised');
  // Bordered glyphs (Clay, Dark Clay): the primary glyph is a dark disc with a light letter.
  if (t.glyphs.style === 'filled-bordered') vars['--c-glyphPrimaryText'] = light ? role('bg') : role('text');
  for (const [k, px] of Object.entries(t.shape.radius)) vars[`--radius-${k}`] = `${px}px`;
  return vars;
}
