// Serpentine stage map (§7.3, artboard BookDetails). Row 1 runs left→right,
// row 2 right→left, and so on. Used by Book details and the reader overlay.

import type { CSSProperties, ReactNode } from 'react';
import type { Stage } from '../../core/models';
import { stageNumeral } from '../../core/stages/derive';
import { C, VHEX, chakra, glow } from '../tokens';
import { Check, Trophy } from './Icons';
import { useTheme } from '../theme';
import { rampColors } from './Game';

export const MAP_W = 820;

interface Geometry {
  perRow: number;
  node: number;
  pitch: number;
  labelGap: number;
  xs: number[];
  visibleRows: number;
}

/** Node layout for `count` stages across a map `width` wide (820 on the Deck: 5 per row, or 7 when compact). */
export function geometry(count: number, width = MAP_W): Geometry {
  const span = width - 130; // the first and last nodes sit 65 px in
  const compact = count > 40;
  const perRow = compact ? Math.max(7, Math.round(span / 115) + 1) : Math.max(5, Math.round(span / 172.5) + 1);
  const step = span / (perRow - 1);
  const xs = Array.from({ length: perRow }, (_, i) => 65 + i * step);
  return compact ? { perRow, node: 40, pitch: 110, labelGap: 8, xs, visibleRows: 3 } : { perRow, node: 56, pitch: 150, labelGap: 10, xs, visibleRows: 3 };
}

export function stagePos(i: number, g: Geometry): { x: number; y: number; row: number } {
  const row = Math.floor(i / g.perRow);
  const inRow = i % g.perRow;
  const col = row % 2 === 0 ? inRow : g.perRow - 1 - inRow;
  return { x: g.xs[col]!, y: row * g.pitch + g.node / 2, row };
}

export type StageState = 'cleared' | 'current' | 'future';

export function StageMap({
  stages,
  currentIndex,
  cleared,
  focusedIndex,
  height = 400,
  width = MAP_W,
}: {
  stages: readonly Stage[];
  /** The stage holding the reading position, or -1 if the book is unopened. */
  currentIndex: number;
  cleared: ReadonlySet<number>;
  focusedIndex: number;
  height?: number;
  /** The map's width (wider on a wider screen). */
  width?: number;
}) {
  const g = geometry(stages.length, width);
  const rows = Math.ceil(stages.length / g.perRow);
  const focusRow = Math.floor(Math.max(0, focusedIndex) / g.perRow);
  const firstRow = Math.max(0, Math.min(rows - g.visibleRows, focusRow - 1));
  const stateOf = (i: number): StageState => (cleared.has(i) ? 'cleared' : i === currentIndex ? 'current' : 'future');
  // Themed maps draw the path still ahead dashed (docs/themes §2.4); the default keeps it solid.
  const shape = useTheme().shape;
  const dashed = shape.nodeStyle !== 'circle' || shape.progressStyle === 'segmentRamp';
  const ahead = (deg: number) => (dashed ? `repeating-linear-gradient(${deg}deg, ${C.track} 0 8px, transparent 8px 14px)` : C.track);

  return (
    <div style={{ position: 'relative', width: width + 20, height: height + 44, overflow: 'hidden', margin: '0 -10px', padding: '44px 10px 0' }}>
      <div style={{ position: 'relative', width, transform: `translateY(${-firstRow * g.pitch}px)`, transition: 'transform 200ms ease-out' }}>
        {stages.slice(0, -1).map((s, i) => {
          const a = stagePos(i, g);
          const b = stagePos(i + 1, g);
          const gold = cleared.has(i + 1) && cleared.has(i);
          if (a.row === b.row) {
            const left = Math.min(a.x, b.x);
            return <div key={`p${s.index}`} aria-hidden="true" style={{ position: 'absolute', left, top: a.y - 2, width: Math.abs(b.x - a.x), height: 4, borderRadius: 2, background: gold ? C.gold : ahead(90) }} />;
          }
          return <div key={`p${s.index}`} aria-hidden="true" style={{ position: 'absolute', left: a.x - 2, top: a.y, width: 4, height: b.y - a.y, background: gold ? C.gold : ahead(180) }} />;
        })}
        {stages.map((s, i) => (
          <Node key={s.index} stage={s} g={g} state={stateOf(i)} focused={i === focusedIndex} />
        ))}
      </div>
    </div>
  );
}

