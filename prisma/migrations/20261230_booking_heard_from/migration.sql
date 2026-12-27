-- How the client heard about GRWTEE, from the booking form.
-- Additive: existing rows read as not asked.
ALTER TABLE "BookingRequest" ADD COLUMN "heardFrom" TEXT[] DEFAULT ARRAY[]::TEXT[];
