-- AlterEnum
ALTER TYPE "ContractStatus" ADD VALUE 'DRAFT' BEFORE 'ACTIVE';

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN "reopenedAt" TIMESTAMP(3),
ADD COLUMN "terminatedOn" TIMESTAMP(3),
ADD COLUMN "terminationReason" TEXT;

-- CreateTable
CREATE TABLE "ContractDocument" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "pdf" BYTEA NOT NULL,
    "signedOn" TIMESTAMP(3) NOT NULL,
    "reconstructed" BOOLEAN NOT NULL DEFAULT false,
    "reopenedAt" TIMESTAMP(3),
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContractDocument_contractId_createdAt_idx" ON "ContractDocument"("contractId", "createdAt");

-- AddForeignKey
ALTER TABLE "ContractDocument" ADD CONSTRAINT "ContractDocument_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Leases already cancelled: the tenant left the day they were marked (Mexico
-- time), and at least one day after the lease began.
UPDATE "Contract"
SET "terminatedOn" = GREATEST(
  date_trunc('day', ("updatedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Mexico_City'),
  "startDate" + interval '1 day'
)
WHERE "status" = 'CANCELLED';
