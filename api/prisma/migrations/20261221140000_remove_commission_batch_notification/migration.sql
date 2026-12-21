-- AlterEnum
BEGIN;
CREATE TYPE "NotificationType_new" AS ENUM ('AI_SUMMARY_COMPLETED', 'AI_SUMMARY_FAILED', 'REPORT_READY', 'REPORT_FAILED', 'RENEWAL_DUE', 'INSTALLMENT_OVERDUE', 'INVITATION_ACCEPTED', 'SYSTEM');
ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING ("type"::text::"NotificationType_new");
ALTER TYPE "NotificationType" RENAME TO "NotificationType_old";
ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";
DROP TYPE "public"."NotificationType_old";
COMMIT;

