import { Controller, Param, Post } from '@nestjs/common';
import { ExportService } from './export.service';

@Controller('designs/:id/export')
export class ExportController {
  constructor(private readonly service: ExportService) {}

  @Post('pdf')
  async exportPdf(@Param('id') id: string) {
    const url = await this.service.exportPdf(id);
    return { url };
  }
}
