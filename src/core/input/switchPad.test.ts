import { describe, expect, it } from 'vitest';
import { mergeJoyCons, parseSwitchReport, sameState, switchKind } from './switchPad';

/** A full-mode (0x30) report: button bytes (right, shared, left) and 12-bit sticks. */
function full(right: number, shared: number, left: number, sticks = { lx: 2050, ly: 2050, rx: 2050, ry: 2050 }, id = 0x30): Uint8Array {
  const r = new Uint8Array(49);
  r[0] = id;
  r[3] = right;
  r[4] = shared;
  r[5] = left;
  const pack = (at: number, x: number, y: number) => {
    r[at] = x & 0xff;
    r[at + 1] = ((x >> 8) & 0x0f) | ((y & 0x0f) << 4);
    r[at + 2] = y >> 4;
  };
  pack(6, sticks.lx, sticks.ly);
  pack(9, sticks.rx, sticks.ry);
  return r;
}

const pressed = (b: boolean[]) => b.flatMap((on, i) => (on ? [i] : []));

describe('switchKind', () => {
  it('knows Switch controllers by their HID IDs', () => {
    expect(switchKind('DRIVER=nintendo\nHID_ID=0005:0000057E:00002009\nHID_NAME=Pro Controller\n')).toBe('pro');
    expect(switchKind('HID_ID=0003:0000057E:0000200E\nHID_NAME=Nintendo Co., Ltd. Charging Grip\n')).toBe('pro');
    expect(switchKind('HID_ID=0005:0000057E:00002006\nHID_NAME=Joy-Con (L)\n')).toBe('joyconL');
    expect(switchKind('HID_ID=0005:0000057E:00002007\nHID_NAME=Joy-Con (R)\n')).toBe('joyconR');
    expect(switchKind('HID_ID=0003:00000000:00000000\nHID_NAME=Lic Pro Controller\n')).toBe('pro');
  });

  it('leaves everything else to the browser', () => {
    expect(switchKind('HID_ID=0003:000028DE:00001205\nHID_NAME=Valve Software Steam Deck Controller\n')).toBeNull();
    expect(switchKind('HID_ID=0005:0000054C:00000CE6\nHID_NAME=DualSense Wireless Controller\n')).toBeNull();
    // Switch Online classic pads: the browser shows those itself.
    expect(switchKind('HID_ID=0005:0000057E:00002017\nHID_NAME=SNES Controller\n')).toBeNull();
    expect(switchKind('HID_NAME=Pro Controller\n')).toBeNull();
  });
});

describe('parseSwitchReport', () => {
  it('reads buttons by position into the standard order', () => {
    // B (bottom) and ZR; − and Home; D-pad up and L.
    const s = parseSwitchReport(full(0x04 | 0x80, 0x01 | 0x10, 0x02 | 0x40), 'pro')!;
    expect(pressed(s.buttons)).toEqual([0, 4, 7, 8, 12, 16]);
    expect(s.axes).toEqual([0, 0, 0, 0]);
    // A (right) → B, Y (left) → X, X (top) → Y; + and both stick clicks; D-pad down, right, left; ZL.
    const t = parseSwitchReport(full(0x08 | 0x01 | 0x02 | 0x40, 0x02 | 0x04 | 0x08, 0x01 | 0x04 | 0x08 | 0x80), 'pro')!;
    expect(pressed(t.buttons)).toEqual([1, 2, 3, 5, 6, 9, 10, 11, 13, 14, 15]);
  });

  it('reads sticks with y down, a dead zone round the middle, and clamped ends', () => {
    const s = parseSwitchReport(full(0, 0, 0, { lx: 3550, ly: 2050, rx: 2050, ry: 3550 + 400 }), 'pro')!;
    expect(s.axes).toEqual([1, -0, 0, -1]);
    const half = parseSwitchReport(full(0, 0, 0, { lx: 2050 - 750, ly: 2050 + 750, rx: 2100, ry: 2000 }), 'pro')!;
    expect(half.axes[0]).toBeCloseTo(-0.5);
    expect(half.axes[1]).toBeCloseTo(-0.5);
    expect(half.axes.slice(2)).toEqual([0, 0]); // inside the dead zone
  });

  it('reads the controller data in subcommand replies too', () => {
    expect(pressed(parseSwitchReport(full(0x04, 0, 0, undefined, 0x21), 'pro')!.buttons)).toEqual([0]);
  });

  it("ignores a single Joy-Con's missing stick", () => {
    const l = parseSwitchReport(full(0, 0, 0, { lx: 3550, ly: 2050, rx: 0, ry: 0 }), 'joyconL')!;
    expect(l.axes).toEqual([1, -0, 0, 0]);
    const r = parseSwitchReport(full(0, 0, 0, { lx: 0, ly: 0, rx: 2050, ry: 550 }), 'joyconR')!;
    expect(r.axes).toEqual([0, 0, 0, 1]);
  });

  it('reads simple mode (a Pro Controller nothing has set up yet)', () => {
    const r = new Uint8Array(12);
    r[0] = 0x3f;
    r[1] = 0x01 | 0x80; // B (bottom), ZR
    r[2] = 0x02; // +
    r[3] = 2; // hat: right
    const u16 = (at: number, v: number) => {
      r[at] = v & 0xff;
      r[at + 1] = v >> 8;
    };
    u16(4, 0x8000 + 0x6000);
    u16(6, 0x8000);
    u16(8, 0x8000 - 0x3000);
    u16(10, 0x8000 + 0x100);
    const s = parseSwitchReport(r, 'pro')!;
    expect(pressed(s.buttons)).toEqual([0, 7, 9, 15]);
    expect(s.axes[0]).toBe(1);
    expect(s.axes[1]).toBe(0);
    expect(s.axes[2]).toBeCloseTo(-0.5);
    expect(s.axes[3]).toBe(0); // dead zone
    expect(parseSwitchReport(r, 'joyconL')).toBeNull();
  });

  it('skips other reports', () => {
    expect(parseSwitchReport(new Uint8Array([0x81, 1, 2]), 'pro')).toBeNull();
    expect(parseSwitchReport(new Uint8Array([0x30, 0, 0]), 'pro')).toBeNull();
  });
});

describe('mergeJoyCons and sameState', () => {
  it('plays two Joy-Cons as one pad', () => {
    const l = parseSwitchReport(full(0, 0x01, 0x02, { lx: 3550, ly: 2050, rx: 0, ry: 0 }), 'joyconL')!;
    const r = parseSwitchReport(full(0x04, 0x02, 0, { lx: 0, ly: 0, rx: 2050, ry: 550 }), 'joyconR')!;
    const m = mergeJoyCons(l, r);
    expect(pressed(m.buttons)).toEqual([0, 8, 9, 12]);
    expect(m.axes).toEqual([1, -0, 0, 1]);
    expect(mergeJoyCons(undefined, r).axes).toEqual([0, 0, 0, 1]);
  });

  it('treats stick jitter under 1/64 as no change', () => {
    const a = { buttons: [false, true], axes: [0.5, 0, 0, 0] };
    expect(sameState(a, { buttons: [false, true], axes: [0.505, 0, 0, 0] })).toBe(true);
    expect(sameState(a, { buttons: [false, true], axes: [0.55, 0, 0, 0] })).toBe(false);
    expect(sameState(a, { buttons: [true, true], axes: [0.5, 0, 0, 0] })).toBe(false);
    expect(sameState(undefined, a)).toBe(false);
  });
});
