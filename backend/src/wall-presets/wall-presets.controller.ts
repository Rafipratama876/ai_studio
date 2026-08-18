import { Controller, Get, Param } from '@nestjs/common';
import { WallPresetsService } from './wall-presets.service';

@Controller('wall-presets')
export class WallPresetsController {
  constructor(private readonly service: WallPresetsService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
}
