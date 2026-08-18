import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDesignDto, UpdateLogoDto, UpdateSignSpecDto, UpdateWallPositionDto } from './dto';

@Injectable()
export class DesignsService {
  constructor(private prisma: PrismaService) {}

  create(dto: CreateDesignDto) {
    return this.prisma.design.create({
      data: {
        name: dto.name,
        spec: { create: {} }, // default spec, matches the "Per Logo / Black / Flush Mounted" defaults from the reference app
      },
      include: { spec: true },
    });
  }

  findAll() {
    return this.prisma.design.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { spec: true, wallPreset: true, renders: { orderBy: { version: 'desc' }, take: 1 } },
    });
  }

  findOne(id: string) {
    return this.prisma.design.findUniqueOrThrow({
      where: { id },
      include: {
        spec: true,
        wallPreset: true,
        renders: { orderBy: { version: 'desc' } },
        chatMessages: { orderBy: { createdAt: 'asc' }, select: { id: true, role: true, content: true, createdAt: true } },
      },
    });
  }

  updateLogo(id: string, dto: UpdateLogoDto) {
    return this.prisma.design.update({
      where: { id },
      data: { logoUrl: dto.logoUrl, logoText: dto.logoText },
    });
  }

  updateWallPosition(id: string, dto: UpdateWallPositionDto) {
    if (!dto.wallPresetId && !dto.customWallImageUrl) {
      throw new BadRequestException('Provide either wallPresetId or customWallImageUrl.');
    }

    // Mirrors the reference app's "Measure & Position Logo" step: area is
    // derived from the real-world width/height the user set with the ruler.
    const areaSqIn = dto.widthInches * dto.heightInches;
    const areaSqFt = areaSqIn / 144;

    return this.prisma.design.update({
      where: { id },
      data: {
        // Switching wall type clears the other one, so a design never has
        // both a preset and a custom wall image set at once.
        wallPresetId: dto.wallPresetId ?? null,
        customWallImageUrl: dto.customWallImageUrl ?? null,
        positionX: dto.positionX,
        positionY: dto.positionY,
        scale: dto.scale,
        rotation: dto.rotation ?? 0,
        widthInches: dto.widthInches,
        heightInches: dto.heightInches,
        areaSqIn,
        areaSqFt,
      },
    });
  }

  updateSpec(id: string, dto: UpdateSignSpecDto) {
    return this.prisma.signSpec.update({
      where: { designId: id },
      data: dto,
    });
  }

  approve(id: string) {
    return this.prisma.design.update({
      where: { id },
      data: { status: 'APPROVED' },
    });
  }
}
