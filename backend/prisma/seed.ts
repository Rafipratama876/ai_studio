import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const presets = [
    {
      name: 'Beige Stucco Wall',
      imageUrl: 'https://images.unsplash.com/photo-1615529182904-14819c35db37?w=1200',
      description: 'Textured beige exterior stucco, daylight.',
    },
    {
      name: 'Dark Brick Wall',
      imageUrl: 'https://images.unsplash.com/photo-1519638399535-1b036603ac77?w=1200',
      description: 'Dark red brick, good contrast for illuminated signs.',
    },
    {
      name: 'Modern Grey Concrete',
      imageUrl: 'https://images.unsplash.com/photo-1618221469555-7f3ad97540d6?w=1200',
      description: 'Smooth grey concrete storefront facade.',
    },
    {
      name: 'White Panel Storefront',
      imageUrl: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200',
      description: 'Clean white paneling, retail storefront.',
    },
  ];

  for (const preset of presets) {
    const existing = await prisma.wallPreset.findFirst({ where: { name: preset.name } });
    if (!existing) {
      await prisma.wallPreset.create({ data: preset });
    }
  }

  console.log('Seeded wall presets.');

  // --- Shared ontologies (option vocabularies reusable across any product's
  // specSchema field, via SpecFieldDef.ontologyCategory) -----------------
  //
  // "backer" here is a 5th option ("no_backer") beyond the 4 supplied by the
  // source ontology -- "no backer at all" is a real, common choice (e.g.
  // raceway-mounted signs) that the given taxonomy didn't include; added so
  // switching a product onto this ontology doesn't remove a valid existing
  // choice.
  const backerOntologyOptions = [
    { id: 'no_backer', name: 'No Backer', description: 'No backer panel — the sign is mounted directly to the wall with no supporting panel behind it.', geometry: 'none', edge_profile: 'none', custom_value_required: false },
    { id: 'straight_flat', name: 'Straight Flat', description: 'A flat backer panel with straight and uniform edges surrounding or supporting the signage.', geometry: 'flat', edge_profile: 'straight', custom_value_required: false },
    { id: 'straight_pan', name: 'Straight Pan', description: 'A pan-shaped backer with straight edges and a formed or recessed profile that provides additional dimensional depth.', geometry: 'pan', edge_profile: 'straight', custom_value_required: false },
    { id: 'contour_flat', name: 'Contour Flat', description: 'A flat backer panel whose outer perimeter follows the contour or shape of the signage design.', geometry: 'flat', edge_profile: 'contoured', custom_value_required: false },
    { id: 'custom', name: 'Custom', description: 'A custom-designed backer whose geometry, dimensions, profile, or shape is defined specifically for the project.', geometry: 'custom', edge_profile: 'custom', custom_value_required: true },
  ];

  await prisma.ontology.upsert({
    where: { category: 'backer' },
    update: { options: backerOntologyOptions },
    create: { category: 'backer', options: backerOntologyOptions },
  });

  // The source taxonomy for "installation_method" ships without a
  // `description` per option (unlike "backer") -- these description
  // sentences are hand-written here (not sourced verbatim from the given
  // ontology) so the field can feed the render prompt now that it's marked
  // affectsPrompt: true (see dimensionalLettersSpecSchema below and
  // prompt-builder.ts's Channel Letters equivalent). Worded to describe
  // what's actually VISIBLE about each mount, since that's what the image
  // model needs. `category`/`creates_wall_gap`/`requires_spacers`/
  // `shared_mounting_structure` are kept as-supplied, unused by the prompt
  // today but available if a future feature wants them (e.g. filtering
  // options by illumination type).
  const installationMethodOntologyOptions = [
    {
      id: 'flush_mounted',
      name: 'Flush Mounted',
      category: 'direct_mount',
      description: 'Mounted directly flush against the wall surface, with no visible gap, spacers, or shadow behind it.',
      creates_wall_gap: false,
      requires_spacers: false,
      shared_mounting_structure: false,
      custom_value_required: false,
    },
    {
      id: 'direct_mounted_with_spacers',
      name: 'Direct Mounted with Spacers',
      category: 'direct_mount',
      description: 'Mounted to the wall on standoff spacers, creating a small visible gap and a soft drop shadow between the sign and the wall surface.',
      creates_wall_gap: true,
      requires_spacers: true,
      shared_mounting_structure: false,
      custom_value_required: false,
    },
    {
      id: 'raceway',
      name: 'Raceway',
      category: 'shared_mount',
      description: 'Mounted on a raceway — a low-profile, wall-colored metal box attached to the wall that houses the wiring, visible as a rectangular housing running behind/below the letters.',
      creates_wall_gap: false,
      requires_spacers: false,
      shared_mounting_structure: true,
      custom_value_required: false,
    },
    {
      id: 'wireway',
      name: 'Wireway',
      category: 'shared_mount',
      description: 'Mounted using a wireway — a slim conduit routing wiring between letters, visible as a thin strip along the mounting line rather than a full raceway box.',
      creates_wall_gap: false,
      requires_spacers: false,
      shared_mounting_structure: true,
      custom_value_required: false,
    },
    {
      id: 'custom',
      name: 'Custom',
      category: 'custom',
      description: 'A custom-designed mounting method whose structure is defined specifically for the project.',
      custom_value_required: true,
    },
  ];

  await prisma.ontology.upsert({
    where: { category: 'installation_method' },
    update: { options: installationMethodOntologyOptions },
    create: { category: 'installation_method', options: installationMethodOntologyOptions },
  });

  // "custom" is a 5th option beyond the 4 supplied by the source ontology --
  // same reasoning as "backer"'s no_backer addition, this time by explicit
  // request rather than a missing-option gap: the given taxonomy is a fixed
  // set of 4 with no escape hatch for something outside them.
  const faceColorTreatmentOntologyOptions = [
    { id: 'per_logo', name: 'Per Logo', type: 'logo_specific', description: 'Face colors are defined individually according to the colors or color requirements of the logo artwork.', requires_logo_artwork: true, custom_value_required: false },
    { id: 'color_acrylic', name: 'Color Acrylic', type: 'material_color', description: 'The sign face uses acrylic material manufactured or selected in the specified color.', requires_color_selection: true, custom_value_required: false },
    { id: 'day_night_vinyl', name: 'Day/Night Vinyl', type: 'vinyl', description: 'A vinyl face treatment designed to provide a controlled appearance during daylight and a different visual effect when illuminated at night.', requires_color_selection: true, supports_illumination: true, custom_value_required: false },
    { id: 'painted_aluminum', name: 'Painted Aluminum', type: 'paint', description: 'An aluminum face or component finished with the specified paint color.', requires_color_selection: true, custom_value_required: false },
    { id: 'custom', name: 'Custom', type: 'custom', description: 'A custom-designed face color treatment whose method or material is defined specifically for the project.', custom_value_required: true },
  ];

  await prisma.ontology.upsert({
    where: { category: 'face_color_treatment' },
    update: { options: faceColorTreatmentOntologyOptions },
    create: { category: 'face_color_treatment', options: faceColorTreatmentOntologyOptions },
  });

  // The source taxonomy for "return_depth" ships as pure numeric data --
  // no `name`/`description` per option, just `value` (a number) + a
  // category-level `unit`. Unlike installation_method/face_color_treatment,
  // this genuinely doesn't need prose: a return depth is self-explanatory
  // as a number ("3 in"), so `name`/`description` here are just that number
  // formatted, not hand-written sentences. Deriving them at seed time (here)
  // rather than teaching every consumer (ontology.ts, DynamicSpecForm,
  // SpecSheet, export.service.ts) to handle a missing name/description
  // keeps this a pure data change -- no code elsewhere needed to know this
  // ontology's shape is different from the others.
  const returnDepthOntologyOptions = [
    { id: '3_in', name: '3"', description: 'A return depth of 3 inches.', value: 3, unit: 'in', custom_value_required: false },
    { id: '4_in', name: '4"', description: 'A return depth of 4 inches.', value: 4, unit: 'in', custom_value_required: false },
    { id: '5_in', name: '5"', description: 'A return depth of 5 inches.', value: 5, unit: 'in', custom_value_required: false },
    { id: 'custom', name: 'Custom', description: 'A custom-specified return depth.', value: null, unit: 'in', custom_value_required: true },
  ];

  await prisma.ontology.upsert({
    where: { category: 'return_depth' },
    update: { options: returnDepthOntologyOptions },
    create: { category: 'return_depth', options: returnDepthOntologyOptions },
  });

  // Structurally different again: only 2 options, no "Custom" escape hatch
  // at all, no `description`, and "standard" carries a nested
  // `specifications` table instead of a flat value. This one is
  // Channel-Letters-only (see MATERIAL_THICKNESS_SPECS in designs/dto.ts)
  // and never feeds the AI prompt -- it's purely a proof/PDF display toggle
  // for whether to print the standard acrylic-face/aluminum-returns/
  // aluminum-backs thickness table, so it's seeded here for
  // completeness/future generic-engine use but Channel Letters keeps its
  // own hardcoded copy of `specifications`, same pattern as every other
  // ontology it uses. Short descriptions added (not in the source data)
  // purely for consistency with the other ontologies -- unused today since
  // this field never reaches resolveOntologyFieldsForPrompt.
  const materialThicknessDetailsOntologyOptions = [
    { id: 'do_not_show_on_proof', name: 'Do Not Show On Proof', description: 'Material thickness details are not printed on the proof.', show_on_proof: false },
    {
      id: 'standard',
      name: 'Standards',
      description: 'Prints the standard material thickness table: acrylic face, aluminum returns, aluminum backs.',
      show_on_proof: true,
      specifications: {
        acrylic_face: { thickness: 0.177, unit: 'in', material: 'acrylic' },
        aluminum_returns: { thickness: 0.063, unit: 'in', material: 'aluminum' },
        aluminum_backs: { thickness: 0.05, unit: 'in', material: 'aluminum' },
      },
    },
  ];

  await prisma.ontology.upsert({
    where: { category: 'material_thickness_details' },
    update: { options: materialThicknessDetailsOntologyOptions },
    create: { category: 'material_thickness_details', options: materialThicknessDetailsOntologyOptions },
  });

  console.log('Seeded ontologies.');

  // --- Product catalog (the "AI Concept" grid) -----------------------------
  //
  // Channel Letters keeps renderStrategy/specSchema/promptTemplate null --
  // it isn't driven by the generic engine, it just needs a catalog row so it
  // shows up in the grid alongside everything else. Dimensional Letters is
  // the first product on the generic "wall-composite" engine -- see
  // common/render-strategies + common/prompt-contexts/dimensional-letters.ts
  // for how its specSchema/promptTemplate get turned into an actual render.
  // Everything else mirrors the "Coming Soon" grid as of 2026-08 and has no
  // render config yet -- just catalog metadata so the page can list them.
  const dimensionalLettersSpecSchema = [
    { key: 'material', label: 'Material', type: 'select', options: ['Acrylic', 'PVC (Sintra)', 'Aluminum', 'Brushed Stainless Steel', 'Wood', 'HDU Foam'], default: 'Acrylic', affectsPrompt: true },
    { key: 'faceColor', label: 'Face Color', type: 'text', default: 'Per Logo', affectsPrompt: true },
    { key: 'faceColorTreatment', label: 'Face Color Treatment', type: 'select', ontologyCategory: 'face_color_treatment', default: 'per_logo', affectsPrompt: true },
    { key: 'edgeColor', label: 'Edge Color', type: 'text', default: 'Black', affectsPrompt: true },
    { key: 'returnDepth', label: 'Return Depth', type: 'select', ontologyCategory: 'return_depth', default: '3_in', affectsPrompt: true },
    { key: 'illumination', label: 'Illumination', type: 'select', options: ['None', 'Halo-Lit (LED Backlit)'], default: 'None', affectsPrompt: true },
    { key: 'installationMethod', label: 'Installation Method', type: 'select', ontologyCategory: 'installation_method', default: 'flush_mounted', affectsPrompt: true },
    { key: 'backerPanelOption', label: 'Backer Panel', type: 'select', ontologyCategory: 'backer', default: 'no_backer', affectsPrompt: false },
    { key: 'quantity', label: 'Quantity', type: 'number', default: 1, affectsPrompt: false },
  ];

  const dimensionalLettersPromptTemplate = {
    day:
      'Using the first image as the exact base photo, add a photorealistic dimensional letter sign onto it. ' +
      'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top. {{textInstruction}} {{dims}} ' +
      'Material: {{material}}. Face color: {{faceColor}}. Color treatment: {{faceColorTreatment}} Edge color: {{edgeColor}}. Return depth: {{returnDepth}} ' +
      'Mounting: {{installationMethod}}{{placementNote}} ' +
      'Match the existing daylight in the photo, true-to-material colors visible.',
    // Deliberately asks for a different camera angle than the source photo --
    // direct tension with the "keep perspective unchanged" instruction above.
    // Mirrors Channel Letters' nightPrompt (see common/prompt-builder.ts),
    // verified there against real renders (2026-08) before being applied
    // here too.
    night:
      'Using the first image as the exact base photo, add a photorealistic dimensional letter sign onto it. ' +
      'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top. {{textInstruction}} {{dims}} ' +
      'Material: {{material}}. Face color: {{faceColor}}. Color treatment: {{faceColorTreatment}} Edge color: {{edgeColor}}. Return depth: {{returnDepth}} ' +
      'Mounting: {{installationMethod}} ' +
      '{{illuminationNote}}{{placementNote}} Darken the surroundings to nighttime, but keep a soft ambient light on the wall surface itself (not pure black) so the raised, three-dimensional profile and depth of the letters stays clearly visible against it. Shift the camera to a three-quarter angle relative to the wall (rather than straight-on) to reveal the depth and side profile of the letters, while keeping the same wall material, surroundings, and mounting position.',
  };

  const referenceImageSlotsWallComposite = [
    { key: 'base', label: 'Wall / Base Photo', required: true },
    { key: 'logo', label: 'Logo File', required: false },
  ];

  const productTypes: Array<{
    slug: string;
    name: string;
    status: 'ACTIVE' | 'COMING_SOON';
    sortOrder: number;
    renderStrategy?: string;
    specSchema?: unknown;
    promptTemplate?: unknown;
    referenceImageSlots?: unknown;
  }> = [
    { slug: 'post-panel-signs', name: 'Post & Panel Signs', status: 'ACTIVE', sortOrder: 0 },
    { slug: 'plaques', name: 'Plaques', status: 'ACTIVE', sortOrder: 1 },
    { slug: 'sign-cabinet', name: 'Sign Cabinet', status: 'ACTIVE', sortOrder: 2 },
    {
      slug: 'dimensional-letters',
      name: 'Dimensional Letters',
      status: 'ACTIVE',
      sortOrder: 3,
      renderStrategy: 'wall-composite',
      specSchema: dimensionalLettersSpecSchema,
      promptTemplate: dimensionalLettersPromptTemplate,
      referenceImageSlots: referenceImageSlotsWallComposite,
    },
    { slug: 'channel-letters', name: 'Channel Letters', status: 'ACTIVE', sortOrder: 4 },
    { slug: 'banners', name: 'Banners', status: 'COMING_SOON', sortOrder: 5 },
    { slug: 'vehicle-graphics', name: 'Vehicle Graphics', status: 'COMING_SOON', sortOrder: 6 },
    { slug: 'sign-schedule-chart', name: 'Sign Schedule Chart', status: 'COMING_SOON', sortOrder: 7 },
    { slug: 'backdrops', name: 'Backdrops', status: 'COMING_SOON', sortOrder: 8 },
    { slug: 'permit-drawings', name: 'Permit Drawings', status: 'COMING_SOON', sortOrder: 9 },
    { slug: 'retractable-banners', name: 'Retractable Banners', status: 'COMING_SOON', sortOrder: 10 },
    { slug: 'wall-graphics', name: 'Wall Graphics', status: 'COMING_SOON', sortOrder: 11 },
    { slug: 'monument-signs', name: 'Monument Signs', status: 'COMING_SOON', sortOrder: 12 },
    { slug: 'window-graphics', name: 'Windows Graphics', status: 'COMING_SOON', sortOrder: 13 },
    { slug: 'flags', name: 'Flags', status: 'COMING_SOON', sortOrder: 14 },
    { slug: 'canopy-tents', name: 'Canopy Tents', status: 'COMING_SOON', sortOrder: 15 },
    { slug: 'ada-signs', name: 'ADA Signs', status: 'COMING_SOON', sortOrder: 16 },
    { slug: 'pylon-signs', name: 'Pylon Signs', status: 'COMING_SOON', sortOrder: 17 },
    { slug: 'print-cut-graphics', name: 'Print & Cut Graphics', status: 'COMING_SOON', sortOrder: 18 },
  ];

  for (const pt of productTypes) {
    await prisma.productType.upsert({
      where: { slug: pt.slug },
      update: {
        name: pt.name,
        status: pt.status,
        sortOrder: pt.sortOrder,
        renderStrategy: pt.renderStrategy ?? null,
        specSchema: pt.specSchema as any,
        promptTemplate: pt.promptTemplate as any,
        referenceImageSlots: pt.referenceImageSlots as any,
      },
      create: {
        slug: pt.slug,
        name: pt.name,
        status: pt.status,
        sortOrder: pt.sortOrder,
        renderStrategy: pt.renderStrategy,
        specSchema: pt.specSchema as any,
        promptTemplate: pt.promptTemplate as any,
        referenceImageSlots: pt.referenceImageSlots as any,
      },
    });
  }

  console.log(`Seeded ${productTypes.length} product types.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
