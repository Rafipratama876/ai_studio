import { UploadsService } from '../src/uploads/uploads.service';
import { PrismaClient } from '@prisma/client';
import { readImageBytes } from '../src/common/storage';

async function main() {
  const service = new UploadsService(new PrismaClient() as any);

  const fakeFile = {
    mimetype: 'image/png',
    buffer: Buffer.from('FAKE_PNG_BYTES_FOR_TEST'),
    originalname: 'test.png',
  } as Express.Multer.File;

  // 1. Save an image, check URL shape
  const url = await service.saveImage('walls', fakeFile);
  console.log('Saved URL:', url);
  const urlOk = /^\/static\/uploads\/walls\/[a-f0-9-]+\.png$/.test(url);
  console.log(urlOk ? '✅ PASS: URL shape correct' : '❌ FAIL: unexpected URL shape');

  // 2. Read it back via readImageBytes (same path resolution RenderService uses)
  const readBack = await readImageBytes(url);
  const roundTripOk = readBack.toString() === 'FAKE_PNG_BYTES_FOR_TEST';
  console.log(roundTripOk ? '✅ PASS: round-trip read matches saved bytes' : '❌ FAIL: bytes mismatch');

  // 3. Reject unsupported mimetype
  try {
    await service.saveImage('logos', { ...fakeFile, mimetype: 'application/pdf' } as Express.Multer.File);
    console.log('❌ FAIL: should have rejected non-image mimetype');
  } catch (e: any) {
    console.log('✅ PASS: rejected unsupported mimetype:', e.message);
  }

  process.exit(urlOk && roundTripOk ? 0 : 1);
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
