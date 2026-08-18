/**
 * Resilience primitives for calls to external services (OpenAI, etc).
 * Composable so any call site can opt into timeout + retry + circuit
 * breaking without duplicating the plumbing.
 */

export class CircuitOpenError extends Error {
  constructor(label: string) {
    super(`Circuit breaker open for "${label}" — too many recent failures, refusing to call it for now.`);
    this.name = 'CircuitOpenError';
  }
}

export type CircuitState = 'closed' | 'open' | 'half-open';

/**
 * Simple 3-state circuit breaker (closed -> open -> half-open -> closed).
 * Opens after `threshold` consecutive failures; after `cooldownMs`, allows
 * one trial call through (half-open) — a success closes it again, a
 * failure re-opens it and resets the cooldown.
 */
export class CircuitBreaker {
  private failureCount = 0;
  private state: CircuitState = 'closed';
  private nextAttemptAt = 0;

  constructor(private readonly threshold = 3, private readonly cooldownMs = 30_000, private readonly label = 'operation') {}

  canAttempt(): boolean {
    if (this.state !== 'open') return true;
    if (Date.now() >= this.nextAttemptAt) {
      this.state = 'half-open';
      return true;
    }
    return false;
  }

  onSuccess(): void {
    this.failureCount = 0;
    this.state = 'closed';
  }

  onFailure(): void {
    this.failureCount++;
    if (this.failureCount >= this.threshold) {
      this.state = 'open';
      this.nextAttemptAt = Date.now() + this.cooldownMs;
    }
  }

  getState(): CircuitState {
    return this.state;
  }
}

export async function withTimeout<T>(fn: () => Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([fn(), timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { retries: number; baseDelayMs: number; label: string; shouldRetry?: (err: unknown) => boolean },
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const retryable = opts.shouldRetry ? opts.shouldRetry(err) : true;
      if (attempt < opts.retries && retryable) {
        const delay = opts.baseDelayMs * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        break;
      }
    }
  }
  throw lastError;
}

/**
 * Default retryability heuristic for OpenAI SDK errors: retry on timeouts,
 * network errors, rate limits (429), and server errors (5xx). Don't retry
 * on 4xx client errors (bad request, invalid API key, content policy
 * violation, etc.) since retrying won't change the outcome.
 */
export function isRetryableOpenAiError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === undefined) return true; // network error / timeout — assume transient
  if (status === 429) return true;
  if (status >= 500) return true;
  return false;
}

/**
 * Combines timeout + retry (with exponential backoff) + circuit breaker.
 * The breaker is passed in (not created here) so callers share one breaker
 * instance across many calls of the same operation type.
 */
export async function withResilience<T>(
  fn: () => Promise<T>,
  opts: {
    breaker: CircuitBreaker;
    timeoutMs: number;
    retries: number;
    baseDelayMs: number;
    label: string;
    shouldRetry?: (err: unknown) => boolean;
  },
): Promise<T> {
  if (!opts.breaker.canAttempt()) {
    throw new CircuitOpenError(opts.label);
  }
  try {
    const result = await withRetry(() => withTimeout(fn, opts.timeoutMs, opts.label), {
      retries: opts.retries,
      baseDelayMs: opts.baseDelayMs,
      label: opts.label,
      shouldRetry: opts.shouldRetry,
    });
    opts.breaker.onSuccess();
    return result;
  } catch (err) {
    opts.breaker.onFailure();
    throw err;
  }
}
