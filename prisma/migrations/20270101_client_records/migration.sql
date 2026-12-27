-- CreateTable
CREATE TABLE "ClientRecord" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "sealed" TEXT NOT NULL,
    "bookingId" TEXT,
    "rev" INTEGER NOT NULL DEFAULT 1,
    "linkOn" BOOLEAN NOT NULL DEFAULT false,
    "linkNumber" INTEGER NOT NULL DEFAULT 0,
    "keepUntil" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientLook" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "sealed" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientLook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientPhoto" (
    "id" TEXT NOT NULL,
    "lookId" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "small" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientSession" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "place" TEXT,
    "remindedFor" TIMESTAMP(3),
    "notifiedFor" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientRecord_bookingId_key" ON "ClientRecord"("bookingId");

-- CreateIndex
CREATE INDEX "ClientRecord_createdAt_idx" ON "ClientRecord"("createdAt");

-- CreateIndex
CREATE INDEX "ClientLook_recordId_day_idx" ON "ClientLook"("recordId", "day");

-- CreateIndex
CREATE INDEX "ClientPhoto_lookId_createdAt_idx" ON "ClientPhoto"("lookId", "createdAt");

-- CreateIndex
CREATE INDEX "ClientSession_recordId_startsAt_idx" ON "ClientSession"("recordId", "startsAt");

-- CreateIndex
CREATE INDEX "ClientSession_startsAt_idx" ON "ClientSession"("startsAt");

-- AddForeignKey
ALTER TABLE "ClientRecord" ADD CONSTRAINT "ClientRecord_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "BookingRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientLook" ADD CONSTRAINT "ClientLook_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ClientRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientPhoto" ADD CONSTRAINT "ClientPhoto_lookId_fkey" FOREIGN KEY ("lookId") REFERENCES "ClientLook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientSession" ADD CONSTRAINT "ClientSession_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ClientRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only the app's own connection reads these (as in 20261026_enable_rls).
ALTER TABLE "ClientRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClientLook" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClientPhoto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClientSession" ENABLE ROW LEVEL SECURITY;
