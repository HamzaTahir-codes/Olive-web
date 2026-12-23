import { type UploadKind, uploadsApi } from '@/lib/api/endpoints';

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_BYTES = 10 * 1024 * 1024;

export class UploadError extends Error {}

/** Validates type/size (USER_FLOWS §6.3 copy). Returns a warning for small images (non-blocking). */
export function validateImageFile(file: File): void {
  if (!ACCEPTED_TYPES.includes(file.type) || file.size > MAX_BYTES) throw new UploadError('Use a JPG, PNG or WebP under 10 MB.');
}

async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const s = { width: bmp.width, height: bmp.height };
    bmp.close();
    return s;
  } catch {
    return null;
  }
}

/** Client-side downscale to ≤ maxEdge px and convert to WebP (q 0.85) before upload (PERFORMANCE_UX §5). */
export async function downscaleImage(file: File, maxEdge = 2400): Promise<{ blob: Blob; type: string; width?: number; height?: number }> {
  if (typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return { blob: file, type: file.type };
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.85));
    if (!blob || blob.type !== 'image/webp') return { blob: file, type: file.type, width: w, height: h };
    return { blob, type: 'image/webp', width: w, height: h };
  } catch {
    const s = await imageSize(file);
    return { blob: file, type: file.type, width: s?.width, height: s?.height };
  }
}

/** Presign → PUT to S3/MinIO with progress → public URL. */
export async function uploadImage(file: File, kind: UploadKind, onProgress?: (pct: number) => void): Promise<{ url: string; width?: number; height?: number }> {
  validateImageFile(file);
  const { blob, type, width, height } = await downscaleImage(file);
  const presign = await uploadsApi.presign(type, kind);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open((presign.method ?? 'PUT').toUpperCase(), presign.uploadUrl);
    xhr.setRequestHeader('Content-Type', type);
    for (const [k, v] of Object.entries(presign.headers ?? {})) if (k.toLowerCase() !== 'content-type') xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError(`${file.name} couldn't be uploaded.`)));
    xhr.onerror = () => reject(new UploadError(`${file.name} couldn't be uploaded.`));
    xhr.send(blob);
  });
  onProgress?.(100);
  return { url: presign.publicUrl, width, height };
}
