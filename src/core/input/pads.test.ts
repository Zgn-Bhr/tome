import { describe, expect, it } from 'vitest';
import { PadPicker, TIE_MS, padFrame, padLayout, type RawPad } from './pads';

function pad(index: number, mapping: string, nButtons: number, axes: number[], pressed: number[] = [], id = `pad ${index}`): RawPad {
  return {
    index,
    id,
    mapping,
    connected: true,
    buttons: Array.from({ length: nButtons }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    axes,
  };
}

const deck = (pressed: number[] = [], axes = [0, 0, 0, 0]) => pad(0, 'standard', 17, axes, pressed, 'Steam Virtual Gamepad');
// An Xbox-style pad on Linux with no browser mapping: triggers rest at -1.
const xboxRest = [0, 0, -1, 0, 0, -1, 0, 0];
const raw = (pressed: number[] = [], axes = xboxRest, n = 11) => pad(1, '', n, axes, pressed, 'Generic X-Box pad');

describe('PadPicker', () => {
  it('lets an unmapped external pad take over from the Deck pad with a button press', () => {
    const p = new PadPicker();
    expect(p.pick([deck(), raw()], 0)?.pad.index).toBe(0);
    expect(p.pick([deck(), raw([0])], 1000)?.pad.index).toBe(1);
    // It stays the one read after the button is let go.
    expect(p.pick([deck(), raw()], 1016)?.pad.index).toBe(1);
    // Back to the Deck when its controls are used.
    expect(p.pick([deck([1]), raw()], 2000)?.pad.index).toBe(0);
  });

  it('switches between standard pads on any input, sticks included', () => {
    const p = new PadPicker();
    const ext = (axes: number[]) => pad(2, 'standard', 17, axes);
    p.pick([deck(), ext([0, 0, 0, 0])], 0);
    expect(p.pick([deck(), ext([0, 0.9, 0, 0])], 16)?.pad.index).toBe(2);
    expect(p.pick([deck([12]), ext([0, 0, 0, 0])], 32)?.pad.index).toBe(0);
  });

  it('prefers the standard pad when the same press shows up on both', () => {
    const p = new PadPicker();
    p.pick([deck(), raw()], 0);
    expect(p.pick([deck([0]), raw([0])], 1000)?.pad.index).toBe(0);
    // The raw copy arriving a frame later doesn't take over either.
    p.pick([deck(), raw()], 1100);
    p.pick([deck([1]), raw()], 1200);
    expect(p.pick([deck([1]), raw([1])], 1200 + TIE_MS - 1)?.pad.index).toBe(0);
    // A real press on it a moment later does.
    p.pick([deck(), raw()], 1600);
    expect(p.pick([deck(), raw([2])], 1700)?.pad.index).toBe(1);
  });

  it('ignores a drifting axis on an unmapped pad', () => {
    const p = new PadPicker();
    p.pick([deck(), raw()], 0);
    expect(p.pick([deck(), raw([], [0.9, 0, -1, 0, 0, -1, 0, 0])], 100)?.pad.index).toBe(0);
  });

  it('falls back to the standard pad when the active one disconnects', () => {
    const p = new PadPicker();
    p.pick([deck(), raw([0])], 0);
    expect(p.active).toBe(1);
    expect(p.pick([deck(), null], 100)?.pad.index).toBe(0);
  });

  it('reads a lone unmapped pad only after a press', () => {
    const p = new PadPicker();
    expect(p.pick([raw()], 0)).toBeNull();
    expect(p.pick([raw([3])], 100)?.pad.index).toBe(1);
  });

  it('forgets a pad whose slot is reused by another device', () => {
    const p = new PadPicker();
    p.pick([raw([0])], 0);
    const other = pad(1, '', 11, [0, 0, 0.8, 0, 0, 0.8]);
    expect(p.pick([other], 100)).toBeNull(); // new device, no press yet
    expect(p.layout(other)).toBe('generic');
  });
});

describe('padFrame', () => {
  it('reads the standard layout as before', () => {
    const f = padFrame({ ...deck([0, 9, 13], [0.5, -0.5, 0.25, 0]), buttons: deck([0, 9, 13]).buttons.map((b, i) => (i === 7 ? { pressed: true, value: 0.6 } : b)) });
    expect([...f.buttons].sort()).toEqual(['A', 'Down', 'Menu']);
    expect(f).toMatchObject({ lx: 0.5, ly: -0.5, rx: 0.25, ry: 0, l2: 0, r2: 0.6 });
  });

  it('reads the Linux Xbox-style layout: triggers and D-pad on axes', () => {
    expect(padLayout(raw(), xboxRest)).toBe('linux');
    const rest = padFrame(raw(), xboxRest);
    expect(rest.buttons.size).toBe(0);
    expect(rest).toMatchObject({ lx: 0, ly: 0, rx: 0, ry: 0, l2: 0, r2: 0 });
    const f = padFrame(raw([0, 6, 7, 10], [0.1, 0.2, 1, 0.3, 0.4, 0, -1, 1]), xboxRest);
    expect([...f.buttons].sort()).toEqual(['A', 'Down', 'Left', 'Menu', 'R3', 'View']);
    expect(f).toMatchObject({ lx: 0.1, ly: 0.2, rx: 0.3, ry: 0.4, l2: 1, r2: 0.5 });
  });

  it('skips L2/R2 buttons on 13-button Linux pads and reads D-pad buttons on 15-button ones', () => {
    const thirteen = padFrame(raw([6, 8, 12], xboxRest, 13), xboxRest);
    expect([...thirteen.buttons].sort()).toEqual(['R3', 'View']);
    const fifteen = padFrame(raw([11, 13], [0, 0, -1, 0, 0, -1], 15), [0, 0, -1, 0, 0, -1]);
    expect([...fifteen.buttons].sort()).toEqual(['Left', 'Up']);
  });

  it('leaves out a generic pad axis that rested far off centre', () => {
    const restAxes = [0, 0, -1, 0];
    const g = pad(3, '', 12, [0.3, 0, -1, 0.7]);
    expect(padLayout(g, restAxes)).toBe('generic');
    expect(padFrame(g, restAxes)).toMatchObject({ lx: 0.3, rx: 0, ry: 0.7 });
  });
});
