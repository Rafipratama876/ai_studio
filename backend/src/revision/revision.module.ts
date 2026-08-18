import { Module } from '@nestjs/common';
import { RevisionService } from './revision.service';
import { RevisionController } from './revision.controller';
import { ChatMemoryRepository } from './chat-memory.repository';
import { EmbeddingService } from '../common/embedding.service';

@Module({
  controllers: [RevisionController],
  providers: [RevisionService, ChatMemoryRepository, EmbeddingService],
  exports: [RevisionService],
})
export class RevisionModule {}
