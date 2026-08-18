import { ExportService } from '../src/export/export.service';

// Fake Prisma: only implements what ExportService.exportPdf actually calls.
const fakePrisma: any = {
  design: {
    findUniqueOrThrow: async () => ({
      id: 'fake-design-1',
      name: 'Test Channel Letters',
      logoText: 'TEST',
      widthInches: 100,
      heightInches: 19.25,
      areaSqFt: 13.37,
      spec: {
        channelLetterType: 'Faux Neon',
        faceColor: 'Per Logo',
        faceColorTreatment: 'Per Logo',
        trimCapColor: 'Black',
        returnColor: 'Black',
        returnDepth: '5"',
        installationMethod: 'Flush Mounted',
        backerPanelOption: 'No Backer',
        backerPanelColor: null,
        quantity: 1,
      },
      renders: [
        { version: 1, dayImageUrl: '/static/renders/fake-design-1/v1-day.png', nightImageUrl: '/static/renders/fake-design-1/v1-night.png' },
      ],
    }),
  },
};

async function main() {
  const service = new ExportService(fakePrisma);
  const url = await service.exportPdf('fake-design-1');
  console.log('Export URL:', url);

  const fs = require('fs');
  const path = require('path');
  const filePath = path.join(process.cwd(), 'storage', 'exports', 'fake-design-1.pdf');
  const exists = fs.existsSync(filePath);
  const size = exists ? fs.statSync(filePath).size : 0;

  console.log(exists ? `✅ PASS: PDF file created (${size} bytes)` : '❌ FAIL: PDF file not found');
  process.exit(exists && size > 1000 ? 0 : 1);
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
