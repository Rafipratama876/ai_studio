import { PrismaClient } from '@prisma/client';
import { findMatchingCuratedImage } from '../src/common/curated-reference-images';
import { SpecFieldDef } from '../src/common/product-types/spec-schema';

const prisma = new PrismaClient();

async function main() {
  const productType = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });
  const specSchema = productType.specSchema as unknown as SpecFieldDef[];
  const visualKeys = specSchema.filter((f) => f.affectsPrompt).map((f) => f.key);

  // A fully-tagged candidate (covers every visual field) for one exact combo.
  const fullTags: Record<string, string> = {
    material: 'Brushed Stainless Steel',
    faceColor: 'Silver',
    // faceColorTreatment is ontology-backed (see prisma/seed.ts) -- tagged
    // by its ontology id, same convention as installationMethod below.
    faceColorTreatment: 'painted_aluminum',
    edgeColor: 'Black',
    // returnDepth is ontology-backed too (replaced "thickness" -- see prisma/seed.ts).
    returnDepth: '4_in',
    illumination: 'Halo-Lit (LED Backlit)',
    // installationMethod is now affectsPrompt: true too (see prisma/seed.ts)
    // -- tagged by its ontology id, same convention specJson itself uses.
    installationMethod: 'flush_mounted',
  };
  const fullCandidate = await prisma.curatedReferenceImage.create({
    data: { productTypeId: productType.id, imageUrl: '/static/uploads/curated/__test__/full.png', tags: fullTags, label: '__test_full__' },
  });

  // A partially-tagged candidate (missing "illumination") -- per
  // findMatchingCuratedImage's contract this can NEVER match, since exact
  // match requires every visual field to be tagged.
  const { illumination, ...partialTags } = fullTags;
  const partialCandidate = await prisma.curatedReferenceImage.create({
    data: { productTypeId: productType.id, imageUrl: '/static/uploads/curated/__test__/partial.png', tags: partialTags, label: '__test_partial__' },
  });

  try {
    // 1. Exact match on every visual field -> hit.
    const exactMatch = await findMatchingCuratedImage(prisma, productType.id, fullTags, specSchema);

    // 2. One field different ("material" changed) -> miss, must fall back cleanly.
    const oneFieldDifferent = await findMatchingCuratedImage(prisma, productType.id, { ...fullTags, material: 'Acrylic' }, specSchema);

    // 3. Spec that matches the partially-tagged candidate on every field IT
    //    tags, but that candidate never covers all visual fields -> miss.
    const specMatchingPartialTags = { ...fullTags }; // covers partialTags exactly plus illumination
    const partialCandidateNeverMatches = await findMatchingCuratedImage(
      prisma,
      productType.id,
      { ...partialTags, illumination: 'None' }, // illumination isn't tagged on partialCandidate at all
      specSchema,
    );

    // 4. Different productTypeId (simulate a design on a product with zero
    //    curated images) -> miss, not an error.
    const noCandidatesForThisProduct = await findMatchingCuratedImage(prisma, 'nonexistent-product-type-id', fullTags, specSchema);

    console.log('Visual keys used for matching:', visualKeys);

    const checks = [
      ['exact match on every visual field returns the curated image', exactMatch?.imageUrl === fullCandidate.imageUrl],
      ['one differing field -> no match (falls back cleanly)', oneFieldDifferent === null],
      ['candidate missing a tagged visual field can never match', partialCandidateNeverMatches === null],
      ['unrelated product type id -> no match, no throw', noCandidatesForThisProduct === null],
    ] as const;

    console.log('\n--- Checks ---');
    let allPass = true;
    for (const [label, pass] of checks) {
      console.log(`${pass ? '✅' : '❌'} ${label}`);
      if (!pass) allPass = false;
    }

    process.exitCode = allPass ? 0 : 1;
  } finally {
    // Cleanup: don't leave test rows behind in a shared dev DB.
    await prisma.curatedReferenceImage.deleteMany({ where: { id: { in: [fullCandidate.id, partialCandidate.id] } } });
    await prisma.$disconnect();
  }
}

main().catch(async (e) => {
  console.error('❌ ERROR:', e);
  await prisma.$disconnect();
  process.exit(1);
});
