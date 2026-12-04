// Controller glyphs, buttons and the footer prompt bar (§10.4, §7.0).

import type { CSSProperties, ReactNode } from 'react';
import { C, FONT, chakra } from '../tokens';
import { DpadIcon, MenuIcon, ViewIcon } from './Icons';
import { Ja } from './ThemeArt';
import { useTheme } from '../theme';

type GlyphProps = { name: GlyphName; variant: Variant; size: number };

/** Phosphor: text commands such as [A] and [L1]; on the primary button, inverse video. */
function BracketGlyph({ name, variant, size }: GlyphProps) {
  return (
    <span
      style={{
        flex: 'none',
        font: `400 ${Math.round(size * 0.55)}px/1 var(--font-label)`,
        letterSpacing: 0,
        whiteSpace: 'nowrap',
        color: variant === 'primary' ? C.goldOn : variant === 'gold' ? C.gold : C.glyphText,
      }}
    >
      [{BRACKET_NAME[name] ?? name}]
    </span>
  );
}

/** Neon Noir: chamfered squares with a cyan hairline; shoulders and triggers as skewed blocks. */
function ChamferGlyph({ name, variant, size }: GlyphProps) {
  const cut = 'polygon(7px 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%, 0 7px)';
  const primary = variant === 'primary';
  if (SHOULDER.includes(name)) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 'none',
          minWidth: 32,
          height: 22,
          padding: '0 7px',
          transform: 'skewX(-12deg)',
          background: C.glyphBg,
          borderBottom: `2px solid ${C.cyan}`,
          color: C.glyphText,
          font: chakra(700, 12),
        }}
      >
        {name}
      </span>
    );
  }
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flex: 'none', width: size, height: size, clipPath: cut, background: primary ? C.goldOn : C.cyan }}>
      <span
        style={{
          position: 'absolute',
          inset: primary ? 0 : 1.5,
          clipPath: cut,
          background: primary ? C.goldOn : C.bgBase,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: primary ? C.gold : C.cyan,
          font: chakra(700, Math.round(size / 2)),
        }}
      >
        {name}
      </span>
    </span>
  );
}

type LetterColors = Record<string, { bg: string; fg: string }>;
/** Super 16: A/B/X/Y coloured by letter, dark grey shoulders, tilted View/Menu pills; null for the rest. */
function LetterGlyph({ name, variant, size, colors }: GlyphProps & { colors: LetterColors | undefined }) {
  const c = colors?.[name];
  if (c && FACE.includes(name)) {
    const primary = variant === 'primary';
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 'none',
          width: size,
          height: size,
          borderRadius: '50%',
          background: primary ? '#FFFFFF' : c.bg,
          color: primary ? c.bg : c.fg,
          boxShadow: primary ? undefined : 'inset 0 -2px 0 rgba(0,0,0,0.22)',
          font: chakra(700, Math.round(size / 2)),
        }}
      >
        {name}
      </span>
    );
  }
  if (SHOULDER.includes(name)) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 'none',
          minWidth: 32,
          height: 22,
          padding: '0 8px',
          borderRadius: 11,
          background: 'var(--chrome-shoulder, #3F3F46)',
          color: '#F2F0EA',
          font: chakra(700, 11),
        }}
      >
        {name}
      </span>
    );
  }
  if (name === 'View' || name === 'Menu') {
    return (
      <span aria-label={name} style={{ display: 'inline-block', flex: 'none', width: 26, height: 9, margin: '0 2px', borderRadius: 5, background: 'var(--chrome-shoulder, #3F3F46)', transform: 'rotate(-24deg)' }} />
    );
  }
  return null;
}

export type GlyphName =
  | 'A' | 'B' | 'X' | 'Y'
  | 'L1' | 'R1' | 'L2' | 'R2'
  | 'L4' | 'L5' | 'R4' | 'R5'
  | 'View' | 'Menu' | 'Dpad' | 'LS' | 'RS' | 'L3' | 'R3' | 'LP' | 'RP';

type Variant = 'default' | 'primary' | 'secondary' | 'gold';

const FACE: readonly string[] = ['A', 'B', 'X', 'Y'];
const SHOULDER: readonly string[] = ['L1', 'R1', 'L2', 'R2'];
const BRACKET_NAME: Partial<Record<GlyphName, string>> = { View: 'VIEW', Menu: 'MENU', Dpad: '+' };

/**
 * A controller glyph. Its shape follows the button (spec §10.4); its style
 * follows the theme (docs/themes §2.5): filled, outline, bordered, brackets,
 * chamfer or per-letter colour.
 */
