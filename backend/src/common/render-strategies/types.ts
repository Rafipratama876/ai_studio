import { PositionedDesignLike } from '../prompt-placement';
import { PromptTemplate } from '../product-types/spec-schema';

export interface RenderStrategyInput {
  productSlug: string;
  promptTemplate: PromptTemplate;
  design: PositionedDesignLike & { logoText?: string | null };
  specJson: Record<string, unknown>;
  /** Keyed by ProductType.referenceImageSlots' `key` (e.g. "base", "logo"). */
  referenceImages: Record<string, Buffer>;
}

export interface RenderStrategyResult {
  dayImage: { buffer: Buffer; contentType: string };
  nightImage: { buffer: Buffer; contentType: string };
  dayPrompt: string;
  nightPrompt: string;
}

export type RenderStrategy = (input: RenderStrategyInput) => Promise<RenderStrategyResult>;
