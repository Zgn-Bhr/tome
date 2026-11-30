import { describe, expect, it } from 'vitest';
import { archiveType, comicTitle, imageSize, isComicPath, isPageEntry, isReadablePath, pageMime, pageOrder, parseComicInfo } from './comics';

describe('comic archives', () => {
  it('recognises comic files and image pages', () => {
    expect(['a.cbz', 'B.CBR', 'c.cb7', 'd.cbt'].every(isComicPath)).toBe(true);
    expect(isComicPath('a.zip')).toBe(false);
    expect(isReadablePath('x.PDF') && isReadablePath('y.cbz') && !isReadablePath('z.epub')).toBe(true);
    expect(isPageEntry('001.jpg')).toBe(true);
    expect(isPageEntry('vol1/ch2/010.WEBP')).toBe(true);
    expect(isPageEntry('__MACOSX/._001.jpg')).toBe(false);
    expect(isPageEntry('._001.jpg')).toBe(false);
    expect(isPageEntry('ComicInfo.xml')).toBe(false);
    expect(isPageEntry('thumbs.db')).toBe(false);
    expect(pageMime('a/B.JPEG')).toBe('image/jpeg');
    expect(pageMime('x.avif')).toBe('image/avif');
  });

  it('orders pages naturally, folder by folder', () => {
    expect(pageOrder(['p10.jpg', 'p2.jpg', 'p1.jpg', 'notes.txt'])).toEqual(['p1.jpg', 'p2.jpg', 'p10.jpg']);
    expect(pageOrder(['ch10/01.png', 'ch2/02.png', 'ch2/01.png', 'cover.jpg'])).toEqual(['cover.jpg', 'ch2/01.png', 'ch2/02.png', 'ch10/01.png']);
    expect(pageOrder(['Page_B.jpg', 'page_a.jpg'])).toEqual(['page_a.jpg', 'Page_B.jpg']);
  });

  it('reads ComicInfo.xml', () => {
    const xml = `<?xml version="1.0"?>
      <ComicInfo xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
        <Title>The Black Swordsman</Title><Series>Berserk</Series><Number>1</Number><Volume>1</Volume>
        <Writer>Kentaro Miura</Writer><Manga>YesAndRightToLeft</Manga><Summary>a &amp; b</Summary>
      </ComicInfo>`;
    const info = parseComicInfo(xml);
    expect(info).toEqual({ title: 'The Black Swordsman', series: 'Berserk', number: '1', volume: '1', writer: 'Kentaro Miura', manga: true });
    expect(comicTitle(info)).toBe('Berserk #1: The Black Swordsman');
    expect(parseComicInfo('<ComicInfo><Manga>Yes</Manga></ComicInfo>').manga).toBeUndefined();
    expect(parseComicInfo('<ComicInfo><Manga>No</Manga><Title>Tom &amp; Jerry</Title></ComicInfo>')).toEqual({ manga: false, title: 'Tom & Jerry' });
    expect(parseComicInfo('<ComicInfo><Title><![CDATA[A <b>]]></Title><Writer></Writer></ComicInfo>')).toEqual({ title: 'A <b>' });
  });

  it('builds a title from series, volume and number', () => {
    expect(comicTitle({ series: 'Saga', number: '12' })).toBe('Saga #12');
    expect(comicTitle({ series: 'Akira', volume: '3' })).toBe('Akira Vol. 3');
    expect(comicTitle({ series: 'Akira', title: 'akira' })).toBe('Akira');
    expect(comicTitle({ title: 'One-shot' })).toBe('One-shot');
    expect(comicTitle({})).toBeUndefined();
  });

  it('tells archive formats apart by their first bytes', () => {
    const head = (bytes: number[], at = 0) => {
      const b = new Uint8Array(512);
      b.set(bytes, at);
      return b;
    };
    expect(archiveType(head([0x50, 0x4b, 0x03, 0x04]))).toBe('zip');
    expect(archiveType(head([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]))).toBe('rar');
    expect(archiveType(head([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]))).toBe('7z');
    expect(archiveType(head([0x75, 0x73, 0x74, 0x61, 0x72], 257))).toBe('tar');
    expect(archiveType(head([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });
});

describe('image headers', () => {
  const bytes = (n: number, set: [number, number[]][]) => {
    const b = new Uint8Array(n);
    for (const [at, v] of set) b.set(v, at);
    return b;
  };
  const be32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const le16 = (v: number) => [v & 255, (v >> 8) & 255];
  const le24 = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255];
  const str = (s: string) => [...s].map((c) => c.charCodeAt(0));

  it('reads PNG, GIF and BMP sizes', () => {
    expect(imageSize(bytes(40, [[0, [0x89, ...str('PNG'), 13, 10, 26, 10]], [16, [...be32(1988), ...be32(3056)]]]))).toEqual({ w: 1988, h: 3056 });
    expect(imageSize(bytes(40, [[0, str('GIF89a')], [6, [...le16(640), ...le16(480)]]]))).toEqual({ w: 640, h: 480 });
    expect(imageSize(bytes(40, [[0, str('BM')], [18, [0x20, 3, 0, 0, 0x58, 2, 0, 0]]]))).toEqual({ w: 800, h: 600 });
  });

  it('reads WebP sizes (lossy, lossless, extended)', () => {
    const riff = (chunk: string, rest: [number, number[]][]) => bytes(40, [[0, str('RIFF')], [8, str('WEBP')], [12, str(chunk)], ...rest]);
    expect(imageSize(riff('VP8X', [[24, [...le24(1199), ...le24(1799)]]]))).toEqual({ w: 1200, h: 1800 });
    expect(imageSize(riff('VP8 ', [[26, [...le16(1200), ...le16(1800)]]]))).toEqual({ w: 1200, h: 1800 });
    const bits = (1200 - 1) | ((1800 - 1) << 14);
    expect(imageSize(riff('VP8L', [[21, [bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255]]]))).toEqual({ w: 1200, h: 1800 });
  });

  it('finds the JPEG frame header past other segments', () => {
    const jpeg = bytes(64, [
      [0, [0xff, 0xd8]],
      [2, [0xff, 0xe0, 0, 16]], // APP0, 16 bytes
      [20, [0xff, 0xc4, 0, 4, 0, 0]], // DHT: not a frame header
      [26, [0xff, 0xc2, 0, 17, 8, 0x0b, 0xb8, 0x07, 0xd0]], // SOF2: 3000 × 2000
    ]);
    expect(imageSize(jpeg)).toEqual({ w: 2000, h: 3000 });
    expect(imageSize(bytes(40, [[0, [1, 2, 3]]]))).toBeNull();
  });
});
