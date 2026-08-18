export type Point = { x: number; y: number };

/**
 * Solves the 3x3 projective transform (homography) that maps 4 source
 * points to 4 destination points, via the standard 8-equation DLT setup
 * (h33 is fixed to 1) solved by Gaussian elimination.
 *
 * Returns [h11, h12, h13, h21, h22, h23, h31, h32] (h33 == 1 implicitly).
 */
export function solveHomography(src: Point[], dst: Point[]): number[] {
  if (src.length !== 4 || dst.length !== 4) {
    throw new Error('solveHomography needs exactly 4 point correspondences.');
  }

  // Build the 8x8 linear system A*h = b
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x: sx, y: sy } = src[i];
    const { x: dx, y: dy } = dst[i];
    A.push([sx, sy, 1, 0, 0, 0, -sx * dx, -sy * dx]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -sx * dy, -sy * dy]);
    b.push(dy);
  }

  return gaussianSolve(A, b);
}

/** Applies a homography (as returned by solveHomography) to a point. */
export function applyHomography(h: number[], p: Point): Point {
  const [h11, h12, h13, h21, h22, h23, h31, h32] = h;
  const w = h31 * p.x + h32 * p.y + 1;
  return {
    x: (h11 * p.x + h12 * p.y + h13) / w,
    y: (h21 * p.x + h22 * p.y + h23) / w,
  };
}

/** Solves A*x = b for x via Gaussian elimination with partial pivoting. */
function gaussianSolve(A: number[][], b: number[]): number[] {
  const n = A.length;
  // Augment
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Partial pivot
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) pivotRow = r;
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) {
      throw new Error('Homography system is singular (degenerate point configuration).');
    }
    for (let c = col; c <= n; c++) M[col][c] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Warps `sourceCanvas` so that the quadrilateral `srcCorners` (in source
 * pixel coordinates, order: top-left, top-right, bottom-right, bottom-left)
 * becomes a straight `outputWidth` x `outputHeight` rectangle in the
 * returned canvas — i.e. "unwarps" perspective distortion.
 *
 * Uses inverse (destination-to-source) sampling with nearest-neighbor —
 * simple and fast enough for a one-off correction on a modest preview size.
 */
export function warpToRectangle(
  source: CanvasImageSource,
  srcCorners: [Point, Point, Point, Point],
  outputWidth: number,
  outputHeight: number,
): HTMLCanvasElement {
  const rect: [Point, Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: outputWidth, y: 0 },
    { x: outputWidth, y: outputHeight },
    { x: 0, y: outputHeight },
  ];

  // Map OUTPUT rectangle -> SOURCE quad, so for each output pixel we can
  // directly look up where to sample in the source (no matrix inversion needed).
  const h = solveHomography(rect, srcCorners);

  const srcCanvas = document.createElement('canvas');
  const sw = (source as HTMLImageElement).naturalWidth ?? (source as HTMLCanvasElement).width;
  const sh = (source as HTMLImageElement).naturalHeight ?? (source as HTMLCanvasElement).height;
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const srcCtx = srcCanvas.getContext('2d')!;
  srcCtx.drawImage(source, 0, 0);
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outputWidth;
  outCanvas.height = outputHeight;
  const outCtx = outCanvas.getContext('2d')!;
  const outImage = outCtx.createImageData(outputWidth, outputHeight);

  for (let y = 0; y < outputHeight; y++) {
    for (let x = 0; x < outputWidth; x++) {
      const { x: sx, y: sy } = applyHomography(h, { x, y });
      const outIdx = (y * outputWidth + x) * 4;

      if (sx >= 0 && sx < sw && sy >= 0 && sy < sh) {
        const srcIdx = (Math.floor(sy) * sw + Math.floor(sx)) * 4;
        outImage.data[outIdx] = srcData[srcIdx];
        outImage.data[outIdx + 1] = srcData[srcIdx + 1];
        outImage.data[outIdx + 2] = srcData[srcIdx + 2];
        outImage.data[outIdx + 3] = srcData[srcIdx + 3];
      } else {
        outImage.data[outIdx + 3] = 0; // transparent outside source bounds
      }
    }
  }

  outCtx.putImageData(outImage, 0, 0);
  return outCanvas;
}
