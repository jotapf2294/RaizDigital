export interface ProcessedImage {
  blob: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
}

const MAX_IMAGE_EDGE = 1800;
const THUMBNAIL_EDGE = 320;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem.')), type, quality);
  });
}

function drawScaled(bitmap: ImageBitmap, maxEdge: number, background: string | null): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O canvas 2D não está disponível.');
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

export async function prepareImage(file: Blob): Promise<ProcessedImage | null> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }

  try {
    const width = bitmap.width;
    const height = bitmap.height;
    const thumbnailCanvas = drawScaled(bitmap, THUMBNAIL_EDGE, '#0b0b0d');
    const thumbnail = await canvasToBlob(thumbnailCanvas, 'image/jpeg', 0.72);

    const recompressible = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    if (!recompressible) return { blob: file, thumbnail, width, height };

    const outputType = file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const compressed = await canvasToBlob(drawScaled(bitmap, MAX_IMAGE_EDGE, null), outputType, outputType === 'image/png' ? undefined : 0.82);
    return {
      blob: compressed.size < file.size ? compressed : file,
      thumbnail,
      width,
      height
    };
  } finally {
    bitmap.close();
  }
}
