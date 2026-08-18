import { TtlCache } from './ttl-cache';

/**
 * Caches the OpenAI image-gen result for the INITIAL render (RenderService,
 * not the chat revision flow -- see ContextCacheService for that one) keyed
 * on everything that actually affects the visual output: wall reference,
 * logo, position, dimensions, and the visible spec fields (see
 * prompt-builder.ts's buildEditPrompts for exactly which fields feed the
 * prompt). Non-visual spec fields (installationMethod, quantity, ...) are
 * deliberately excluded from the key -- changing only those shouldn't miss
 * the cache since they don't affect the image at all.
 *
 * Real-world payoff: an accidental double-click on "Generate Render", a
 * retry after a dropped connection, or re-running the same design during
 * QA/testing all skip the OpenAI call entirely on a hit -- this is the one
 * place in the app where the exact same expensive image-gen call is most
 * likely to happen twice in a row unintentionally.
 */

export interface CachedRenderResult {
  dayImage: { buffer: Buffer; contentType: string };
  nightImage: { buffer: Buffer; contentType: string };
  dayPrompt: string;
}

export interface RenderCacheKeyInput {
  designId: string;
  wallPresetId: string | null;
  customWallImageUrl: string | null;
  logoUrl: string | null;
  logoText: string | null;
  widthInches: number | null;
  heightInches: number | null;
  positionX: number | null;
  positionY: number | null;
  scale: number | null;
  spec: {
    channelLetterType: string;
    faceColor: string;
    faceColorTreatment: string;
    trimCapColor: string;
    returnColor: string;
    returnDepth: string;
  };
}

export class RenderCacheService {
  private cache: TtlCache<CachedRenderResult>;

  constructor(ttlMs = 60 * 60 * 1000, maxEntries = 200) {
    this.cache = new TtlCache(ttlMs, maxEntries);
  }

  private buildKey(input: RenderCacheKeyInput): string {
    // Stable key: every field is explicitly listed (rather than
    // JSON.stringify(input) directly) so key shape doesn't silently drift if
    // RenderCacheKeyInput's field order ever changes.
    return JSON.stringify([
      input.designId,
      input.wallPresetId,
      input.customWallImageUrl,
      input.logoUrl,
      input.logoText,
      input.widthInches,
      input.heightInches,
      input.positionX,
      input.positionY,
      input.scale,
      input.spec.channelLetterType,
      input.spec.faceColor,
      input.spec.faceColorTreatment,
      input.spec.trimCapColor,
      input.spec.returnColor,
      input.spec.returnDepth,
    ]);
  }

  get(input: RenderCacheKeyInput): CachedRenderResult | null {
    return this.cache.get(this.buildKey(input));
  }

  set(input: RenderCacheKeyInput, result: CachedRenderResult): void {
    this.cache.set(this.buildKey(input), result);
  }

  size(): number {
    return this.cache.size();
  }
}
