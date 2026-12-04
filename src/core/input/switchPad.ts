// Nintendo Switch controllers, read straight from Linux's hidraw device.
//
// Chromium never shows Switch-type pads through its usual Linux route; it
// hands them to a Nintendo-only route instead, which doesn't work for some
// (e.g. an 8BitDo Ultimate 2 in Switch mode over Bluetooth, on a Deck). So
// Tome reads them itself. It only listens: Steam (or the kernel's
// hid-nintendo) has already put the controller in full report mode; Tome
// never writes to it.
//
// Report layouts as in Chromium's nintendo_controller.cc and SDL's
// SDL_hidapi_switch.c. Buttons come out in the W3C standard order and by
// position, like the Deck's: the bottom face button (Nintendo B) is A.

/** Standard-order buttons (0–16, 16 = Home) and axes (lx, ly, rx, ry; y down). */
export interface SwitchState {
  buttons: boolean[];
  axes: number[];
}

/** Which part of a controller a device is: a whole pad, or one Joy-Con. */
export type SwitchKind = 'pro' | 'joyconL' | 'joyconR';

const NINTENDO = 0x057e;
const PRODUCTS: Record<number, SwitchKind> = {
  0x2006: 'joyconL',
  0x2007: 'joyconR',
  0x2009: 'pro', // Pro Controller, and pads that pass as one (8BitDo and others in Switch mode)
  0x200e: 'pro', // Joy-Con charging grip over USB: both halves in one report
};

/**
 * Whether a hidraw device (its sysfs `device/uevent`) is a Switch controller
 * Chromium won't show, and which kind.
 */
export function switchKind(uevent: string): SwitchKind | null {
  const id = /^HID_ID=([0-9A-Fa-f]+):([0-9A-Fa-f]+):([0-9A-Fa-f]+)$/m.exec(uevent);
  const name = /^HID_NAME=(.*)$/m.exec(uevent)?.[1]?.trim();
  if (!id) return null;
  const vendor = parseInt(id[2]!, 16);
  const product = parseInt(id[3]!, 16);
  if (vendor === NINTENDO) return PRODUCTS[product] ?? null;
  // PowerA's licensed pad reports no IDs; Chromium knows it by name.
  if (vendor === 0 && product === 0 && name === 'Lic Pro Controller') return 'pro';
  return null;
}

export function hidName(uevent: string): string {
  return /^HID_NAME=(.*)$/m.exec(uevent)?.[1]?.trim() || 'Switch controller';
}

const N_BUTTONS = 17;

// Full reports: bit → standard button index, per byte (3 right, 4 shared, 5 left).
const RIGHT: [number, number][] = [
  [0x01, 2], // Y (left face button) → X
  [0x02, 3], // X (top) → Y
  [0x04, 0], // B (bottom) → A
  [0x08, 1], // A (right) → B
  [0x40, 5], // R
  [0x80, 7], // ZR
];
const SHARED: [number, number][] = [
  [0x01, 8], // −
  [0x02, 9], // +
  [0x04, 11], // right stick click
  [0x08, 10], // left stick click
  [0x10, 16], // Home
];
const LEFT: [number, number][] = [
  [0x01, 13], // down
  [0x02, 12], // up
  [0x04, 15], // right
  [0x08, 14], // left
  [0x40, 4], // L
  [0x80, 6], // ZL
];

// Chromium's defaults when a pad's own calibration isn't read: 12-bit sticks
// centred at 2050, 550…3550, with a radial dead zone of 160.
const CENTER = 2050;
const RANGE = 1500;
const DEAD = 160;

function stick(b0: number, b1: number, b2: number): [number, number] | null {
  const x = b0 | ((b1 & 0x0f) << 8);
  const y = (b1 >> 4) | (b2 << 4);
  if (x === 0 && y === 0) return null; // no stick on this half (a single Joy-Con)
  const dx = x - CENTER;
  const dy = y - CENTER;
  if (dx * dx + dy * dy < DEAD * DEAD) return [0, 0];
  const n = (v: number) => Math.max(-1, Math.min(1, v / RANGE));
  return [n(dx), -n(dy)]; // the pad's y goes up
}

