import { ContextCacheService } from '../src/common/context-cache.service';

async function main() {
  console.log('=== Basic hit/miss ===');
  const cache = new ContextCacheService(60_000, 500);
  const spec = { faceColor: 'Black' };

  const miss1 = cache.get('design-1', spec, 'ganti warna jadi merah');
  console.log(miss1 === null ? '✅ miss on empty cache' : '❌ FAIL');

  cache.set('design-1', spec, 'ganti warna jadi merah', {
    specPatch: { faceColor: 'Red' },
    needsRerender: true,
    replyMessage: 'ok',
  });
  const hit1 = cache.get('design-1', spec, 'ganti warna jadi merah');
  console.log(hit1?.replyMessage === 'ok' ? '✅ hit after set' : '❌ FAIL');

  console.log('\n=== Normalization (case/whitespace insensitive) ===');
  const hit2 = cache.get('design-1', spec, '  GANTI warna   JADI merah  ');
  console.log(hit2?.replyMessage === 'ok' ? '✅ hit despite different casing/whitespace' : '❌ FAIL');

  console.log('\n=== Different instruction -> miss ===');
  const miss2 = cache.get('design-1', spec, 'ganti warna jadi biru');
  console.log(miss2 === null ? '✅ miss for a different instruction' : '❌ FAIL');

  console.log('\n=== Different design -> miss (cache is per-design) ===');
  const miss3 = cache.get('design-2', spec, 'ganti warna jadi merah');
  console.log(miss3 === null ? '✅ miss for a different designId' : '❌ FAIL');

  console.log('\n=== Different spec state -> miss (correctness-critical!) ===');
  const differentSpec = { faceColor: 'Blue' }; // design has since changed
  const miss4 = cache.get('design-1', differentSpec, 'ganti warna jadi merah');
  console.log(
    miss4 === null
      ? '✅ miss when spec snapshot differs (prevents serving a stale/wrong cached image)'
      : '❌ FAIL: would have served a stale result',
  );

  console.log('\n=== TTL expiry ===');
  const shortTtlCache = new ContextCacheService(50, 500); // 50ms TTL
  shortTtlCache.set('design-1', spec, 'test', { specPatch: {}, needsRerender: false, replyMessage: 'fresh' });
  const freshHit = shortTtlCache.get('design-1', spec, 'test');
  console.log(freshHit?.replyMessage === 'fresh' ? '✅ hit before TTL expires' : '❌ FAIL');
  await new Promise((r) => setTimeout(r, 80));
  const expiredMiss = shortTtlCache.get('design-1', spec, 'test');
  console.log(expiredMiss === null ? '✅ miss after TTL expires' : '❌ FAIL');

  console.log('\n=== Eviction at capacity ===');
  const smallCache = new ContextCacheService(60_000, 3);
  smallCache.set('d', spec, 'instr-1', { specPatch: {}, needsRerender: false, replyMessage: '1' });
  smallCache.set('d', spec, 'instr-2', { specPatch: {}, needsRerender: false, replyMessage: '2' });
  smallCache.set('d', spec, 'instr-3', { specPatch: {}, needsRerender: false, replyMessage: '3' });
  console.log(smallCache.size() === 3 ? '✅ size=3 after 3 sets (cap=3)' : `❌ FAIL: size=${smallCache.size()}`);
  smallCache.set('d', spec, 'instr-4', { specPatch: {}, needsRerender: false, replyMessage: '4' }); // should evict instr-1
  console.log(smallCache.size() === 3 ? '✅ size stays 3 after exceeding cap (oldest evicted)' : `❌ FAIL: size=${smallCache.size()}`);
  const evicted = smallCache.get('d', spec, 'instr-1');
  console.log(evicted === null ? '✅ oldest entry (instr-1) was evicted' : '❌ FAIL: instr-1 still present');
  const stillThere = smallCache.get('d', spec, 'instr-4');
  console.log(stillThere?.replyMessage === '4' ? '✅ newest entry (instr-4) is present' : '❌ FAIL');
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
