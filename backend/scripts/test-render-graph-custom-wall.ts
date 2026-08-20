import { buildRenderGraph } from '../src/render/render.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

let calls: { method: string; prompt: string; referenceImages?: number }[] = [];

const mockProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    calls.push({ method: 'generate', prompt });
    return { buffer: Buffer.from('GEN'), contentType: 'image/png' };
  },
  async editImage(baseImage: Buffer, prompt: string, opts?: { referenceImages?: Buffer[] }) {
    calls.push({ method: 'edit', prompt, referenceImages: opts?.referenceImages?.length ?? 0 });
    return { buffer: Buffer.from(`EDIT_OF_${baseImage.toString()}`), contentType: 'image/png' };
  },
};

const spec = {
  channelLetterType: 'Faux Neon',
  faceColor: 'Per Logo',
  faceColorTreatment: 'Per Logo',
  trimCapColor: 'Black',
  returnColor: 'Black',
  returnDepth: '5"',
  installationMethod: 'Flush Mounted',
};
const design = { logoText: 'TEST', widthInches: 100, heightInches: 19.25 };

async function main() {
  const graph = buildRenderGraph(mockProvider);

  // Scenario A: preset wall (no uploaded logo) -> edit grounded in the
  // preset's own reference photo, text-described logo.
  calls = [];
  const fakePresetPhoto = Buffer.from('PRESET_WALL_PHOTO_BYTES');
  const presetResult = await graph.invoke({
    design,
    spec,
    wall: { name: 'Beige Stucco Wall' },
    wallImage: fakePresetPhoto,
  });
  const presetCalls = calls;

  // Scenario B: custom uploaded wall photo + uploaded logo file -> edit on
  // the ORIGINAL photo for both day & night, with the logo passed as a
  // second reference image.
  calls = [];
  const fakeWallPhoto = Buffer.from('ORIGINAL_WALL_PHOTO_BYTES');
  const fakeLogo = Buffer.from('LOGO_BYTES');
  const customResult = await graph.invoke({
    design,
    spec,
    wall: { name: 'Uploaded Wall Photo' },
    wallImage: fakeWallPhoto,
    logoImage: fakeLogo,
  });

  console.log('Preset wall calls:', presetCalls.map((c) => c.method));
  console.log('Custom wall calls:', calls.map((c) => c.method));
  console.log('Custom day image:', customResult.dayImage?.buffer.toString());
  console.log('Custom night image:', customResult.nightImage?.buffer.toString());
  console.log('Custom dayPrompt mentions "exact wall photo":', customResult.dayPrompt.includes('exact wall photo'));
  console.log('Custom dayPrompt mentions "unchanged":', customResult.dayPrompt.toLowerCase().includes('unchanged'));
  console.log('Custom dayPrompt mentions "second reference image":', customResult.dayPrompt.includes('second reference image'));

  const checks = [
    ['preset path used editImage (grounded in real reference photo) twice', presetCalls.length === 2 && presetCalls.every((c) => c.method === 'edit')],
    ['preset path did NOT pass a logo reference image', presetCalls.every((c) => c.referenceImages === 0)],
    ['custom path used editImage exactly twice (day+night)', calls.length === 2 && calls.every((c) => c.method === 'edit')],
    ['custom path attached the logo as a reference image both times', calls.every((c) => c.referenceImages === 1)],
    [
      'BOTH edits used the ORIGINAL wall photo as base (not edit-of-edit)',
      customResult.dayImage!.buffer.toString() === 'EDIT_OF_ORIGINAL_WALL_PHOTO_BYTES' &&
        customResult.nightImage!.buffer.toString() === 'EDIT_OF_ORIGINAL_WALL_PHOTO_BYTES',
    ],
    ['edit prompt instructs to keep wall unchanged', customResult.dayPrompt.toLowerCase().includes('unchanged')],
    ['edit prompt points at the logo reference image instead of inventing text', customResult.dayPrompt.includes('second reference image')],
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
