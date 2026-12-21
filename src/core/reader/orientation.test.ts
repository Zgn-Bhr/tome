import { describe, expect, it } from 'vitest';
import type { Orientation } from '../models';
import { rotateDirection, rotateVector } from '../input/actions';
import { portraitGrip, rotationOf, stageFrame, toLocal } from './orientation';

const DECK = { w: 1280, h: 800 };

/** Where a stage point lands in the window, by the frame's own transform. */
function place(p: { x: number; y: number }, f: ReturnType<typeof stageFrame>) {
  const a = (f.deg * Math.PI) / 180;
  const x = p.x * f.s;
  const y = p.y * f.s;
  return { x: f.x + x * Math.cos(a) - y * Math.sin(a), y: f.y + x * Math.sin(a) + y * Math.cos(a) };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe('stageFrame', () => {
  it('keeps landscape as it was', () => {
    expect(stageFrame(DECK, DECK, 'landscape', true)).toEqual({ s: 1, w: 1280, h: 800, x: 0, y: 0, deg: 0 });
    // 16:9: the stage grows sideways, no bars.
    expect(stageFrame({ w: 1920, h: 1080 }, DECK, 'landscape', false)).toMatchObject({ w: 1422, h: 800 });
    // Taller than 16:10: only the reader grows down.
    expect(stageFrame({ w: 1280, h: 1024 }, DECK, 'landscape', false)).toMatchObject({ h: 800, y: 112 });
    expect(stageFrame({ w: 1280, h: 1024 }, DECK, 'landscape', true)).toMatchObject({ h: 1024, y: 0 });
  });

  it('turns an 800×1280 stage to cover the Deck screen', () => {
    for (const o of ['tate-left', 'tate-right'] as const) {
      const f = stageFrame(DECK, DECK, o, true);
      expect(f).toMatchObject({ s: 1, w: 800, h: 1280 });
      const corners = [place({ x: 0, y: 0 }, f), place({ x: f.w, y: f.h }, f)];
      expect(corners.map((c) => [Math.round(c.x), Math.round(c.y)]).sort()).toEqual([[0, 800], [1280, 0]]);
    }
    // Tate-left: the top of the page is at the Deck's right side.
    near(place({ x: 400, y: 0 }, stageFrame(DECK, DECK, 'tate-left', true)), { x: 1280, y: 400 });
    near(place({ x: 400, y: 0 }, stageFrame(DECK, DECK, 'tate-right', true)), { x: 0, y: 400 });
  });

  it('scales on a bigger screen', () => {
    expect(stageFrame({ w: 1920, h: 1080 }, DECK, 'tate-left', true)).toMatchObject({ s: 1.35, w: 800, h: 1422 });
  });
});

describe('toLocal', () => {
  it('undoes the frame in every orientation', () => {
    for (const o of ['landscape', 'tate-left', 'tate-right'] as Orientation[]) {
      const win = { w: 1920, h: 1080 };
      const f = stageFrame(win, DECK, o, true);
      const a = place({ x: 0, y: 0 }, f);
      const b = place({ x: f.w, y: f.h }, f);
      const rect = { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
      const p = { x: 123, y: 456 };
      near(toLocal(place(p, f), rect, f, o), p);
    }
  });

  it('agrees with the D-pad and sticks about which way is up', () => {
    // Moving the pointer the way physical Right points moves up the page in tate-left.
    const rect = { left: 0, top: 0, right: 1280, bottom: 800 };
    for (const o of ['tate-left', 'tate-right'] as const) {
      const size = { w: 800, h: 1280 };
      const from = toLocal({ x: 600, y: 400 }, rect, size, o);
      const to = toLocal({ x: 610, y: 400 }, rect, size, o);
      const v = rotateVector(1, 0, rotationOf(o));
      expect([Math.sign(Math.round(to.x - from.x)), Math.sign(Math.round(to.y - from.y))]).toEqual([v.x + 0, v.y + 0]);
      expect(rotateDirection('Right', rotationOf(o))).toBe(v.y < 0 ? 'Up' : 'Down');
    }
  });
});

describe('portraitGrip', () => {
  it('uses the back buttons on the lower side', () => {
    expect([portraitGrip('L4', 'tate-left'), portraitGrip('L5', 'tate-left'), portraitGrip('R4', 'tate-left')]).toEqual(['next', 'back', null]);
    expect([portraitGrip('R4', 'tate-right'), portraitGrip('R5', 'tate-right'), portraitGrip('L5', 'tate-right')]).toEqual(['next', 'back', null]);
    expect(portraitGrip('L4', 'landscape')).toBeNull();
  });
});
