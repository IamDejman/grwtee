-- A photo is sent as soon as it's picked, and waits here under its client until its look is saved.
ALTER TABLE "ClientPhoto" ALTER COLUMN "lookId" DROP NOT NULL;
ALTER TABLE "ClientPhoto" ADD COLUMN "recordId" TEXT;

-- CreateIndex
CREATE INDEX "ClientPhoto_recordId_idx" ON "ClientPhoto"("recordId");

-- AddForeignKey
ALTER TABLE "ClientPhoto" ADD CONSTRAINT "ClientPhoto_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ClientRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
