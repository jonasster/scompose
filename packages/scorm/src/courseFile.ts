import { downloadZip } from 'client-zip';

/**
 * A course file: one course and the media it uses, to move a course to another Scompose install
 * or keep a copy outside the server. Not a SCORM package; it can only be imported back into Scompose.
 *
 *   course.json        the manifest below (the course document keeps its `media:<id>` refs)
 *   media/<id>.<ext>   one file per media item listed in the manifest
 *
 * Files are stored uncompressed, so the importer can slice them straight out of the zip; a zip
 * that was re-packed with deflate also reads (the browser inflates it).
 */
export const COURSE_FILE_FORMAT = 'scompose-course';
/** Format ids written under earlier names (Scoob in 0.3.0, SCOmposer up to 0.2.0); such files still import. */
export const OLD_COURSE_FILE_FORMATS = ['scoob-course', 'scomposer-course'] as const;
export const COURSE_FILE_VERSION = 1;
export const COURSE_FILE_MANIFEST = 'course.json';

export interface CourseFileMedia {
  id: string;
  filename: string;
  mime: string;
  ext: string;
  size: number;
  alt?: string | null;
}

export interface CourseFileManifest {
  format: typeof COURSE_FILE_FORMAT | (typeof OLD_COURSE_FILE_FORMATS)[number];
  version: number;
  exportedAt: string;
  /** the course document as stored (validated and migrated again on import) */
  course: unknown;
  media: CourseFileMedia[];
}

export const courseFileMediaPath = (m: { id: string; ext: string }) => `media/${m.id}.${m.ext}`;

/** Streams a course file. Media streams are read one at a time, straight into the zip. */
export function streamCourseFile(input: { course: unknown; media: (CourseFileMedia & { data: ReadableStream<Uint8Array> | Uint8Array })[] }): Response {
  const manifest: CourseFileManifest = {
    format: COURSE_FILE_FORMAT,
    version: COURSE_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    course: input.course,
    media: input.media.map(({ data: _data, ...m }) => m),
  };
  const lastModified = new Date();
  return downloadZip([
    { name: COURSE_FILE_MANIFEST, input: JSON.stringify(manifest, null, 1), lastModified },
    ...input.media.map((m) => ({ name: courseFileMediaPath(m), input: m.data, lastModified, size: m.size })),
  ]);
}

export class CourseFileError extends Error {}

/** Checks the manifest's shape; the course document itself is validated by `migrateCourse`. */
export function parseCourseFileManifest(raw: unknown): CourseFileManifest {
  const m = raw as Partial<CourseFileManifest> | null;
  if (!m || (m.format !== COURSE_FILE_FORMAT && !(OLD_COURSE_FILE_FORMATS as readonly string[]).includes(m.format ?? ''))) throw new CourseFileError('not-a-course-file');
  if (typeof m.version !== 'number' || m.version > COURSE_FILE_VERSION) throw new CourseFileError('newer-version');
  if (!m.course || typeof m.course !== 'object') throw new CourseFileError('not-a-course-file');
  const media = Array.isArray(m.media) ? m.media : [];
  for (const x of media) {
    if (!x || typeof x.id !== 'string' || typeof x.ext !== 'string' || typeof x.mime !== 'string' || !/^[\w-]+$/.test(x.id) || !/^\w+$/.test(x.ext)) {
      throw new CourseFileError('not-a-course-file');
    }
  }
  return { ...(m as CourseFileManifest), media };
}

// ---------- A small zip reader that works on a Blob (a File in the browser) ----------

export interface ZipEntry {
  name: string;
  /** 0 = stored, 8 = deflate */
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const bytes = async (blob: Blob, start: number, end: number) => new DataView(await blob.slice(start, end).arrayBuffer());

/** Lists the entries from the zip's central directory, without reading the file data. Supports zip64. */
export async function readZipEntries(blob: Blob): Promise<Map<string, ZipEntry>> {
  const tailStart = Math.max(0, blob.size - (0xffff + 22));
  const tail = await bytes(blob, tailStart, blob.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new CourseFileError('not-a-zip');

  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new CourseFileError('not-a-zip');
    const z64At = Number(tail.getBigUint64(loc + 8, true));
    const z64 = await bytes(blob, z64At, z64At + 56);
    if (z64.getUint32(0, true) !== 0x06064b50) throw new CourseFileError('not-a-zip');
    count = Number(z64.getBigUint64(32, true));
    cdSize = Number(z64.getBigUint64(40, true));
    cdOffset = Number(z64.getBigUint64(48, true));
  }

  const cd = await bytes(blob, cdOffset, cdOffset + cdSize);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) throw new CourseFileError('not-a-zip');
    const method = cd.getUint16(p + 10, true);
    let compressedSize = cd.getUint32(p + 20, true);
    let size = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    let localOffset = cd.getUint32(p + 42, true);
    const name = decoder.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // zip64 extra field: only the values that overflowed are present, in this order.
    for (let e = p + 46 + nameLen, end = e + extraLen; e + 4 <= end; ) {
      const id = cd.getUint16(e, true);
      const len = cd.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) (size = Number(cd.getBigUint64(q, true))), (q += 8);
        if (compressedSize === 0xffffffff) (compressedSize = Number(cd.getBigUint64(q, true))), (q += 8);
        if (localOffset === 0xffffffff) localOffset = Number(cd.getBigUint64(q, true));
      }
      e += 4 + len;
    }
    if (!name.endsWith('/')) entries.set(name, { name, method, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** One entry's contents. Stored entries are a zero-copy slice of the file. */
export async function zipEntryBlob(blob: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const head = await bytes(blob, entry.localOffset, entry.localOffset + 30);
  if (head.getUint32(0, true) !== 0x04034b50) throw new CourseFileError('not-a-zip');
  const start = entry.localOffset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const data = blob.slice(start, start + entry.compressedSize, type);
  if (entry.method === 0) return data;
  if (entry.method === 8) {
    const inflated = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    return type ? new Blob([inflated], { type }) : inflated;
  }
  throw new CourseFileError('unsupported-compression');
}

/** Reads and checks a course file's manifest. */
export async function readCourseFile(blob: Blob): Promise<{ manifest: CourseFileManifest; entries: Map<string, ZipEntry> }> {
  const entries = await readZipEntries(blob);
  const entry = entries.get(COURSE_FILE_MANIFEST);
  if (!entry) throw new CourseFileError('not-a-course-file');
  let raw: unknown;
  try {
    raw = JSON.parse(await (await zipEntryBlob(blob, entry)).text());
  } catch {
    throw new CourseFileError('not-a-course-file');
  }
  return { manifest: parseCourseFileManifest(raw), entries };
}
