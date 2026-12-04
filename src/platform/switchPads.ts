// Reads Nintendo Switch controllers from /dev/hidraw* (Linux) and tells the
// window their state, for the pads Chromium won't show (core/input/switchPad.ts).
// Read-only: nothing is ever written to the controller.
//
// Access: SteamOS (and Steam's udev rules elsewhere) let the logged-in user
// read these devices, since Steam reads them the same way.

import { closeSync, constants, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { hidName, mergeJoyCons, parseSwitchReport, sameState, switchKind, type SwitchKind, type SwitchState } from '../core/input/switchPad';
import type { DirectPad } from '../shared/api';

interface Open {
  kind: SwitchKind;
  name: string;
  fd: number;
  state?: SwitchState;
}

const SCAN_MS = 2000;
/**
 * Devices are opened non-blocking and read on a timer, so no Node worker
 * thread sits waiting on a controller (there are only four, shared with all
 * file reading). Pads report at 60–120 Hz; 8 ms keeps up.
 */
const READ_MS = 8;

export class SwitchPads {
  private open = new Map<string, Open>();
  /** Not a Switch controller: no need to look again while it's there. */
  private other = new Set<string>();
  /** Couldn't be opened: said so once; tried again on each scan. */
  private warned = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private reader: NodeJS.Timeout | null = null;
  private buf = Buffer.alloc(128);
  private pending = false;
  private last: DirectPad[] = [];

  /**
   * `sys`/`dev`: where hidraw devices are listed and opened
   * (TOME_HIDRAW_SYS / TOME_HIDRAW_DEV in development, for simulated pads).
   */
  constructor(
    private send: (pads: DirectPad[]) => void,
    private sys = '/sys/class/hidraw',
    private dev = '/dev',
  ) {}

  start(): void {
    this.scan();
    this.timer = setInterval(() => this.scan(), SCAN_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const name of [...this.open.keys()]) this.drop(name);
  }

  /** The pads as last sent (for a window that just loaded). */
  current(): DirectPad[] {
    return this.last;
  }

  private scan(): void {
    let names: string[];
    try {
      names = readdirSync(this.sys);
    } catch {
      return; // no hidraw here
    }
    for (const name of names) {
      if (this.open.has(name) || this.other.has(name)) continue;
      let uevent: string;
      try {
        uevent = readFileSync(join(this.sys, name, 'device', 'uevent'), 'utf8');
      } catch {
        continue;
      }
      const kind = switchKind(uevent);
      if (kind) this.watch(name, kind, hidName(uevent));
      else this.other.add(name);
    }
    // Unplugged: its entry is gone (reads fail too, but this catches it either way).
    for (const name of [...this.open.keys()]) if (!names.includes(name)) this.drop(name);
    for (const set of [this.other, this.warned]) for (const name of set) if (!names.includes(name)) set.delete(name);
  }

  private watch(name: string, kind: SwitchKind, label: string): void {
    let fd: number;
    try {
      fd = openSync(join(this.dev, name), constants.O_RDONLY | constants.O_NONBLOCK);
    } catch (e) {
      // Not readable (yet: udev may grant access a moment after the device
      // appears). Tried again on the next scan; said once.
      if (!this.warned.has(name)) console.warn(`[pads] can't read ${name} (${label}): ${(e as NodeJS.ErrnoException).code ?? e}`);
      this.warned.add(name);
      return;
    }
    this.open.set(name, { kind, name: label, fd });
    this.reader ??= setInterval(() => this.read(), READ_MS);
  }

  private read(): void {
    for (const [name, o] of this.open) {
      // Each read returns one input report; take what's queued.
      for (let n = 0; n < 32; n++) {
        let len: number;
        try {
          len = readSync(o.fd, this.buf, 0, this.buf.length, null);
        } catch (e) {
          const code = (e as NodeJS.ErrnoException).code;
          if (code !== 'EAGAIN' && code !== 'EWOULDBLOCK') this.drop(name); // EIO: unplugged
          break;
        }
        if (len <= 0) break;
        const s = parseSwitchReport(this.buf.subarray(0, len), o.kind);
        if (!s || sameState(o.state, s)) continue;
        o.state = s;
        this.changed();
      }
    }
  }

  private drop(name: string): void {
    const o = this.open.get(name);
    if (!o) return;
    this.open.delete(name);
    try {
      closeSync(o.fd);
    } catch {
      // already gone
    }
    if (!this.open.size && this.reader) {
      clearInterval(this.reader);
      this.reader = null;
    }
    this.changed();
  }

  /** Coalesce: one message per turn of the event loop. */
  private changed(): void {
    if (this.pending) return;
    this.pending = true;
    setImmediate(() => {
      this.pending = false;
      this.last = this.pads();
      this.send(this.last);
    });
  }

  private pads(): DirectPad[] {
    const out: DirectPad[] = [];
    let left: Open | undefined;
    let right: Open | undefined;
    for (const [node, o] of this.open) {
      if (o.kind === 'joyconL') left ??= o;
      else if (o.kind === 'joyconR') right ??= o;
      else if (o.state) out.push({ key: node, id: `${o.name} (${node})`, ...o.state });
    }
    // A pair of Joy-Cons plays as one controller (one alone works too).
    if (left?.state || right?.state) {
      out.push({ key: 'joycons', id: 'Joy-Con pair', ...mergeJoyCons(left?.state, right?.state) });
    }
    return out;
  }
}
