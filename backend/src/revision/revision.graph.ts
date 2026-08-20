import { Annotation, StateGraph } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { ImageGenProvider } from '../common/image-gen-provider.interface';
import { buildEditPrompts, buildRevisionEditPrompt } from '../common/prompt-builder';
import { ModerationChecker, OpenAiModerationChecker } from '../common/moderation.service';
import { CircuitBreaker, isRetryableOpenAiError, withResilience } from '../common/resilience';
import { CachedRevisionResult, ContextCacheService } from '../common/context-cache.service';

export interface SpecSnapshot {
  channelLetterType: string;
  faceColor: string;
  faceColorTreatment: string;
  faceColorTreatmentCustomDetail?: string | null;
  trimCapColor: string;
  returnColor: string;
  returnDepth: string;
  returnDepthCustomDetail?: string | null;
  installationMethod: string;
  installationMethodCustomDetail?: string | null;
  backerPanelOption: string;
  backerPanelCustomDetail?: string | null;
  backerPanelColor?: string | null;
  quantity: number;
}

const RevisionState = Annotation.Root({
  // Inputs
  designId: Annotation<string>(),
  instruction: Annotation<string>(),
  relevantHistory: Annotation<{ role: string; content: string }[]>(),
  design: Annotation<{
    logoText?: string | null;
    widthInches?: number | null;
    heightInches?: number | null;
    positionX?: number | null;
    positionY?: number | null;
    scale?: number | null;
  }>(),
  wall: Annotation<{ name: string; description?: string | null }>(),
  // The actual wall photo bytes (upload or preset reference) and, if the
  // client uploaded one, their logo/text file -- see render.graph.ts for why
  // regeneration is always an image EDIT grounded in these real photos.
  wallImage: Annotation<Buffer>(),
  logoImage: Annotation<Buffer | undefined>(),
  // The most recent render's day/night bytes, if one exists -- when present,
  // regenerate_render edits THESE photos (an anchored, minimal diff) instead
  // of re-describing the whole sign against the bare wallImage from scratch.
  // See buildRevisionEditPrompt's comment for why that matters.
  previousDayImage: Annotation<Buffer | undefined>(),
  previousNightImage: Annotation<Buffer | undefined>(),
  spec: Annotation<SpecSnapshot>(),

  // Produced along the way
  servedFromCache: Annotation<boolean>(),
  moderationFlagged: Annotation<boolean>(),
  moderationCategories: Annotation<string[]>(),
  specPatch: Annotation<Partial<SpecSnapshot>>(),
  needsRerender: Annotation<boolean>(),
  dayImage: Annotation<{ buffer: Buffer; contentType: string } | undefined>(),
  nightImage: Annotation<{ buffer: Buffer; contentType: string } | undefined>(),
  replyMessage: Annotation<string>(),
});

type RevisionStateType = typeof RevisionState.State;

const INTERPRET_SYSTEM_PROMPT = `You are a sign-design assistant. The user is revising a channel-letter
sign proof through chat. Given their instruction and the current spec, decide what changes.

Respond ONLY with JSON of this shape:
{
  "specPatch": { <only the SignSpec fields that should change, using the same field names> },
  "needsRerender": <true if the visual appearance changes (color, letter type, return depth, installation/mounting method, etc.), false if it's a non-visual change (e.g. quantity) or just a question>,
  "replyMessage": "<one short, friendly sentence confirming what you changed, or answering the question>"
}

Valid SignSpec fields: channelLetterType, faceColor, faceColorTreatment, faceColorTreatmentCustomDetail,
trimCapColor, returnColor, returnDepth, returnDepthCustomDetail, installationMethod, installationMethodCustomDetail,
backerPanelOption, backerPanelCustomDetail, backerPanelColor, quantity. faceColorTreatmentCustomDetail,
returnDepthCustomDetail, installationMethodCustomDetail, and backerPanelCustomDetail only apply when their
paired option is set to "Custom" -- set both together, never one without the other.
If the instruction doesn't require any spec change, return an empty specPatch and needsRerender: false.`;

const BLOCKED_REPLY_MESSAGE =
  'Maaf, permintaan ini tidak bisa saya proses karena terdeteksi melanggar kebijakan konten. Coba ajukan permintaan lain seputar desain sign.';

