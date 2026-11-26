/** Longest side an uploaded photo keeps. Big enough for a full-width image on a high-density laptop screen. */
const MAX_SIDE = 2000;
/** Files under this size are left alone, even if large in pixels. */
const MIN_BYTES = 400 * 1024;
const QUALITY = 0.85;

export interface ShrinkResult {
  file: File;
  /** set when the image was replaced by a smaller version */
  reduced?: { from: number; to: number };
}

/**
 * Makes large photos smaller before upload, so SCORM packages stay light inside the LMS.
 * PNG, JPEG and WebP are resized to at most 2000 px and re-encoded (WebP when the browser can, JPEG otherwise;
 * PNGs with transparency stay WebP or PNG). GIF and SVG are never touched. If the result is not smaller, the original is kept.
 */
export async function shrinkImage(file: File): Promise<ShrinkResult> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < MIN_BYTES) return { file };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { file };
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { file };
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  let blob = await encode('image/webp');
  // Safari before 17 cannot encode WebP and silently returns PNG.
  if (!blob || blob.type !== 'image/webp') blob = file.type === 'image/png' ? await encode('image/png') : await encode('image/jpeg');
  if (!blob || blob.size >= file.size) return { file };

  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const name = file.name.replace(/\.[^.]+$/, '') + '.' + ext;
  return { file: new File([blob], name, { type: blob.type }), reduced: { from: file.size, to: blob.size } };
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
