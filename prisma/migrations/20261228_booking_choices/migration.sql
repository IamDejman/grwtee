-- Several services per booking, the Contract Styling package, and calls on WhatsApp.
-- Additive: existing rows keep their one `service` and read as Google Meet.
ALTER TABLE "BookingRequest" ADD COLUMN "services" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "stylingPackage" TEXT,
ADD COLUMN "callVia" TEXT NOT NULL DEFAULT 'meet';
