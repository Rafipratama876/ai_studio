import { BadRequestException, Body, Controller, Delete, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CuratedReferenceImagesService } from './curated-reference-images.service';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

/**
 * Admin curation endpoints -- no UI for these on purpose (see the effort
 * discussion this was scoped from): called directly (curl/Postman/script)
 * by whoever is curating example images. Nested under a product's slug
 * since a curated image only ever makes sense for one product.
 */
@Controller('product-types/:slug/curated-images')
export class CuratedReferenceImagesController {
  constructor(private readonly service: CuratedReferenceImagesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  create(
    @Param('slug') slug: string,
    @Body('tags') tags: string,
    @Body('label') label: string | undefined,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded.');
    if (!tags) throw new BadRequestException('Missing "tags" field (JSON object string).');
    return this.service.create(slug, tags, label, file);
  }

  @Get()
  findAll(@Param('slug') slug: string) {
    return this.service.findAll(slug);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
