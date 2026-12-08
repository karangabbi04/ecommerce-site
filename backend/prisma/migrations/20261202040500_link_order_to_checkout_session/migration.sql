ALTER TABLE "Order"
ADD COLUMN "checkoutSessionId" TEXT;

CREATE UNIQUE INDEX "Order_checkoutSessionId_key"
ON "Order"("checkoutSessionId");

ALTER TABLE "Order"
ADD CONSTRAINT "Order_checkoutSessionId_fkey"
FOREIGN KEY ("checkoutSessionId") REFERENCES "CheckoutSession"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
