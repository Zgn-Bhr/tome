// Home (§7.1, artboard Main): Continue hero, daily quest, next trophy, and
// the Recently added shelf.

import { useEffect, useMemo, useRef } from 'react';
import { continueCandidate, recentlyAdded, sortViews, startCandidate, type BookView } from '../../core/library';
import { nextUp, placeLabel, startOfSeries } from '../../core/series';
import { link, mergeGraphs, rowGraph, type FocusGraph } from '../../core/input/focus';
import { stageForPage, stageTitle } from '../../core/stages/derive';
import { formatDuration, relativeDay } from '../../core/time';
import { useInput } from '../input/InputProvider';
import { useFocus } from '../focus/useFocus';
import { useNav } from '../nav';
import { useApp, useBookGame, useBookViews, useSeries, useSeriesMap } from '../store';
import { useGame } from '../game';
import { C, chakra, heading } from '../tokens';
import { useStageSize } from '../components/Scaler';
import { shelfCovers } from '../../core/layout/wide';
import { Button, PromptBar, type Prompt } from '../components/Glyph';
import { Bar, Eyebrow, Hex, Ring, SegmentedProgress, WeekDots, stageSegments } from '../components/Game';
import { Cover } from '../components/Cover';
import { HeroArt, Ja } from '../components/ThemeArt';
import { useTheme } from '../theme';
import { CalendarCheck, Check, Flame, Trophy } from '../components/Icons';
import type { TabProps } from './LibraryScreen';

