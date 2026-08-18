import { RenderCacheService, RenderCacheKeyInput } from '../src/common/render-cache.service';

const baseSpec = {
  channelLetterType: 'Faux Neon',
  faceColor: 'Per Logo',
  faceColorTreatment: 'Per Logo',
  trimCapColor: 'Black',
  returnColor: 'Black',
  returnDepth: '5"',
};

const baseInput: RenderCacheKeyInput = {
  designId: 'design-1',
  wallPresetId: 'preset-1',
  customWallImageUrl: null,
  logoUrl: '/static/uploads/logos/abc.png',
  logoText: 'TEST',
  widthInches: 100,
  heightInches: 19.25,
  positionX: 0.5,
  positionY: 0.5,
  scale: 0.5,
  spec: baseSpec,
};

const fakeResult = {
  dayImage: { buffer: Buffer.from('DAY'), contentType: 'image/png' },
  nightImage: { buffer: Buffer.from('NIGHT'), contentType: 'image/png' },
  dayPrompt: 'a day prompt',
};

async function main() {
  const cache = new RenderCacheService(60_000, 10);

  // 1. Miss before anything is cached.
  const missBeforeSet = cache.get(baseInput);

  // 2. Set, then hit on the exact same input.
  cache.set(baseInput, fakeResult);
  const hit = cache.get(baseInput);

  // 3. Any single field changing -> miss (non-visual-identical inputs must not collide).
  const missDifferentSpec = cache.get({ ...baseInput, spec: { ...baseSpec, faceColor: 'Red' } });
  const missDifferentPosition = cache.get({ ...baseInput, positionX: 0.25 });
  const missDifferentDesign = cache.get({ ...baseInput, designId: 'design-2' });
  const missDifferentLogo = cache.get({ ...baseInput, logoUrl: '/static/uploads/logos/other.png' });

  // 4. A field that does NOT affect the rendered image (not part of the key
  //    type at all, e.g. installationMethod) never even reaches buildKey --
  //    nothing to test at the type level, this is enforced by
  //    RenderCacheKeyInput's shape itself (see render-cache.service.ts).

  const checks = [
    ['miss before set', missBeforeSet === null],
    ['hit returns the exact cached buffers', hit?.dayImage.buffer.toString() === 'DAY' && hit?.nightImage.buffer.toString() === 'NIGHT'],
    ['different spec -> miss', missDifferentSpec === null],
    ['different position -> miss', missDifferentPosition === null],
    ['different designId -> miss (cache scoped per design)', missDifferentDesign === null],
    ['different logo -> miss', missDifferentLogo === null],
  ] as const;

  console.log('--- Checks ---');
  let allPass = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? '✅' : '❌'} ${label}`);
    if (!pass) allPass = false;
  }
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
