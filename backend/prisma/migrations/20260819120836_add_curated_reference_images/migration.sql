-- CreateTable
CREATE TABLE "CuratedReferenceImage" (
    "id" TEXT NOT NULL,
    "productTypeId" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "tags" JSONB NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CuratedReferenceImage_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "CuratedReferenceImage" ADD CONSTRAINT "CuratedReferenceImage_productTypeId_fkey" FOREIGN KEY ("productTypeId") REFERENCES "ProductType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
