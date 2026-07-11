-- CreateEnum
CREATE TYPE "CustomerSource" AS ENUM (
    'manual',
    'website',
    'referral',
    'linkedin',
    'conference',
    'outbound'
);

-- AlterTable
ALTER TABLE "Customer"
ADD COLUMN "source_new" "CustomerSource" NOT NULL DEFAULT 'manual';

UPDATE "Customer"
SET "source_new" = CASE LOWER(COALESCE("source", 'manual'))
    WHEN 'manual' THEN 'manual'::"CustomerSource"
    WHEN 'website' THEN 'website'::"CustomerSource"
    WHEN 'referral' THEN 'referral'::"CustomerSource"
    WHEN 'linkedin' THEN 'linkedin'::"CustomerSource"
    WHEN 'conference' THEN 'conference'::"CustomerSource"
    WHEN 'outbound' THEN 'outbound'::"CustomerSource"
    ELSE 'manual'::"CustomerSource"
END;

ALTER TABLE "Customer" DROP COLUMN "source";

ALTER TABLE "Customer" RENAME COLUMN "source_new" TO "source";