export function buildRevisionGraph(
  imageProvider: ImageGenProvider,
  chatModel?: Pick<ChatOpenAI, 'invoke'>,
  moderationChecker?: ModerationChecker,
  contextCache?: ContextCacheService,
) {
  const model =
    chatModel ??
    new ChatOpenAI({
      model: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini',
      temperature: 0,
    });

  const moderate = moderationChecker ?? new OpenAiModerationChecker().check;
  const cache = contextCache ?? new ContextCacheService();

  // Shared across every interpret_instruction call made through this
  // compiled graph instance (the graph is built once and reused per request).
  const chatModelBreaker = new CircuitBreaker(3, 30_000, 'OpenAI chat model');

  const graph = new StateGraph(RevisionState)
    .addNode('context_cache_check', (state: RevisionStateType) => {
      const cached = cache.get(state.designId, state.spec, state.instruction);
      if (!cached) return { servedFromCache: false };
      return {
        servedFromCache: true,
        specPatch: cached.specPatch,
        needsRerender: cached.needsRerender,
        replyMessage: cached.replyMessage,
        dayImage: cached.dayImage,
        nightImage: cached.nightImage,
      };
    })
    .addNode('safety_filter', async (state: RevisionStateType) => {
      const result = await moderate(state.instruction);
      return { moderationFlagged: result.flagged, moderationCategories: result.categories };
    })
    .addNode('blocked_reply', () => ({
      specPatch: {},
      needsRerender: false,
      replyMessage: BLOCKED_REPLY_MESSAGE,
    }))
    .addNode('interpret_instruction', async (state: RevisionStateType) => {
      const historyText = state.relevantHistory
        .map((m) => `${m.role}: ${m.content}`)
        .join('\n');

      const response = await withResilience(
        () =>
          model.invoke([
            { role: 'system', content: INTERPRET_SYSTEM_PROMPT },
            {
              role: 'user',
              content: `Current spec: ${JSON.stringify(state.spec)}\n\nRelevant prior chat:\n${historyText}\n\nNew instruction: "${state.instruction}"`,
            },
          ]),
        {
          breaker: chatModelBreaker,
          timeoutMs: 30_000,
          retries: 2,
          baseDelayMs: 1_000,
          label: 'OpenAI chat model',
          shouldRetry: isRetryableOpenAiError,
        },
      );

      const raw = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
      const cleaned = raw.replace(/```json|```/g, '').trim();

      let parsed: { specPatch?: Partial<SpecSnapshot>; needsRerender?: boolean; replyMessage?: string };
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = { specPatch: {}, needsRerender: false, replyMessage: raw };
      }

      return {
        specPatch: parsed.specPatch ?? {},
        needsRerender: !!parsed.needsRerender,
        replyMessage: parsed.replyMessage ?? 'Perubahan sudah dicatat.',
      };
    })
    .addNode('regenerate_render', async (state: RevisionStateType) => {
      // Anchored path: an existing rendered proof to edit -- describe only
      // the delta and let the model touch as little else as possible. No
      // logo reference image here; the letters in the existing photo are
      // already correct, so re-attaching it would just invite the model to
      // re-draw them from scratch again.
      if (state.previousDayImage && state.previousNightImage) {
        const revisionPrompt = buildRevisionEditPrompt(state.specPatch);
        const [dayImage, nightImage] = await Promise.all([
          imageProvider.editImage(state.previousDayImage, revisionPrompt),
          imageProvider.editImage(state.previousNightImage, revisionPrompt),
        ]);
        return { dayImage, nightImage };
      }

      // Fallback (no prior render, e.g. defensive/first-ever revision):
      // full regeneration against the bare wall photo, same as render.graph.ts.
      const mergedSpec = { ...state.spec, ...state.specPatch };
      const { dayPrompt, nightPrompt } = buildEditPrompts(state.design, mergedSpec, {
        hasLogoImage: !!state.logoImage,
        wall: state.wall,
      });
      const referenceImages = state.logoImage ? [state.logoImage] : undefined;
      const [dayImage, nightImage] = await Promise.all([
        imageProvider.editImage(state.wallImage, dayPrompt, { referenceImages }),
        imageProvider.editImage(state.wallImage, nightPrompt, { referenceImages }),
      ]);
      return { dayImage, nightImage };
    })
    .addNode('store_cache', (state: RevisionStateType) => {
      // Cache the outcome (including a blocked-content verdict, so a
      // repeated bad instruction doesn't even cost another moderation call)
      // keyed on the spec state it was computed against.
      const entry: CachedRevisionResult = {
        specPatch: state.specPatch,
        needsRerender: state.needsRerender,
        replyMessage: state.replyMessage,
        dayImage: state.dayImage,
        nightImage: state.nightImage,
      };
      cache.set(state.designId, state.spec, state.instruction, entry);
      return {};
    })
    .addEdge('__start__', 'context_cache_check')
    .addConditionalEdges('context_cache_check', (state: RevisionStateType) =>
      state.servedFromCache ? '__end__' : 'safety_filter',
    )
    .addConditionalEdges('safety_filter', (state: RevisionStateType) =>
      state.moderationFlagged ? 'blocked_reply' : 'interpret_instruction',
    )
    .addEdge('blocked_reply', 'store_cache')
    .addConditionalEdges('interpret_instruction', (state: RevisionStateType) =>
      state.needsRerender ? 'regenerate_render' : 'store_cache',
    )
    .addEdge('regenerate_render', 'store_cache')
    .addEdge('store_cache', '__end__');

  return graph.compile();
}
