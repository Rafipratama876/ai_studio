import { Module } from '@nestjs/common';
import { RenderService } from './render.service';
import { RenderController } from './render.controller';
import { GenericRenderService } from './generic-render.service';

@Module({
  controllers: [RenderController],
  providers: [RenderService, GenericRenderService],
  exports: [RenderService],
})
export class RenderModule {}
