// Portrait ("tate") mode, §7.6: where the stage sits in the window when the
// whole app is turned 90°, and how pointer positions map back onto it.
//
// Tate-left: the Deck is turned 90° counter-clockwise (its left side is at the
// bottom), so the picture is turned clockwise. Tate-right is the opposite.
// Pure, so it's unit-tested.

import type { Orientation } from '../models';
import type { Button, Rotation } from '../input/actions';
import type { Size } from './viewport';

/** The bar with the page number and prompts at the bottom of the portrait screen. */
export const PORTRAIT_BAR = 64;

export const isPortrait = (o: Orientation): boolean => o !== 'landscape';
export const rotationOf = (o: Orientation): Rotation => (o === 'landscape' ? 'none' : o);
export const otherSide = (o: Orientation): Orientation => (o === 'tate-left' ? 'tate-right' : 'tate-left');

export const ORIENTATION_LABEL: Record<Orientation, string> = {
  landscape: 'Off',
  'tate-left': 'Left side down',
  'tate-right': 'Right side down',
};

export interface StageFrame {
  /** Stage px → window px. */
  s: number;
  /** The stage in stage px, as the reader sees it. */
  w: number;
  h: number;
  /** Where the stage's own top-left corner lands in the window, before turning. */
  x: number;
  y: number;
  deg: 0 | 90 | -90;
}

/**
 * Uniform scaling (§2) of a `base` stage (1280×800) into the window. The stage
 * grows sideways on a wider screen, and with `fill` also on a taller one. In
 * portrait the base is turned: 800 wide and 1280 high.
 */
export function stageFrame(win: Size, base: Size, o: Orientation, fill: boolean): StageFrame {
  const turned = isPortrait(o);
  const view = turned ? { w: win.h, h: win.w } : win;
  const min = turned ? { w: base.h, h: base.w } : base;
  const s = Math.min(view.w / min.w, view.h / min.h);
  // Whole stage px only, so layouts never land on a half pixel.
  const w = Math.max(min.w, Math.floor(view.w / s));
  const h = fill || turned ? Math.max(min.h, Math.floor(view.h / s)) : min.h;
  if (o === 'tate-left') return { s, w, h, x: (win.w + h * s) / 2, y: (win.h - w * s) / 2, deg: 90 };
  if (o === 'tate-right') return { s, w, h, x: (win.w - h * s) / 2, y: (win.h + w * s) / 2, deg: -90 };
  return { s, w, h, x: (win.w - w * s) / 2, y: (win.h - h * s) / 2, deg: 0 };
}

/**
 * A pointer position in the window as a point in an element of size `size`
 * (stage px) whose on-screen box is `rect`.
 */
export function toLocal(p: { x: number; y: number }, rect: { left: number; top: number; right: number; bottom: number }, size: Size, o: Orientation): { x: number; y: number } {
  const fx = (p.x - rect.left) / (rect.right - rect.left);
  const fy = (p.y - rect.top) / (rect.bottom - rect.top);
  if (o === 'tate-left') return { x: fy * size.w, y: (1 - fx) * size.h };
  if (o === 'tate-right') return { x: (1 - fy) * size.w, y: fx * size.h };
  return { x: fx * size.w, y: fy * size.h };
}

/**
 * In portrait the back buttons on the lower side turn pages (§6.3): the upper
 * one is Next, the other Back. They don't sit left and right of the page any
 * more, so this holds in right-to-left books too.
 */
export function portraitGrip(b: Button, o: Orientation): 'next' | 'back' | null {
  if (o === 'tate-left') return b === 'L4' ? 'next' : b === 'L5' ? 'back' : null;
  if (o === 'tate-right') return b === 'R4' ? 'next' : b === 'R5' ? 'back' : null;
  return null;
}
