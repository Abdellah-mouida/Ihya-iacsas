-- AlterTable
ALTER TABLE "GalleryPhoto" ADD COLUMN "titleAr" TEXT,
ADD COLUMN "titleEn" TEXT,
ADD COLUMN "altAr" TEXT,
ADD COLUMN "altEn" TEXT,
ADD COLUMN "category" TEXT,
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "cloudinaryPublicId" TEXT,
ADD COLUMN "branchId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "GalleryPhoto_cloudinaryPublicId_key" ON "GalleryPhoto"("cloudinaryPublicId");

-- CreateIndex
CREATE INDEX "GalleryPhoto_branchId_published_sortOrder_createdAt_idx" ON "GalleryPhoto"("branchId", "published", "sortOrder", "createdAt");

-- CreateIndex
CREATE INDEX "GalleryPhoto_published_branchId_createdAt_idx" ON "GalleryPhoto"("published", "branchId", "createdAt");

-- AddForeignKey
ALTER TABLE "GalleryPhoto" ADD CONSTRAINT "GalleryPhoto_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
