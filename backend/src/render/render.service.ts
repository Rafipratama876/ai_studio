import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiImageProvider } from '../common/openai-image-provider';
import { buildRenderGraph } from './render.graph';
import { saveRenderImage, readReferenceImage } from '../common/storage';
import { CircuitOpenError } from '../common/resilience';
import { RenderCacheService } from '../common/render-cache.service';
import { GenericRenderService } from './generic-render.service';

@Injectable()
export class RenderService {
  private graph = buildRenderGraph(new OpenAiImageProvider());
  private cache = new RenderCacheService();

  constructor(private prisma: PrismaService, private genericRenderService: GenericRenderService) {}

  async generate(designId: string) {
    // Designs whose product type opts into the generic catalog engine (any
    // product other than Channel Letters -- see ProductType.renderStrategy)
    // are delegated there wholesale. Channel Letters designs have no
    // productType (or one with no renderStrategy set) and fall straight
    // through to the logic below, unchanged.
    const productType = await this.prisma.design
      .findUnique({ where: { id: designId }, select: { productType: { select: { renderStrategy: true } } } })
      .then((d) => d?.productType);
    if (productType?.renderStrategy) {
      return this.genericRenderService.generate(designId);
    }

    const design = await this.prisma.design.findUniqueOrThrow({
      where: { id: designId },
      include: { spec: true, wallPreset: true, renders: true },
    });

    if (!design.spec) throw new BadRequestException('Design has no spec yet.');
    if (!design.wallPreset && !design.customWallImageUrl) {
      throw new BadRequestException('Design has no wall selected yet.');
    }
    if (!design.widthInches || !design.heightInches) {
      throw new BadRequestException('Design has no dimensions yet — complete the measure & position step first.');
    }

    await this.prisma.design.update({ where: { id: designId }, data: { status: 'RENDERING' } });

    // Cache key covers every field that actually feeds the render prompt
    // (see RenderCacheService) -- an exact repeat (accidental double-click,
    // a retry after a dropped connection, re-running the same design in
    // QA/testing) skips the OpenAI call entirely.
    const cacheKeyInput = {
      designId,
      wallPresetId: design.wallPresetId,
      customWallImageUrl: design.customWallImageUrl,
      logoUrl: design.logoUrl,
      logoText: design.logoText,
      widthInches: design.widthInches,
      heightInches: design.heightInches,
      positionX: design.positionX,
      positionY: design.positionY,
      scale: design.scale,
      spec: design.spec,
    };

    let result;
    try {
      const cached = this.cache.get(cacheKeyInput);
      if (cached) {
        console.log(`[render-cache] Served design ${designId} render from cache — skipped image gen.`);
        result = cached;
      } else {
        // Always resolve a real reference photo for the wall -- the user's own
        // upload if present, otherwise the selected preset's reference photo --
        // so every render is grounded in an actual image rather than the
        // model's own guess from a text description. The earlier guard above
        // guarantees one of the two is set.
        const wallImageUrl = design.customWallImageUrl ?? design.wallPreset!.imageUrl;
        const [wallImage, logoImage] = await Promise.all([
          readReferenceImage(wallImageUrl),
          design.logoUrl ? readReferenceImage(design.logoUrl) : Promise.resolve(undefined),
        ]);

        result = await this.graph.invoke({
          design: {
            logoText: design.logoText,
            widthInches: design.widthInches,
            heightInches: design.heightInches,
            positionX: design.positionX,
            positionY: design.positionY,
            scale: design.scale,
          },
          spec: design.spec,
          wall: design.wallPreset ?? { name: 'Uploaded Wall Photo' },
          wallImage,
          logoImage,
        });

        if (result.dayImage && result.nightImage) {
          this.cache.set(cacheKeyInput, { dayImage: result.dayImage, nightImage: result.nightImage, dayPrompt: result.dayPrompt });
        }
      }
    } catch (err) {
      // Revert status on ANY failure (image-gen outage, timeout, etc.), not
      // just a missing-image result -- otherwise the design gets stuck in
      // "RENDERING" forever after a failed call.
      await this.prisma.design.update({ where: { id: designId }, data: { status: 'DRAFT' } });
      if (err instanceof CircuitOpenError) {
        throw new ServiceUnavailableException(
          'Layanan AI render sedang bermasalah (terlalu banyak gagal berturut-turut). Coba lagi dalam beberapa saat.',
        );
      }
      throw err;
    }

    if (!result.dayImage || !result.nightImage) {
      await this.prisma.design.update({ where: { id: designId }, data: { status: 'DRAFT' } });
      throw new Error('Render graph did not produce both images.');
    }

    const version = design.renders.length + 1;
    const dayImageUrl = await saveRenderImage(designId, `v${version}-day.png`, result.dayImage.buffer);
    const nightImageUrl = await saveRenderImage(designId, `v${version}-night.png`, result.nightImage.buffer);

    const render = await this.prisma.render.create({
      data: {
        designId,
        version,
        dayImageUrl,
        nightImageUrl,
        promptUsed: result.dayPrompt,
      },
    });

    await this.prisma.design.update({ where: { id: designId }, data: { status: 'READY' } });

    return render;
  }
}
