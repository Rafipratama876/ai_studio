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
    { key: 'faceFinish', label: 'Face Finish', type: 'select', options: ['Painted - Matte', 'Painted - Gloss', 'Brushed Metal', 'Polished Metal', 'Laminate/Vinyl Overlay'], default: 'Painted - Matte', affectsPrompt: true },
    { key: 'edgeColor', label: 'Edge Color', type: 'text', default: 'Black', affectsPrompt: true },
    { key: 'thickness', label: 'Thickness', type: 'select', options: ['1/2"', '3/4"', '1"', '1.5"', '2"'], default: '3/4"', affectsPrompt: true },
    { key: 'illumination', label: 'Illumination', type: 'select', options: ['None', 'Halo-Lit (LED Backlit)'], default: 'None', affectsPrompt: true },
    { key: 'installationMethod', label: 'Installation Method', type: 'select', options: ['Flush Mounted', 'Stand-Off Mounted'], default: 'Flush Mounted', affectsPrompt: false },
    { key: 'backerPanelOption', label: 'Backer Panel', type: 'select', options: ['No Backer', 'Straight Flat', 'Shaped to Letters'], default: 'No Backer', affectsPrompt: false },
    { key: 'quantity', label: 'Quantity', type: 'number', default: 1, affectsPrompt: false },
  ];

  const dimensionalLettersPromptTemplate = {
    day:
      'Using the first image as the exact base photo, add a photorealistic dimensional letter sign onto it, mounted flush. ' +
      'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top. {{textInstruction}} {{dims}} ' +
      'Material: {{material}}. Face color: {{faceColor}}, finish: {{faceFinish}}. Edge color: {{edgeColor}}, thickness: {{thickness}}.{{placementNote}} ' +
      'Match the existing daylight in the photo, true-to-material colors visible.',
    night:
      'Using the first image as the exact base photo, add a photorealistic dimensional letter sign onto it, mounted flush. ' +
      'Keep the wall, its texture, framing, and perspective completely unchanged — only add the sign on top. {{textInstruction}} {{dims}} ' +
      'Material: {{material}}. Face color: {{faceColor}}, finish: {{faceFinish}}. Edge color: {{edgeColor}}, thickness: {{thickness}}. ' +
      '{{illuminationNote}}{{placementNote}} Darken the surroundings to nighttime.',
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
