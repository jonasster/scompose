import { downloadZip } from 'client-zip';
import { type Course, mapMediaRefs, mediaIdOf, type ScormVersion } from '@scomposer/schema';
import { buildManifest, escapeXml } from './manifest';

export interface PackageMedia {
  id: string;
  /** file extension without dot, e.g. "mp4" */
  ext: string;
  /** a stream is read once, straight into the zip (large videos never sit in memory) */
  data: Uint8Array | ReadableStream<Uint8Array>;
  size?: number;
}

export interface PackageInput {
  course: Course;
  version: ScormVersion;
  playerJs: string;
  playerCss: string;
  media: PackageMedia[];
  /** @font-face stylesheet (served as assets/fonts.css) and the font files it references */
  fonts?: { css: string; files: { path: string; data: Uint8Array }[] };
}

export function packagedMediaPath(m: { id: string; ext: string }): string {
  return `media/${m.id}.${m.ext}`;
}

/** Produces the course document as it is stored inside a package (media refs → relative paths). */
export function courseForPackage(course: Course, media: { id: string; ext: string }[]): Course {
  const byId = new Map(media.map((m) => [m.id, m]));
  return mapMediaRefs(course, (ref) => {
    const id = mediaIdOf(ref);
    const m = id ? byId.get(id) : undefined;
    return m ? packagedMediaPath(m) : '';
  });
}

function indexHtml(course: Course): string {
  return `<!doctype html>
<html lang="${course.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(course.title)}</title>
<link rel="stylesheet" href="assets/fonts.css">
<link rel="stylesheet" href="assets/player.css">
</head>
<body>
<div id="root"></div>
<noscript>JavaScript is required for this course.</noscript>
<script src="course.js"></script>
<script src="assets/player.js"></script>
</body>
</html>
`;
}

type Entry = string | Uint8Array | ReadableStream<Uint8Array>;

/**
 * Streams a SCORM zip (single SCO) ready to upload to Moodle or plan2learn. Files are stored
 * uncompressed: media is already compressed, and streaming keeps memory flat on any server.
 */
export function streamScormPackage(input: PackageInput): Response {
  const { course, version, playerJs, playerCss, media, fonts } = input;
  const packaged = courseForPackage(course, media);
  packaged.settings = { ...packaged.settings, scormVersion: version };

  const files: Record<string, Entry> = {
    'index.html': indexHtml(packaged),
    // A script (not JSON + fetch) so the package also opens from file:// for offline checks.
    'course.js': `window.__COURSE__ = ${JSON.stringify(packaged).replace(/</g, '\\u003c')};\n`,
    'assets/player.js': playerJs,
    'assets/player.css': playerCss,
    'assets/fonts.css': fonts?.css ?? '',
  };
  for (const f of fonts?.files ?? []) files[f.path] = f.data;
  for (const m of media) files[packagedMediaPath(m)] = m.data;

  const names = Object.keys(files).sort();
  const lastModified = new Date();
  const entries = [
    { name: 'imsmanifest.xml', input: buildManifest({ identifier: `course_${course.id}`, title: course.title, version, files: names }), lastModified },
    ...names.map((name) => ({ name, input: files[name], lastModified })),
  ];
  return downloadZip(entries);
}

/** The whole package in memory (tests and small courses). */
export async function buildScormPackage(input: PackageInput): Promise<Uint8Array> {
  return new Uint8Array(await streamScormPackage(input).arrayBuffer());
}
