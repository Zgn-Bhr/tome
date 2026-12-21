// Find in a book: reads the text page by page and searches it as it goes, so
// the first matches show at once. Page text is kept while the book is open;
// another search then takes no reading.

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { FIND_MAX, findInPage, foldQuery, indexPage, type FindMatch, type PageIndex } from '../core/find';
import { readPageWords } from './words';

export interface FindProgress {
  matches: FindMatch[];
  /** Pages searched so far. */
  scanned: number;
  done: boolean;
  /** Stopped at the most matches it lists. */
  capped: boolean;
}

/** How often the list hears about new matches. */
const REPORT_MS = 120;

export class BookFinder {
  private pages = new Map<number, PageIndex>();
  private run = 0;

  constructor(private readonly doc: PDFDocumentProxy) {}

  async index(n: number): Promise<PageIndex> {
    let ix = this.pages.get(n);
    if (!ix) {
      try {
        const page = await this.doc.getPage(n);
        ix = indexPage(n, await readPageWords(page, false));
        page.cleanup();
      } catch {
        ix = indexPage(n, []); // a damaged page has nothing to find
      }
      this.pages.set(n, ix);
    }
    return ix;
  }

  /** Search from page 1 to the end; a later call (or stop) ends an earlier one. */
  async search(query: string, report: (p: FindProgress) => void): Promise<void> {
    const run = ++this.run;
    const folded = foldQuery(query);
    const total = this.doc.numPages;
    const matches: FindMatch[] = [];
    let last = performance.now();
    for (let n = 1; n <= total; n++) {
      const known = this.pages.get(n);
      const ix = known ?? (await this.index(n));
      if (run !== this.run) return;
      matches.push(...findInPage(ix, folded, FIND_MAX - matches.length));
      const capped = matches.length >= FIND_MAX;
      const now = performance.now();
      if (n === total || capped) return report({ matches: [...matches], scanned: n, done: true, capped });
      if (now - last >= REPORT_MS) {
        last = now;
        report({ matches: [...matches], scanned: n, done: false, capped });
        await new Promise((r) => setTimeout(r)); // let the page and the list draw
        if (run !== this.run) return;
      }
    }
  }

  stop(): void {
    this.run++;
  }
}
