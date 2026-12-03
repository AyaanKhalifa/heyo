import { generateOpaqueToken } from './crypto';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_PHOTO_DIMENSION = 2048;

function readBlobAsArrayBuffer(blob) {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image bytes.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Inspects file header magic bytes rather than trusting filename or MIME alone.
 */
export async function detectImageFormatFromBytes(fileOrBlob) {
  const slice = fileOrBlob.slice(0, 16);
  const buffer = await readBlobAsArrayBuffer(slice);
  const bytes = new Uint8Array(buffer);

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

export function readImageDimensions(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Validates photo type (via magic bytes), size (<= 2MB), and dimensions (<= 2048x2048).
 * Returns sanitized random storage filename + verified mime type.
 */
export async function validateProfilePhotoFile(file, { skipDimensionCheck = false } = {}) {
  if (!file) {
    throw new Error('Please choose an image file.');
  }

  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) {
    throw new Error('Profile photo must be under 2 MB.');
  }

  const detected = await detectImageFormatFromBytes(file);
  if (!detected || !ALLOWED_IMAGE_MIME_TYPES.includes(detected.mime)) {
    throw new Error('Only JPG, PNG, and WebP images are permitted.');
  }

  if (!skipDimensionCheck && typeof Image !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const dims = await readImageDimensions(file);
    if (dims.width > MAX_PHOTO_DIMENSION || dims.height > MAX_PHOTO_DIMENSION) {
      throw new Error(`Image dimensions must be at most ${MAX_PHOTO_DIMENSION}x${MAX_PHOTO_DIMENSION} pixels.`);
    }
  }

  const randomName = `${generateOpaqueToken(12)}.${detected.ext}`;
  return {
    mime: detected.mime,
    ext: detected.ext,
    randomFileName: randomName,
  };
}

export function fileToSafeImageDataUrl(file, verifiedMime) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(res)) {
        resolve(res);
      } else {
        // Re-wrap prefix using verified mime if FileReader omitted it
        const base64Part = res.split(',')[1] || '';
        resolve(`data:${verifiedMime};base64,${base64Part}`);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}
