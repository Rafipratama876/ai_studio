import OpenAI from 'openai';
import { CircuitBreaker, isRetryableOpenAiError, withResilience } from './resilience';

export interface ModerationResult {
  flagged: boolean;
  categories: string[];
}

export type ModerationChecker = (text: string) => Promise<ModerationResult>;

/**
 * Wraps OpenAI's Moderation API as the Safety Filter gate in front of the
 * revision chat agent — catches hateful/violent/self-harm/sexual content
 * etc. in user instructions before they ever reach the LLM or image-gen.
 *
 * Deliberately fails OPEN: if the moderation call itself errors out (after
 * retries), we log it and let the message through unflagged rather than
 * blocking every user because a dependency is down. This is a judgment
 * call — flip to fail-closed if your policy requires blocking-by-default
 * on moderation outages.
 */
export class OpenAiModerationChecker {
  private client: OpenAI;
  private breaker = new CircuitBreaker(3, 30_000, 'OpenAI moderation');

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  check: ModerationChecker = async (text: string) => {
    try {
      const result = await withResilience(
        async () => {
          const res = await this.client.moderations.create({ model: 'omni-moderation-latest', input: text });
          return res.results[0];
        },
        {
          breaker: this.breaker,
          timeoutMs: 10_000,
          retries: 1,
          baseDelayMs: 500,
          label: 'OpenAI moderation',
          shouldRetry: isRetryableOpenAiError,
        },
      );

      const categories = Object.entries(result.categories)
        .filter(([, flagged]) => flagged)
        .map(([category]) => category);

      return { flagged: result.flagged, categories };
    } catch (err) {
      console.error('[safety-filter] Moderation check failed, failing OPEN (message allowed through):', err);
      return { flagged: false, categories: [] };
    }
  };
}