function Node({ stage, g, state, focused }: { stage: Stage; g: Geometry; state: StageState; focused: boolean }) {
  const p = stagePos(stage.index, g);
  const n = g.node;
  const numeral = stageNumeral(stage);
  const ring = focused
    ? { outline: `3px solid ${C.cyan}`, outlineOffset: 5, boxShadow: `0 0 0 11px ${glow(C.cyan, 14)}${state === 'current' ? `, 0 0 28px ${glow(C.cyan, 35)}` : ''}` }
    : {};
  const labelTop = p.y + n / 2 + g.labelGap + (focused ? 6 : 0);
  const compact = n < 56;

  const theme = useTheme();
  const { finalNode, nodeStyle } = theme.shape;
  const ramp = theme.shape.progressStyle === 'segmentRamp';
  let body;
  if (stage.isFinal && finalNode !== 'hex' && finalNode !== 'doubleRing') {
    body = <FinalNode kind={finalNode} x={p.x} y={p.y} d={compact ? 50 : 64} done={state === 'cleared'} focused={focused} ring={ring} />;
  } else if (!stage.isFinal && (nodeStyle !== 'circle' || ramp)) {
    body = <ThemedNode style={ramp ? 'ramp' : nodeStyle} index={stage.index} x={p.x} y={p.y} n={n} state={state} numeral={numeral} compact={compact} ring={ring} rampColor={ramp ? rampColors(theme)[stage.index % 6]! : ''} />;
  } else if (stage.isFinal && finalNode === 'doubleRing') {
    // Clay, Dark Clay (docs/themes §2.4): two rings in the reward colour, filled once cleared.
    const done = state === 'cleared';
    const d = compact ? 50 : 64;
    body = (
      <div
        style={{
          position: 'absolute',
          left: p.x - d / 2,
          top: p.y - d / 2,
          width: d,
          height: d,
          borderRadius: '50%',
          border: `2px solid ${C.gold}`,
          padding: 4,
          ...ring,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            border: `2px solid ${C.gold}`,
            background: done ? C.gold : 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Trophy size={compact ? 16 : 20} color={done ? C.goldOn : C.goldText} />
        </div>
      </div>
    );
  } else if (stage.isFinal) {
    const ow = compact ? 50 : 68;
    const oh = compact ? 54 : 72;
    const done = state === 'cleared';
    // The focus glow sits on a wrapper: clip-path would clip a filter on the hex itself.
    body = (
      <div
        style={{
          position: 'absolute',
          left: p.x - ow / 2,
          top: p.y - oh / 2,
          width: ow,
          height: oh,
          filter: focused ? `drop-shadow(0 0 3px ${glow(C.cyan, 90)}) drop-shadow(0 0 14px ${glow(C.cyan, 60)})` : undefined,
        }}
      >
      <div
        style={{
          width: ow,
          height: oh,
          clipPath: VHEX,
          background: focused ? C.cyan : done ? C.gold : state === 'current' ? C.cyan : C.goldBorder,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: ow - 8,
            height: oh - 8,
            clipPath: VHEX,
            background: done ? C.gold : C.surfaceHexInner,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Trophy size={compact ? 20 : 26} color={done ? C.goldOn : C.gold} />
        </div>
      </div>
      </div>
    );
  } else if (state === 'cleared') {
    body = (
      <div style={{ position: 'absolute', left: p.x - n / 2, top: p.y - n / 2, width: n, height: n, borderRadius: '50%', background: C.gold, display: 'flex', alignItems: 'center', justifyContent: 'center', ...ring }}>
        <Check size={compact ? 16 : 22} />
      </div>
    );
  } else if (state === 'current') {
    body = (
      <div
        style={{
          position: 'absolute',
          left: p.x - n / 2,
          top: p.y - n / 2,
          width: n,
          height: n,
          borderRadius: '50%',
          background: C.surfaceInset,
          border: `3px solid ${C.cyan}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          font: chakra(700, numeral.length > 3 ? 13 : compact ? 13 : 16),
          color: C.cyan,
          ...ring,
        }}
      >
        {numeral}
      </div>
    );
  } else {
    body = (
      <div
        style={{
          position: 'absolute',
          left: p.x - n / 2,
          top: p.y - n / 2,
          width: n,
          height: n,
          borderRadius: '50%',
          background: C.surfaceNode,
          border: `2px solid ${C.line4}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          font: chakra(700, numeral.length > 3 ? 13 : compact ? 12 : 15),
          color: C.textMuted,
          ...ring,
        }}
      >
        {numeral}
      </div>
    );
  }

  const labelColor = state === 'current' ? C.textPrimary : state === 'cleared' ? C.textMuted : C.textDim;
  return (
    <>
      {state === 'current' ? (
        <span style={{ position: 'absolute', left: p.x - 50, top: p.y - n / 2 - 30, width: 100, textAlign: 'center', font: chakra(700, 10), letterSpacing: '0.14em', color: C.cyan }}>
          <span className="label">You are here</span>
        </span>
      ) : null}
      {body}
      <div
        style={{
          position: 'absolute',
          left: p.x - (compact ? 54 : 65),
          top: stage.isFinal ? p.y + (compact ? 27 : 36) + 2 : labelTop,
          width: compact ? 108 : 130,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 4,
          textAlign: 'center',
        }}
      >
        {stage.isFinal ? (
          <span className="label" style={{ font: chakra(600, 11), letterSpacing: '0.12em', color: C.goldText }}>
            Final stage
          </span>
        ) : state !== 'future' && stage.numeral ? (
          <span className="label" style={{ font: chakra(600, 11), letterSpacing: '0.12em', color: state === 'current' ? C.cyan : C.textDim }}>
            {numeral}
          </span>
        ) : null}
        <span className="clamp2" style={{ fontSize: 13, color: labelColor, fontWeight: state === 'current' ? 600 : 400 }}>
          {stage.label}
        </span>
      </div>
    </>
  );
}

type Ring = CSSProperties;

/**
 * Stage nodes of the themes (docs/themes §2.4): Ocean Drive's ramp circles,
 * Phosphor's squares, Neon Noir's diamonds and Super 16's coins.
 */
function ThemedNode({
  style,
  x,
  y,
  n,
  state,
  numeral,
  compact,
  ring,
  rampColor,
}: {
  style: string;
  index: number;
  x: number;
  y: number;
  n: number;
  state: StageState;
  numeral: string;
  compact: boolean;
  ring: Ring;
  rampColor: string;
}) {
  const diamond = style === 'diamond';
  const d = diamond ? Math.round(n * 0.78) : n;
  const box: CSSProperties = {
    position: 'absolute',
    left: x - d / 2,
    top: y - d / 2,
    width: d,
    height: d,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: style === 'square' || diamond ? 0 : '50%',
    transform: diamond ? 'rotate(45deg)' : undefined,
  };
  // A diamond's content stands upright again.
  const upright = (c: ReactNode) => (diamond ? <span style={{ display: 'flex', transform: 'rotate(-45deg)' }}>{c}</span> : c);
  const num = (color: string) => upright(<span style={{ font: chakra(700, numeral.length > 3 ? 13 : compact ? 13 : 16), color }}>{numeral}</span>);

  if (state === 'cleared') {
    if (style === 'coin') {
      // Super 16: a gold coin with a darker rim and a shine slit.
      return (
        <div style={{ ...box, background: C.gold, border: '3px solid #C99A0E', boxShadow: 'inset 0 -3px 0 rgba(0,0,0,0.12)', ...ring }}>
          <span style={{ width: Math.round(n * 0.12), height: Math.round(n * 0.46), borderRadius: 3, background: 'rgba(255,255,255,0.75)', boxShadow: '0 0 0 2px rgba(201,154,14,0.55)' }} />
        </div>
      );
    }
    const bg = style === 'ramp' ? rampColor : C.gold;
    const halo = style === 'ramp' ? { boxShadow: `0 0 16px ${glow(C.gold, 55)}` } : {};
    return <div style={{ ...box, background: bg, ...halo, ...ring }}>{upright(<Check size={compact ? 16 : 22} />)}</div>;
  }
  if (state === 'current') {
    const border = style === 'coin' ? 4 : style === 'diamond' ? 2 : 3;
    const halo = style === 'coin' ? {} : { boxShadow: `0 0 18px ${glow(C.cyan, style === 'square' ? 45 : 50)}` };
    return <div style={{ ...box, background: C.surfaceInset, border: `${border}px solid ${C.cyan}`, ...halo, ...ring }}>{num(C.cyan)}</div>;
  }
  if (style === 'square') return <div style={{ ...box, background: 'transparent', border: `1px solid ${C.textDim}`, ...ring }}>{num(C.textDim)}</div>;
  return <div style={{ ...box, background: C.surfaceNode, border: `${style === 'coin' ? 4 : 2}px solid ${C.line4}`, ...ring }}>{num(C.textMuted)}</div>;
}

const STAR = 'M50 4 L62 36 L96 37 L69 58 L79 92 L50 72 L21 92 L31 58 L4 37 L38 36 Z';

/** Final stages of the themes: Ocean Drive's sun, Phosphor's double square, Neon Noir's double diamond, Super 16's star. */
function FinalNode({ kind, x, y, d, done, focused, ring }: { kind: string; x: number; y: number; d: number; done: boolean; focused: boolean; ring: Ring }) {
  const at: CSSProperties = { position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d };
  const accents = useTheme().accents;
  if (kind === 'sun') {
    // The ring sits on a wrapper: the stripes' mask would clip it.
    return (
      <div style={{ ...at, borderRadius: '50%', ...ring }}>
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            opacity: done ? 1 : 0.5,
            background: `linear-gradient(180deg, ${accents.sun ?? '#FFD34E'} 0%, ${accents.sunset ?? '#FF8A3D'} 55%, ${C.gold} 100%)`,
            WebkitMaskImage: SUN_STRIPES,
            maskImage: SUN_STRIPES,
          }}
        />
      </div>
    );
  }
  if (kind === 'doubleSquare') {
    return (
      <div style={{ ...at, border: `6px double ${C.gold}`, background: done ? C.gold : C.surfaceInset, display: 'flex', alignItems: 'center', justifyContent: 'center', ...ring }}>
        <span style={{ font: `400 ${Math.round(d * 0.5)}px/1 var(--font-label)`, color: done ? C.goldOn : C.gold, transform: 'translateY(2px)' }}>*</span>
      </div>
    );
  }
  if (kind === 'doubleDiamond') {
    const s = Math.round(d * 0.78);
    return (
      <div style={{ position: 'absolute', left: x - s / 2, top: y - s / 2, width: s, height: s, transform: 'rotate(45deg)', border: `2px solid ${C.gold}`, padding: 4, ...ring }}>
        <div style={{ width: '100%', height: '100%', border: `2px solid ${C.gold}`, background: done ? C.gold : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ display: 'flex', transform: 'rotate(-45deg)' }}>
            <Trophy size={d < 60 ? 16 : 20} color={done ? C.goldOn : C.goldText} />
          </span>
        </div>
      </div>
    );
  }
  // star (Super 16): the focus glow is a drop shadow, which follows the star's outline.
  return (
    <div style={{ ...at, filter: focused ? `drop-shadow(0 0 0 ${C.cyan}) drop-shadow(0 0 4px ${C.cyan}) drop-shadow(0 0 10px ${glow(C.cyan, 60)})` : undefined }}>
      <svg width={d} height={d} viewBox="0 0 100 100" aria-hidden="true">
        <path d={STAR} fill={done ? C.gold : C.surfaceNode} stroke={done ? '#C99A0E' : C.line4} strokeWidth="6" strokeLinejoin="round" />
        {done ? <path d="M40 30 L46 30 L44 46 L38 46 Z" fill="rgba(255,255,255,0.7)" /> : null}
      </svg>
    </div>
  );
}

const SUN_STRIPES =
  'linear-gradient(180deg, #000 0 52%, transparent 52% 56%, #000 56% 66%, transparent 66% 71%, #000 71% 79%, transparent 79% 85%, #000 85% 91%, transparent 91%)';
