// Uniform scaling for docked / external displays (§2): s = min(w/1280, h/800).
// On a wider screen (16:9 TV, 21:9 monitor) the stage grows sideways at the
// same scale instead of showing bars: screens lay out in the extra width
// (useStageSize). The reader also grows downwards on a taller screen; menus
// stay 800 high there, centred. The reader renders at s × DPR so the page
// stays sharp on bigger screens.
//
// Portrait (§7.6): the whole stage, with its overlays and toasts, is turned
// 90° and laid out 800 wide (core/reader/orientation.ts).

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { stageFrame } from '../../core/reader/orientation';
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

/** The stage's size in stage px: 1280×800 on the Deck, wider on a wider screen; 800×1280 in portrait. */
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
  const orientation = useApp((st) => st.orientation);
  const { s, w, h, x, y, deg } = stageFrame(size, { w: STAGE_W, h: STAGE_H }, orientation, fill);
  const info = useMemo(() => ({ s, w, h }), [s, w, h]);
  return (
    <StageCtx.Provider value={info}>
      <div style={{ position: 'fixed', inset: 0, background: C.bgBase, overflow: 'hidden' }}>
        <div
          className={reduceMotion ? 'reduce-motion' : undefined}
          style={{
            position: 'absolute',
            left: x,
            top: y,
            width: w,
            height: h,
            transform: `${deg ? `rotate(${deg}deg) ` : ''}scale(${s})`,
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
