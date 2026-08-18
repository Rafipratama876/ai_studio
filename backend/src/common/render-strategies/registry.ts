import { ImageGenProvider } from '../image-gen-provider.interface';
import { createWallCompositeStrategy } from './wall-composite';
import { RenderStrategy } from './types';

/**
 * Registered render strategies, keyed by ProductType.renderStrategy. A
 * product whose renderStrategy isn't in here (e.g. Channel Letters, which
 * still runs its own dedicated RenderService/render.graph.ts, or a
 * not-yet-built strategy like "document-generation") simply isn't served by
 * the generic engine -- see GenericRenderService.
 */
export function buildRenderStrategyRegistry(imageProvider: ImageGenProvider): Record<string, RenderStrategy> {
  return {
    'wall-composite': createWallCompositeStrategy(imageProvider),
  };
}
