import { Annotation, StateGraph } from '@langchain/langgraph';
import { ImageGenProvider } from '../common/image-gen-provider.interface';
import { buildEditPrompts } from '../common/prompt-builder';

// LangGraph state passed between nodes. Each node reads what it needs and
// returns a partial patch that gets merged into the state.
const RenderState = Annotation.Root({
  design: Annotation<{
    logoText?: string | null;
    widthInches?: number | null;
    heightInches?: number | null;
    positionX?: number | null;
    positionY?: number | null;
    scale?: number | null;
  }>(),
  spec: Annotation<{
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
  }>(),
  wall: Annotation<{ name: string; description?: string | null }>(),
  // The actual wall photo bytes — either the user's uploaded (perspective-
  // corrected) photo, or the selected wall preset's reference photo. Always
  // present (a design can't reach render without one or the other — see
  // RenderService.generate's guard), so every render is an image EDIT
  // grounded in a real photo rather than a text-only reinterpretation.
  wallImage: Annotation<Buffer>(),
  // The client's uploaded logo/text file, if any — passed as a second input
  // image so the model replicates its exact wording/typography instead of
  // inventing its own from the text prompt alone.
  logoImage: Annotation<Buffer | undefined>(),
  dayPrompt: Annotation<string>(),
  nightPrompt: Annotation<string>(),
  dayImage: Annotation<{ buffer: Buffer; contentType: string } | undefined>(),
  nightImage: Annotation<{ buffer: Buffer; contentType: string } | undefined>(),
});

type RenderStateType = typeof RenderState.State;

/**
 * Builds the render graph: build_prompt -> generate_images -> END.
 *
 * Day and night are independent calls (different prompts, same base image),
 * so they fire together with Promise.all instead of chaining — roughly
 * halves wall-clock time versus doing them one after another.
 */
export function buildRenderGraph(imageProvider: ImageGenProvider) {
  const graph = new StateGraph(RenderState)
    .addNode('build_prompt', (state: RenderStateType) => {
      const { dayPrompt, nightPrompt } = buildEditPrompts(state.design, state.spec, {
        hasLogoImage: !!state.logoImage,
        wall: state.wall,
      });
      return { dayPrompt, nightPrompt };
    })
    .addNode('generate_images', async (state: RenderStateType) => {
      const referenceImages = state.logoImage ? [state.logoImage] : undefined;
      const [dayImage, nightImage] = await Promise.all([
        imageProvider.editImage(state.wallImage, state.dayPrompt, { referenceImages }),
        imageProvider.editImage(state.wallImage, state.nightPrompt, { referenceImages }),
      ]);
      return { dayImage, nightImage };
    })
    .addEdge('__start__', 'build_prompt')
    .addEdge('build_prompt', 'generate_images')
    .addEdge('generate_images', '__end__');

  return graph.compile();
}
