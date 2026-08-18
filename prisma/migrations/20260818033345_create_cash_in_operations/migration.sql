-- CreateEnum
CREATE TYPE "cash_in_status" AS ENUM ('CREATED', 'PROCESSING', 'PENDING_PROVIDER', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "cash_in_operations" (
    "id" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "payment_method" TEXT NOT NULL,
    "status" "cash_in_status" NOT NULL DEFAULT 'CREATED',
    "provider_reference" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cash_in_operations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cash_in_operations_idempotency_key_key" ON "cash_in_operations"("idempotency_key");
