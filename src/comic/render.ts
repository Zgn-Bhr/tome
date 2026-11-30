// Comic pages for the reader: the same interface as PageRenderer, but each page
// is an image from the archive (tome://app/__comic/<id>/<n>). A page's size is
// its pixel size, read from the image header; "scale" is device pixels per
// image pixel. Images are kept compressed and decoded to the size on screen.

import { imageSize } from '../core/comics';
import { MAX_PAGE_PIXELS, type PageSource, type Rendered } from '../pdf/render';
import { comicPageUrl } from '../shared/api';

/** Compressed page images kept in memory (a few hundred kB to a few MB each). */
const BLOB_CACHE = 16;
/** Rendered bitmaps, as in PageRenderer (current, next and previous spread). */
const CACHE_SIZE = 8;
/** Full-size decodes kept for deep-zoom detail. */
const FULL_CACHE = 2;

export class ComicRenderer implements PageSource {
  private blobs = new Map<number, Promise<Blob>>();
  private sizes = new Map<number, { w: number; h: number }>();
  private cache = new Map<string, Rendered>();
  private inflight = new Map<string, Promise<Rendered>>();
  private full = new Map<number, Promise<ImageBitmap>>();
  private destroyed = false;

  constructor(
    readonly bookId: string,
    readonly pageCount: number,
  ) {}

  private blob(n: number): Promise<Blob> {
    let b = this.blobs.get(n);
    if (b) {
      this.blobs.delete(n);
      this.blobs.set(n, b);
      return b;
    }
    b = fetch(comicPageUrl(this.bookId, n)).then((r) => {
      if (!r.ok) throw new Error(`page ${n}: HTTP ${r.status}`);
      return r.blob();
    });
    b.catch(() => this.blobs.delete(n));
    this.blobs.set(n, b);
    while (this.blobs.size > BLOB_CACHE) this.blobs.delete(this.blobs.keys().next().value as number);
    return b;
  }

  async size(n: number): Promise<{ w: number; h: number }> {
    const known = this.sizes.get(n);
    if (known) return known;
    const blob = await this.blob(n);
    let s = imageSize(new Uint8Array(await blob.slice(0, 256 * 1024).arrayBuffer()));
    if (!s) {
      // AVIF and anything unusual: decode once to measure.
      const bmp = await createImageBitmap(blob);
      s = { w: bmp.width, h: bmp.height };
      bmp.close();
    }
    this.sizes.set(n, s);
    return s;
  }

  sizeIfKnown(n: number): { w: number; h: number } | undefined {
    return this.sizes.get(n);
  }

  cached(n: number, scale: number): Rendered | undefined {
    const key = keyOf(n, scale);
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
    }
    return hit;
  }

  anyCached(n: number): Rendered | undefined {
    let best: Rendered | undefined;
    for (const r of this.cache.values()) if (r.page === n && (!best || r.scale > best.scale)) best = r;
    return best;
  }

  render(n: number, scale: number, opts: { cache?: boolean } = {}): Promise<Rendered> {
    const useCache = opts.cache !== false;
    const key = keyOf(n, scale) + (useCache ? '' : ':tmp');
    const hit = useCache ? this.cached(n, scale) : undefined;
    if (hit) return Promise.resolve(hit);
    const running = this.inflight.get(key);
    if (running) return running;
    const job = (async () => {
      const [blob, size] = await Promise.all([this.blob(n), this.size(n)]);
      const px = size.w * size.h * scale * scale;
      const s = px > MAX_PAGE_PIXELS ? Math.sqrt(MAX_PAGE_PIXELS / (size.w * size.h)) : scale;
      // Decoding straight to the target size is sharper and lighter than drawing a full decode smaller.
      const bitmap = await createImageBitmap(blob, {
        resizeWidth: Math.max(1, Math.floor(size.w * s)),
        resizeHeight: Math.max(1, Math.floor(size.h * s)),
        resizeQuality: 'high',
      });
      const r: Rendered = { bitmap, scale, page: n };
      if (this.destroyed) {
        bitmap.close();
        throw new Error('renderer destroyed');
      }
      if (useCache) this.store(key, r);
      return r;
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  private fullImage(n: number): Promise<ImageBitmap> {
    let f = this.full.get(n);
    if (!f) {
      f = this.blob(n).then((b) => createImageBitmap(b));
      f.catch(() => this.full.delete(n));
      this.full.set(n, f);
      while (this.full.size > FULL_CACHE) {
        const [oldN, old] = this.full.entries().next().value as [number, Promise<ImageBitmap>];
        this.full.delete(oldN);
        old.then((b) => b.close(), () => {});
      }
    }
    return f;
  }

  /** A device-pixel rectangle of page `n` at `scale` (deep-zoom detail). */
  async renderRegion(n: number, scale: number, rect: { x: number; y: number; w: number; h: number }): Promise<ImageBitmap> {
    const img = await this.fullImage(n);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(rect.w));
    canvas.height = Math.max(1, Math.floor(rect.h));
    const ctx = canvas.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, rect.x / scale, rect.y / scale, rect.w / scale, rect.h / scale, 0, 0, rect.w, rect.h);
    const bitmap = await createImageBitmap(canvas);
    canvas.width = canvas.height = 0;
    return bitmap;
  }

  private store(key: string, r: Rendered): void {
    this.cache.set(key, r);
    while (this.cache.size > CACHE_SIZE) {
      const [oldKey, old] = this.cache.entries().next().value as [string, Rendered];
      this.cache.delete(oldKey);
      old.bitmap.close();
    }
  }

  destroy(): void {
    this.destroyed = true;
    for (const r of this.cache.values()) r.bitmap.close();
    this.cache.clear();
    for (const f of this.full.values()) f.then((b) => b.close(), () => {});
    this.full.clear();
    this.blobs.clear();
  }
}

function keyOf(n: number, scale: number): string {
  return `${n}@${scale.toFixed(4)}`;
}

/**
 * Cover thumbnail for a comic: page 1 decoded at the cover size, then framed
 * like PDF covers (document.ts). Returns the scaled canvas.
 */
export async function comicCoverCanvas(r: ComicRenderer, boxW: number, boxH: number): Promise<HTMLCanvasElement> {
  const { w, h } = await r.size(1);
  const scale = Math.min(boxW / w, boxH / h);
  const rendered = await r.render(1, scale, { cache: false });
  const tmp = document.createElement('canvas');
  tmp.width = rendered.bitmap.width;
  tmp.height = rendered.bitmap.height;
  const ctx = tmp.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tmp.width, tmp.height);
  ctx.drawImage(rendered.bitmap, 0, 0);
  rendered.bitmap.close();
  return tmp;
}
