-- Invoices can be in pounds and euros too, the same four currencies as
-- payment accounts. Existing rows are all naira or dollars, so nothing changes
-- for them.
ALTER TABLE "Invoice" DROP CONSTRAINT IF EXISTS "Invoice_currency_check";
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_currency_check"
  CHECK ("currency" IN ('NGN', 'USD', 'GBP', 'EUR')) NOT VALID;
