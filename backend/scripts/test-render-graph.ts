// Standalone test: exercises the actual buildRenderGraph from
// src/render/render.graph.ts with a mock ImageGenProvider (no OpenAI call,
// no Prisma) — validates the LangGraph StateGraph wiring, node execution
// order, and prompt building logic in isolation.
import { buildRenderGraph } from '../src/render/render.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

let callLog: string[] = [];

const mockProvider: ImageGenProvider = {
  async generateImage(prompt: string) {
    callLog.push(prompt);
    return { buffer: Buffer.from(`FAKE_IMAGE_FOR:${prompt.slice(0, 20)}`), contentType: 'image/png' };
  },
  async editImage(_baseImage: Buffer, prompt: string) {
    callLog.push(prompt);
    return { buffer: Buffer.from(`FAKE_EDITED_IMAGE_FOR:${prompt.slice(0, 20)}`), contentType: 'image/png' };
  },
};

async function main() {
  const graph = buildRenderGraph(mockProvider);

  const result = await graph.invoke({
    design: { logoText: 'TEST', widthInches: 100, heightInches: 19.25 },
    spec: {
      channelLetterType: 'Faux Neon',
      faceColor: 'Per Logo',
      faceColorTreatment: 'Per Logo',
      trimCapColor: 'Black',
      returnColor: 'Black',
      returnDepth: '5"',
      installationMethod: 'Flush Mounted',
    },
    wall: { name: 'Beige Stucco Wall', description: 'Textured beige exterior stucco' },
  });

  console.log('--- Prompts built ---');
  console.log('DAY:', result.dayPrompt);
  console.log('NIGHT:', result.nightPrompt);

  console.log('\n--- Images generated ---');
  console.log('day image bytes:', result.dayImage?.buffer.toString());
  console.log('night image bytes:', result.nightImage?.buffer.toString());

  console.log('\n--- Call order ---');
  callLog.forEach((p, i) => console.log(`${i + 1}. ${p.slice(0, 40)}...`));

  const checks = [
    ['dayPrompt contains sign text', result.dayPrompt.includes('"TEST"')],
    ['dayPrompt contains dimensions', result.dayPrompt.includes('100 x 19.25 inches')],
    ['dayPrompt mentions daylight', result.dayPrompt.toLowerCase().includes('daylight')],
    ['nightPrompt mentions illuminated/glowing', /illuminated|glow/i.test(result.nightPrompt)],
    ['both images produced', !!result.dayImage && !!result.nightImage],
    ['day generated before night', callLog[0] === result.dayPrompt && callLog[1] === result.nightPrompt],
  ] as const;

  console.log('\n--- Checks ---');
  let allPass = true;
  for (const [label, pass] of checks) {
    console.log(`${pass ? '✅' : '❌'} ${label}`);
    if (!pass) allPass = false;
  }
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
