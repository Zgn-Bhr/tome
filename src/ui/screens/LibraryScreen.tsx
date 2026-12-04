// The library shell (§7.0): header with L1/R1 tabs, then the active tab.

import { TABS, LibraryHeader, type Tab } from '../components/Header';
import { useNav, type Route } from '../nav';
import { C } from '../tokens';
import { useTheme } from '../theme';
import { useApp } from '../store';

/** rgba(r,g,b,a) → rgba(r,g,b,0): the same colour, fully transparent (a clean gradient end). */
const clear = (c: string) => c.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgba($1,$2,$3,0)');
import { HomeTab } from './HomeTab';
import { LibraryTab } from './LibraryTab';
import { TrophiesTab } from './TrophiesTab';
import { CollectionsTab } from './CollectionsTab';

export interface TabProps {
  /** Move to the previous (-1) or next (+1) tab, wrapping around. */
  cycleTab: (d: -1 | 1) => void;
  goTab: (t: Tab, opts?: { openSort?: boolean }) => void;
}

export function LibraryScreen({ route }: { route: Extract<Route, { name: 'library' }> }) {
  const nav = useNav();
  const goTab: TabProps['goTab'] = (tab, opts) => nav.replace({ name: 'library', tab, ...(opts?.openSort ? { openSort: true } : {}) });
  const cycleTab: TabProps['cycleTab'] = (d) => goTab(TABS[(TABS.indexOf(route.tab) + d + TABS.length) % TABS.length]!);
  const props = { cycleTab, goTab };
  // The theme's "radialGlow" effect at the top of Home (themes.json effects).
  const theme = useTheme();
  const effects = useApp((s) => s.settings.appearance.effects);
  const glowAt = (where: string) =>
    effects === 'off' ? undefined : (theme.effects.find((e) => e.type === 'radialGlow' && String(e.where ?? '').startsWith(where))?.color as string | undefined);
  const homeGlow = glowAt('home');
  const cornerGlow = glowAt('bottom left');
  return (
    <div className="screen" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: C.bgBase }}>
      {route.tab === 'home' && homeGlow ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            height: 420,
            background: `radial-gradient(ellipse 55% 100% at 28% 0%, ${homeGlow}, ${clear(homeGlow)} 70%)`,
            pointerEvents: 'none',
            opacity: effects === 'reduced' ? 0.5 : 1,
          }}
        />
      ) : null}
      {route.tab === 'home' && cornerGlow ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: 760,
            height: 520,
            background: `radial-gradient(ellipse at 0% 100%, ${cornerGlow}, ${clear(cornerGlow)} 70%)`,
            pointerEvents: 'none',
            opacity: effects === 'reduced' ? 0.5 : 1,
          }}
        />
      ) : null}
      <LibraryHeader tab={route.tab} />
      {route.tab === 'home' ? <HomeTab {...props} /> : null}
      {route.tab === 'library' ? <LibraryTab key={route.openSort ? 'sort' : 'grid'} {...props} openSort={!!route.openSort} /> : null}
      {route.tab === 'collections' ? <CollectionsTab {...props} /> : null}
      {route.tab === 'trophies' ? <TrophiesTab {...props} /> : null}
    </div>
  );
}
