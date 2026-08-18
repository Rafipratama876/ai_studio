import { buildRevisionGraph } from '../src/revision/revision.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';
import { ContextCacheService } from '../src/common/context-cache.service';

const calls = { chatModel: 0, imageGen: 0 };

const trackingImageProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    calls.imageGen++;
    return { buffer: Buffer.from(`IMG:${prompt.slice(0, 10)}`), contentType: 'image/png' };
  },
  async editImage() {
    calls.imageGen++;
    return { buffer: Buffer.from('IMG'), contentType: 'image/png' };
  },
};

const trackingChatModel = {
  async invoke() {
    calls.chatModel++;
    return {
      content: JSON.stringify({ specPatch: { faceColor: 'Red' }, needsRerender: true, replyMessage: 'Diganti merah.' }),
    } as any;
  },
};

const allowModeration = async () => ({ flagged: false, categories: [] });

const baseSpec = {
  channelLetterType: 'Faux Neon',
  faceColor: 'Per Logo',
  faceColorTreatment: 'Per Logo',
  trimCapColor: 'Black',
  returnColor: 'Black',
  returnDepth: '5"',
  installationMethod: 'Flush Mounted',
  backerPanelOption: 'No Backer',
  quantity: 1,
};

const baseInput = {
  relevantHistory: [],
  design: { logoText: 'TEST', widthInches: 100, heightInches: 19.25 },
  wall: { name: 'Beige Stucco Wall' },
  spec: baseSpec,
};

async function main() {
  // Shared cache instance across both graph invocations (mirrors how
  // RevisionService's graph is built once in the constructor and reused).
  const cache = new ContextCacheService();
  const graph = buildRevisionGraph(trackingImageProvider, trackingChatModel as any, allowModeration, cache);

  console.log('=== Call 1: first time, should be a cache MISS ===');
  const result1 = await graph.invoke({ ...baseInput, designId: 'design-A', instruction: 'ganti warna jadi merah' });
  const afterCall1 = { ...calls };
  console.log('servedFromCache:', result1.servedFromCache, '| chatModel calls so far:', calls.chatModel, '| imageGen calls so far:', calls.imageGen);

  console.log('\n=== Call 2: IDENTICAL instruction + same spec -> should be a cache HIT ===');
  const result2 = await graph.invoke({ ...baseInput, designId: 'design-A', instruction: 'ganti warna jadi merah' });
  const afterCall2 = { ...calls };
  console.log('servedFromCache:', result2.servedFromCache, '| chatModel calls so far:', calls.chatModel, '| imageGen calls so far:', calls.imageGen);

  console.log('\n=== Call 3: same instruction but DIFFERENT spec (design changed since) -> should be a cache MISS ===');
  const differentSpec = { ...baseSpec, faceColor: 'Green' }; // e.g. user changed face color via another revision in between
  const result3 = await graph.invoke({ ...baseInput, spec: differentSpec, designId: 'design-A', instruction: 'ganti warna jadi merah' });
  const afterCall3 = { ...calls };
  console.log('servedFromCache:', result3.servedFromCache, '| chatModel calls so far:', calls.chatModel, '| imageGen calls so far:', calls.imageGen);

  console.log('\n=== Call 4: same instruction + same spec but DIFFERENT design -> should be a cache MISS ===');
  const result4 = await graph.invoke({ ...baseInput, designId: 'design-B', instruction: 'ganti warna jadi merah' });
  console.log('servedFromCache:', result4.servedFromCache, '| chatModel calls so far:', calls.chatModel, '| imageGen calls so far:', calls.imageGen);

  const checks = [
    ['Call 1: not served from cache', result1.servedFromCache === false],
    ['Call 1: chat model called once', afterCall1.chatModel === 1],
    ['Call 1: image gen called (2x, day+night)', afterCall1.imageGen === 2],
    ['Call 2: served from cache', result2.servedFromCache === true],
    ['Call 2: chat model NOT called again', afterCall2.chatModel === afterCall1.chatModel],
    ['Call 2: image gen NOT called again', afterCall2.imageGen === afterCall1.imageGen],
    ['Call 2: returns the SAME cached result (specPatch)', result2.specPatch?.faceColor === 'Red'],
    ['Call 2: returns the SAME cached images', result2.dayImage?.buffer.toString() === result1.dayImage?.buffer.toString()],
    ['Call 3: different spec -> NOT served from cache', result3.servedFromCache === false],
    ['Call 3: chat model called again', afterCall3.chatModel === afterCall2.chatModel + 1],
    ['Call 4: different design -> NOT served from cache', result4.servedFromCache === false],
  ] as const;

  console.log('\n--- Checks ---');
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
