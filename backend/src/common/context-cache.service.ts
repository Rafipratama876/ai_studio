import { TtlCache } from './ttl-cache';

/**
 * Context Cache: reuses a previous revision result when the same design gets
 * the exact same instruction while its spec is in the exact same state.
 * Keying on the spec snapshot (not just designId+instruction) means the
 * cache can never serve a stale answer if the design has moved on since —
 * an identical instruction against a *different* spec state is correctly
 * treated as a cache miss.
 */

export interface CachedRevisionResult {
  specPatch: Record<string, unknown>;
  needsRerender: boolean;
  replyMessage: string;
  dayImage?: { buffer: Buffer; contentType: string };
  nightImage?: { buffer: Buffer; contentType: string };
}

export class ContextCacheService {
  private cache: TtlCache<CachedRevisionResult>;

  constructor(ttlMs = 60 * 60 * 1000, maxEntries = 500) {
    this.cache = new TtlCache(ttlMs, maxEntries);
  }

  private buildKey(designId: string, specSnapshot: unknown, instruction: string): string {
    const normalizedInstruction = instruction.trim().toLowerCase().replace(/\s+/g, ' ');
    const specHash = JSON.stringify(specSnapshot);
    return `${designId}::${specHash}::${normalizedInstruction}`;
  }

  get(designId: string, specSnapshot: unknown, instruction: string): CachedRevisionResult | null {
    return this.cache.get(this.buildKey(designId, specSnapshot, instruction));
  }

  set(designId: string, specSnapshot: unknown, instruction: string, result: CachedRevisionResult): void {
    this.cache.set(this.buildKey(designId, specSnapshot, instruction), result);
  }

  size(): number {
    return this.cache.size();
  }
}
