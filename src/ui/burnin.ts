// Burn-in protection for OLED screens (docs/themes/THEMES.md §3.4), from the
// theme's "idleDim" and "pixelShift" effects: elements marked `burnin` (header,
// prompt bar, reader overlays) dim to 40 % after 10 s without input and come
// back on any input; every 3 minutes they shift by up to a pixel.

import { useEffect } from 'react';
import { useInputApi } from './input/InputProvider';
import { useApp } from './store';
import { useTheme } from './theme';

export function useBurnInGuard(): void {
  const input = useInputApi();
  const theme = useTheme();
  const enabled = useApp((s) => s.settings.appearance.burnIn);
  const dim = theme.effects.find((e) => e.type === 'idleDim');
  const shift = theme.effects.find((e) => e.type === 'pixelShift');
  const on = enabled && !!(dim || shift);
  const afterMs = dim ? Number(dim.afterMs ?? 10_000) : 0;
  const intervalMs = shift ? Number(shift.intervalMs ?? 180_000) : 0;
  const max = shift ? Number(shift.maxPx ?? 1) : 0;

  useEffect(() => {
    const root = document.documentElement;
    if (!on) {
      delete root.dataset.burnin;
      delete root.dataset.idle;
      root.style.removeProperty('--burnin-x');
      root.style.removeProperty('--burnin-y');
      return;
    }
    root.dataset.burnin = '';
    const idleTimer = window.setInterval(() => {
      const idle = afterMs > 0 && performance.now() - input.lastInputAt() > afterMs;
      if (idle) root.dataset.idle = '';
      else delete root.dataset.idle;
    }, 500);
    const steps = [
      [0, 0],
      [max, 0],
      [max, max],
      [0, max],
    ];
    let i = 0;
    const shiftTimer = intervalMs
      ? window.setInterval(() => {
          i = (i + 1) % steps.length;
          root.style.setProperty('--burnin-x', `${steps[i]![0]}px`);
          root.style.setProperty('--burnin-y', `${steps[i]![1]}px`);
        }, intervalMs)
      : undefined;
    return () => {
      clearInterval(idleTimer);
      if (shiftTimer) clearInterval(shiftTimer);
      delete root.dataset.burnin;
      delete root.dataset.idle;
    };
  }, [on, afterMs, intervalMs, max, input]);
}
