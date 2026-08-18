import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { downscaleForReference } from './image-utils';

const STORAGE_DIR = process.env.RENDER_STORAGE_DIR ?? './storage/renders';
const UPLOAD_DIR = process.env.UPLOAD_STORAGE_DIR ?? './storage/uploads';

/**
 * Saves a render image to local disk and returns a URL path served by
 * Nest's static assets middleware (see main.ts: `/static`).
 * Swap this for an S3/GCS upload in production.
 */
export async function saveRenderImage(designId: string, filename: string, buffer: Buffer): Promise<string> {
  const dir = join(STORAGE_DIR, designId);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, filename), buffer);

  // storage/renders/<designId>/<filename> -> /static/renders/<designId>/<filename>
  return `/static/renders/${designId}/${filename}`;
}

/**
 * Saves a user-uploaded file (logo image, wall photo) to local disk.
 * Same swap-for-cloud-storage note as saveRenderImage applies here.
 */
export async function saveUploadedFile(subfolder: string, filename: string, buffer: Buffer): Promise<string> {
  const dir = join(UPLOAD_DIR, subfolder);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, filename), buffer);

  return `/static/uploads/${subfolder}/${filename}`;
}

/**
 * Reads back the raw bytes of an image given any URL the app might store one
 * under: a locally-saved `/static/...` path (from saveRenderImage /
 * saveUploadedFile, optionally still prefixed with an old absolute origin —
 * see the strip below) or a genuinely external URL (e.g. a seeded wall
 * preset's Unsplash photo). Used whenever a render/revision graph node needs
 * actual image bytes to hand to the image-gen provider as a reference image
 * (the wall photo, the client's logo file, ...).
 */
export async function readImageBytes(url: string): Promise<Buffer> {
  // Tolerate an accidentally-absolute local URL (e.g.
  // "http://localhost:3001/static/...") saved by an older client bug —
  // strip the origin before matching "/static/".
  const staticMatch = url.replace(/^https?:\/\/[^/]+/, '').match(/^\/static\/(.+)$/);
  if (staticMatch) {
    // "/static/uploads/walls/abc.png" -> "storage/uploads/walls/abc.png"
    return readFile(join(process.cwd(), 'storage', staticMatch[1]));
  }

  if (/^https?:\/\//.test(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch reference image "${url}": ${res.status} ${res.statusText}`);
    return Buffer.from(await res.arrayBuffer());
  }

  throw new Error(`Unrecognized image URL: "${url}"`);
}

/**
 * Like readImageBytes, but downscales the result before returning it — for
 * the specific case of fetching an image to hand to the image-gen provider
 * as an edit-call reference (wall photo, logo file), where token cost scales
 * with pixel count but full upload resolution buys nothing. Never use this
 * for bytes that get saved or served back to users unchanged.
 */
export async function readReferenceImage(url: string): Promise<Buffer> {
  return downscaleForReference(await readImageBytes(url));
}
