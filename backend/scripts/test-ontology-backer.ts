import { PrismaClient } from '@prisma/client';
import { validateSpecJson, resolveOntologyFieldsForPrompt, expandSpecSchemaOntologies } from '../src/common/ontology';
import { SpecFieldDef } from '../src/common/product-types/spec-schema';

const prisma = new PrismaClient();

async function main() {
  const productType = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });
  const specSchema = productType.specSchema as unknown as SpecFieldDef[];

  // 1. Plain ontology value validates fine.
  const validStraightFlat = await validateSpecJson(prisma, specSchema, { backerPanelOption: 'straight_flat' });

  // 2. "custom" selected WITHOUT the companion _custom field -> must throw.
  let threwOnMissingCustomDetail = false;
  try {
    await validateSpecJson(prisma, specSchema, { backerPanelOption: 'custom' });
  } catch {
    threwOnMissingCustomDetail = true;
  }

  // 3. "custom" selected WITH the companion field -> validates, keeps both.
  const validCustom = await validateSpecJson(prisma, specSchema, {
    backerPanelOption: 'custom',
    backerPanelOption_custom: 'Hexagonal backer, 2in offset from letters',
  });

  // 4. Invalid ontology id -> throws, same as an invalid plain select.
  let threwOnInvalidOntologyId = false;
  try {
    await validateSpecJson(prisma, specSchema, { backerPanelOption: 'not_a_real_backer_type' });
  } catch {
    threwOnInvalidOntologyId = true;
  }

  // 5. Prompt resolution: plain option -> its rich description text.
  const promptContextStraightFlat = await resolveOntologyFieldsForPrompt(prisma, specSchema, validStraightFlat);

  // 6. Prompt resolution: custom option -> the user's own custom text, NOT
  //    the ontology's generic "Custom" description.
  const promptContextCustom = await resolveOntologyFieldsForPrompt(prisma, specSchema, validCustom);

  // 7. Storage is untouched by prompt resolution (raw id still "straight_flat").
  const rawUnaffected = validStraightFlat.backerPanelOption === 'straight_flat';

  // 8. Wizard-facing expansion includes all 5 options, including the added "no_backer".
  const expanded = await expandSpecSchemaOntologies(prisma, specSchema);
  const backerField = expanded.find((f) => f.key === 'backerPanelOption');
  const optionIds = backerField?.ontologyOptions?.map((o) => o.id) ?? [];

  console.log('Resolved prompt text (straight_flat):', promptContextStraightFlat.backerPanelOption);
  console.log('Resolved prompt text (custom):', promptContextCustom.backerPanelOption);
  console.log('Expanded ontology option ids:', optionIds);

  const checks = [
    ['plain ontology value validates', validStraightFlat.backerPanelOption === 'straight_flat'],
    ['"custom" without companion detail throws', threwOnMissingCustomDetail],
    ['"custom" with companion detail validates and keeps both fields', validCustom.backerPanelOption === 'custom' && validCustom.backerPanelOption_custom === 'Hexagonal backer, 2in offset from letters'],
    ['invalid ontology id throws', threwOnInvalidOntologyId],
    ['prompt resolution uses the real description, not the raw id', promptContextStraightFlat.backerPanelOption === 'A flat backer panel with straight and uniform edges surrounding or supporting the signage.'],
    ['prompt resolution for "custom" uses the USER\'S text, not the generic description', promptContextCustom.backerPanelOption === 'Hexagonal backer, 2in offset from letters'],
    ['stored/validated specJson keeps the raw id (unaffected by prompt resolution)', rawUnaffected],
    ['wizard-facing expansion includes all 5 options incl. "no_backer"', optionIds.length === 5 && optionIds.includes('no_backer')],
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
