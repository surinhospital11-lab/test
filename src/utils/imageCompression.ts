import { FIELD_LIMITS, PendingInspectionPhoto, sanitizeText } from '../types/generator';

const MAX_DATA_URL_LENGTH = 285000; // Safely under 300,000 char Firestore rule cap

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      }
    };
    reader.onerror = () => reject(new Error('เกิดข้อผิดพลาดในการอ่านไฟล์รูปภาพ'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้องหรือไม่รองรับ'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  let targetW = naturalW;
  let targetH = naturalH;

  if (naturalW > maxDimension || naturalH > maxDimension) {
    if (naturalW >= naturalH) {
      targetW = maxDimension;
      targetH = Math.max(1, Math.round((naturalH * maxDimension) / naturalW));
    } else {
      targetH = maxDimension;
      targetW = Math.max(1, Math.round((naturalW * maxDimension) / naturalH));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการย่อขนาดรูปภาพ');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an uploaded/captured image file into a sharp, compact JPEG data URL
 * guaranteed to stay within Firestore's document size rules (~60-180 KB).
 */
export async function compressInspectionImage(file: File): Promise<PendingInspectionPhoto> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WebP)');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  const attempts: { maxDim: number; quality: number }[] = [
    { maxDim: 1200, quality: 0.78 },
    { maxDim: 1024, quality: 0.72 },
    { maxDim: 860, quality: 0.64 },
    { maxDim: 720, quality: 0.56 },
    { maxDim: 600, quality: 0.5 },
  ];

  let compressed = '';
  for (const step of attempts) {
    compressed = renderResizedJpeg(img, step.maxDim, step.quality);
    if (compressed.length <= MAX_DATA_URL_LENGTH) {
      break;
    }
  }

  if (!compressed || compressed.length > FIELD_LIMITS.photoDataUrl) {
    throw new Error('ไฟล์รูปภาพมีขนาดใหญ่เกินไป กรุณาเลือกรูปภาพที่มีความละเอียดน้อยลง');
  }

  const approxBytes = Math.round((compressed.length * 3) / 4);
  const cleanName = sanitizeText(file.name || 'inspection-photo.jpg', FIELD_LIMITS.photoFileName);

  return {
    tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: cleanName.replace(/\.[^.]+$/, '') + '.jpg',
    caption: '',
    mimeType: 'image/jpeg',
    dataUrl: compressed,
    sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
  };
}
