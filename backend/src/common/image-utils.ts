import sharp from 'sharp';

// Reference images we hand to the image-gen provider (the wall photo, the
// client's logo file) don't need to be sent at their original upload
// resolution -- gpt-image-1 bills input images by token count, which scales
// with pixel count, and a downscaled photo is still plenty for the model to
// read composition/typography from. Shrinking oversized uploads before every
// render/revision call cuts input-image cost without touching the files as
// stored/displayed anywhere else. Override via env if 1024px turns out too
// aggressive for wall-composition fidelity.
const REFERENCE_IMAGE_MAX_DIMENSION = Number(process.env.IMAGE_REFERENCE_MAX_DIMENSION) || 1024;

/**
 * Downscales an image buffer so neither dimension exceeds `maxDimension`,
 * preserving aspect ratio. Returns the original buffer unchanged if it's
 * already within bounds (or if dimensions can't be read) -- never upscales,
 * never re-encodes an already-small image for no reason.
 */
export async function downscaleForReference(
  buffer: Buffer,
  maxDimension = REFERENCE_IMAGE_MAX_DIMENSION,
): Promise<Buffer> {
  const image = sharp(buffer);
  const metadata = await image.metadata();

  if (!metadata.width || !metadata.height) return buffer;
  if (metadata.width <= maxDimension && metadata.height <= maxDimension) return buffer;

  return image
    .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer();
}
