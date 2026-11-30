// Comic book archives (CBZ, CBR, CB7, CBT): page lists and page images for the
// reader, served at tome://app/__comic/<book id>/<page>.
//
// - ZIP (most CBZ files): read in place with yauzl, one page at a time.
// - RAR, 7-Zip and tar: libarchive (WebAssembly, in a worker thread) unpacks
//   the whole archive once into a cache folder, because RAR and 7-Zip are often
//   "solid" and can't be read page by page cheaply. The last few unpacked
//   comics are kept; older ones are deleted.
// The format comes from the file's first bytes, not its extension.

import { app } from 'electron';
import { mkdir, open, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import yauzl from 'yauzl';
import { archiveType, isComicInfo, pageMime, pageOrder, parseComicInfo, type ArchiveType, type ComicInfo } from '../core/comics';
import type { ComicOpen } from '../shared/api';

/** Archives kept open (ZIP handles or unpacked folders). */
const OPEN_MAX = 3;
/** Unpacked RAR / 7-Zip / tar comics kept on disk. */
const CACHE_KEEP = 6;
/** Bigger archives aren't unpacked (they're read into memory to unpack). */
const UNPACK_MAX_BYTES = 1.5 * 1024 ** 3;

export class ComicError extends Error {}

interface Archive {
  pages: string[];
  info: ComicInfo;
  read(i: number): Promise<Buffer>;
  close(): void;
}

// ── ZIP ──────────────────────────────────────────────────────────────────

function openZip(path: string): Promise<Archive> {
  return new Promise((resolve, reject) => {
    yauzl.open(path, { lazyEntries: true, autoClose: false, strictFileNames: false, validateEntrySizes: true }, (err, zip) => {
      if (err || !zip) return reject(err ?? new Error('zip open failed'));
      const entries = new Map<string, yauzl.Entry>();
      zip.on('error', (e: Error) => {
        zip.close();
        reject(e);
      });
      zip.on('entry', (e: yauzl.Entry) => {
        if (!e.fileName.endsWith('/')) entries.set(e.fileName, e);
        zip.readEntry();
      });
      zip.on('end', () => {
        const readEntry = (e: yauzl.Entry) =>
          new Promise<Buffer>((res, rej) => {
            zip.openReadStream(e, (err2, stream) => {
              if (err2 || !stream) return rej(err2 ?? new Error('zip read failed'));
              const chunks: Buffer[] = [];
              stream.on('data', (c: Buffer) => chunks.push(c));
              stream.on('end', () => res(Buffer.concat(chunks)));
              stream.on('error', rej);
            });
          });
        const pages = pageOrder([...entries.keys()]);
        const infoEntry = [...entries.values()].find((e) => isComicInfo(e.fileName));
        if (pages.some((p) => entries.get(p)!.isEncrypted())) {
          zip.close();
          return reject(new ComicError('This comic is password-protected'));
        }
        const finish = (info: ComicInfo) =>
          resolve({
            pages,
            info,
            read: (i) => readEntry(entries.get(pages[i]!)!),
            close: () => zip.close(),
          });
        if (!infoEntry) return finish({});
        readEntry(infoEntry).then(
          (b) => finish(parseComicInfo(b.toString('utf8'))),
          () => finish({}),
        );
      });
      zip.readEntry();
    });
  });
}

// ── RAR, 7-Zip, tar (unpacked once into the cache) ───────────────────────

interface Manifest {
  /** Page files in the cache folder, in reading order. */
  files: string[];
  info: ComicInfo;
}

/** libarchive.js's Node build, loaded from its own folder so it finds its worker and WebAssembly next to it. */
interface LibArchive {
  open(file: File): Promise<{
    hasEncryptedData(): Promise<boolean | null>;
    extractFiles(): Promise<Record<string, unknown>>;
    close(): Promise<void>;
  }>;
}
let libarchive: Promise<LibArchive> | null = null;
function loadLibarchive(): Promise<LibArchive> {
  const file = app.isPackaged ? join(process.resourcesPath, 'libarchive', 'dist', 'libarchive-node.mjs') : join(app.getAppPath(), 'node_modules/libarchive.js/dist/libarchive-node.mjs');
  libarchive ??= (import(/* @vite-ignore */ pathToFileURL(file).href) as Promise<{ Archive: LibArchive }>).then((m) => m.Archive);
  return libarchive;
}

function cacheRoot(dataDir: string): string {
  if (process.platform === 'linux' && !process.env.TOME_DATA_DIR) return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'tome', 'comics');
  return join(dataDir, 'cache', 'comics');
}

