import { describe, expect, it } from 'vitest';
import { detailsMapWidth, libraryCols, shelfCovers, trophyCols } from './wide';

// Stage widths: the Deck (and any 16:10 screen), a 16:9 TV, a 21:9 monitor.
const DECK = 1280;
const TV = Math.floor(1920 / (1080 / 800)); // 1422
const ULTRA = Math.floor(2560 / (1080 / 800)); // 1896

describe('wider screens', () => {
  it('keeps the Deck layout at 1280', () => {
    expect([shelfCovers(DECK), libraryCols(DECK), trophyCols(DECK), detailsMapWidth(DECK)]).toEqual([7, 5, 4, 820]);
  });

  it('adds columns on 16:9 and 21:9 instead of stretching', () => {
    expect([shelfCovers(TV), libraryCols(TV), trophyCols(TV)]).toEqual([8, 6, 4]);
    expect([shelfCovers(ULTRA), libraryCols(ULTRA), trophyCols(ULTRA)]).toEqual([10, 9, 6]);
  });

  it('keeps shelf covers and Library cells near their Deck width', () => {
    for (const w of [DECK, TV, ULTRA, 1700]) {
      const n = shelfCovers(w);
      expect(n * 148 + (n - 1) * 20).toBeLessThanOrEqual(w - 80);
      const cols = libraryCols(w);
      const cell = (w - 452 - 22 * (cols - 1)) / cols;
      expect(cell).toBeGreaterThan(130);
      expect(cell).toBeLessThan(170);
    }
  });
});
