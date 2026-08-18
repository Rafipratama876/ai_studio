import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Reproduces the exact query RenderService.generate uses to decide whether
// to delegate to GenericRenderService, without needing to run a real OpenAI
// call end-to-end. Validates the DB-level condition the routing depends on.
async function getRenderStrategyFor(designId: string): Promise<string | null> {
  const d = await prisma.design.findUnique({
    where: { id: designId },
    select: { productType: { select: { renderStrategy: true } } },
  });
  return d?.productType?.renderStrategy ?? null;
}

async function main() {
  const dimensionalLetters = await prisma.productType.findUniqueOrThrow({ where: { slug: 'dimensional-letters' } });

  // A design on the generic engine (Dimensional Letters).
  const genericDesign = await prisma.design.create({
    data: { name: '__test_generic_design__', productTypeId: dimensionalLetters.id },
  });

  // A plain Channel-Letters-style design: no productType at all, same as
  // every design created before this migration and every one the existing
  // wizard creates today.
  const legacyDesign = await prisma.design.create({
    data: { name: '__test_legacy_design__' },
  });

  const genericStrategy = await getRenderStrategyFor(genericDesign.id);
  const legacyStrategy = await getRenderStrategyFor(legacyDesign.id);

  console.log('Generic (Dimensional Letters) design renderStrategy:', genericStrategy);
  console.log('Legacy (Channel Letters) design renderStrategy:', legacyStrategy);

  const checks = [
    ['design linked to Dimensional Letters resolves a renderStrategy -> routes to GenericRenderService', genericStrategy === 'wall-composite'],
    ['design with no productType resolves no renderStrategy -> falls through to legacy RenderService', legacyStrategy === null],
  ] as const;

  console.log('\n--- Checks ---');
  let allPass = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? '✅' : '❌'} ${label}`);
    if (!pass) allPass = false;
  }

  // Cleanup: don't leave test rows behind in a shared dev DB.
  await prisma.design.deleteMany({ where: { id: { in: [genericDesign.id, legacyDesign.id] } } });

  await prisma.$disconnect();
  process.exit(allPass ? 0 : 1);
}

main().catch(async (e) => {
  console.error('❌ ERROR:', e);
  await prisma.$disconnect();
  process.exit(1);
});
