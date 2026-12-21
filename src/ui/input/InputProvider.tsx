// Polls the gamepad and keyboard, runs core/input, and hands actions to the
// top-most registered handler (overlays capture all input, §6.3).

import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import type { ActionEvent, Button, InputContext, Rotation } from '../../core/input/actions';
import { INPUT } from '../../core/input/config';
import { EMPTY_FRAME, InputEngine, mergeFrames, type AnalogOutput, type PadFrame } from '../../core/input/engine';
import { keyMap, normaliseKey } from '../../core/input/keyboard';
import { PadPicker, padFrame, type RawPad } from '../../core/input/pads';
import type { DirectPad } from '../../shared/api';
import { api } from '../api';
import { store } from '../store';

export interface InputHandler {
  context: InputContext;
  onAction: (e: ActionEvent) => void;
  /** Called every frame with analog values while this handler is on top. */
  onFrame?: (analog: AnalogOutput, dtSec: number, now: number) => void;
  /** Reader: R2 selects text for highlighting right now (the cursor is showing). */
  triggerSelect?: () => boolean;
  /** Reader: the right stick moves the highlight cursor (L3 turned it on). */
  stickCursor?: () => boolean;
  /**
   * Text-input mode: while this handler is on top, typed characters (from a
   * keyboard or Steam's own) arrive here instead of acting as buttons.
   */
  onText?: (t: string | { key: 'backspace' | 'enter' | 'left' | 'right' }) => void;
}

interface Entry {
  id: number;
  handler: { current: InputHandler };
}

interface InputApi {
  register(handler: { current: InputHandler }): () => void;
  /** Keep polling at full rate until `untilMs` (for animations). */
  keepAwake(untilMs: number): void;
  setRotation(r: Rotation): void;
  /** Time of the last input of any kind (for the idle cap, §9.2). */
  lastInputAt(): number;
  rumble(kind: 'tick' | 'double'): void;
  gamepads(): string[];
}

const Ctx = createContext<InputApi | null>(null);

/** Switch controllers Tome reads itself get pad numbers from 100 up, clear of the browser's. */
const DIRECT_BASE = 100;

function directPads(list: readonly DirectPad[], slots: Map<string, number>): RawPad[] {
  return list.map((d) => {
    let index = slots.get(d.key);
    if (index === undefined) {
      index = DIRECT_BASE + slots.size;
      slots.set(d.key, index);
    }
    return {
      index,
      id: d.id,
      mapping: 'standard',
      connected: true,
      direct: true,
      buttons: d.buttons.map((on) => ({ pressed: on, value: on ? 1 : 0 })),
      axes: d.axes,
    };
  });
}

