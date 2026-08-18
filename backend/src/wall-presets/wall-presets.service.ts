import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WallPresetsService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.wallPreset.findMany({ orderBy: { name: 'asc' } });
  }

  findOne(id: string) {
    return this.prisma.wallPreset.findUniqueOrThrow({ where: { id } });
  }
}
