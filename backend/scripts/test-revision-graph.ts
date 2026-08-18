import { buildRevisionGraph } from '../src/revision/revision.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

const mockImageProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    return { buffer: Buffer.from(`FAKE:${prompt.slice(0, 15)}`), contentType: 'image/png' };
  },
  async editImage(_baseImage: Buffer, prompt: string) {
    return { buffer: Buffer.from(`FAKE_EDIT:${prompt.slice(0, 15)}`), contentType: 'image/png' };
  },
};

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
  wall: { name: 'Beige Stucco Wall', description: 'Textured beige exterior' },
  spec: baseSpec,
};

const fakeModerationAllow = async () => ({ flagged: false, categories: [] });

async function scenario(label: string, fakeModelReply: object, instruction: string) {
  const fakeModel = {
    async invoke() {
      return { content: JSON.stringify(fakeModelReply) } as any;
    },
  };
  const graph = buildRevisionGraph(mockImageProvider, fakeModel as any, fakeModerationAllow);
  const result = await graph.invoke({ ...baseInput, instruction });

  console.log(`\n=== Scenario: ${label} ===`);
  console.log('specPatch:', result.specPatch);
  console.log('needsRerender:', result.needsRerender);
  console.log('replyMessage:', result.replyMessage);
  console.log('dayImage produced:', !!result.dayImage, '| nightImage produced:', !!result.nightImage);
  return result;
}

async function main() {
  // Scenario 1: visual change -> should trigger regenerate_render node
  const r1 = await scenario(
    'visual change (face color)',
    { specPatch: { faceColor: 'Red' }, needsRerender: true, replyMessage: 'Face color diganti jadi merah.' },
    'ganti warna face jadi merah',
  );

  // Scenario 2: non-visual change -> should NOT trigger regenerate_render node
  const r2 = await scenario(
    'non-visual change (quantity)',
    { specPatch: { quantity: 3 }, needsRerender: false, replyMessage: 'Quantity diubah jadi 3.' },
    'tolong quantity-nya jadi 3',
  );

  const checks = [
    ['Scenario1: specPatch has faceColor', r1.specPatch?.faceColor === 'Red'],
    ['Scenario1: needsRerender is true', r1.needsRerender === true],
    ['Scenario1: images WERE generated (conditional edge -> regenerate_render)', !!r1.dayImage && !!r1.nightImage],
    ['Scenario2: specPatch has quantity', r2.specPatch?.quantity === 3],
    ['Scenario2: needsRerender is false', r2.needsRerender === false],
    ['Scenario2: images were NOT generated (conditional edge -> __end__)', !r2.dayImage && !r2.nightImage],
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
