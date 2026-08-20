import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAiImageProvider } from '../common/openai-image-provider';
import { saveRenderImage, readReferenceImage } from '../common/storage';
import { buildRevisionGraph } from './revision.graph';
import { ChatMemoryRepository } from './chat-memory.repository';
import { CircuitOpenError } from '../common/resilience';
import { assertCustomDetailPresent } from '../common/sign-spec-validation';

@Injectable()
export class RevisionService {
  private graph = buildRevisionGraph(new OpenAiImageProvider());

  constructor(private prisma: PrismaService, private chatMemory: ChatMemoryRepository) {}

  async revise(designId: string, message: string) {
    const design = await this.prisma.design.findUniqueOrThrow({
      where: { id: designId },
      include: { spec: true, wallPreset: true, renders: { orderBy: { version: 'asc' } } },
    });

    if (!design.spec || (!design.wallPreset && !design.customWallImageUrl)) {
      throw new BadRequestException('Design belum lengkap (spec/wall belum diisi).');
    }

    // 1. Persist the user's message (embedded) and pull semantically relevant history.
    await this.chatMemory.saveMessage(designId, 'USER', message);
    const relevantHistory = await this.chatMemory.findRelevantHistory(designId, message);

    // Same reference-photo resolution as RenderService.generate -- the
    // user's own upload if present, otherwise the wall preset's photo -- so
    // a regenerated render (if this instruction needs one) stays grounded in
    // a real image instead of a text-only reinterpretation.
    const wallImageUrl = design.customWallImageUrl ?? design.wallPreset!.imageUrl;
    // Most recent render, if one exists -- handed to the graph so a
    // revision edits THAT photo instead of fully re-describing the sign
    // against the bare wall each time (see buildRevisionEditPrompt).
    const latestRender = design.renders[design.renders.length - 1];
    const [wallImage, logoImage, previousDayImage, previousNightImage] = await Promise.all([
      readReferenceImage(wallImageUrl),
      design.logoUrl ? readReferenceImage(design.logoUrl) : Promise.resolve(undefined),
      latestRender ? readReferenceImage(latestRender.dayImageUrl) : Promise.resolve(undefined),
      latestRender ? readReferenceImage(latestRender.nightImageUrl) : Promise.resolve(undefined),
    ]);

    // 2. Run the LangGraph revision agent (safety_filter -> interpret_instruction -> ...).
    let result;
    try {
      result = await this.graph.invoke({
        designId,
        instruction: message,
        relevantHistory: relevantHistory.map((m) => ({ role: m.role, content: m.content })),
        design: {
          logoText: design.logoText,
          widthInches: design.widthInches,
          heightInches: design.heightInches,
          positionX: design.positionX,
          positionY: design.positionY,
          scale: design.scale,
        },
        wall: design.wallPreset ?? { name: 'Uploaded Wall Photo' },
        wallImage,
        logoImage,
        previousDayImage,
        previousNightImage,
        spec: design.spec,
      });
    } catch (err) {
      if (err instanceof CircuitOpenError) {
        throw new ServiceUnavailableException(
          'Layanan AI sedang bermasalah (terlalu banyak gagal berturut-turut). Coba lagi dalam beberapa saat.',
        );
      }
      throw err;
    }

    if (result.servedFromCache) {
      console.log(`[context-cache] Served design ${designId} revision from cache — skipped chat model + image gen.`);
    }

    // 3. Apply spec changes, if any.
    if (result.specPatch && Object.keys(result.specPatch).length > 0) {
      const patch: Record<string, unknown> = { ...result.specPatch };
      // Guard against the LLM setting a field to "Custom" without its
      // paired *CustomDetail (despite INTERPRET_SYSTEM_PROMPT explicitly
      // saying not to) -- drop just that pair back to its current value
      // rather than persist an invalid spec or throw away a render that,
      // at this point, has already cost a real OpenAI call to generate.
      for (const [optionKey, detailKey] of [
        ['backerPanelOption', 'backerPanelCustomDetail'],
        ['installationMethod', 'installationMethodCustomDetail'],
        ['faceColorTreatment', 'faceColorTreatmentCustomDetail'],
        ['returnDepth', 'returnDepthCustomDetail'],
      ] as const) {
        try {
          assertCustomDetailPresent(
            optionKey,
            (patch[optionKey] as string | undefined) ?? design.spec![optionKey],
            (patch[detailKey] as string | undefined) ?? design.spec![detailKey],
          );
        } catch {
          delete patch[optionKey];
          delete patch[detailKey];
        }
      }
      await this.prisma.signSpec.update({ where: { designId }, data: patch });
    }

    // 4. Persist a new render version if the agent regenerated images.
    let render = design.renders[design.renders.length - 1] ?? null;
    if (result.needsRerender && result.dayImage && result.nightImage) {
      const version = design.renders.length + 1;
      const dayImageUrl = await saveRenderImage(designId, `v${version}-day.png`, result.dayImage.buffer);
      const nightImageUrl = await saveRenderImage(designId, `v${version}-night.png`, result.nightImage.buffer);
      render = await this.prisma.render.create({
        data: { designId, version, dayImageUrl, nightImageUrl, promptUsed: 'revision' },
      });
    }

    // 5. Persist the agent's reply (also embedded, so future turns can retrieve it).
    const agentMessage = await this.chatMemory.saveMessage(designId, 'AGENT', result.replyMessage);

    return {
      agentMessage,
      render,
      specChanged: Object.keys(result.specPatch ?? {}).length > 0,
      servedFromCache: !!result.servedFromCache,
    };
  }
}
