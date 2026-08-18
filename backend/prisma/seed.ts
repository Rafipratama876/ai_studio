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
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
