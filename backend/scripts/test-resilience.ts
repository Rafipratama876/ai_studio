import { CircuitBreaker, CircuitOpenError, withResilience, withRetry, withTimeout } from '../src/common/resilience';

async function testTimeout() {
  console.log('\n=== withTimeout ===');
  // Fast function completes before timeout
  const fast = await withTimeout(() => new Promise((r) => setTimeout(() => r('done'), 10)), 100, 'fast-op');
  console.log(fast === 'done' ? '✅ fast function completes normally' : '❌ FAIL');

  // Slow function exceeds timeout -> should reject
  try {
    await withTimeout(() => new Promise((r) => setTimeout(() => r('done'), 200)), 50, 'slow-op');
    console.log('❌ FAIL: should have timed out');
  } catch (e: any) {
    console.log(e.message.includes('timed out') ? '✅ slow function correctly times out' : '❌ FAIL: wrong error');
  }
}

async function testRetry() {
  console.log('\n=== withRetry ===');
  let attempts = 0;
  // Fails twice, succeeds on 3rd attempt
  const result = await withRetry(
    async () => {
      attempts++;
      if (attempts < 3) throw new Error('transient failure');
      return 'success';
    },
    { retries: 3, baseDelayMs: 5, label: 'flaky-op' },
  );
  console.log(result === 'success' && attempts === 3 ? '✅ retries until success (3 attempts)' : `❌ FAIL: attempts=${attempts}`);

  // Always fails -> exhausts retries and throws
  let alwaysFailAttempts = 0;
  try {
    await withRetry(
      async () => {
        alwaysFailAttempts++;
        throw new Error('permanent failure');
      },
      { retries: 2, baseDelayMs: 5, label: 'always-fails' },
    );
    console.log('❌ FAIL: should have thrown');
  } catch (e: any) {
    const expectedAttempts = 3; // retries=2 means 1 initial + 2 retries = 3 total
    console.log(
      alwaysFailAttempts === expectedAttempts && e.message === 'permanent failure'
        ? `✅ exhausts retries correctly (${alwaysFailAttempts} attempts) and rethrows original error`
        : `❌ FAIL: attempts=${alwaysFailAttempts}`,
    );
  }
}

async function testCircuitBreaker() {
  console.log('\n=== CircuitBreaker ===');
  const breaker = new CircuitBreaker(3, 200, 'test-op'); // opens after 3 failures, 200ms cooldown

  console.log(breaker.canAttempt() && breaker.getState() === 'closed' ? '✅ starts closed' : '❌ FAIL');

  breaker.onFailure();
  breaker.onFailure();
  console.log(breaker.getState() === 'closed' ? '✅ still closed after 2 failures (threshold=3)' : '❌ FAIL');

  breaker.onFailure(); // 3rd failure -> should open
  console.log(breaker.getState() === 'open' ? '✅ opens after 3rd consecutive failure' : '❌ FAIL');
  console.log(!breaker.canAttempt() ? '✅ canAttempt() is false while open' : '❌ FAIL');

  await new Promise((r) => setTimeout(r, 250)); // wait past cooldown
  const canAttemptAfterCooldown = breaker.canAttempt();
  console.log(
    canAttemptAfterCooldown && breaker.getState() === 'half-open'
      ? '✅ transitions to half-open after cooldown, allows one trial'
      : '❌ FAIL',
  );

  breaker.onSuccess();
  console.log(breaker.getState() === 'closed' ? '✅ success in half-open closes the circuit' : '❌ FAIL');
}

async function testWithResilienceIntegration() {
  console.log('\n=== withResilience (integration) ===');
  const breaker = new CircuitBreaker(2, 100, 'integration-test');

  // First 2 calls fail (each exhausts its own retries=0 for simplicity), breaker should open on 2nd
  for (let i = 0; i < 2; i++) {
    try {
      await withResilience(() => Promise.reject(new Error('boom')), {
        breaker,
        timeoutMs: 1000,
        retries: 0,
        baseDelayMs: 1,
        label: 'integration-test',
      });
    } catch {
      /* expected */
    }
  }
  console.log(breaker.getState() === 'open' ? '✅ breaker opens after threshold failures via withResilience' : '❌ FAIL');

  // Next call should be rejected immediately with CircuitOpenError, WITHOUT even calling fn
  let fnCalled = false;
  try {
    await withResilience(
      async () => {
        fnCalled = true;
        return 'should not reach here';
      },
      { breaker, timeoutMs: 1000, retries: 0, baseDelayMs: 1, label: 'integration-test' },
    );
    console.log('❌ FAIL: should have thrown CircuitOpenError');
  } catch (e) {
    console.log(
      e instanceof CircuitOpenError && !fnCalled
        ? '✅ open circuit rejects immediately without calling the function (fail-fast)'
        : '❌ FAIL',
    );
  }
}

async function main() {
  await testTimeout();
  await testRetry();
  await testCircuitBreaker();
  await testWithResilienceIntegration();
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
