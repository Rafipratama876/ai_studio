import sharp from 'sharp';
import { downscaleForReference } from '../src/common/image-utils';

async function main() {
  // Case 1: large image (2000x1000) should be downscaled to fit within 1024
  const big = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer();
  const downscaled = await downscaleForReference(big);
  const downMeta = await sharp(downscaled).metadata();
  console.log('Large image ->', downMeta.width, 'x', downMeta.height);

  // Case 2: small image (400x300) should pass through unchanged
  const small = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 0, g: 255, b: 0 } } }).png().toBuffer();
  const untouched = await downscaleForReference(small);
  console.log('Small image unchanged (same buffer):', untouched === small);

  const checks = [
    ['large image downscaled to fit within 1024 on longest side', downMeta.width! <= 1024 && downMeta.height! <= 1024],
    ['large image aspect ratio preserved (2:1)', Math.abs(downMeta.width! / downMeta.height! - 2) < 0.05],
    ['small image passed through untouched (no needless re-encode)', untouched === small],
  ] as const;

  let allPass = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? '✅' : '❌'} ${label}`);
    if (!pass) allPass = false;
  }
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => { console.error('❌ ERROR:', e); process.exit(1); });
