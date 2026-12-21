// Words on a PDF page with their boxes, for highlighting (core/highlights.ts).
// Same geometry as layout.ts: viewport units at scale 1, y down.
//
// Word widths are measured in the PDF's own font: pdf.js registers each
// embedded font with the page's document under the item's fontName once the
// page has been drawn (it has, by the time anyone highlights). A font that
// isn't available falls back to the family pdf.js suggests.

import type { PDFPageProxy } from 'pdfjs-dist';
import { splitRun, type PageWord } from '../core/highlights';

let ctx: CanvasRenderingContext2D | null = null;

function measurer(fontName: string, fallback: string, size: number): (text: string) => number {
  ctx ??= document.createElement('canvas').getContext('2d');
  const c = ctx;
  if (!c) return (t) => t.length;
  const font = `100px "${fontName}", ${fallback || 'sans-serif'}`;
  return (t) => {
    c.font = font;
    return (c.measureText(t).width * size) / 100;
  };
}

/** With `measure` off (searching), word widths are estimated: the words and their order are the same. */
export async function readPageWords(page: PDFPageProxy, measure = true): Promise<PageWord[]> {
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const words: PageWord[] = [];
  for (const it of content.items) {
    if (!('str' in it) || !it.str.trim() || !it.width) continue;
    const [a, b, c, d, e, f] = it.transform as number[];
    const size = Math.hypot(c ?? 0, d ?? 0) || it.height || 10;
    const [ax, ay] = vp.convertToViewportPoint(e!, f! - size * 0.2) as [number, number];
    const [bx, by] = vp.convertToViewportPoint(e! + it.width, f! + size * 0.8) as [number, number];
    const box = { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
    // Rotated or vertical runs can't be split along x; they select as one piece.
    const upright = Math.abs(b ?? 0) < 1e-3 && Math.abs(c ?? 0) < 1e-3 && (a ?? 0) > 0;
    if (upright) words.push(...splitRun(it.str, box, measure ? measurer(it.fontName, content.styles[it.fontName]?.fontFamily ?? '', size) : undefined));
    else words.push({ text: it.str.trim(), box });
  }
  return words;
}
