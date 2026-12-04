// Page themes (spec §8.7, docs/themes/THEMES.md §1.6), baked in when a bitmap
// is drawn so scrolling only moves a finished canvas.
//
// Two methods: "multiply" tints a light page (paper, sepia, ivory); "invert"
// flips luminance and maps black → page colour, white → ink colour (night,
// black, warm night, phosphor). Dim darkens without inverting. Phosphor's
// colours follow its Green / Amber variant (setPhosphorPage).

import type { PageTheme } from '../core/models';

/** Inverting themes: page (lo) and ink colours; the span is ink − page per channel. */
const INVERT: Partial<Record<PageTheme, { lo: string; span: string }>> = {
  night: { lo: '#171A22', span: '#C1B8A2' }, // → #D8D2C4
  black: { lo: '#000000', span: '#D8D2C4' }, // True Black: a pure black page
  warmNight: { lo: '#1F1E1D', span: '#C9C8BF' }, // Dark Clay: warm greys → #E8E6DC
  phosphor: { lo: '#04140A', span: '#58EB85' }, // Phosphor Green: → #5CFF8F (setPhosphorPage)
};
/** Multiplying themes: the page colour. */
const TINT: Partial<Record<PageTheme, string>> = { paper: '#F4EEE1', sepia: '#E9D9BC', ivory: '#FAF9F5', dim: '#FFEFD9' };

/** Dark page themes (for highlight colours and hints). */
export const isDarkPage = (t: PageTheme): boolean => t === 'dim' || !!INVERT[t];

export function drawThemed(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap | HTMLCanvasElement,
  theme: PageTheme,
  dx = 0,
  dy = 0,
  dw = ctx.canvas.width,
  dh = ctx.canvas.height,
  /** Comic art: never inverted, and Paper shows the true colours. */
  art = false,
): void {
  if (art) return drawArt(ctx, bitmap, theme, dx, dy, dw, dh);
  const inv = INVERT[theme];
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (inv) ctx.filter = 'invert(1) hue-rotate(180deg)';
  else if (theme === 'dim') ctx.filter = 'brightness(0.6)';
  ctx.drawImage(bitmap, dx, dy, dw, dh);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = inv ? inv.span : (TINT[theme] ?? '#FFFFFF'); // dim: a slight warm tint, no inversion
  ctx.fillRect(dx, dy, dw, dh);
  if (inv) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = inv.lo;
    ctx.fillRect(dx, dy, dw, dh);
  }
  ctx.restore();
}

/** Comics: dark themes darken instead of inverting (art and photos look wrong inverted). */
function drawArt(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap | HTMLCanvasElement, theme: PageTheme, dx: number, dy: number, dw: number, dh: number): void {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (INVERT[theme]) ctx.filter = 'brightness(0.45)';
  else if (theme === 'dim') ctx.filter = 'brightness(0.6)';
  ctx.drawImage(bitmap, dx, dy, dw, dh);
  ctx.filter = 'none';
  if (theme !== 'paper' && theme !== 'ivory') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = theme === 'sepia' ? '#E9D9BC' : '#FFEFD9';
    ctx.fillRect(dx, dy, dw, dh);
  }
  ctx.restore();
}

export const THEME_BG: Record<PageTheme, string> = {
  paper: '#F4EEE1',
  sepia: '#E9D9BC',
  night: '#171A22',
  dim: '#998F82', // white × 0.6 × #FFEFD9
  black: '#000000',
  ivory: '#FAF9F5',
  warmNight: '#1F1E1D',
  phosphor: '#04140A',
};

/** Phosphor's duotone page: the theme background, and its phosphor colour as ink. */
export function setPhosphorPage(bg: string, ink: string): void {
  const ch = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lo = ch(bg);
  const span = ch(ink).map((v, i) => Math.max(0, v - lo[i]!));
  INVERT.phosphor = { lo: bg, span: `#${span.map((v) => v.toString(16).padStart(2, '0')).join('')}` };
  THEME_BG.phosphor = bg;
}
