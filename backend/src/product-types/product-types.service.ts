import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_PRODUCT_TYPE_SELECT } from '../common/product-types/public-select';

@Injectable()
export class ProductTypesService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.productType.findMany({ orderBy: { sortOrder: 'asc' }, select: PUBLIC_PRODUCT_TYPE_SELECT });
  }

  findOne(slug: string) {
    return this.prisma.productType.findUniqueOrThrow({ where: { slug }, select: PUBLIC_PRODUCT_TYPE_SELECT });
  }
}
