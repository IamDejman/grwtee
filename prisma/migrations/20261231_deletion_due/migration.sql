-- When a signed agreement ends, and until when the owner chose to keep a record that was due for deletion.
-- Additive: existing rows read as no end date and nothing kept. Nothing is deleted.
ALTER TABLE "Agreement" ADD COLUMN "endsOn" DATE, ADD COLUMN "keepUntil" DATE;
ALTER TABLE "BookingRequest" ADD COLUMN "keepUntil" DATE;
ALTER TABLE "DecemberBooking" ADD COLUMN "keepUntil" DATE;
