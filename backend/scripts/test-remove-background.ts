import { readFileSync } from 'fs';
import { UploadsService } from '../src/uploads/uploads.service';
import { PrismaClient } from '@prisma/client';
import { readImageBytes } from '../src/common/storage';

async function main() {
  const service = new UploadsService(new PrismaClient() as any);
  const buffer = readFileSync('/tmp/test-logo.png');

  const fakeFile = {
    mimetype: 'image/png',
    buffer,
    originalname: 'test-logo.png',
  } as Express.Multer.File;

  console.log('Running background removal (first run downloads ~40MB ONNX model, may take a while)...');
  const start = Date.now();
  const url = await service.removeBackground(fakeFile);
  console.log(`Done in ${((Date.now() - start) / 1000).toFixed(1)}s. Output URL: ${url}`);

  const resultBuffer = await readImageBytes(url);
  console.log('Output file size:', resultBuffer.length, 'bytes');
  console.log(resultBuffer.length > 0 ? '✅ PASS: background removal produced a file' : '❌ FAIL: empty output');

  process.exit(resultBuffer.length > 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
