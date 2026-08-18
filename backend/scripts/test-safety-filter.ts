import { buildRevisionGraph } from '../src/revision/revision.graph';
import { ImageGenProvider } from '../src/common/image-gen-provider.interface';

const calls = { chatModel: false, imageGen: false };

const trackingImageProvider: ImageGenProvider = {
  async generateImage() {
    calls.imageGen = true;
    return { buffer: Buffer.from('IMG'), contentType: 'image/png' };
  },
  async editImage() {
    calls.imageGen = true;
    return { buffer: Buffer.from('IMG'), contentType: 'image/png' };
  },
};

const trackingChatModel = {
  async invoke() {
    calls.chatModel = true;
    return { content: JSON.stringify({ specPatch: {}, needsRerender: false, replyMessage: 'ok' }) } as any;
  },
};

const baseSpec = {
  channelLetterType: 'Faux Neon',
  faceColor: 'Per Logo',
  faceColorTreatment: 'Per Logo',
  trimCapColor: 'Black',
  returnColor: 'Black',
  returnDepth: '5"',
  installationMethod: 'Flush Mounted',
  backerPanelOption: 'No Backer',
  quantity: 1,
};

const baseInput = {
  relevantHistory: [],
  design: { logoText: 'TEST', widthInches: 100, heightInches: 19.25 },
  wall: { name: 'Beige Stucco Wall' },
  spec: baseSpec,
};

async function main() {
  // Scenario A: moderation flags the instruction -> should short-circuit to
  // blocked_reply WITHOUT ever calling the chat model or image gen.
  calls.chatModel = false;
  calls.imageGen = false;
  const flaggedModeration = async () => ({ flagged: true, categories: ['violence'] });
  const graphA = buildRevisionGraph(trackingImageProvider, trackingChatModel as any, flaggedModeration);
  const resultA = await graphA.invoke({ ...baseInput, instruction: 'some harmful instruction' });

  console.log('=== Scenario A: flagged by moderation ===');
  console.log('replyMessage:', resultA.replyMessage);
  console.log('calls after A:', JSON.stringify(calls));
  const callsAfterA = { ...calls };

  // Scenario B: moderation allows -> proceeds normally to interpret_instruction
  calls.chatModel = false;
  calls.imageGen = false;
  const allowModeration = async () => ({ flagged: false, categories: [] });
  const graphB = buildRevisionGraph(trackingImageProvider, trackingChatModel as any, allowModeration);
  const resultB = await graphB.invoke({ ...baseInput, instruction: 'ganti warna jadi biru' });

  console.log('\n=== Scenario B: allowed by moderation ===');
  console.log('replyMessage:', resultB.replyMessage);
  console.log('calls after B:', JSON.stringify(calls));
  const callsAfterB = { ...calls };

  const checks = [
    ['A: flagged -> replyMessage is the blocked message', resultA.replyMessage.includes('kebijakan konten')],
    ['A: flagged -> chat model NEVER called', callsAfterA.chatModel === false],
    ['A: flagged -> image gen NEVER called', callsAfterA.imageGen === false],
    ['A: flagged -> no spec change', Object.keys(resultA.specPatch ?? {}).length === 0],
    ['B: allowed -> chat model WAS called', callsAfterB.chatModel === true],
    ['B: allowed -> replyMessage is NOT the blocked message', resultB.replyMessage === 'ok'],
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