export function Glyph({ name, variant = 'default', size = 28 }: { name: GlyphName; variant?: Variant; size?: number }) {
  const theme = useTheme();
  const style = theme.glyphs.style;
  if (style === 'brackets') return <BracketGlyph name={name} variant={variant} size={size} />;
  if (style === 'chamfer' && (FACE.includes(name) || SHOULDER.includes(name))) return <ChamferGlyph name={name} variant={variant} size={size} />;
  if (style === 'per-letter-colour') {
    const custom = <LetterGlyph name={name} variant={variant} size={size} colors={theme.extra.buttonColors as LetterColors} />;
    if (custom) return custom;
  }
  const fill = variant === 'primary' ? C.goldOn : variant === 'secondary' ? C.glyphRing : C.glyphBg;
  const fg = variant === 'primary' ? C.glyphPrimaryText : variant === 'gold' ? C.gold : C.glyphText;
  const goldFace = variant === 'gold';
  // Outline and bordered glyph styles draw a ring, transparent by default; Ocean Drive's is 2 px and glows.
  const glow = typeof theme.glyphs.glow === 'string' ? theme.glyphs.glow : '';
  const ring = variant === 'primary' ? undefined : `inset 0 0 0 ${glow ? 2 : 1}px var(--color-glyphBorder)${glow ? `, ${glow}` : ''}`;
  const base: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 'none',
    color: goldFace ? C.goldOn : fg,
    ...(ring ? { boxShadow: ring } : {}),
  };
  switch (name) {
    case 'A':
    case 'B':
    case 'X':
    case 'Y':
      return (
        <span style={{ ...base, width: size, height: size, borderRadius: '50%', background: goldFace ? C.gold : fill, font: chakra(700, Math.round(size / 2)) }}>
          {name}
        </span>
      );
    case 'L1':
    case 'R1':
      return (
        <span style={{ ...base, minWidth: 32, height: 24, padding: '0 6px', borderRadius: '8px 8px 4px 4px', background: C.glyphBg, color: C.glyphText, font: chakra(700, 12) }}>
          {name}
        </span>
      );
    case 'L2':
    case 'R2':
      return (
        <span style={{ ...base, minWidth: 32, height: 26, padding: '0 6px', borderRadius: '11px 11px 4px 4px', background: C.glyphBg, color: C.glyphText, font: chakra(700, 12) }}>
          {name}
        </span>
      );
    case 'L4':
    case 'L5':
    case 'R4':
    case 'R5':
      return (
        <span style={{ ...base, minWidth: 30, height: 24, padding: '0 5px', borderRadius: 6, border: `2px solid ${C.glyphOutline}`, color: C.glyphText, font: chakra(700, 11) }}>
          {name}
        </span>
      );
    case 'View':
      return (
        <span style={{ ...base, width: size, height: size, borderRadius: '50%', background: fill, color: C.glyphText }}>
          <ViewIcon />
        </span>
      );
    case 'Menu':
      return (
        <span style={{ ...base, width: size, height: size, borderRadius: '50%', background: fill, color: C.glyphText }}>
          <MenuIcon />
        </span>
      );
    case 'Dpad':
      return (
        <span style={{ ...base, width: size, height: size, borderRadius: '50%', background: fill, color: C.glyphText }}>
          <DpadIcon />
        </span>
      );
    case 'LS':
    case 'RS':
    case 'L3':
    case 'R3':
      return (
        <span
          style={{
            ...base,
            width: size,
            height: size,
            borderRadius: '50%',
            background: C.glyphBg,
            boxShadow: `inset 0 0 0 5px ${C.glyphBg}, inset 0 0 0 7px ${C.glyphOutline}`,
            color: C.glyphText,
            font: chakra(700, 9),
          }}
        >
          {name}
        </span>
      );
    case 'LP':
    case 'RP':
      return (
        <span style={{ ...base, width: 30, height: 28, borderRadius: 7, border: `2px solid ${C.glyphOutline}`, color: C.glyphText, font: chakra(700, 9) }}>
          {name}
        </span>
      );
  }
}

export interface Prompt {
  glyphs: GlyphName[];
  label: string;
  /** Gold face glyph to mark the default action (Session complete). */
  gold?: boolean;
}

/** Prompt labels that have a Japanese companion in Super 16 (labelsJa keys). */
const PROMPT_JA: Record<string, string> = { Open: 'confirm', Back: 'back', Search: 'search', Settings: 'settings', Home: 'home' };

export function PromptItem({ p, size = 15, gap = 10 }: { p: Prompt; size?: number; gap?: number }) {
  const jaKey = PROMPT_JA[p.label];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap, fontSize: size, fontWeight: 500, color: C.textSecondary, whiteSpace: 'nowrap' }}>
      <span style={{ display: 'flex', gap: p.glyphs.length > 1 ? 4 : 0 }}>
        {p.glyphs.map((g) => (
          <Glyph key={g} name={g} variant={p.gold ? 'gold' : 'default'} />
        ))}
      </span>
      {p.label}
      {jaKey ? <Ja k={jaKey} size={Math.max(10, size - 3)} style={{ marginLeft: -4 }} /> : null}
    </div>
  );
}

/** Footer prompt bar (60 px): primary action first, B last. */
export function PromptBar({ prompts, left }: { prompts: Prompt[]; left?: ReactNode }) {
  return (
    <footer
      className="burnin"
      style={{
        position: 'relative',
        height: 60,
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 28,
        padding: '0 40px',
        borderTop: `1px solid ${C.line1}`,
        background: C.bgFooter,
      }}
    >
      {left ? <div style={{ marginRight: 'auto', fontSize: 13, color: C.textDim, display: 'flex', alignItems: 'center', gap: 10 }}>{left}</div> : null}
      {prompts.map((p) => (
        <PromptItem key={p.label + p.glyphs.join()} p={p} />
      ))}
    </footer>
  );
}

export function Button({
  glyph,
  label,
  kind = 'primary',
  focused = false,
  grow = false,
  size = 16,
}: {
  glyph: GlyphName;
  label: string;
  kind?: 'primary' | 'secondary';
  focused?: boolean;
  grow?: boolean;
  size?: number;
}) {
  const primary = kind === 'primary';
  return (
    <div
      className={`focusable btn ${primary ? 'btn-primary' : 'btn-secondary'}${focused ? ' is-focused' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: grow ? 'center' : 'flex-start',
        flex: grow ? 1 : 'none',
        gap: 10,
        height: 46,
        padding: '0 22px 0 9px',
        border: primary ? 0 : `1px solid ${C.glyphRing}`,
        borderRadius: 23,
        background: primary ? C.buttonPrimary : C.surfaceButton2,
        color: primary ? C.buttonPrimaryText : C.textPrimary,
        font: chakra(700, size),
        letterSpacing: '0.06em',
      }}
    >
      <Glyph name={glyph} variant={primary ? 'primary' : 'secondary'} />
      <span className="label">{label}</span>
    </div>
  );
}
