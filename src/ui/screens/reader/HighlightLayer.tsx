// Highlighting in the reader: the boxes drawn over the page, the trackpad
// cursor, and the floating prompt that says what A, B and R2 do right now.

import { forwardRef } from 'react';
import type { Box } from '../../../core/layout/box';
import type { PageTheme } from '../../../core/models';
import { isDarkPage } from '../../../pdf/themes';
import { Glyph, type Prompt } from '../../components/Glyph';
import { C, chakra, shade } from '../../tokens';

/** `match` and `found`: what a search found, and the one it's at. */
export type MarkKind = 'highlight' | 'hover' | 'remove' | 'selection' | 'match' | 'found';

export interface MarkBox {
  key: string;
  /** In the drawn page's (or spread's) units. */
  box: Box;
  kind: MarkKind;
}

const dark = isDarkPage;

function markStyle(kind: MarkKind, theme: PageTheme): React.CSSProperties {
  // Light pages: multiply, so the text stays black under the colour. Dark pages: a plain tint.
  const blend: React.CSSProperties = dark(theme) ? {} : { mixBlendMode: 'multiply' };
  switch (kind) {
    case 'selection':
      return { ...blend, background: dark(theme) ? 'rgba(88,199,230,0.30)' : 'rgba(88,199,230,0.42)' };
    case 'remove':
      return { background: 'rgba(229,72,77,0.28)', boxShadow: '0 0 0 2px #E5484D' };
    case 'hover':
      return { ...blend, background: dark(theme) ? 'rgba(245,185,71,0.34)' : 'rgba(245,185,71,0.55)', boxShadow: `0 0 0 2px ${C.gold}` };
    case 'match':
      return { ...blend, background: dark(theme) ? 'rgba(88,199,230,0.26)' : 'rgba(88,199,230,0.34)' };
    case 'found':
      return { ...blend, background: dark(theme) ? 'rgba(88,199,230,0.42)' : 'rgba(88,199,230,0.6)', boxShadow: `0 0 0 2px ${C.cyan}` };
    default:
      return { ...blend, background: dark(theme) ? 'rgba(245,185,71,0.38)' : 'rgba(245,185,71,0.45)' };
  }
}

/** Boxes as percentages of the drawn size, so they follow every zoom and fit without re-layout. */
export const HighlightMarks = forwardRef<HTMLDivElement, { marks: MarkBox[]; size: { w: number; h: number } | null; theme: PageTheme }>(
  function HighlightMarks({ marks, size, theme }, ref) {
    return (
      <div ref={ref} aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none' }}>
        {size
          ? marks.map((m) => (
              <div
                key={m.key}
                style={{
                  position: 'absolute',
                  left: `${(m.box.x0 / size.w) * 100}%`,
                  top: `${(m.box.y0 / size.h) * 100}%`,
                  width: `${((m.box.x1 - m.box.x0) / size.w) * 100}%`,
                  height: `${((m.box.y1 - m.box.y0) / size.h) * 100}%`,
                  borderRadius: 2,
                  ...markStyle(m.kind, theme),
                }}
              />
            ))
          : null}
      </div>
    );
  },
);

/** An I-beam where the trackpad points (positioned by the reader, without re-rendering). */
export const CursorMark = forwardRef<HTMLDivElement>(function CursorMark(_props, ref) {
  return (
    <div ref={ref} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'none', zIndex: 5 }}>
      <div style={{ position: 'absolute', left: -1, top: -13, width: 2, height: 26, background: C.cyan, boxShadow: '0 0 0 1px rgba(13,17,32,0.85)' }} />
      <div style={{ position: 'absolute', left: -5, top: -14, width: 10, height: 2, background: C.cyan, boxShadow: '0 0 0 1px rgba(13,17,32,0.85)' }} />
      <div style={{ position: 'absolute', left: -5, top: 12, width: 10, height: 2, background: C.cyan, boxShadow: '0 0 0 1px rgba(13,17,32,0.85)' }} />
    </div>
  );
});

/**
 * A small pill: an optional question, then glyph prompts. It sits at the bottom,
 * or at the top while the cursor works on the lower half of the screen.
 */
export function FloatingPrompts({ title, prompts, top = false, bottom = 26 }: { title?: string; prompts: Prompt[]; top?: boolean; bottom?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        ...(top ? { top: 26 } : { bottom }),
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 22,
        padding: '10px 20px',
        borderRadius: 26,
        background: 'rgba(13,17,32,0.92)',
        border: `1px solid ${C.line3}`,
        boxShadow: `0 12px 30px ${shade(0.45)}`,
        pointerEvents: 'none',
        zIndex: 6,
        whiteSpace: 'nowrap',
      }}
    >
      {title ? <span style={{ font: chakra(600, 15), letterSpacing: '0.04em', color: C.textPrimary }}>{title}</span> : null}
      {prompts.map((p) => (
        <span key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: C.textSecondary }}>
          {p.glyphs.map((g) => (
            <Glyph key={g} name={g} size={26} />
          ))}
          {p.label}
        </span>
      ))}
    </div>
  );
}
