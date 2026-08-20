import { PrismaClient } from '@prisma/client';
import { getOntologyOptions } from '../src/common/ontology';
import { MATERIAL_THICKNESS_OPTIONS, STANDARD_MATERIAL_THICKNESS_SPECS } from '../src/common/material-thickness';

const prisma = new PrismaClient();

async function main() {
  // 1. Ontology seeded with exactly the 2 given options, no additions
  //    (unlike backer/face_color_treatment -- no gap or explicit request
  //    called for a 3rd option here).
  const options = await getOntologyOptions(prisma, 'material_thickness_details');
  const optionIds = options.map((o) => o.id);

  // 2. The "standard" option carries the nested specifications table verbatim.
  const standard = options.find((o) => o.id === 'standard');
  const specs = standard?.specifications as Record<string, { thickness: number; unit: string; material: string }> | undefined;

  // 3. Channel Letters' local static list matches the ontology's option names exactly.
  const namesMatch = MATERIAL_THICKNESS_OPTIONS.every((name) => options.some((o) => o.name === name)) && MATERIAL_THICKNESS_OPTIONS.length === options.length;

  // 4. Channel Letters' local specs table matches the ontology's specifications (same 3 values).
  const specsMatch =
    STANDARD_MATERIAL_THICKNESS_SPECS.find((s) => s.label === 'Acrylic Face')?.value === '0.177"' &&
    STANDARD_MATERIAL_THICKNESS_SPECS.find((s) => s.label === 'Aluminum Returns')?.value === '0.063"' &&
    STANDARD_MATERIAL_THICKNESS_SPECS.find((s) => s.label === 'Aluminum Backs')?.value === '0.050"';

  console.log('Ontology option ids:', optionIds);
  console.log('Standard specifications:', specs);

  const checks = [
    ['exactly 2 options seeded, no extras added', optionIds.length === 2],
    ['"do_not_show_on_proof" option exists', optionIds.includes('do_not_show_on_proof')],
    ['"standard" option exists and carries specifications', !!specs],
    ['specifications includes acrylic_face at 0.177in', specs?.acrylic_face?.thickness === 0.177 && specs?.acrylic_face?.unit === 'in'],
    ['specifications includes aluminum_returns at 0.063in', specs?.aluminum_returns?.thickness === 0.063],
    ['specifications includes aluminum_backs at 0.05in', specs?.aluminum_backs?.thickness === 0.05],
    ['Channel Letters static option list matches the ontology names', namesMatch],
    ["Channel Letters static specs table matches the ontology's specifications", specsMatch],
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
