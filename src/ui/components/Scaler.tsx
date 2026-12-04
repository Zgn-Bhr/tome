// Uniform scaling for docked / external displays (§2): s = min(w/1280, h/800).
// On a wider screen (16:9 TV, 21:9 monitor) the stage grows sideways at the
// same scale instead of showing bars: screens lay out in the extra width
// (useStageSize). The reader also grows downwards on a taller screen; menus
// stay 800 high there, centred. The reader renders at s × DPR so the page
// stays sharp on bigger screens.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { C, STAGE_H, STAGE_W } from '../tokens';
import { useApp } from '../store';

interface StageInfo {
  /** Stage px → window px. */
  s: number;
  /** The stage in stage px: at least 1280×800; as wide as the window, and while reading as tall. */
  w: number;
  h: number;
}

const StageCtx = createContext<StageInfo>({ s: 1, w: STAGE_W, h: STAGE_H });

export function useStageScale(): number {
  return useContext(StageCtx).s;
}

/** The stage's size in stage px: 1280×800 on the Deck, wider on a wider screen. */
export function useStageSize(): { w: number; h: number } {
  const { w, h } = useContext(StageCtx);
  return useMemo(() => ({ w, h }), [w, h]);
}

export function Scaler({ children, reduceMotion }: { children: ReactNode; reduceMotion: boolean }) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const fill = useApp((st) => st.reading);
  const s = Math.min(size.w / STAGE_W, size.h / STAGE_H);
  // Whole stage px only, so layouts never land on a half pixel.
  const w = Math.max(STAGE_W, Math.floor(size.w / s));
  const h = fill ? Math.max(STAGE_H, Math.floor(size.h / s)) : STAGE_H;
  const info = useMemo(() => ({ s, w, h }), [s, w, h]);
  return (
    <StageCtx.Provider value={info}>
      <div style={{ position: 'fixed', inset: 0, background: C.bgBase, overflow: 'hidden' }}>
        <div
          className={reduceMotion ? 'reduce-motion' : undefined}
          style={{
            position: 'absolute',
            left: (size.w - w * s) / 2,
            top: (size.h - h * s) / 2,
            width: w,
            height: h,
            transform: `scale(${s})`,
            transformOrigin: '0 0',
            overflow: 'hidden',
            background: C.bgBase,
          }}
        >
          {children}
        </div>
      </div>
    </StageCtx.Provider>
  );
}
