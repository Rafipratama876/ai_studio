-- AlterTable
ALTER TABLE "SignSpec" DROP COLUMN "materialsThicknessShown",
ADD COLUMN     "materialsThicknessOption" TEXT NOT NULL DEFAULT 'Do Not Show On Proof';

