-- CreateEnum
CREATE TYPE "ProductTypeStatus" AS ENUM ('ACTIVE', 'COMING_SOON');

-- AlterTable
ALTER TABLE "Design" ADD COLUMN     "productTypeId" TEXT,
ADD COLUMN     "referenceImages" JSONB,
ADD COLUMN     "specJson" JSONB;

-- CreateTable
CREATE TABLE "ProductType" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "iconUrl" TEXT,
    "status" "ProductTypeStatus" NOT NULL DEFAULT 'COMING_SOON',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "renderStrategy" TEXT,
    "specSchema" JSONB,
    "promptTemplate" JSONB,
    "referenceImageSlots" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductType_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductType_slug_key" ON "ProductType"("slug");

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_productTypeId_fkey" FOREIGN KEY ("productTypeId") REFERENCES "ProductType"("id") ON DELETE SET NULL ON UPDATE CASCADE;
