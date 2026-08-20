import { PrismaClient } from '@prisma/client';
import { validateSpecJson, resolveOntologyFieldsForPrompt, expandSpecSchemaOntologies } from '../src/common/ontology';
import { createWallCompositeStrategy } from '../src/common/render-strategies/wall-composite';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';
import { SpecFieldDef, PromptTemplate } from '../src/common/product-types/spec-schema';

const prisma = new PrismaClient();

const mockProvider: ImageGenProvider = {
  async generateImage() {
    return { buffer: Buffer.from('GEN'), contentType: 'image/png' };
  },
  async editImage(baseImage: Buffer) {
    return { buffer: Buffer.from(`EDIT_OF_${baseImage.toString()}`), contentType: 'image/png' };
  },
};

async function main() {
  const productType = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });
  const specSchema = productType.specSchema as unknown as SpecFieldDef[];
  const promptTemplate = productType.promptTemplate as unknown as PromptTemplate;

  // 1. faceFinish is gone entirely -- replaced by faceColorTreatment.
  const hasNoFaceFinish = !specSchema.some((f) => f.key === 'faceFinish');
  const faceColorTreatmentField = specSchema.find((f) => f.key === 'faceColorTreatment');

  // 2. Plain ontology value validates.
  const validVinyl = await validateSpecJson(prisma, specSchema, { faceColorTreatment: 'day_night_vinyl' });

  // 3. "custom" without companion detail -> throws (added per explicit request, not in the source ontology).
  let threwOnMissingDetail = false;
  try {
    await validateSpecJson(prisma, specSchema, { faceColorTreatment: 'custom' });
  } catch {
    threwOnMissingDetail = true;
  }

  // 4. "custom" with detail -> validates and prompt resolution uses the user's text.
  const validCustom = await validateSpecJson(prisma, specSchema, {
    faceColorTreatment: 'custom',
    faceColorTreatment_custom: 'Two-tone gradient acrylic, custom-mixed',
  });
  const promptContextCustom = await resolveOntologyFieldsForPrompt(prisma, specSchema, validCustom);

  // 5. Prompt resolution: plain option -> its real description.
  const promptContextVinyl = await resolveOntologyFieldsForPrompt(prisma, specSchema, validVinyl);

  // 6. End-to-end through the actual render strategy + real seeded
  //    promptTemplate: confirms {{faceColorTreatment}} replaced the old
  //    {{faceFinish}} placeholder and actually gets filled.
  const strategy = createWallCompositeStrategy(mockProvider);
  const design = { logoText: 'ACME', widthInches: 60, heightInches: 18, positionX: 0.5, positionY: 0.5, scale: 0.6 };
  const specJson = await validateSpecJson(prisma, specSchema, { faceColorTreatment: 'color_acrylic', illumination: 'None' });
  const specJsonForPrompt = await resolveOntologyFieldsForPrompt(prisma, specSchema, specJson);
  const result = await strategy({
    productSlug: 'dimensional-letters',
    promptTemplate,
    design,
    specJson: specJsonForPrompt,
    referenceImages: { base: Buffer.from('BASE') },
  });

  // 7. Wizard-facing expansion includes all 5 options (4 given + Custom).
  const expanded = await expandSpecSchemaOntologies(prisma, specSchema);
  const expandedField = expanded.find((f) => f.key === 'faceColorTreatment');
  const optionIds = expandedField?.ontologyOptions?.map((o) => o.id) ?? [];

  console.log('Resolved prompt text (day_night_vinyl):', promptContextVinyl.faceColorTreatment);
  console.log('Resolved prompt text (custom):', promptContextCustom.faceColorTreatment);
  console.log('Full day prompt:', result.dayPrompt);

  const checks = [
    ['faceFinish field is gone from the specSchema', hasNoFaceFinish],
    ['faceColorTreatment field exists and is ontology-backed', !!faceColorTreatmentField?.ontologyCategory],
    ['field is affectsPrompt: true', faceColorTreatmentField?.affectsPrompt === true],
    ['plain ontology value validates', validVinyl.faceColorTreatment === 'day_night_vinyl'],
    ['"custom" without companion detail throws', threwOnMissingDetail],
    ['"custom" with detail validates', validCustom.faceColorTreatment === 'custom'],
    ['prompt resolution uses the real description, not the raw id', promptContextVinyl.faceColorTreatment?.toString().toLowerCase().includes('vinyl')],
    ["prompt resolution for custom uses the user's own text", promptContextCustom.faceColorTreatment === 'Two-tone gradient acrylic, custom-mixed'],
    ['{{faceColorTreatment}} placeholder actually got filled in a real render', result.dayPrompt.toLowerCase().includes('acrylic material') && !result.dayPrompt.includes('{{faceColorTreatment}}')],
    ['no leftover {{faceFinish}} placeholder anywhere', !result.dayPrompt.includes('{{faceFinish}}') && !result.nightPrompt.includes('{{faceFinish}}')],
    ['wizard-facing expansion includes all 5 options (4 given + Custom)', optionIds.length === 5 && optionIds.includes('custom') && optionIds.includes('per_logo')],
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
