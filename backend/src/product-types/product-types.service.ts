import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_PRODUCT_TYPE_SELECT } from '../common/product-types/public-select';
import { expandProductTypeOntologies } from '../common/ontology';

@Injectable()
export class ProductTypesService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    const productTypes = await this.prisma.productType.findMany({ orderBy: { sortOrder: 'asc' }, select: PUBLIC_PRODUCT_TYPE_SELECT });
    return Promise.all(productTypes.map((pt) => expandProductTypeOntologies(this.prisma, pt)));
  }

  async findOne(slug: string) {
    const productType = await this.prisma.productType.findUniqueOrThrow({ where: { slug }, select: PUBLIC_PRODUCT_TYPE_SELECT });
    return expandProductTypeOntologies(this.prisma, productType);
  }
}
