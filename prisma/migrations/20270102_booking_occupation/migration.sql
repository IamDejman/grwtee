-- The client's occupation, asked for with Contract Styling on the booking form.
-- Additive: existing rows read as not asked.
ALTER TABLE "BookingRequest" ADD COLUMN "occupation" TEXT;
