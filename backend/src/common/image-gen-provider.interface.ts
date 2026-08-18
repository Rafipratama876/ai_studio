/**
 * Abstraction over "generate an image from a text prompt" so the concrete
 * provider (OpenAI, Gemini, Replicate, ...) can be swapped without touching
 * the LangGraph render/revision graphs. Only OpenAI is implemented for now.
 */
export interface ImageGenProvider {
  /**
   * Generate an image and return raw bytes (PNG) plus a content type.
   */
  generateImage(prompt: string, opts?: { size?: '1024x1024' | '1536x1024' | '1024x1536' }): Promise<{
    buffer: Buffer;
    contentType: string;
  }>;

  /**
   * Image-to-image edit: the render is composited onto the ACTUAL wall photo
   * (upload or preset reference), rather than an AI reinterpretation of "a
   * wall" from a text description alone.
   *
   * `referenceImages` are extra input images beyond the base (e.g. the
   * client's uploaded logo/text design) — gpt-image-1 accepts multiple input
   * images per edit call, so the prompt can point at "the second image" and
   * ask the model to replicate it rather than invent typography from scratch.
   */
  editImage(
    baseImage: Buffer,
    prompt: string,
    opts?: { size?: '1024x1024' | '1536x1024' | '1024x1536'; referenceImages?: Buffer[] },
  ): Promise<{ buffer: Buffer; contentType: string }>;
}

export const IMAGE_GEN_PROVIDER = 'IMAGE_GEN_PROVIDER';
