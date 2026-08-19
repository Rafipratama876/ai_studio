import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { WallPresetsModule } from './wall-presets/wall-presets.module';
import { DesignsModule } from './designs/designs.module';
import { RenderModule } from './render/render.module';
import { RevisionModule } from './revision/revision.module';
import { ExportModule } from './export/export.module';
import { UploadsModule } from './uploads/uploads.module';
import { ProductTypesModule } from './product-types/product-types.module';
import { CuratedReferenceImagesModule } from './curated-reference-images/curated-reference-images.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    WallPresetsModule,
    DesignsModule,
    RenderModule,
    RevisionModule,
    ExportModule,
    UploadsModule,
    ProductTypesModule,
    CuratedReferenceImagesModule,
  ],
})
export class AppModule {}
