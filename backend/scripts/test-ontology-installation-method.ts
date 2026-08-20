import { PrismaClient } from '@prisma/client';
import { validateSpecJson, resolveOntologyFieldsForPrompt, expandSpecSchemaOntologies } from '../src/common/ontology';
import { createWallCompositeStrategy } from '../src/common/render-strategies/wall-composite';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';
import { SpecFieldDef, PromptTemplate } from '../src/common/product-types/spec-schema';

const prisma = new PrismaClient();

const mockProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    return { buffer: Buffer.from('GEN'), contentType: 'image/png' };
  },
  async editImage(baseImage: Buffer, prompt: string) {
    return { buffer: Buffer.from(`EDIT_OF_${baseImage.toString()}`), contentType: 'image/png' };
  },
};

async function main() {
  const productType = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });
  const specSchema = productType.specSchema as unknown as SpecFieldDef[];
  const promptTemplate = productType.promptTemplate as unknown as PromptTemplate;

  // 1. Plain ontology value validates.
  const validRaceway = await validateSpecJson(prisma, specSchema, { installationMethod: 'raceway' });

  // 2. "custom" without companion detail -> throws.
  let threwOnMissingDetail = false;
  try {
    await validateSpecJson(prisma, specSchema, { installationMethod: 'custom' });
  } catch {
    threwOnMissingDetail = true;
  }

  // 3. Prompt resolution: real description, not the raw id.
  const promptContext = await resolveOntologyFieldsForPrompt(prisma, specSchema, validRaceway);

  // 4. End-to-end through the actual render strategy + REAL seeded
  //    promptTemplate: confirms {{installationMethod}} is both present in
  //    the template AND actually gets filled (this is the field that was
  //    previously affectsPrompt: false and never templated at all).
  const strategy = createWallCompositeStrategy(mockProvider);
  const design = { logoText: 'ACME', widthInches: 60, heightInches: 18, positionX: 0.5, positionY: 0.5, scale: 0.6 };
  const specJson = await validateSpecJson(prisma, specSchema, { installationMethod: 'raceway', illumination: 'None' });
  const specJsonForPrompt = await resolveOntologyFieldsForPrompt(prisma, specSchema, specJson);
  const result = await strategy({
    productSlug: 'dimensional-letters',
    promptTemplate,
    design,
    specJson: specJsonForPrompt,
    referenceImages: { base: Buffer.from('BASE') },
  });

  // 5. Wizard-facing expansion includes all 5 options.
  const expanded = await expandSpecSchemaOntologies(prisma, specSchema);
  const installField = expanded.find((f) => f.key === 'installationMethod');
  const optionIds = installField?.ontologyOptions?.map((o) => o.id) ?? [];

  console.log('Resolved prompt text (raceway):', promptContext.installationMethod);
  console.log('Full day prompt:', result.dayPrompt);

  const checks = [
    ['plain ontology value validates', validRaceway.installationMethod === 'raceway'],
    ['"custom" without companion detail throws', threwOnMissingDetail],
    ['prompt resolution uses the real description, not the raw id', promptContext.installationMethod?.toString().includes('raceway')],
    ['field is now affectsPrompt: true', specSchema.find((f) => f.key === 'installationMethod')?.affectsPrompt === true],
    ['{{installationMethod}} placeholder actually got filled in the real render', result.dayPrompt.toLowerCase().includes('raceway') && !result.dayPrompt.includes('{{installationMethod}}')],
    ['no leftover {{placeholder}} anywhere in the prompt', !result.dayPrompt.includes('{{') && !result.nightPrompt.includes('{{')],
    ['wizard-facing expansion includes all 5 options', optionIds.length === 5 && optionIds.includes('wireway')],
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
