// Settings → Theme (docs/themes/THEMES.md §1.7): a grid of theme cards, each a
// mini Home in that theme. D-pad moves, A applies (the whole UI switches live),
// B goes back.

import { useEffect, useMemo } from 'react';
import { resolveTheme, themeVars } from '../../core/themes';
import { PAGE_THEME_IDS, type PageTheme } from '../../core/models';
import { gridGraph } from '../../core/input/focus';
import { updateSettings } from '../actions';
import { useInput } from '../input/InputProvider';
import { useFocus } from '../focus/useFocus';
import { useApp } from '../store';
import { AVAILABLE_THEMES, preloadThemeFonts } from '../theme';
import { C, cap, chakra, shade } from '../tokens';
import { Scrim } from '../components/Overlay';
import { PromptBar } from '../components/Glyph';

const COLS = 4;

export function ThemePicker({ onClose }: { onClose: () => void }) {
  const appearance = useApp((s) => s.settings.appearance);
  const ids = AVAILABLE_THEMES;
  const graph = useMemo(() => gridGraph(ids, COLS), [ids]);
  const { focused, navigate } = useFocus('theme-picker', graph, ids.includes(appearance.theme) ? appearance.theme : ids[0]);

  useEffect(() => preloadThemeFonts(ids), [ids]);

  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (navigate(e.action)) return;
      if (e.action === 'confirm' && focused !== appearance.theme) {
        // Each theme brings its own page theme (docs/themes §1.6); per-book overrides still win.
        const page = resolveTheme(focused, appearance.variant).pageTheme as PageTheme;
        void updateSettings({ appearance: { ...appearance, theme: focused }, ...(PAGE_THEME_IDS.includes(page) ? { pageTheme: page } : {}) });
      }
      if (e.action === 'back' || e.action === 'menu') onClose();
    },
  });

  return (
    <Scrim dim={0.6} onTop={70}>
      <div
        role="dialog"
        aria-label="Theme"
        style={{
          position: 'absolute',
          // 1200 wide as on the Deck, centred on a wider screen.
          left: 'max(40px, calc(50% - 600px))',
          right: 'max(40px, calc(50% - 600px))',
          top: 40,
          bottom: 40,
          padding: '26px 28px 0',
          borderRadius: 24,
          background: C.surfaceModal,
          border: `1px solid ${C.line3}`,
          boxShadow: `0 30px 80px ${shade(0.6)}`,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span className="label" style={{ font: chakra(700, 22), letterSpacing: '0.12em', color: C.textPrimary }}>
            Theme
          </span>
          <span style={{ fontSize: 13, color: C.textDim }}>Changes colours, type and shapes. Layout and controls stay the same.</span>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, alignContent: 'start', gap: 22, padding: '24px 4px' }}>
          {ids.map((id) => (
            <ThemeCard key={id} id={id} variant={appearance.variant} focused={focused === id} inUse={appearance.theme === id} />
          ))}
        </div>
        <div style={{ margin: '0 -28px' }}>
          <PromptBar
            prompts={[
              { glyphs: ['Dpad'], label: 'Choose' },
              { glyphs: ['A'], label: 'Apply' },
              { glyphs: ['B'], label: 'Back' },
            ]}
          />
        </div>
      </div>
    </Scrim>
  );
}

/** A mini Home screen drawn with the theme's own variables, so it previews the real thing. */
function ThemeCard({ id, variant, focused, inUse }: { id: string; variant: string; focused: boolean; inUse: boolean }) {
  const theme = useMemo(() => resolveTheme(id, variant), [id, variant]);
  const vars = useMemo(() => themeVars(theme) as React.CSSProperties, [theme]);
  // The preview writes in the theme's own casing (the page's .label rule follows the active theme).
  const say = (s: string) => (theme.casing === 'sentence' ? s : s.toUpperCase());
  const tracking = theme.casing === 'sentence' ? 0 : undefined;
  return (
    <div className={`focusable${focused ? ' is-focused' : ''}`} style={{ borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        aria-hidden="true"
        style={{
          ...vars,
          position: 'relative',
          height: 150,
          borderRadius: 14,
          overflow: 'hidden',
          background: C.bgBase,
          border: `1px solid ${C.line2}`,
          fontFamily: 'var(--font-ui)',
        }}
      >
        <div style={{ height: 22, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', borderBottom: `1px solid ${C.line1}` }}>
          <span style={{ font: '700 9px/1 var(--font-heading)', letterSpacing: tracking ?? '0.16em', color: C.textPrimary }}>{say('Tome')}</span>
          <span style={{ flex: 1 }} />
          <span style={{ width: 22, height: 4, borderRadius: 2, background: C.gold }} />
        </div>
        <div style={{ position: 'absolute', left: 10, top: 32, width: 140, height: 66, borderRadius: 'calc(var(--radius-panel) * 0.4)', background: C.surface1, border: `1px solid ${C.line3}`, padding: 8 }}>
          <div style={{ font: '600 6px/1 var(--font-label)', letterSpacing: tracking ?? '0.14em', color: C.cyan }}>{say('Continue')}</div>
          <div style={{ marginTop: 5, font: '600 11px/1.1 var(--font-heading)', color: C.textPrimary }}>The Almanac</div>
          <div style={{ marginTop: 8, display: 'flex', gap: 2 }}>
            {[1, 1, 0.5, 0, 0].map((f, i) => (
              <span key={i} style={{ flex: 1, height: 4, borderRadius: 1, background: f === 1 ? C.gold : f ? C.cyan : C.track }} />
            ))}
          </div>
          <div style={{ marginTop: 8, width: 54, height: 13, borderRadius: 'calc(var(--radius-button) * 0.4)', background: C.gold, color: C.goldOn, font: '700 6px/13px var(--font-label)', textAlign: 'center', letterSpacing: tracking ?? '0.1em' }}>
            {say('Resume')}
          </div>
        </div>
        <div style={{ position: 'absolute', right: 10, top: 32, width: 76, height: 30, borderRadius: 'calc(var(--radius-card) * 0.4)', background: C.surface1, border: `1px solid ${C.line2}` }} />
        <div style={{ position: 'absolute', right: 10, top: 68, width: 76, height: 30, borderRadius: 'calc(var(--radius-card) * 0.4)', background: C.surface1, border: `1px solid ${C.line2}` }} />
        <div style={{ position: 'absolute', left: 10, right: 10, top: 108, display: 'flex', gap: 6 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              style={{
                width: 26,
                height: 34,
                borderRadius: 'calc(var(--radius-cover) * 0.4)',
                background: i === 0 ? C.textSecondary : C.surfaceTile,
                border: `1px solid ${C.line2}`,
                outline: i === 0 ? `2px solid ${C.cyan}` : 'none',
                outlineOffset: 1,
              }}
            />
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 4px 6px' }}>
        <span style={{ font: chakra(600, 16), color: focused ? C.textPrimary : C.textSecondary }}>{theme.name}</span>
        <span className="label" style={{ font: chakra(600, 11), letterSpacing: '0.12em', color: inUse ? C.goldText : C.textDim }}>
          {inUse ? 'In use' : cap(theme.mode)}
        </span>
      </div>
    </div>
  );
}
