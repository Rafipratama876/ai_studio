-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "DesignStatus" AS ENUM ('DRAFT', 'RENDERING', 'READY', 'APPROVED');

-- CreateEnum
CREATE TYPE "ChatRole" AS ENUM ('USER', 'AGENT');

-- CreateTable
CREATE TABLE "WallPreset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WallPreset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Design" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "logoText" TEXT,
    "wallPresetId" TEXT,
    "customWallImageUrl" TEXT,
    "positionX" DOUBLE PRECISION,
    "positionY" DOUBLE PRECISION,
    "scale" DOUBLE PRECISION,
    "rotation" DOUBLE PRECISION DEFAULT 0,
    "widthInches" DOUBLE PRECISION,
    "heightInches" DOUBLE PRECISION,
    "areaSqIn" DOUBLE PRECISION,
    "areaSqFt" DOUBLE PRECISION,
    "status" "DesignStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Design_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignSpec" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "channelLetterType" TEXT NOT NULL DEFAULT 'Faux Neon',
    "faceColor" TEXT NOT NULL DEFAULT 'Per Logo',
    "faceColorTreatment" TEXT NOT NULL DEFAULT 'Per Logo',
    "trimCapColor" TEXT NOT NULL DEFAULT 'Black',
    "returnColor" TEXT NOT NULL DEFAULT 'Black',
    "returnDepth" TEXT NOT NULL DEFAULT '5"',
    "installationMethod" TEXT NOT NULL DEFAULT 'Flush Mounted',
    "backerPanelOption" TEXT NOT NULL DEFAULT 'No Backer',
    "backerPanelColor" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "showSizesOnProof" BOOLEAN NOT NULL DEFAULT true,
    "materialsThicknessShown" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignSpec_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Render" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "dayImageUrl" TEXT NOT NULL,
    "nightImageUrl" TEXT NOT NULL,
    "promptUsed" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Render_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" vector(1536),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SignSpec_designId_key" ON "SignSpec"("designId");

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_wallPresetId_fkey" FOREIGN KEY ("wallPresetId") REFERENCES "WallPreset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignSpec" ADD CONSTRAINT "SignSpec_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Render" ADD CONSTRAINT "Render_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;