async function unpack(path: string, dir: string): Promise<Manifest> {
  const size = (await stat(path)).size;
  if (size > UNPACK_MAX_BYTES) throw new ComicError('This archive is too big to open (over 1.5 GB)');
  const Archive = await loadLibarchive();
  const archive = await Archive.open(new File([await readFile(path)], 'comic'));
  try {
    if (await archive.hasEncryptedData()) throw new ComicError('This comic is password-protected');
    const tree = await archive.extractFiles();
    const files = new Map<string, File>();
    const walk = (node: Record<string, unknown>, prefix: string) => {
      for (const [name, v] of Object.entries(node)) {
        if (v instanceof File) files.set(prefix + name, v);
        else if (v && typeof v === 'object') walk(v as Record<string, unknown>, `${prefix}${name}/`);
      }
    };
    walk(tree, '');
    const pages = pageOrder([...files.keys()]);
    const infoName = [...files.keys()].find(isComicInfo);
    const info = infoName ? parseComicInfo(await files.get(infoName)!.text()) : {};
    const tmp = `${dir}.part`;
    await rm(tmp, { recursive: true, force: true });
    await mkdir(tmp, { recursive: true });
    const names: string[] = [];
    for (const [i, p] of pages.entries()) {
      const name = `${String(i + 1).padStart(5, '0')}${extname(p).toLowerCase()}`;
      await writeFile(join(tmp, name), Buffer.from(await files.get(p)!.arrayBuffer()));
      names.push(name);
    }
    const manifest: Manifest = { files: names, info };
    await writeFile(join(tmp, 'manifest.json'), JSON.stringify(manifest));
    await rm(dir, { recursive: true, force: true });
    await rename(tmp, dir);
    return manifest;
  } finally {
    await archive.close().catch(() => {});
  }
}

/** Keep the most recently used unpacked comics, delete the rest. */
async function pruneCache(root: string, keep: string): Promise<void> {
  let names: string[];
  try {
    names = await readdir(root);
  } catch {
    return;
  }
  const dirs: { dir: string; at: number }[] = [];
  for (const name of names) {
    const dir = join(root, name);
    if (dir === keep) continue;
    if (name.endsWith('.part')) {
      await rm(dir, { recursive: true, force: true });
      continue;
    }
    try {
      dirs.push({ dir, at: (await stat(join(dir, 'manifest.json'))).mtimeMs });
    } catch {
      await rm(dir, { recursive: true, force: true });
    }
  }
  dirs.sort((a, b) => b.at - a.at);
  for (const d of dirs.slice(CACHE_KEEP - 1)) await rm(d.dir, { recursive: true, force: true });
}

async function openUnpacked(path: string, bookId: string, dataDir: string): Promise<Archive> {
  const root = cacheRoot(dataDir);
  const dir = join(root, bookId);
  let manifest: Manifest | null = null;
  try {
    manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as Manifest;
    const now = new Date();
    await utimes(join(dir, 'manifest.json'), now, now); // most recently used
  } catch {
    manifest = null;
  }
  if (!manifest) {
    manifest = await unpack(path, dir);
    void pruneCache(root, dir);
  }
  const m = manifest;
  return { pages: m.files, info: m.info, read: (i) => readFile(join(dir, m.files[i]!)), close: () => {} };
}

// ── Open archives, by book ───────────────────────────────────────────────

async function sniff(path: string): Promise<ArchiveType | null> {
  const fh = await open(path, 'r');
  try {
    const head = new Uint8Array(512);
    await fh.read(head, 0, 512, 0);
    return archiveType(head);
  } finally {
    await fh.close();
  }
}

export class Comics {
  private open = new Map<string, Promise<Archive>>();

  constructor(
    private readonly dataDir: string,
    private readonly pathOf: (bookId: string) => string | undefined,
  ) {}

  private archive(bookId: string): Promise<Archive> {
    let a = this.open.get(bookId);
    if (a) {
      // Most recently used last.
      this.open.delete(bookId);
      this.open.set(bookId, a);
      return a;
    }
    const path = this.pathOf(bookId);
    if (!path) return Promise.reject(new ComicError('Book not found'));
    a = (async () => {
      const type = await sniff(path);
      if (!type) throw new ComicError("This file isn't a comic archive Tome can read");
      return type === 'zip' ? openZip(path) : openUnpacked(path, bookId, this.dataDir);
    })();
    a.catch(() => this.open.delete(bookId));
    this.open.set(bookId, a);
    while (this.open.size > OPEN_MAX) {
      const [oldId, old] = this.open.entries().next().value as [string, Promise<Archive>];
      this.open.delete(oldId);
      old.then((x) => x.close(), () => {});
    }
    return a;
  }

  async info(bookId: string): Promise<ComicOpen> {
    const a = await this.archive(bookId);
    if (!a.pages.length) throw new ComicError('No pages found in this archive');
    return { pages: a.pages.length, info: a.info };
  }

  /** Page `n` (1-based) as image bytes. */
  async page(bookId: string, n: number): Promise<{ data: Buffer; mime: string } | null> {
    const a = await this.archive(bookId);
    const name = a.pages[n - 1];
    if (!name) return null;
    return { data: await a.read(n - 1), mime: pageMime(name) };
  }

  closeAll(): void {
    for (const a of this.open.values()) a.then((x) => x.close(), () => {});
    this.open.clear();
  }
}
