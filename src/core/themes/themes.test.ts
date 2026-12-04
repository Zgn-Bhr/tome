import { describe, expect, it } from 'vitest';
import { COLOR_ROLES, THEME_IDS, resolveTheme, themeVars } from './index';

describe('themes', () => {
  it('lists the eight themes and resolves each one fully', () => {
    expect(THEME_IDS).toEqual(['default', 'nice-city', 'phosphor', 'neon-noir', 'true-black', 'clay', 'dark-clay', 'super-16']);
    for (const id of THEME_IDS) {
      const t = resolveTheme(id);
      const vars = themeVars(t);
      for (const r of COLOR_ROLES) expect(vars[`--color-${r}`], `${id}.${r}`).toMatch(/^(#[0-9A-F]{6}|transparent|rgba\()/i);
      expect(t.fonts.display?.family ?? t.fonts.ui?.family, id).toBeTruthy();
      expect(Object.keys(t.shape.radius).length, id).toBeGreaterThan(0);
    }
  });

  it('follows "same as" references', () => {
    const tb = resolveTheme('true-black');
    expect(tb.fonts.display?.family).toBe('Chakra Petch'); // fonts: "same as default"
    expect(tb.shape.radius.panel).toBe(20); // radius: "same as default"
    expect(tb.shape.panelStyle).toBe('outline');
    const dc = resolveTheme('dark-clay');
    expect(dc.fonts.display?.family).toBe('Source Serif 4'); // fonts: "same as clay"
    expect(dc.shape.radius.panel).toBe(16); // shape: "same as clay"
    expect(dc.colors.bg).toBe('#1F1E1D'); // its own colours
  });

  it('picks a Phosphor variant, green by default', () => {
    expect(resolveTheme('phosphor').variant).toBe('green');
    expect(resolveTheme('phosphor', 'amber').colors.text).toBe('#FFC04D');
    expect(resolveTheme('phosphor', 'nonsense').variant).toBe('green');
    expect(resolveTheme('unknown-id').id).toBe('default');
  });

  it("keeps the default theme's original token values exactly", () => {
    const v = themeVars(resolveTheme('default'));
    expect(v['--color-bg']).toBe('#0D1120');
    expect(v['--c-bgBase']).toBe('var(--color-bg)');
    expect(v['--c-goldSurface']).toBe('#2A2312');
    expect(v['--c-hudBar']).toBe('rgba(10,13,24,0.95)');
    expect(v['--font-display']).toBe("'Chakra Petch', sans-serif");
    expect(v['--radius-panel']).toBe('20px');
  });

  it('derives the finer tokens from roles in other themes, and fills a missing halo', () => {
    const v = themeVars(resolveTheme('clay'));
    expect(v['--c-goldSurface']).toBe('color-mix(in srgb, var(--color-reward) 12%, var(--color-bg))');
    expect(v['--c-goldText']).toBe('var(--color-rewardText)');
    expect(v['--color-focusHalo']).toBe('transparent'); // null in themes.json
    expect(v['--font-heading']).toBe("'Tome Serif', 'Source Serif 4', Georgia, serif");
    expect(v['--font-label']).toBe("'DM Sans', sans-serif"); // sentence case: labels in the UI font
    expect(v['--focus-width']).toBe('2px');
    const d = themeVars(resolveTheme('default'));
    expect([d['--font-label'], d['--font-heading'], d['--focus-width'], d['--panel-shadow']]).toEqual(["'Chakra Petch', sans-serif", "'Chakra Petch', sans-serif", '3px', 'none']);
  });
});
