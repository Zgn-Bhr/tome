// Theme decoration (docs/themes/THEMES.md §1.4): the screen effects layer, the
// Home hero's art, and Super 16's Japanese companion labels. All of it is
// pointer-events: none, never animates when idle, and goes with Visual effects
// = Off (the labels follow their own setting).

import type { CSSProperties } from 'react';
import { useApp } from '../store';
import { useTheme } from '../theme';
import { C } from '../tokens';

const hexToUnit = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(4));
};

/**
 * Screen effects above the UI: Phosphor's scanlines, CRT vignette and rounded
 * screen, plus the SVG filter its duotone covers use. Scanlines and vignette
 * are never drawn over the reader page.
 */
export function ScreenEffects({ reading }: { reading: boolean }) {
  const theme = useTheme();
  const effects = useApp((s) => s.settings.appearance.effects);
  const fx = (type: string) => theme.effects.find((e) => e.type === type);
  const scan = fx('scanlines');
  const vignette = fx('crtVignette');
  const duotone = fx('duotoneCovers');
  const layer: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };
  const lo = hexToUnit(theme.colors.line ?? '#000000');
  const hi = hexToUnit(theme.colors.text ?? '#FFFFFF');
  const paper = hexToUnit(theme.colors.surface ?? '#000000');
  const matrix = '0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0';
  return (
    <>
      {duotone ? (
        <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
          {/* Luminance 0 → line, 1 → text (comic art). */}
          <filter id="tome-duotone" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={matrix} />
            <feComponentTransfer>
              <feFuncR type="table" tableValues={`${lo[0]} ${hi[0]}`} />
              <feFuncG type="table" tableValues={`${lo[1]} ${hi[1]}`} />
              <feFuncB type="table" tableValues={`${lo[2]} ${hi[2]}`} />
            </feComponentTransfer>
          </filter>
          {/* Printed pages: ink → text, paper → surface, like the Phosphor page theme. */}
          <filter id="tome-duotone-ink" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={matrix} />
            <feComponentTransfer>
              <feFuncR type="table" tableValues={`${hi[0]} ${paper[0]}`} />
              <feFuncG type="table" tableValues={`${hi[1]} ${paper[1]}`} />
              <feFuncB type="table" tableValues={`${hi[2]} ${paper[2]}`} />
            </feComponentTransfer>
          </filter>
        </svg>
      ) : null}
      {scan && effects === 'full' && !reading ? <div aria-hidden="true" style={{ ...layer, zIndex: 400, background: String(scan.css) }} /> : null}
      {vignette && effects !== 'off' && !reading ? <div aria-hidden="true" style={{ ...layer, zIndex: 401, boxShadow: String(vignette.css) }} /> : null}
      {vignette ? (
        // The rounded screen: everything outside a radius-22 frame is black.
        <div aria-hidden="true" style={{ ...layer, zIndex: 402, borderRadius: theme.shape.radius.screen ?? 22, boxShadow: '0 0 0 80px #000' }} />
      ) : null}
    </>
  );
}

/** The Home hero's decoration: Ocean Drive's sun and palm, Neon Noir's HUD brackets. */
export function HeroArt() {
  const theme = useTheme();
  const effects = useApp((s) => s.settings.appearance.effects);
  if (effects === 'off') return null;
  const fx = (type: string) => theme.effects.find((e) => e.type === type);
  const sun = fx('retroSun');
  const palm = fx('palmSilhouette');
  const brackets = fx('hudBrackets');
  const a = theme.accents;
  const size = Number(sun?.size ?? 96);
  const bracket = (pos: CSSProperties, edges: string): CSSProperties => ({
    position: 'absolute',
    width: 14,
    height: 14,
    pointerEvents: 'none',
    borderColor: C.cyan,
    borderStyle: 'solid',
    borderWidth: edges,
    ...pos,
  });
  return (
    <>
      {sun ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 30,
            top: 18,
            width: size,
            height: size,
            borderRadius: '50%',
            pointerEvents: 'none',
            opacity: effects === 'reduced' ? 0.7 : 1,
            background: `linear-gradient(180deg, ${a.sun ?? '#FFD34E'} 0%, ${a.sunset ?? '#FF8A3D'} 55%, ${theme.colors.reward ?? '#FF4FA8'} 100%)`,
            // The horizon stripes: gaps that widen towards the bottom.
            WebkitMaskImage: `linear-gradient(180deg, #000 0 52%, transparent 52% 56%, #000 56% 66%, transparent 66% 71%, #000 71% 79%, transparent 79% 85%, #000 85% 91%, transparent 91%)`,
            maskImage: `linear-gradient(180deg, #000 0 52%, transparent 52% 56%, #000 56% 66%, transparent 66% 71%, #000 71% 79%, transparent 79% 85%, #000 85% 91%, transparent 91%)`,
            boxShadow: `0 0 40px ${a.sunset ?? '#FF8A3D'}55`,
          }}
        />
      ) : null}
      {palm ? (
        <svg aria-hidden="true" width="92" height="120" viewBox="0 0 92 120" style={{ position: 'absolute', right: 8, bottom: 0, pointerEvents: 'none' }}>
          <g fill={a.palm ?? '#0B0518'}>
            <path d="M52 120 C50 92 47 70 44 48 L48 47 C51 70 55 93 58 120 Z" />
            <path d="M46 46 C34 34 18 32 4 40 C18 36 32 40 44 50 Z" />
            <path d="M46 46 C40 28 28 18 12 16 C26 22 36 32 42 48 Z" />
            <path d="M47 45 C52 26 64 14 80 12 C68 20 58 30 50 48 Z" />
            <path d="M48 46 C62 36 78 36 90 44 C76 40 62 42 50 50 Z" />
            <path d="M47 46 C46 30 50 16 58 6 C54 18 52 30 50 47 Z" />
          </g>
        </svg>
      ) : null}
      {brackets ? (
        <>
          <span aria-hidden="true" style={bracket({ top: 10, right: 10 }, '2px 2px 0 0')} />
          <span aria-hidden="true" style={bracket({ bottom: 10, left: 10 }, '0 0 2px 2px')} />
        </>
      ) : null}
    </>
  );
}

/** Super 16's Japanese companion label for `k` (labelsJa), when the theme has them and the setting is on. */
export function Ja({ k, size = 11, style }: { k: string; size?: number; style?: CSSProperties }) {
  const text = useJa()(k);
  if (!text) return null;
  return (
    <span lang="ja" className="ja" style={{ font: `400 ${size}px/1 var(--font-jp)`, letterSpacing: 0, textTransform: 'none', color: C.textMuted, whiteSpace: 'nowrap', ...style }}>
      {text}
    </span>
  );
}

/** Look up a Japanese companion label, or null. */
export function useJa(): (k: string) => string | null {
  const theme = useTheme();
  const on = useApp((s) => s.settings.appearance.jpLabels);
  const labels = theme.extra.labelsJa as Record<string, string> | undefined;
  return (k) => (on && labels ? (labels[k] ?? null) : null);
}
