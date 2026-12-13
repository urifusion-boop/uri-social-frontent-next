/**
 * A quick look at a reference photo as it's added, so the customer hears straight away when it will
 * give weaker product labels: a screenshot or collage of several products, or a small photo.
 *
 * The grid check mirrors the backend's split_grid (product_references.py): rows or columns whose
 * pixels barely vary across the whole image are the gaps between cells.
 */

const GUTTER_STD = 6;
const MIN_CELL_SHARE = 0.12;
const EMPTY_STD = 12;
const SMALL_SIDE = 600;
// Full size where possible: shrinking blurs the thin gaps between grid cells away.
const WORK_SIZE = 1600;

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

function std(values: Float32Array | number[]): number {
  let sum = 0;
  let sq = 0;
  for (const v of values) {
    sum += v;
    sq += v * v;
  }
  const n = values.length || 1;
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sq / n - mean * mean));
}

/** [start, stop) of each run of non-gutter positions at least `min` long. */
function runs(gutter: boolean[], min: number): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  gutter.forEach((g, i) => {
    if (!g && start < 0) start = i;
    if (g && start >= 0) {
      if (i - start >= min) out.push([start, i]);
      start = -1;
    }
  });
  if (start >= 0 && gutter.length - start >= min) out.push([start, gutter.length]);
  return out;
}

/** How many separate pictures the image is a grid of (1 for a normal photo). */
export function countGridCells(gray: Float32Array, w: number, h: number): number {
  const rowGutter = Array.from({ length: h }, (_, y) => std(gray.subarray(y * w, (y + 1) * w)) < GUTTER_STD);
  let cells = 0;
  for (const [y0, y1] of runs(rowGutter, Math.max(10, Math.round(MIN_CELL_SHARE * h)))) {
    const colGutter = Array.from({ length: w }, (_, x) => {
      const col: number[] = [];
      for (let y = y0; y < y1; y++) col.push(gray[y * w + x]);
      return std(col) < GUTTER_STD;
    });
    for (const [x0, x1] of runs(colGutter, Math.max(10, Math.round(MIN_CELL_SHARE * w)))) {
      const cell: number[] = [];
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) cell.push(gray[y * w + x]);
      if (std(cell) >= EMPTY_STD) cells++;
    }
  }
  return Math.max(cells, 1);
}

export interface ReferencePhotoNote {
  kind: 'grid' | 'small';
  text: string;
}

/** A friendly note about this photo, or null when it's a good product photo. */
export async function checkReferencePhoto(dataUrl: string): Promise<ReferencePhotoNote | null> {
  try {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, WORK_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];

    const cells = countGridCells(gray, w, h);
    if (cells > 1) {
      return {
        kind: 'grid',
        text: `This looks like a screenshot or collage of ${cells} products. We'll pick out the ones your post mentions, but for exact labels, upload one clear photo of each product.`,
      };
    }
    if (Math.min(img.naturalWidth, img.naturalHeight) < SMALL_SIDE) {
      return {
        kind: 'small',
        text: `This photo is small (${img.naturalWidth}×${img.naturalHeight}px), so small print on the label may come out less sharp. A larger, clearer photo works best.`,
      };
    }
    return null;
  } catch {
    return null;
  }
}
