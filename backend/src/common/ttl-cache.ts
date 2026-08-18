/**
 * Generic in-memory TTL cache with a max-size eviction cap. Extracted out of
 * ContextCacheService so the same simple Map-based primitive can back more
 * than one cache (revision results, initial render results, ...) without
 * duplicating the get/set/evict/expiry logic.
 *
 * Deliberately in-process (not Redis): fine for a single backend instance.
 * If this ever runs as more than one instance, swap the Map for a Redis
 * client behind this same get/set/size shape — call sites don't need to
 * change. See CACHING.md for the concrete swap-in.
 */
export class TtlCache<T> {
  private store = new Map<string, { value: T; cachedAt: number }>();

  constructor(private readonly ttlMs: number, private readonly maxEntries: number) {}

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;

    if (Date.now() - entry.cachedAt > this.ttlMs) {
      this.store.delete(key);
      return null;
    }

    return entry.value;
  }

  set(key: string, value: T): void {
    // Simple cap: evict the oldest entry (Map preserves insertion order) once
    // we'd exceed maxEntries, so the cache can't grow unbounded over a long
    // uptime.
    if (!this.store.has(key) && this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }

    this.store.set(key, { value, cachedAt: Date.now() });
  }

  size(): number {
    return this.store.size;
  }
}
