// Wider screens (§2, docked on a 16:9 TV or a 21:9 monitor): the stage grows
// sideways (Scaler), and rows of covers and cards gain columns instead of
// stretching. At the Deck's 1280 px every count is the original one.

/** Home and Collections shelves: 148 px covers, 20 apart, 40 px margins (7 at 1280). */
export const shelfCovers = (w: number): number => Math.max(7, Math.floor((w - 80 + 20) / 168));

/** The Library grid beside its 340 px panel: cells of about 148 px, 22 apart (5 at 1280). */
export const libraryCols = (w: number): number => Math.max(5, Math.round((w - 452 + 22) / 170));

/** Trophy cards of at least 285 px, 16 apart, so their text fits (4 at 1280 and on 16:9, 6 on 21:9). */
export const trophyCols = (w: number): number => Math.max(4, Math.floor((w - 80 + 16) / 301));

/** Book details: the stage map's width beside the 340 px book column (820 at 1280). */
export const detailsMapWidth = (w: number): number => w - 460;
