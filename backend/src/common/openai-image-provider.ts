import { Injectable } from '@nestjs/common';
import OpenAI, { toFile } from 'openai';
import { ImageGenProvider } from './image-gen-provider.interface';
import { CircuitBreaker, isRetryableOpenAiError, withResilience } from './resilience';

// gpt-image-1 generate calls usually land in 20-40s, but image-EDIT calls
// (base image + prompt, e.g. compositing onto an uploaded wall photo) run
// noticeably slower and can legitimately take 60-90s+ at 1536x1024, so they
// get their own, longer budget. Both are overridable via env for tuning
// without a code change.
const GENERATE_TIMEOUT_MS = Number(process.env.OPENAI_IMAGE_GENERATE_TIMEOUT_MS) || 90_000;
const EDIT_TIMEOUT_MS = Number(process.env.OPENAI_IMAGE_EDIT_TIMEOUT_MS) || 120_000;
const RETRIES = 2;
const BASE_DELAY_MS = 1_000;

// gpt-image-1's "auto" quality (the API default when unset) tends to pick
// high-effort generation, which is the single biggest lever on latency —
// "medium" is noticeably faster (often ~2x) for a modest, usually-acceptable
// drop in fine detail, which is fine for day/night proofs. Override with
// OPENAI_IMAGE_QUALITY=high (or "auto") if renders need to look sharper,
// e.g. right before a client-facing export.
type ImageQuality = 'low' | 'medium' | 'high' | 'auto';
const QUALITY = (process.env.OPENAI_IMAGE_QUALITY as ImageQuality | undefined) ?? 'medium';

@Injectable()
export class OpenAiImageProvider implements ImageGenProvider {
  private client: OpenAI;
  private model: string;

  // Separate breakers for generate vs edit: an outage on one OpenAI
  // endpoint shouldn't trip the other. Shared across all calls made through
  // this provider instance (the provider is constructed once and reused).
  private generateBreaker = new CircuitBreaker(3, 30_000, 'OpenAI image generate');
  private editBreaker = new CircuitBreaker(3, 30_000, 'OpenAI image edit');

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.model = process.env.OPENAI_IMAGE_MODEL ?? 'gpt-image-1';
  }

  async generateImage(prompt: string, opts?: { size?: '1024x1024' | '1536x1024' | '1024x1536' }) {
    return withResilience(
      async () => {
        const result = await this.client.images.generate({
          model: this.model,
          prompt,
          size: opts?.size ?? '1536x1024',
          quality: QUALITY,
          n: 1,
        });

        const b64 = result.data?.[0]?.b64_json;
        if (!b64) throw new Error('OpenAI image generation returned no image data.');

        return { buffer: Buffer.from(b64, 'base64'), contentType: 'image/png' };
      },
      { breaker: this.generateBreaker, timeoutMs: GENERATE_TIMEOUT_MS, retries: RETRIES, baseDelayMs: BASE_DELAY_MS, label: 'OpenAI image generate', shouldRetry: isRetryableOpenAiError },
    );
  }

  async editImage(
    baseImage: Buffer,
    prompt: string,
    opts?: { size?: '1024x1024' | '1536x1024' | '1024x1536'; referenceImages?: Buffer[] },
  ) {
    return withResilience(
      async () => {
        // gpt-image-1 accepts an array of input images for an edit call — the
        // wall photo first (what actually gets edited/returned), then any
        // reference images (e.g. the client's logo file) the prompt can point
        // at by position ("the second image is the logo design...").
        const allImages = [baseImage, ...(opts?.referenceImages ?? [])];
        const files = await Promise.all(
          allImages.map((buf, i) => toFile(buf, i === 0 ? 'wall.png' : `reference-${i}.png`, { type: 'image/png' })),
        );
        const result = await this.client.images.edit({
          model: this.model,
          image: files.length > 1 ? files : files[0],
          prompt,
          size: opts?.size ?? '1536x1024',
          quality: QUALITY,
          n: 1,
        });

        const b64 = result.data?.[0]?.b64_json;
        if (!b64) throw new Error('OpenAI image edit returned no image data.');

        return { buffer: Buffer.from(b64, 'base64'), contentType: 'image/png' };
      },
      { breaker: this.editBreaker, timeoutMs: EDIT_TIMEOUT_MS, retries: RETRIES, baseDelayMs: BASE_DELAY_MS, label: 'OpenAI image edit', shouldRetry: isRetryableOpenAiError },
    );
  }
}