/** Simple-mode stick: 16 bits centred at 0x8000, y already down. */
function simpleAxis(lo: number, hi: number): number {
  const v = (lo | (hi << 8)) - 0x8000;
  const n = Math.max(-1, Math.min(1, v / 0x6000));
  return Math.abs(n) < 0.08 ? 0 : n;
}

const HAT: Record<number, number[]> = { 0: [12], 1: [12, 15], 2: [15], 3: [13, 15], 4: [13], 5: [13, 14], 6: [14], 7: [12, 14] };

/**
 * One input report (report ID first): 0x30 (full mode) and 0x21 (a reply,
 * which carries the same controller data), or 0x3F (simple mode, before
 * anything set the pad up; Pro Controllers only). Other reports: null.
 */
export function parseSwitchReport(r: Uint8Array, kind: SwitchKind): SwitchState | null {
  const buttons = new Array<boolean>(N_BUTTONS).fill(false);
  if ((r[0] === 0x30 || r[0] === 0x21) && r.length >= 12) {
    for (const [bit, i] of RIGHT) if (r[3]! & bit) buttons[i] = true;
    for (const [bit, i] of SHARED) if (r[4]! & bit) buttons[i] = true;
    for (const [bit, i] of LEFT) if (r[5]! & bit) buttons[i] = true;
    const l = kind === 'joyconR' ? null : stick(r[6]!, r[7]!, r[8]!);
    const rs = kind === 'joyconL' ? null : stick(r[9]!, r[10]!, r[11]!);
    return { buttons, axes: [l?.[0] ?? 0, l?.[1] ?? 0, rs?.[0] ?? 0, rs?.[1] ?? 0] };
  }
  if (r[0] === 0x3f && kind === 'pro' && r.length >= 12) {
    const b0 = r[1]!;
    const b1 = r[2]!;
    const map: [number, number, number][] = [
      [b0, 0x01, 0], [b0, 0x02, 1], [b0, 0x04, 2], [b0, 0x08, 3],
      [b0, 0x10, 4], [b0, 0x20, 5], [b0, 0x40, 6], [b0, 0x80, 7],
      [b1, 0x01, 8], [b1, 0x02, 9], [b1, 0x04, 10], [b1, 0x08, 11], [b1, 0x10, 16],
    ];
    for (const [byte, bit, i] of map) if (byte & bit) buttons[i] = true;
    for (const i of HAT[r[3]!] ?? []) buttons[i] = true;
    return {
      buttons,
      axes: [simpleAxis(r[4]!, r[5]!), simpleAxis(r[6]!, r[7]!), simpleAxis(r[8]!, r[9]!), simpleAxis(r[10]!, r[11]!)],
    };
  }
  return null;
}

/** Two Joy-Cons as one pad: buttons from both, each stick from its own half. */
export function mergeJoyCons(left: SwitchState | undefined, right: SwitchState | undefined): SwitchState {
  const buttons = new Array<boolean>(N_BUTTONS).fill(false).map((_, i) => !!left?.buttons[i] || !!right?.buttons[i]);
  return { buttons, axes: [left?.axes[0] ?? 0, left?.axes[1] ?? 0, right?.axes[2] ?? 0, right?.axes[3] ?? 0] };
}

/** Same buttons, and sticks equal to 1/64: no need to tell the window. */
export function sameState(a: SwitchState | undefined, b: SwitchState): boolean {
  if (!a) return false;
  const q = (v: number) => Math.round(v * 64);
  return a.buttons.every((v, i) => v === b.buttons[i]) && a.axes.every((v, i) => q(v) === q(b.axes[i] ?? 0));
}
