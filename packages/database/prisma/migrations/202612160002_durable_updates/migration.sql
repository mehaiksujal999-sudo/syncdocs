-- AlterTable
ALTER TABLE "DocumentState" ADD COLUMN     "dirty" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "DocumentUpdate" (
    "id" BIGSERIAL NOT NULL,
    "documentId" UUID NOT NULL,
    "generation" INTEGER NOT NULL,
    "binaryUpdate" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DocumentUpdate_documentId_generation_id_idx" ON "DocumentUpdate"("documentId", "generation", "id");

-- CreateIndex
CREATE INDEX "DocumentState_dirty_checkpointAt_idx" ON "DocumentState"("dirty", "checkpointAt");

-- AddForeignKey
ALTER TABLE "DocumentUpdate" ADD CONSTRAINT "DocumentUpdate_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

UPDATE "DocumentState" SET "dirty" = true WHERE "updatedAt" > "checkpointAt";
