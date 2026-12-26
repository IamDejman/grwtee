-- AlterTable
ALTER TABLE "BookingRequest" ADD COLUMN     "addressLine" TEXT,
ADD COLUMN     "bottomSize" TEXT,
ADD COLUMN     "budget" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "city" TEXT,
ADD COLUMN     "clientRef" TEXT,
ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "country" TEXT,
ADD COLUMN     "dateOfBirth" DATE,
ADD COLUMN     "googleEventId" TEXT,
ADD COLUMN     "heightCm" INTEGER,
ADD COLUMN     "heldSlot" TIMESTAMP(3),
ADD COLUMN     "inspirationLink" TEXT,
ADD COLUMN     "manageTokenHash" TEXT,
ADD COLUMN     "meetUrl" TEXT,
ADD COLUMN     "neededBy" DATE,
ADD COLUMN     "postcode" TEXT,
ADD COLUMN     "region" TEXT,
ADD COLUMN     "reminderSentAt" TIMESTAMP(3),
ADD COLUMN     "shoeSize" TEXT,
ADD COLUMN     "sizeSystem" TEXT,
ADD COLUMN     "slotEnd" TIMESTAMP(3),
ADD COLUMN     "slotStart" TIMESTAMP(3),
ADD COLUMN     "styleWords" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "timezone" TEXT,
ADD COLUMN     "topSize" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_clientRef_key" ON "BookingRequest"("clientRef");

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_heldSlot_key" ON "BookingRequest"("heldSlot");

-- CreateIndex
CREATE UNIQUE INDEX "BookingRequest_manageTokenHash_key" ON "BookingRequest"("manageTokenHash");

-- CreateIndex
CREATE INDEX "BookingRequest_slotStart_idx" ON "BookingRequest"("slotStart");

