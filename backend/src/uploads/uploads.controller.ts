import { BadRequestException, Controller, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UploadsService } from './uploads.service';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

@Controller('uploads')
export class UploadsController {
  constructor(private readonly service: UploadsService) {}

  @Post('image/:kind')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async uploadImage(@Param('kind') kind: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded.');
    if (kind !== 'logos' && kind !== 'walls') throw new BadRequestException('kind must be "logos" or "walls".');

    const url = await this.service.saveImage(kind, file);
    return { url };
  }

  @Post('logo/remove-background')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async removeBackground(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded.');
    const url = await this.service.removeBackground(file);
    return { url };
  }

  @Post('reference/:productSlug/:slotKey')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async uploadReferenceImage(
    @Param('productSlug') productSlug: string,
    @Param('slotKey') slotKey: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded.');
    const url = await this.service.saveReferenceImage(productSlug, slotKey, file);
    return { url };
  }
}