export function HomeTab({ cycleTab, goTab }: TabProps) {
  const views = useBookViews();
  const nav = useNav();
  const indexing = useApp((s) => s.indexing);
  const scanning = useApp((s) => s.scanning);

  // Just finished a volume: the next one in its series comes first.
  const series = useSeriesMap();
  const next = useMemo(() => nextUp(views, series), [views, series]);
  const continuing = next ? (next.book.lastOpenedAt !== undefined ? next : undefined) : continueCandidate(views);
  const fresh = startCandidate(views);
  const hero: BookView | undefined = next ?? continuing ?? (fresh && startOfSeries(fresh, views, series)) ?? sortViews(views, 'last_read')[0];
  // A cleared book can still be the hero when nothing else is in progress or unread.
  const mode: HeroMode = continuing ? 'continue' : next ? 'next' : hero?.cleared ? 'again' : 'start';
  // 7 covers on the Deck; more on a wider screen.
  const shelfN = shelfCovers(useStageSize().w);
  const shelf = useMemo(() => recentlyAdded(views, shelfN), [views, shelfN]);

  const graph = useMemo(() => {
    const covers = shelf.map((v) => `c:${v.book.id}`);
    let g: FocusGraph = mergeGraphs(hero ? { hero: { right: 'quest' } } : {}, { quest: { down: 'trophy', ...(hero ? { left: 'hero' } : {}) } }, { trophy: { up: 'quest', ...(hero ? { left: 'hero' } : {}) } }, rowGraph(covers));
    if (covers.length) {
      if (hero) g = link(g, 'hero', 'down', covers[0]!);
      // The trophy card sits above the second-to-last cover slot.
      g = link(g, 'trophy', 'down', covers[Math.min(shelfN - 2, covers.length - 1)]!);
      for (const c of covers) g = link(g, c, 'up', hero ? 'hero' : 'quest');
    }
    return g;
  }, [shelf, hero, shelfN]);

  const { focused, setFocused, navigate } = useFocus('home', graph, hero ? 'hero' : 'quest');
  const focusedBook = focused === 'hero' ? hero?.book.id : focused.startsWith('c:') ? focused.slice(2) : undefined;

  // The hero has focus at launch (§7.1), even if the library loaded after first paint.
  const userMoved = useRef(false);
  const hasHero = !!hero;
  useEffect(() => {
    if (hasHero && !userMoved.current && focused !== 'hero') setFocused('hero');
  }, [hasHero, focused, setFocused]);

  useInput({
    context: 'library',
    onAction: (e) => {
      userMoved.current = true;
      if (navigate(e.action)) return;
      switch (e.action) {
        case 'tab_prev':
          return cycleTab(-1);
        case 'tab_next':
          return cycleTab(1);
        case 'filter_next':
          return goTab('library');
        case 'confirm':
          if (focusedBook) nav.openBook(focusedBook);
          else goTab('trophies');
          return;
        case 'secondary':
          if (focusedBook) nav.openDetails(focusedBook);
          return;
        case 'tertiary':
          return nav.push({ name: 'search' });
        case 'view':
          return goTab('library', { openSort: true });
        case 'menu':
          return nav.showSettings();
        case 'back':
          return nav.showQuit();
      }
    },
  });

  const prompts: Prompt[] = focusedBook
    ? [
        { glyphs: ['A'], label: focused === 'hero' && mode === 'continue' ? 'Resume' : 'Open' },
        { glyphs: ['X'], label: 'Stage map' },
        { glyphs: ['Y'], label: 'Search' },
        { glyphs: ['View'], label: 'Sort' },
        { glyphs: ['Menu'], label: 'Settings' },
        { glyphs: ['B'], label: 'Quit' },
      ]
    : [
        { glyphs: ['A'], label: 'Trophies' },
        { glyphs: ['Y'], label: 'Search' },
        { glyphs: ['Menu'], label: 'Settings' },
        { glyphs: ['B'], label: 'Quit' },
      ];

  const status = scanning ? 'Scanning folders…' : indexing ? `Preparing covers · ${indexing.done} / ${indexing.total}` : null;

  return (
    <>
      <main style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', gap: 30, padding: '28px 40px 0', minHeight: 0 }}>
        <div style={{ display: 'flex', gap: 24, height: 300, flex: 'none' }}>
          {hero ? <Hero view={hero} mode={mode} focused={focused === 'hero'} /> : <EmptyHero />}
          <div style={{ width: 372, flex: 'none', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <QuestCard focused={focused === 'quest'} />
            <TrophyCard focused={focused === 'trophy'} />
          </div>
        </div>
        <section aria-label="Recently added" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <h2 className="label" style={{ margin: 0, font: heading(600, 18), letterSpacing: '0.08em' }}>
              Recently added
              <Ja k="new" size={13} style={{ marginLeft: 10 }} />
            </h2>
            <span style={{ fontSize: 13, color: C.textDim }}>
              {shelf.length} of {views.length} · <span style={{ color: C.textMuted }}>R2</span> all books
            </span>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            {shelf.map((v) => (
              <div key={v.book.id} style={{ width: 148, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Cover book={v.book} height={208} focused={focused === `c:${v.book.id}`} isNew={v.book.lastOpenedAt === undefined} cleared={v.cleared} />
                <Bar fraction={v.progress} />
              </div>
            ))}
          </div>
        </section>
      </main>
      <PromptBar prompts={prompts} left={status} />
    </>
  );
}

type HeroMode = 'continue' | 'next' | 'start' | 'again';

function Hero({ view, mode, focused }: { view: BookView; mode: HeroMode; focused: boolean }) {
  const stages = useApp((s) => s.stages[view.book.id]) ?? [];
  const bookmarks = useApp((s) => s.bookmarks[view.book.id]);
  const bookGame = useBookGame(view.book.id);
  const { series } = useSeries(view.book.id);
  const { book, state, stats } = view;
  const page = state?.page ?? 1;
  const stage = stageForPage(stages, page);
  const pct = Math.floor(view.progress * 100);
  const unread = mode === 'start' || mode === 'next';
  const place = placeLabel(series, book.id);
  const meta =
    !unread
      ? [
          stats ? `${formatDuration(stats.activeMs)} read` : null,
          stats?.lastSessionAt ? `last session ${relativeDay(stats.lastSessionAt, Date.now())}` : null,
          `${bookmarks?.length ?? 0} bookmark${bookmarks?.length === 1 ? '' : 's'}`,
        ]
      : [book.pageCount ? `${book.pageCount} pages` : null, `added ${relativeDay(book.addedAt, Date.now())}`];
  const heroArt = useTheme().effects.some((e) => e.type === 'retroSun' || e.type === 'palmSilhouette' || e.type === 'hudBrackets');
  return (
    <section
      aria-label="Continue reading"
      className={`focusable panel hero${focused ? ' is-focused' : ''}`}
      // Positioned only when the theme draws art in it: a positioned hero would paint over Home's glow.
      style={{ position: heroArt ? 'relative' : undefined, flex: 1, minWidth: 0, display: 'flex', gap: 28, padding: 22, borderRadius: 20, background: C.surface1, border: `1px solid ${C.line3}` }}
    >
      <HeroArt />
      <Cover book={book} width={180} height={254} lift={false} />
      <div className="hero-text" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Eyebrow hero color={mode === 'again' ? C.goldText : C.cyan}>
          {mode === 'continue' ? 'Continue reading' : mode === 'again' ? 'Cleared · read again' : mode === 'next' ? 'Next in series' : 'Start reading'}
          <Ja k="continue" style={{ marginLeft: 10 }} />
        </Eyebrow>
        <h1 className="clamp2" style={{ margin: '10px 0 0', font: heading(600, 32, 1.1), color: C.textPrimary }}>
          {book.title}
        </h1>
        {book.author ? <span style={{ marginTop: 6, fontSize: 16, color: C.textMuted }}>{book.author}</span> : null}
        <span style={{ marginTop: 12, fontSize: 14, color: C.textDim }}>{[place, ...meta].filter(Boolean).join(' · ')}</span>
        <div style={{ flex: 1 }} />
        {stages.length && stage ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 13, color: C.textMuted, gap: 12 }}>
              <span className="ellipsis">
                <span className="label" style={{ font: chakra(600, 13), color: C.textPrimary, letterSpacing: '0.06em' }}>
                  Stage {stage.index + 1}/{stages.length}
                </span>{' '}
                · {stageTitle(stage)}
              </span>
              <span style={{ flex: 'none' }}>
                p. {page} / {book.pageCount} · {pct}%
              </span>
            </div>
            <div style={{ marginTop: 8 }}>
              <SegmentedProgress segments={stageSegments(stages, unread ? 0 : page, bookGame.clearedStages)} />
            </div>
          </>
        ) : (
          <span style={{ fontSize: 13, color: C.textDim }}>Reading the outline…</span>
        )}
        <div style={{ marginTop: 18, display: 'flex', gap: 12 }}>
          <Button glyph="A" label={mode === 'continue' ? 'Resume' : mode === 'again' ? 'Open' : 'Start'} />
          <Button glyph="X" label="Stage map" kind="secondary" />
        </div>
      </div>
    </section>
  );
}

function EmptyHero() {
  return (
    <section style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10, padding: 32, borderRadius: 20, background: C.surface1, border: `1px solid ${C.line3}` }}>
      <Eyebrow>No books yet</Eyebrow>
      <span style={{ font: heading(600, 26) }}>Add a folder with PDFs or comics</span>
      <span style={{ fontSize: 14, color: C.textMuted }}>Press Menu, then Library folders.</span>
    </section>
  );
}

