import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';

@Injectable()
export class EmbeddingService {
  private client: OpenAI;
  private model: string;

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.model = process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small';
  }

  async embed(text: string): Promise<number[]> {
    const res = await this.client.embeddings.create({ model: this.model, input: text });
    return res.data[0].embedding;
  }

  /** Formats a JS number[] as the literal pgvector expects in raw SQL: '[0.1,0.2,...]' */
  toSqlVector(embedding: number[]): string {
    return `[${embedding.join(',')}]`;
  }
}
