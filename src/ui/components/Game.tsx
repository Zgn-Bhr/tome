// Game-layer components: hex badges, ring, week dots, level block, streak,
// segmented progress and stat tiles (§10.4).

import type { CSSProperties, ReactNode } from 'react';
import type { Theme } from '../../core/themes';
import type { Stage } from '../../core/models';
import type { WeekDotState } from '../../core/gamification/streak';
import type { LevelInfo } from '../../core/gamification/levels';
import { C, HEX, chakra, glow } from '../tokens';
import { Flame } from './Icons';
import { useTheme } from '../theme';

export function Hex({
  w,
  h,
  fill,
  children,
  outline,
  inner = C.surfaceHexInner,
}: {
  w: number;
  h: number;
  fill: string;
  children?: ReactNode;
  /** Outlined hex: `fill` is the ring, `inner` the centre. */
  outline?: { w: number; h: number };
  inner?: string;
}) {
  return (
    <div style={{ width: w, height: h, flex: 'none', clipPath: HEX, background: fill, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {outline ? (
        <div style={{ width: outline.w, height: outline.h, clipPath: HEX, background: inner, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
      ) : (
        children
      )}
    </div>
  );
}

export function LevelBlock({ info }: { info: LevelInfo }) {
  const pct = Math.round((info.intoLevel / info.needed) * 100);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Hex w={42} h={38} fill={C.gold}>
        <span style={{ color: C.goldOn, font: chakra(700, 16) }}>{info.level}</span>
      </Hex>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ width: 120, height: 6, borderRadius: 3, background: C.track, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: C.gold }} />
        </div>
        <span style={{ fontSize: 12, color: C.textMuted }}>
          {info.intoLevel.toLocaleString('en-US')} / {info.needed.toLocaleString('en-US')} XP
        </span>
      </div>
    </div>
  );
}

export function StreakBadge({ days }: { days: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, font: chakra(700, 16), color: C.gold }}>
      <Flame />
      <span className="label">
        {days} {days === 1 ? 'day' : 'days'}
      </span>
    </div>
  );
}

