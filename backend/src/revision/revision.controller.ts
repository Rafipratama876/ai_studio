import { Body, Controller, Param, Post } from '@nestjs/common';
import { IsString } from 'class-validator';
import { RevisionService } from './revision.service';

class ReviseDto {
  @IsString()
  message: string;
}

@Controller('designs/:id/revise')
export class RevisionController {
  constructor(private readonly service: RevisionService) {}

  @Post()
  revise(@Param('id') id: string, @Body() dto: ReviseDto) {
    return this.service.revise(id, dto.message);
  }
}