export function InputProvider({ children }: { children: ReactNode }) {
  const stack = useRef<Entry[]>([]);
  const nextId = useRef(1);
  const awakeUntil = useRef(0);
  const rotation = useRef<Rotation>('none');
  const lastInput = useRef(performance.now());
  const picker = useRef(new PadPicker());
  // Switch controllers from the main process (Linux), and their pad numbers.
  const direct = useRef<readonly DirectPad[]>([]);
  const slots = useRef(new Map<string, number>());
  const apiRef = useRef<InputApi | null>(null);

  if (!apiRef.current) {
    apiRef.current = {
      register(handler) {
        const id = nextId.current++;
        stack.current.push({ id, handler });
        return () => {
          stack.current = stack.current.filter((e) => e.id !== id);
        };
      },
      keepAwake(until) {
        awakeUntil.current = Math.max(awakeUntil.current, until);
      },
      setRotation(r) {
        rotation.current = r;
      },
      lastInputAt: () => lastInput.current,
      rumble(kind) {
        const active = picker.current.active;
        if (!store.get().settings.haptics || active === null) return;
        const gp = navigator.getGamepads()[active];
        const act = gp?.vibrationActuator;
        if (!act) return;
        const tick = () => act.playEffect('dual-rumble', { duration: 18, strongMagnitude: 0, weakMagnitude: 0.35 }).catch(() => {});
        tick();
        if (kind === 'double') setTimeout(tick, 90);
      },
      gamepads: () => {
        const mark = (i: number) => (i === picker.current.active ? ' ← active' : '');
        const browser = navigator
          .getGamepads()
          .filter((g): g is Gamepad => !!g)
          .map((g) => {
            const layout = picker.current.layout(g);
            const how = g.mapping === 'standard' ? 'standard' : `no mapping, read as ${layout}`;
            return `${g.index}: ${g.id} [${how}]${mark(g.index)}`;
          });
        const own = directPads(direct.current, slots.current).map((p) => `${p.index}: ${p.id} [Switch, read by Tome]${mark(p.index)}`);
        return [...browser, ...own];
      },
    };
  }

  useEffect(() => {
    const engine = new InputEngine();
    const keys = new Set<Button>();
    // Keys pressed since the last frame: a tap shorter than a frame still registers once.
    const tapped = new Set<Button>();
    let last = performance.now();
    let timer: number | null = null;
    let raf: number | null = null;
    let stopped = false;

    const release = (key: string) => {
      const b = keyMap(store.get().settings.backGripKeys)[normaliseKey(key)];
      if (b) keys.delete(b);
    };

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave OS / devtools shortcuts alone
      const text = stack.current[stack.current.length - 1]?.handler.current.onText;
      if (text) {
        const special = e.key === 'Backspace' ? 'backspace' : e.key === 'Enter' ? 'enter' : null;
        if (e.key.length === 1 || special) {
          e.preventDefault();
          lastInput.current = performance.now();
          if (down && !(e.repeat && special === 'enter')) text(special ? { key: special } : e.key);
          // The key that opened the text field is let go in it: it's no longer held as a button.
          if (!down) release(e.key);
          return;
        }
      }
      const map = keyMap(store.get().settings.backGripKeys);
      const b = map[normaliseKey(e.key)];
      if (!b) return;
      e.preventDefault();
      lastInput.current = performance.now();
      if (down) {
        // Still held from a text field that has closed: not a press of the button.
        if (e.repeat && !keys.has(b)) return;
        if (!keys.has(b)) tapped.add(b);
        keys.add(b);
      } else keys.delete(b);
      schedule(true);
    };
    const keydown = onKey(true);
    const keyup = onKey(false);
    const blur = () => keys.clear();
    const wake = () => {
      lastInput.current = performance.now();
      schedule(true);
    };

    function tick() {
      raf = null;
      timer = null;
      if (stopped) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const picked = picker.current.pick([...navigator.getGamepads(), ...directPads(direct.current, slots.current)], now);
      // Keyboard Z/C act as fully pulled triggers (§6.5).
      const held = new Set([...keys, ...tapped]);
      const forced = new Set(tapped);
      tapped.clear();
      const kbButtons = new Set(held);
      kbButtons.delete('L2');
      kbButtons.delete('R2');
      const kb: PadFrame = { ...EMPTY_FRAME, buttons: kbButtons, l2: held.has('L2') ? 1 : 0, r2: held.has('R2') ? 1 : 0 };
      const frame = mergeFrames(picked ? padFrame(picked.pad, picked.rest) : EMPTY_FRAME, kb);
      const top = stack.current[stack.current.length - 1];
      const out = engine.update(frame, now, top?.handler.current.context ?? 'library', rotation.current, forced, {
        selectTrigger: top?.handler.current.triggerSelect?.() ?? false,
        stickCursor: top?.handler.current.stickCursor?.() ?? false,
      });
      if (out.active) lastInput.current = now;
      for (const ev of out.events) {
        const h = stack.current[stack.current.length - 1];
        h?.handler.current.onAction(ev);
      }
      const after = stack.current[stack.current.length - 1];
      after?.handler.current.onFrame?.(out.analog, dt, now);
      schedule(false);
    }

    function schedule(immediate: boolean) {
      if (stopped) return;
      if (immediate) {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (raf === null) raf = requestAnimationFrame(tick);
        return;
      }
      if (raf !== null || timer !== null) return;
      const now = performance.now();
      const idle = now - lastInput.current > INPUT.idleAfterMs && now > awakeUntil.current;
      // Idle: drop to ~20 Hz to save battery (§6.2).
      if (idle) timer = window.setTimeout(tick, INPUT.idlePollMs);
      else raf = requestAnimationFrame(tick);
    }

    const offPads = api.onPads((pads) => {
      direct.current = pads;
      if (pads.some((p) => p.buttons.some(Boolean) || p.axes.some((a) => Math.abs(a) > 0.2))) wake();
    });
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    window.addEventListener('gamepadconnected', wake);
    window.addEventListener('gamepaddisconnected', wake);
    window.addEventListener('wheel', wake, { passive: true });
    window.addEventListener('pointermove', wake, { passive: true });
    schedule(true);
    return () => {
      stopped = true;
      offPads();
      if (raf !== null) cancelAnimationFrame(raf);
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      window.removeEventListener('gamepadconnected', wake);
      window.removeEventListener('gamepaddisconnected', wake);
      window.removeEventListener('wheel', wake);
      window.removeEventListener('pointermove', wake);
    };
  }, []);

  return <Ctx.Provider value={apiRef.current}>{children}</Ctx.Provider>;
}

export function useInputApi(): InputApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('InputProvider missing');
  return v;
}

/**
 * Register an input handler while `enabled`. The most recently enabled
 * handler is on top and receives everything.
 */
export function useInput(handler: InputHandler, enabled = true): void {
  const api = useInputApi();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    return api.register(ref);
  }, [api, enabled]);
}
