import { Controller, Param, Post } from '@nestjs/common';
import { RenderService } from './render.service';

@Controller('designs/:id/render')
export class RenderController {
  constructor(private readonly service: RenderService) {}

  @Post()
  generate(@Param('id') id: string) {
    return this.service.generate(id);
  }
}
