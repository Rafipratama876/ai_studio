// Standalone test: exercises the exact raw SQL used in
// src/revision/chat-memory.repository.ts against a real Postgres+pgvector,
// bypassing Prisma Client (which can't run in this sandbox).
import { Client } from 'pg';

function fakeEmbedding(seed: number): number[] {
  // 1536-dim fake embedding, deterministic per seed so similarity is testable
  return Array.from({ length: 1536 }, (_, i) => Math.sin(seed + i) * 0.1);
}
function toSqlVector(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

async function main() {
  const client = new Client({ connectionString: 'postgresql://postgres:postgres@localhost:5432/ai_channel_letters' });
  await client.connect();

  // 1. Create a Design + SignSpec (FK target for ChatMessage) — minimal insert
  const designRes = await client.query(
    `INSERT INTO "Design" (name, "logoText") VALUES ('Test Design', 'TEST') RETURNING id`,
  );
  const designId = designRes.rows[0].id;
  console.log('Created design:', designId);

  // 2. Insert ChatMessages using the EXACT query from ChatMemoryRepository.saveMessage
  const messages = [
    { role: 'USER', content: 'Ganti warna face jadi merah', seed: 1 },
    { role: 'AGENT', content: 'Oke, face color sudah diganti ke merah.', seed: 2 },
    { role: 'USER', content: 'Return depth-nya jadi 3 inci ya', seed: 3 },
    { role: 'AGENT', content: 'Return depth sudah diupdate jadi 3 inci.', seed: 4 },
  ];
  const inserted: { id: string; role: string; content: string }[] = [];
  for (const m of messages) {
    const vectorLiteral = toSqlVector(fakeEmbedding(m.seed));
    const result = await client.query(
      `INSERT INTO "ChatMessage" (id, "designId", role, content, embedding, "createdAt")
       VALUES (gen_random_uuid(), $1, $2::"ChatRole", $3, $4::vector, now())
       RETURNING id, role, content, "createdAt"`,
      [designId, m.role, m.content, vectorLiteral],
    );
    inserted.push(result.rows[0]);
    console.log(`Inserted [${m.role}]:`, result.rows[0].content);
  }

  // 3. Similarity search using the EXACT query from findRelevantHistory
  //    Query with an embedding close to seed=1 ("ganti warna face jadi merah")
  const queryVector = toSqlVector(fakeEmbedding(1.05));
  const relevant = await client.query(
    `SELECT id, role, content, "createdAt"
     FROM "ChatMessage"
     WHERE "designId" = $1 AND embedding IS NOT NULL
     ORDER BY embedding <=> $2::vector
     LIMIT $3`,
    [designId, queryVector, 3],
  );
  console.log('\nTop 3 relevant messages for a query close to seed=1:');
  relevant.rows.forEach((r: any, i: number) => console.log(`  ${i + 1}. [${r.role}] ${r.content}`));

  const topMatch = relevant.rows[0];
  const ok = topMatch.content === 'Ganti warna face jadi merah';
  console.log(ok ? '\n✅ PASS: closest match is the semantically nearest message.' : '\n❌ FAIL: unexpected top match.');

  // Cleanup
  await client.query(`DELETE FROM "Design" WHERE id = $1`, [designId]); // cascades
  await client.end();
}

main().catch((e) => {
  console.error('❌ ERROR:', e);
  process.exit(1);
});
