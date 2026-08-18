import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { DesignsService } from './designs.service';
import { CreateDesignDto, UpdateLogoDto, UpdateSignSpecDto, UpdateWallPositionDto } from './dto';

@Controller('designs')
export class DesignsController {
  constructor(private readonly service: DesignsService) {}

  @Post()
  create(@Body() dto: CreateDesignDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id/logo')
  updateLogo(@Param('id') id: string, @Body() dto: UpdateLogoDto) {
    return this.service.updateLogo(id, dto);
  }

  @Patch(':id/wall-position')
  updateWallPosition(@Param('id') id: string, @Body() dto: UpdateWallPositionDto) {
    return this.service.updateWallPosition(id, dto);
  }

  @Patch(':id/spec')
  updateSpec(@Param('id') id: string, @Body() dto: UpdateSignSpecDto) {
    return this.service.updateSpec(id, dto);
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string) {
    return this.service.approve(id);
  }
}
