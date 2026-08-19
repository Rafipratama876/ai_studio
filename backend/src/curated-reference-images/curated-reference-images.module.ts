import { Module } from '@nestjs/common';
import { CuratedReferenceImagesController } from './curated-reference-images.controller';
import { CuratedReferenceImagesService } from './curated-reference-images.service';

@Module({
  controllers: [CuratedReferenceImagesController],
  providers: [CuratedReferenceImagesService],
})
export class CuratedReferenceImagesModule {}
