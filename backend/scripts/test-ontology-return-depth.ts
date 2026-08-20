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

  // 1. "thickness" is gone entirely -- replaced by returnDepth.
  const hasNoThickness = !specSchema.some((f) => f.key === 'thickness');
  const returnDepthField = specSchema.find((f) => f.key === 'returnDepth');

  // 2. Plain ontology value validates.
  const valid4in = await validateSpecJson(prisma, specSchema, { returnDepth: '4_in' });

  // 3. "custom" without companion detail -> throws (this ontology already
  //    shipped custom_value_required: true on its own -- no gap to patch,
  //    unlike backer/face_color_treatment).
  let threwOnMissingDetail = false;
  try {
    await validateSpecJson(prisma, specSchema, { returnDepth: 'custom' });
  } catch {
    threwOnMissingDetail = true;
  }

  // 4. Prompt resolution: derived name/description (no name/description in
  //    the source data -- see prisma/seed.ts's returnDepthOntologyOptions).
  const promptContext4in = await resolveOntologyFieldsForPrompt(prisma, specSchema, valid4in);

  // 5. Custom with detail -> prompt resolution uses the user's own text.
  const validCustom = await validateSpecJson(prisma, specSchema, {
    returnDepth: 'custom',
    returnDepth_custom: '7 inch deep return for extra shadow effect',
  });
  const promptContextCustom = await resolveOntologyFieldsForPrompt(prisma, specSchema, validCustom);

  // 6. End-to-end through the actual render strategy + real seeded
  //    promptTemplate: confirms {{returnDepth}} replaced the old
  //    {{thickness}} placeholder and actually gets filled.
  const strategy = createWallCompositeStrategy(mockProvider);
  const design = { logoText: 'ACME', widthInches: 60, heightInches: 18, positionX: 0.5, positionY: 0.5, scale: 0.6 };
  const specJson = await validateSpecJson(prisma, specSchema, { returnDepth: '5_in', illumination: 'None' });
  const specJsonForPrompt = await resolveOntologyFieldsForPrompt(prisma, specSchema, specJson);
  const result = await strategy({
    productSlug: 'dimensional-letters',
    promptTemplate,
    design,
    specJson: specJsonForPrompt,
    referenceImages: { base: Buffer.from('BASE') },
  });

  // 7. Wizard-facing expansion includes all 4 options (3 given + Custom, already present).
  const expanded = await expandSpecSchemaOntologies(prisma, specSchema);
  const expandedField = expanded.find((f) => f.key === 'returnDepth');
  const optionIds = expandedField?.ontologyOptions?.map((o) => o.id) ?? [];

  console.log('Resolved prompt text (4_in):', promptContext4in.returnDepth);
  console.log('Resolved prompt text (custom):', promptContextCustom.returnDepth);
  console.log('Full day prompt:', result.dayPrompt);

  const checks = [
    ['thickness field is gone from the specSchema', hasNoThickness],
    ['returnDepth field exists and is ontology-backed', !!returnDepthField?.ontologyCategory],
    ['field is affectsPrompt: true', returnDepthField?.affectsPrompt === true],
    ['plain ontology value validates', valid4in.returnDepth === '4_in'],
    ['"custom" without companion detail throws', threwOnMissingDetail],
    ['prompt resolution derives a sensible label from value+unit (contains "4")', promptContext4in.returnDepth?.toString().includes('4')],
    ["prompt resolution for custom uses the user's own text", promptContextCustom.returnDepth === '7 inch deep return for extra shadow effect'],
    ['{{returnDepth}} placeholder actually got filled in a real render', result.dayPrompt.includes('5 inches') && !result.dayPrompt.includes('{{returnDepth}}')],
    ['no leftover {{thickness}} placeholder anywhere', !result.dayPrompt.includes('{{thickness}}') && !result.nightPrompt.includes('{{thickness}}')],
    ['wizard-facing expansion includes all 4 options (3in/4in/5in + Custom)', optionIds.length === 4 && optionIds.includes('custom') && optionIds.includes('3_in')],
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
