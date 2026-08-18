import { buildRevisionGraph } from '../src/revision/revision.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

const mockImageProvider: ImageGenProvider = {
  async generateImage() { return { buffer: Buffer.from('x'), contentType: 'image/png' }; },
  async editImage() { return { buffer: Buffer.from('x'), contentType: 'image/png' }; },
};

async function run(label: string, rawContent: string) {
  const fakeModel = { async invoke() { return { content: rawContent } as any; } };
  const fakeModeration = async () => ({ flagged: false, categories: [] });
  const graph = buildRevisionGraph(mockImageProvider, fakeModel as any, fakeModeration);
  const result = await graph.invoke({
    instruction: 'test',
    relevantHistory: [],
    design: { logoText: 'TEST', widthInches: 100, heightInches: 19.25 },
    wall: { name: 'Wall' },
    spec: { channelLetterType: 'Faux Neon', faceColor: 'Per Logo', faceColorTreatment: 'Per Logo', trimCapColor: 'Black', returnColor: 'Black', returnDepth: '5"', installationMethod: 'Flush Mounted', backerPanelOption: 'No Backer', quantity: 1 },
  });
  console.log(`${label}: specPatch=`, result.specPatch, 'needsRerender=', result.needsRerender);
}

async function main() {
  // GPT often wraps JSON responses in markdown code fences
  await run('with ```json fence', '```json\n{"specPatch":{"faceColor":"Blue"},"needsRerender":true,"replyMessage":"ok"}\n```');
  // malformed JSON -> should fall back gracefully, not crash
  await run('malformed JSON', 'Sorry, I cannot parse that instruction.');
}
main().catch((e) => { console.error('❌', e); process.exit(1); });