function QuestCard({ focused }: { focused: boolean }) {
  const g = useGame();
  const done = g.pagesToday >= g.dailyGoal;
  return (
    <section
      aria-label="Daily quest"
      className={`focusable card${focused ? ' is-focused' : ''}`}
      style={{ flex: 1, borderRadius: 18, background: C.surface1, border: `1px solid ${C.line2}`, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Ring value={Math.min(g.pagesToday, g.dailyGoal)} max={g.dailyGoal} label={`${g.pagesToday} of ${g.dailyGoal} pages read today`} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <Eyebrow color={C.goldText} size={12}>
            Daily quest
            <Ja k="today" style={{ marginLeft: 8 }} />
          </Eyebrow>
          <span style={{ fontSize: 18, fontWeight: 600 }}>Read {g.dailyGoal} pages</span>
          <span style={{ fontSize: 13, color: C.textMuted }}>
            {done ? `Done${g.showXp ? ' · +50 XP' : ''}` : `${g.pagesToday} / ${g.dailyGoal}${g.showXp ? ' · +50 XP when done' : ''}`}
          </span>
        </div>
      </div>
      {g.showStreak ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <WeekDots states={g.week} />
          <span style={{ fontSize: 12, color: C.textDim, whiteSpace: 'nowrap' }}>
            {g.streak.todayPending ? (g.streak.current ? 'Read today to keep it' : 'Start a streak today') : 'Streak kept today'}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function TrophyCard({ focused }: { focused: boolean }) {
  const g = useGame();
  const next = g.next;
  const Icon = next?.trophy.icon === 'calendar' ? CalendarCheck : next?.trophy.icon === 'flame' ? Flame : next?.trophy.icon === 'check' ? Check : Trophy;
  return (
    <section
      aria-label="Next trophy"
      className={`focusable card${focused ? ' is-focused' : ''}`}
      style={{ flex: 1, borderRadius: 18, background: C.surface1, border: `1px solid ${C.line2}`, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Hex w={60} h={54} fill={C.goldBorder} outline={{ w: 52, h: 46 }}>
          <Icon size={22} color={C.gold} stroke={2} />
        </Hex>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <Eyebrow color={C.goldText} size={12}>
            Next trophy
          </Eyebrow>
          <span style={{ fontSize: 18, fontWeight: 600 }}>{next?.trophy.name ?? 'All trophies earned'}</span>
          <span style={{ fontSize: 13, color: C.textMuted }}>{next?.trophy.description ?? 'Nothing left to unlock'}</span>
        </div>
      </div>
      {next ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1 }}>
            {next.target <= 10 ? (
              <SegmentedProgress segments={Array.from({ length: next.target }, (_, i) => (i < next.current ? { kind: 'cleared' } : { kind: 'future' }))} height={8} radius={2} />
            ) : (
              <Bar fraction={next.current / next.target} height={8} />
            )}
          </div>
          <span style={{ font: chakra(700, 14), color: C.textPrimary }}>
            {next.current}/{next.target}
          </span>
        </div>
      ) : null}
    </section>
  );
}
