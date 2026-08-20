import { PrismaClient } from '@prisma/client';
import { createWallCompositeStrategy } from '../src/common/render-strategies/wall-composite';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';
import { SpecFieldDef, PromptTemplate } from '../src/common/product-types/spec-schema';
import { validateSpecJson } from '../src/common/ontology';

const prisma = new PrismaClient();

let calls: { prompt: string; referenceImages?: number }[] = [];

const mockProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    calls.push({ prompt });
    return { buffer: Buffer.from('GEN'), contentType: 'image/png' };
  },
  async editImage(baseImage: Buffer, prompt: string, opts?: { referenceImages?: Buffer[] }) {
    calls.push({ prompt, referenceImages: opts?.referenceImages?.length ?? 0 });
    return { buffer: Buffer.from(`EDIT_OF_${baseImage.toString()}`), contentType: 'image/png' };
  },
};

async function main() {
  // Read the REAL seeded ProductType row -- this validates the actual data
  // in the DB (what GenericRenderService will really use), not a
  // hand-copied duplicate that could silently drift from the seed.
  const productType = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });
  const specSchema = productType.specSchema as unknown as SpecFieldDef[];
  const promptTemplate = productType.promptTemplate as unknown as PromptTemplate;

  const design = { logoText: 'ACME', widthInches: 60, heightInches: 18, positionX: 0.5, positionY: 0.5, scale: 0.6 };
  const fakeBase = Buffer.from('ORIGINAL_BASE_PHOTO_BYTES');
  const fakeLogo = Buffer.from('LOGO_BYTES');

  const strategy = createWallCompositeStrategy(mockProvider);

  // Scenario A: illumination = "None"
  calls = [];
  const specNone = await validateSpecJson(prisma, specSchema, { illumination: 'None' });
  const resultNone = await strategy({
    productSlug: 'dimensional-letters',
    promptTemplate,
    design,
    specJson: specNone,
    referenceImages: { base: fakeBase, logo: fakeLogo },
  });

  // Scenario B: illumination = "Halo-Lit (LED Backlit)"
  calls = [];
  const specHalo = await validateSpecJson(prisma, specSchema, { illumination: 'Halo-Lit (LED Backlit)' });
  const resultHalo = await strategy({
    productSlug: 'dimensional-letters',
    promptTemplate,
    design,
    specJson: specHalo,
    referenceImages: { base: fakeBase, logo: fakeLogo },
  });

  // Scenario C: invalid spec value should throw, not silently pass through.
  let threwOnInvalidSpec = false;
  try {
    await validateSpecJson(prisma, specSchema, { illumination: 'Definitely Not A Real Option' });
  } catch {
    threwOnInvalidSpec = true;
  }

  console.log('None-illumination night prompt:', resultNone.nightPrompt);
  console.log('\nHalo-lit night prompt:', resultHalo.nightPrompt);

  const checks = [
    ['defaults applied for unset spec fields (material defaults to Acrylic)', specNone.material === 'Acrylic'],
    ['no unfilled {{placeholder}} left in day prompt', !resultNone.dayPrompt.includes('{{')],
    ['no unfilled {{placeholder}} left in night prompt', !resultNone.nightPrompt.includes('{{')],
    ['day image edited from the ORIGINAL base photo', resultNone.dayImage.buffer.toString() === 'EDIT_OF_ORIGINAL_BASE_PHOTO_BYTES'],
    ['night image edited from the ORIGINAL base photo (not day-of-day)', resultNone.nightImage.buffer.toString() === 'EDIT_OF_ORIGINAL_BASE_PHOTO_BYTES'],
    ['logo passed as a reference image (not baseImage)', calls.every((c) => c.referenceImages === 1)],
    ['"None" illumination -> night prompt says NOT illuminated', resultNone.nightPrompt.toLowerCase().includes('not illuminated')],
    ['"Halo-Lit" illumination -> night prompt mentions backlighting/glow', resultHalo.nightPrompt.toLowerCase().includes('halo-lit') || resultHalo.nightPrompt.toLowerCase().includes('glow')],
    ['prompt points at the logo reference image instead of inventing text', resultNone.dayPrompt.includes("client's logo/text design")],
    ['invalid select value throws instead of silently passing through', threwOnInvalidSpec],
  ] as const;

  console.log('\n--- Checks ---');
  let allPass = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? '✅' : '❌'} ${label}`);
    if (!pass) allPass = false;
  }

  await prisma.$disconnect();
  process.exit(allPass ? 0 : 1);
}

main().catch(async (e) => {
  console.error('❌ ERROR:', e);
  await prisma.$disconnect();
  process.exit(1);
});
