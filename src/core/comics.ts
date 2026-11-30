// Comic book archives (CBZ, CBR, CB7, CBT): which files are pages, in what
// order, what ComicInfo.xml says, and which archive format a file really is.
// Pure, so the rules are unit-tested; reading archives is in platform/comics.ts.

export const COMIC_EXTENSIONS = ['.cbz', '.cbr', '.cb7', '.cbt'] as const;
const COMIC_RE = /\.(cbz|cbr|cb7|cbt)$/i;

export const isComicPath = (path: string): boolean => COMIC_RE.test(path);

/** Files Tome lists: PDFs and comic archives. */
export const isReadablePath = (path: string): boolean => /\.pdf$/i.test(path) || isComicPath(path);

/** Image types Chromium decodes, by extension. */
export const PAGE_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

const extOf = (name: string): string => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';

export const pageMime = (name: string): string => PAGE_MIME[extOf(name)] ?? 'application/octet-stream';

/** An image page, not a folder, macOS metadata (__MACOSX, ._x) or a hidden file. */
export function isPageEntry(name: string): boolean {
  if (!(extOf(name) in PAGE_MIME)) return false;
  const parts = name.split(/[\\/]/);
  return !parts.some((p) => p === '__MACOSX' || p.startsWith('.'));
}

/** Natural order ("page2" before "page10"), by folder then file, ignoring case. */
export function pageOrder(names: readonly string[]): string[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return names.filter(isPageEntry).sort((a, b) => {
    const pa = a.split(/[\\/]/);
    const pb = b.split(/[\\/]/);
    for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
      // A file sorts before a folder at the same level (cover.jpg before chapter1/…).
      const aFile = i === pa.length - 1;
      const bFile = i === pb.length - 1;
      if (aFile !== bFile) return aFile ? -1 : 1;
      const c = collator.compare(pa[i]!, pb[i]!);
      if (c) return c;
    }
    return pa.length - pb.length;
  });
}

export const isComicInfo = (name: string): boolean => /(^|[\\/])comicinfo\.xml$/i.test(name);

export interface ComicInfo {
  title?: string;
  series?: string;
  number?: string;
  volume?: string;
  writer?: string;
  /** True for right-to-left manga, false when the file says it isn't, undefined if it doesn't say. */
  manga?: boolean;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  const v = m ? decodeEntities(m[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/\s+/g, ' ').trim() : '';
  return v || undefined;
}

/** The fields Tome uses from a ComicInfo.xml (the Anansi / ComicRack schema). */
export function parseComicInfo(xml: string): ComicInfo {
  const manga = tag(xml, 'Manga');
  const info: ComicInfo = {};
  for (const [key, name] of [
    ['title', 'Title'],
    ['series', 'Series'],
    ['number', 'Number'],
    ['volume', 'Volume'],
    ['writer', 'Writer'],
  ] as const) {
    const v = tag(xml, name);
    if (v) info[key] = v;
  }
  // "YesAndRightToLeft" is manga read right to left; plain "Yes" only says it's manga.
  if (manga) {
    if (/^yesandrighttoleft$/i.test(manga)) info.manga = true;
    else if (/^no$/i.test(manga)) info.manga = false;
  }
  return info;
}

/** "Saga #12", "Berserk Vol. 3 #20: The Black Swordsman", or the title alone. */
export function comicTitle(info: ComicInfo): string | undefined {
  if (!info.series) return info.title;
  let s = info.series;
  if (info.volume && !/^0*$/.test(info.volume) && !info.number) s += ` Vol. ${info.volume}`;
  if (info.number) s += ` #${info.number}`;
  if (info.title && info.title.toLowerCase() !== info.series.toLowerCase()) s += `: ${info.title}`;
  return s;
}

export type ArchiveType = 'zip' | 'rar' | '7z' | 'tar';

/**
 * The real format, from the first bytes (at least 262): CBR files are
 * sometimes ZIPs and the other way round, so the extension is only a hint.
 */
export function archiveType(head: Uint8Array): ArchiveType | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, k) => head[i + k] === b);
  if (at(0, 0x50, 0x4b, 0x03, 0x04) || at(0, 0x50, 0x4b, 0x05, 0x06)) return 'zip';
  if (at(0, 0x52, 0x61, 0x72, 0x21, 0x1a, 0x07)) return 'rar';
  if (at(0, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)) return '7z';
  if (at(257, 0x75, 0x73, 0x74, 0x61, 0x72)) return 'tar'; // "ustar"
  return null;
}

/**
 * Pixel size from an image's header (PNG, JPEG, GIF, WebP, BMP), so the reader
 * can lay out a page before decoding it. Null for other formats or damaged data.
 * JPEG EXIF rotation isn't applied; comic pages are stored upright.
 */
export function imageSize(b: Uint8Array): { w: number; h: number } | null {
  const u16be = (i: number) => (b[i]! << 8) | b[i + 1]!;
  const u16le = (i: number) => b[i]! | (b[i + 1]! << 8);
  const u24le = (i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
  const u32be = (i: number) => ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
  const i32le = (i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24);
  const ascii = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  const ok = (w: number, h: number) => (w > 0 && h > 0 ? { w, h } : null);
  if (b.length < 26) return null;
  if (b[0] === 0x89 && ascii(1, 'PNG')) return ok(u32be(16), u32be(20));
  if (ascii(0, 'GIF8')) return ok(u16le(6), u16le(8));
  if (ascii(0, 'BM')) return ok(Math.abs(i32le(18)), Math.abs(i32le(22)));
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
    if (ascii(12, 'VP8X')) return ok(u24le(24) + 1, u24le(27) + 1);
    if (ascii(12, 'VP8L')) {
      const bits = b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24);
      return ok((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
    }
    if (ascii(12, 'VP8 ')) return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) {
        i++; // fill byte
        continue;
      }
      // SOF0–SOF15 hold the size, except DHT (C4), JPG (C8) and DAC (CC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return ok(u16be(i + 7), u16be(i + 5));
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      i += 2 + u16be(i + 2);
    }
  }
  return null;
}
