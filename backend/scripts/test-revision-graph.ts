import { buildRevisionGraph } from '../src/revision/revision.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

const mockImageProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    return { buffer: Buffer.from(`FAKE:${prompt.slice(0, 15)}`), contentType: 'image/png' };
  },
  async editImage(_baseImage: Buffer, prompt: string) {
    // Keeps enough of the prompt for tests to assert on which prompt shape
    // (buildEditPrompts vs buildRevisionEditPrompt) actually got used.
    return { buffer: Buffer.from(`FAKE_EDIT:${prompt.slice(0, 60)}`), contentType: 'image/png' };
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

async function scenario(label: string, fakeModelReply: object, instruction: string, extra: Record<string, unknown> = {}) {
  const fakeModel = {
    async invoke() {
      return { content: JSON.stringify(fakeModelReply) } as any;
    },
  };
  const graph = buildRevisionGraph(mockImageProvider, fakeModel as any, fakeModerationAllow);
  const result = await graph.invoke({ ...baseInput, instruction, ...extra });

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

  // Scenario 3: visual change WITH a previous render present -> should edit
  // that anchored photo (buildRevisionEditPrompt's "current sign proof
  // photo" wording), not fully re-describe the sign against the bare wall.
  const r3 = await scenario(
    'visual change with previous render (anchored edit)',
    { specPatch: { faceColor: 'Blue' }, needsRerender: true, replyMessage: 'Face color diganti jadi biru.' },
    'ganti warna face jadi biru',
    { previousDayImage: Buffer.from('PREV_DAY'), previousNightImage: Buffer.from('PREV_NIGHT') },
  );

  const checks = [
    ['Scenario1: specPatch has faceColor', r1.specPatch?.faceColor === 'Red'],
    ['Scenario1: needsRerender is true', r1.needsRerender === true],
    ['Scenario1: images WERE generated (conditional edge -> regenerate_render)', !!r1.dayImage && !!r1.nightImage],
    ['Scenario2: specPatch has quantity', r2.specPatch?.quantity === 3],
    ['Scenario2: needsRerender is false', r2.needsRerender === false],
    ['Scenario2: images were NOT generated (conditional edge -> __end__)', !r2.dayImage && !r2.nightImage],
    ['Scenario3: images WERE generated', !!r3.dayImage && !!r3.nightImage],
    [
      'Scenario3: used the anchored "current sign proof photo" edit prompt, not a full re-description',
      r3.dayImage!.buffer.toString().includes('This is the current sign proof photo'),
    ],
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
