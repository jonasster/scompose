import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { COURSE_FILE_FORMAT, OLD_COURSE_FILE_FORMATS, CourseFileError, readCourseFile, readZipEntries, streamCourseFile, zipEntryBlob } from './courseFile';

const course = { id: 'c1', title: 'Æble og ål', blocks: ['media:img1', 'media:vid1'] };
const img = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
const video = new Uint8Array(200_000).map((_, i) => i % 251);

async function sample(): Promise<Blob> {
  const res = streamCourseFile({
    course,
    media: [
      { id: 'img1', filename: 'billede.png', mime: 'image/png', ext: 'png', size: img.byteLength, alt: 'Et æble', data: img },
      {
        id: 'vid1',
        filename: 'film.mp4',
        mime: 'video/mp4',
        ext: 'mp4',
        size: video.byteLength,
        data: new ReadableStream({
          start(c) {
            c.enqueue(video.slice(0, 1000));
            c.enqueue(video.slice(1000));
            c.close();
          },
        }),
      },
    ],
  });
  return res.blob();
}

const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe('course file', () => {
  it('round-trips the manifest and every file', async () => {
    const zip = await sample();
    const { manifest, entries } = await readCourseFile(zip);
    expect(manifest.format).toBe(COURSE_FILE_FORMAT);
    expect(manifest.course).toEqual(course);
    expect(manifest.media.map((m) => [m.id, m.filename, m.alt ?? null])).toEqual([
      ['img1', 'billede.png', 'Et æble'],
      ['vid1', 'film.mp4', null],
    ]);
    expect(await bytesOf(await zipEntryBlob(zip, entries.get('media/img1.png')!))).toEqual(img);
    const v = await zipEntryBlob(zip, entries.get('media/vid1.mp4')!, 'video/mp4');
    expect(v.type).toBe('video/mp4');
    expect(await bytesOf(v)).toEqual(video);
  });

  it('reads a course file that was unpacked and zipped again with compression', async () => {
    const original = await JSZip.loadAsync(await bytesOf(await sample()));
    const repacked = await original.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    const blob = new Blob([repacked as Uint8Array<ArrayBuffer>]);
    const entries = await readZipEntries(blob);
    expect(entries.get('media/vid1.mp4')!.method).toBe(8);
    const { manifest } = await readCourseFile(blob);
    expect(manifest.course).toEqual(course);
    expect(await bytesOf(await zipEntryBlob(blob, entries.get('media/vid1.mp4')!))).toEqual(video);
  });

  it('refuses files that are not course files', async () => {
    const problem = async (blob: Blob) => readCourseFile(blob).then(() => 'ok', (e) => (e instanceof CourseFileError ? e.message : String(e)));
    expect(await problem(new Blob(['hello']))).toBe('not-a-zip');

    const scorm = new JSZip();
    scorm.file('imsmanifest.xml', '<manifest/>');
    expect(await problem(new Blob([(await scorm.generateAsync({ type: 'uint8array' })) as Uint8Array<ArrayBuffer>]))).toBe('not-a-course-file');

    const newer = new JSZip();
    newer.file('course.json', JSON.stringify({ format: COURSE_FILE_FORMAT, version: 99, course: {}, media: [] }));
    expect(await problem(new Blob([(await newer.generateAsync({ type: 'uint8array' })) as Uint8Array<ArrayBuffer>]))).toBe('newer-version');

    const sneaky = new JSZip();
    sneaky.file('course.json', JSON.stringify({ format: COURSE_FILE_FORMAT, version: 1, course: {}, media: [{ id: '../x', ext: 'png', mime: 'image/png' }] }));
    expect(await problem(new Blob([(await sneaky.generateAsync({ type: 'uint8array' })) as Uint8Array<ArrayBuffer>]))).toBe('not-a-course-file');
  });

  it('reads course files made under the earlier names (Scoob, SCOmposer)', async () => {
    expect(OLD_COURSE_FILE_FORMATS).toEqual(['scoob-course', 'scomposer-course']);
    for (const format of OLD_COURSE_FILE_FORMATS) {
      const old = new JSZip();
      old.file('course.json', JSON.stringify({ format, version: 1, course: { id: 'c1' }, media: [] }));
      const read = await readCourseFile(new Blob([(await old.generateAsync({ type: 'uint8array' })) as Uint8Array<ArrayBuffer>]));
      expect(read.manifest.format).toBe(format);
    }
  });
});
