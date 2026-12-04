// Which controller to read, and how to read one without the W3C "standard"
// mapping (§6.2, widened at the owner's request for external controllers).
//
// The Deck's own controller reaches Tome as Steam Input's virtual pad, which
// the browser maps as "standard". An external controller may instead show up
// as a raw device with no mapping (Steam Input off for it, or a pad the
// browser doesn't know). Any pad can now take over with a button press; a
// standard pad still wins a tie, because one controller can appear twice
// (Steam's virtual pad plus the raw device).

import type { Button } from './actions';
import type { PadFrame } from './engine';

/** The parts of the browser's Gamepad that Tome reads. */
export interface RawPad {
  index: number;
  id: string;
  mapping: string;
  connected: boolean;
  buttons: readonly { pressed: boolean; value: number }[];
  axes: readonly number[];
}

/**
 * How a pad's buttons and axes are read.
 * - standard: the W3C layout (§6.2).
 * - linux: the Linux joystick layout of an Xbox-style pad, as the browser
 *   passes it on when it has no mapping: triggers on axes 2 and 5 (resting
 *   at -1), right stick on axes 3/4, D-pad on axes 6/7.
 * - generic: anything else; read with the standard indices, which most pads
 *   roughly follow for the face buttons, shoulders and left stick.
 */
export type PadLayout = 'standard' | 'linux' | 'generic';

const STANDARD: [number, Button][] = [
  [0, 'A'],
  [1, 'B'],
  [2, 'X'],
  [3, 'Y'],
  [4, 'L1'],
  [5, 'R1'],
  [8, 'View'],
  [9, 'Menu'],
  [10, 'L3'],
  [11, 'R3'],
  [12, 'Up'],
  [13, 'Down'],
  [14, 'Left'],
  [15, 'Right'],
];

/**
 * Linux button order: A B X Y LB RB, then (on pads that report them) L2 and
 * R2 as buttons, then View Menu Guide L3 R3, then any extras (a share
 * button, or the D-pad as four buttons: left right up down).
 */
function linuxButtons(count: number): [number, Button][] {
  const off = count === 13 || count === 14 ? 2 : 0;
  const map: [number, Button][] = [
    [0, 'A'],
    [1, 'B'],
    [2, 'X'],
    [3, 'Y'],
    [4, 'L1'],
    [5, 'R1'],
    [6 + off, 'View'],
    [7 + off, 'Menu'],
    [9 + off, 'L3'],
    [10 + off, 'R3'],
  ];
  if (count >= 15) map.push([11, 'Left'], [12, 'Right'], [13, 'Up'], [14, 'Down']);
  return map;
}

const LOW = -0.5;

/** `rest`: the pad's axes when Tome first saw it. */
export function padLayout(pad: RawPad, rest: readonly number[]): PadLayout {
  if (pad.mapping === 'standard') return 'standard';
  const n = pad.buttons.length;
  if (pad.axes.length >= 6 && n >= 11 && n <= 16 && (rest[2] ?? 0) <= LOW && (rest[5] ?? 0) <= LOW) return 'linux';
  return 'generic';
}

const trigger = (v: number): number => Math.min(1, Math.max(0, (v + 1) / 2));

/** One pad's state as a PadFrame. */
export function padFrame(pad: RawPad, rest: readonly number[] = []): PadFrame {
  const layout = padLayout(pad, rest);
  const buttons = new Set<Button>();
  const map = layout === 'linux' ? linuxButtons(pad.buttons.length) : STANDARD;
  for (const [i, b] of map) if (pad.buttons[i]?.pressed) buttons.add(b);
  const ax = (i: number): number => pad.axes[i] ?? 0;
  if (layout === 'linux') {
    if (ax(6) < LOW) buttons.add('Left');
    if (ax(6) > -LOW) buttons.add('Right');
    if (ax(7) < LOW) buttons.add('Up');
    if (ax(7) > -LOW) buttons.add('Down');
    return { buttons, lx: ax(0), ly: ax(1), rx: ax(3), ry: ax(4), l2: trigger(ax(2)), r2: trigger(ax(5)) };
  }
  // A generic pad's axis that rested far off centre isn't a stick (often a
  // trigger), so it's left out rather than read as a stick held over.
  const stick = (i: number): number => (layout === 'generic' && Math.abs(rest[i] ?? 0) > -LOW ? 0 : ax(i));
  return {
    buttons,
    lx: stick(0),
    ly: stick(1),
    rx: stick(2),
    ry: stick(3),
    l2: pad.buttons[6]?.value ?? 0,
    r2: pad.buttons[7]?.value ?? 0,
  };
}

/** A standard pad's press this recently keeps a non-standard pad from taking over. */
export const TIE_MS = 150;

interface Seen {
  id: string;
  rest: number[];
  pressed: boolean[];
  sig: string;
}

/**
 * Picks the pad to read: the one that most recently had input (§6.2).
 * A standard pad takes over on any input; a non-standard pad on a new button
 * press only (so a drifting axis can't steal it), and not when a standard
 * pad had input within TIE_MS (the same press arriving twice).
 */
export class PadPicker {
  active: number | null = null;
  private seen = new Map<number, Seen>();
  private standardAt = -Infinity;

  pick(pads: readonly (RawPad | null)[], now: number): { pad: RawPad; rest: number[] } | null {
    const live = pads.filter((p): p is RawPad => !!p && p.connected);
    for (const [i, s] of this.seen) {
      if (live.some((p) => p.index === i && p.id === s.id)) continue;
      this.seen.delete(i);
      if (this.active === i) this.active = null;
    }
    let standardInput = false;
    let candidate: RawPad | null = null;
    for (const p of live) {
      let s = this.seen.get(p.index);
      if (!s) {
        s = { id: p.id, rest: [...p.axes], pressed: [], sig: '' };
        this.seen.set(p.index, s);
      }
      const pressed = p.buttons.map((b) => b.pressed);
      const newPress = pressed.some((on, i) => on && !s.pressed[i]);
      s.pressed = pressed;
      if (p.mapping === 'standard') {
        const sig = signature(p);
        const changed = sig !== s.sig;
        s.sig = sig;
        if (changed && /[1vpn]/.test(sig)) {
          this.active = p.index;
          standardInput = true;
        }
      } else if (newPress && !candidate) candidate = p;
    }
    if (standardInput) this.standardAt = now;
    else if (candidate && now - this.standardAt > TIE_MS) this.active = candidate.index;
    const pad = live.find((p) => p.index === this.active) ?? live.find((p) => p.mapping === 'standard') ?? null;
    if (!pad) return null;
    return { pad, rest: this.seen.get(pad.index)?.rest ?? [] };
  }

  /** The layout Tome reads a pad with (for the debug overlay). */
  layout(pad: RawPad): PadLayout {
    return padLayout(pad, this.seen.get(pad.index)?.rest ?? []);
  }
}

function signature(p: RawPad): string {
  return (
    p.buttons.map((b) => (b.pressed ? '1' : b.value > 0.05 ? 'v' : '0')).join('') +
    p.axes.map((a) => (Math.abs(a) > 0.2 ? (a > 0 ? 'p' : 'n') : '0')).join('')
  );
}
