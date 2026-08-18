import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmbeddingService } from '../common/embedding.service';

export type ChatRole = 'USER' | 'AGENT';

export interface StoredChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: Date;
}

/**
 * Prisma's client doesn't have first-class support for the pgvector column
 * (declared as `Unsupported("vector(1536)")` in schema.prisma), so reads/
 * writes of the embedding + similarity search go through raw SQL here.
 */
@Injectable()
export class ChatMemoryRepository {
  constructor(private prisma: PrismaService, private embeddings: EmbeddingService) {}

  async saveMessage(designId: string, role: ChatRole, content: string): Promise<StoredChatMessage> {
    const embedding = await this.embeddings.embed(content);
    const vectorLiteral = this.embeddings.toSqlVector(embedding);

    const rows = await this.prisma.$queryRawUnsafe<StoredChatMessage[]>(
      `INSERT INTO "ChatMessage" (id, "designId", role, content, embedding, "createdAt")
       VALUES (gen_random_uuid(), $1, $2::"ChatRole", $3, $4::vector, now())
       RETURNING id, role, content, "createdAt"`,
      designId,
      role,
      content,
      vectorLiteral,
    );
    return rows[0];
  }

  /**
   * RAG retrieval for the revision agent: finds the messages in this design's
   * history that are semantically closest to the new instruction, so the
   * agent has relevant context even in a long chat (not just the last N turns).
   */
  async findRelevantHistory(designId: string, queryText: string, limit = 6): Promise<StoredChatMessage[]> {
    const queryEmbedding = await this.embeddings.embed(queryText);
    const vectorLiteral = this.embeddings.toSqlVector(queryEmbedding);

    return this.prisma.$queryRawUnsafe<StoredChatMessage[]>(
      `SELECT id, role, content, "createdAt"
       FROM "ChatMessage"
       WHERE "designId" = $1 AND embedding IS NOT NULL
       ORDER BY embedding <=> $2::vector
       LIMIT $3`,
      designId,
      vectorLiteral,
      limit,
    );
  }
}
