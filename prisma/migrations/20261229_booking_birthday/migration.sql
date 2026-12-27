-- The booking form asks for a day and month instead of a full date of birth.
-- Additive: older bookings keep their "dateOfBirth", which new ones leave empty.
ALTER TABLE "BookingRequest" ADD COLUMN "birthday" TEXT;
