import { Module } from '@nestjs/common';
import { WallPresetsService } from './wall-presets.service';
import { WallPresetsController } from './wall-presets.controller';

@Module({
  controllers: [WallPresetsController],
  providers: [WallPresetsService],
  exports: [WallPresetsService],
})
export class WallPresetsModule {}