/** 64 px ring, stroke 7, round cap, starting at 12 o'clock. */
export function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const r = 27;
  const circ = 2 * Math.PI * r;
  const frac = Math.min(1, max > 0 ? value / max : 0);
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={label} style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r={r} fill="none" stroke={C.track} strokeWidth="7" />
      {frac > 0 ? (
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={C.gold}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${frac * circ} ${circ}`}
          transform="rotate(-90 32 32)"
        />
      ) : null}
      <text x="32" y="38" textAnchor="middle" fontFamily="Chakra Petch, sans-serif" fontWeight="700" fontSize="17" fill={C.textPrimary}>
        {value}
      </text>
    </svg>
  );
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function WeekDots({ states, size = 24, halo }: { states: WeekDotState[]; size?: number; halo?: number }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {states.map((s, i) => {
        const base = {
          width: size,
          height: size,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          font: chakra(700, size > 24 ? 12 : 11),
        } as const;
        if (s === 'qualified')
          return (
            <span key={i} style={{ ...base, background: C.gold, color: C.goldOn, boxShadow: halo === i ? `0 0 0 4px ${glow(C.gold, 25)}, 0 0 16px ${glow(C.gold, 50)}` : undefined }}>
              {DAY_LETTERS[i]}
            </span>
          );
        if (s === 'today-pending')
          return (
            <span key={i} style={{ ...base, border: `2px solid ${C.cyan}`, color: C.cyan }}>
              {DAY_LETTERS[i]}
            </span>
          );
        return (
          <span key={i} style={{ ...base, background: C.surfaceDot, color: C.textDim }}>
            {DAY_LETTERS[i]}
          </span>
        );
      })}
    </div>
  );
}

export type SegmentState = { kind: 'cleared' } | { kind: 'current'; fraction: number } | { kind: 'future' } | { kind: 'final' };

/** Equal-width stage segments (Home, Library panel): they read as stages. */
export function SegmentedProgress({ segments, height = 10, gap = 4, radius = 3 }: { segments: SegmentState[]; height?: number; gap?: number; radius?: number }) {
  return (
    <div aria-hidden="true" style={{ display: 'flex', gap }}>
      {segments.map((s, i) => (
        <Segment key={i} s={s} height={height} radius={radius} index={i} />
      ))}
    </div>
  );
}

/** Ocean Drive's sunset ramp (docs/themes §2.3): cleared stages step through it. */
export function rampColors(t: Theme): string[] {
  const a = t.accents;
  return [a.sun ?? '#FFD34E', '#FFB146', a.sunset ?? '#FF8A3D', '#FF6A72', t.colors.reward ?? '#FF4FA8', a.violet ?? '#9B3BD6'];
}

export function Segment({ s, height, radius, flex = 1, index = 0 }: { s: SegmentState; height: number; radius: number; flex?: number; index?: number }) {
  const theme = useTheme();
  const style = theme.shape.progressStyle;
  // segmentOutline (True Black, docs/themes §2.3): stages still ahead are outlines, not fills.
  const outline = style === 'segmentOutline' && (s.kind === 'future' || s.kind === 'current');
  let bg = s.kind === 'cleared' ? C.gold : s.kind === 'final' ? C.goldBorder : outline ? 'transparent' : C.track;
  let extra: CSSProperties = outline ? { boxShadow: `inset 0 0 0 1px ${C.futureOutline}` } : {};
  if (style === 'segmentRamp' && s.kind === 'cleared') {
    const ramp = rampColors(theme);
    bg = ramp[index % ramp.length]!;
  } else if (style === 'block') {
    // Phosphor: squares; cleared filled, current a 2 px outline in text, future a 1 px dim outline.
    extra = { borderRadius: 0 };
    if (s.kind === 'current') extra.boxShadow = `inset 0 0 0 2px ${C.textPrimary}`;
    if (s.kind === 'future') extra.boxShadow = `inset 0 0 0 1px ${C.textDim}`;
    if (s.kind !== 'cleared') bg = 'transparent';
  } else if (style === 'skew') {
    extra = { borderRadius: 0, transform: 'skewX(-30deg)' };
  } else if (style === 'pixel') {
    // Super 16: square-cornered, 8 px, a 2 px darker base.
    extra = { borderRadius: 0, height: Math.min(height, 8), boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.15)' };
  }
  return (
    <div
      style={{
        flex,
        minWidth: 2,
        height,
        borderRadius: radius,
        background: bg,
        overflow: 'hidden',
        ...extra,
      }}
    >
      {s.kind === 'current' ? <div style={{ width: `${Math.round(s.fraction * 100)}%`, height: '100%', background: C.cyan }} /> : null}
    </div>
  );
}

/** Segment states for a book's stages at `page` (position-based until M3 counts pages). */
export function stageSegments(stages: readonly Stage[], page: number, clearedIdx: ReadonlySet<number> = new Set()): SegmentState[] {
  return stages.map((st) => {
    if (clearedIdx.has(st.index)) return { kind: 'cleared' };
    if (page >= st.startPage && page <= st.endPage) {
      const len = st.endPage - st.startPage + 1;
      return { kind: 'current', fraction: Math.max(0.04, (page - st.startPage + 1) / len) };
    }
    return { kind: 'future' };
  });
}

export function Bar({ fraction, color = C.gold, height = 4, track = C.track }: { fraction: number; color?: string; height?: number; track?: string }) {
  return (
    <div style={{ height, borderRadius: height / 2, background: track }}>
      {fraction > 0 ? <div style={{ width: `${Math.min(100, fraction * 100)}%`, height: '100%', borderRadius: height / 2, background: color }} /> : null}
    </div>
  );
}

export function StatTile({ value, label, large = false }: { value: string; label: string; large?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: large ? 8 : 5 }}>
      <span style={{ font: chakra(700, large ? 40 : 20) }}>{value}</span>
      <span style={{ fontSize: 12, color: C.textDim }}>{label}</span>
    </div>
  );
}

export function Eyebrow({
  children,
  color = C.cyan,
  size = 13,
  spacing = '0.16em',
  hero = false,
}: {
  children: ReactNode;
  color?: string;
  size?: number;
  spacing?: string;
  /** The Home hero's eyebrow: some themes set it in a script face (fontRoles.heroEyebrow). */
  hero?: boolean;
}) {
  return (
    // Wide pixel faces (Super 16) set eyebrows a little smaller and tighter: --eyebrow-scale, --eyebrow-track.
    <span
      className={hero ? 'label hero-eyebrow' : 'label'}
      style={{
        font: `600 calc(${size}px * var(--eyebrow-scale, 1))/1 var(--font-${hero ? 'heroEyebrow' : 'eyebrow'})`,
        letterSpacing: `calc(${spacing} * var(--eyebrow-track, 1))`,
        color,
      }}
    >
      {children}
    </span>
  );
}
