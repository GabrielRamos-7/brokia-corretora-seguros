-- CreateEnum
CREATE TYPE "BrokerageStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PlanCode" AS ENUM ('FREE', 'PRO', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "PersonType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "CoveredItemType" AS ENUM ('VEHICLE', 'PROPERTY', 'TRAVEL', 'LIFE', 'EQUIPMENT', 'CARGO', 'LIABILITY', 'OTHER');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('DRAFT', 'SENT', 'UNDER_ANALYSIS', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "PolicyStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED', 'RENEWED');

-- CreateEnum
CREATE TYPE "PolicyItemStatus" AS ENUM ('ACTIVE', 'EXCLUDED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_SLIP', 'CREDIT_CARD', 'DEBIT_ACCOUNT', 'PIX');

-- CreateEnum
CREATE TYPE "InstallmentStatus" AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EndorsementType" AS ENUM ('CADASTRAL', 'ITEM_INCLUSION', 'ITEM_EXCLUSION', 'COVERAGE_CHANGE', 'PREMIUM_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "EndorsementStatus" AS ENUM ('DRAFT', 'REQUESTED', 'ISSUED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('REPORTED', 'UNDER_ANALYSIS', 'PENDING_DOCUMENTS', 'APPROVED', 'DENIED', 'PAID', 'CLOSED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "RenewalStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'RENEWED', 'LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommissionKind" AS ENUM ('REGULAR', 'REVERSAL');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'SETTLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SplitBeneficiaryType" AS ENUM ('AGENT', 'PRODUCER');

-- CreateEnum
CREATE TYPE "SplitStatus" AS ENUM ('PENDING', 'PAID', 'REVERSED');

-- CreateEnum
CREATE TYPE "StageKind" AS ENUM ('OPEN', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('OPEN', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "DealActivityType" AS ENUM ('NOTE', 'CALL', 'EMAIL', 'MEETING', 'TASK');

-- CreateEnum
CREATE TYPE "AttachmentOwnerType" AS ENUM ('CLIENT', 'PROPOSAL', 'POLICY', 'CLAIM');

-- CreateEnum
CREATE TYPE "AiSummaryStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('PORTFOLIO', 'PRODUCTION', 'RENEWALS', 'CLAIMS', 'COMMISSIONS', 'SPLITS');

-- CreateEnum
CREATE TYPE "ReportFormat" AS ENUM ('PDF', 'CSV');

-- CreateEnum
CREATE TYPE "ExportStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('AI_SUMMARY_COMPLETED', 'AI_SUMMARY_FAILED', 'REPORT_READY', 'REPORT_FAILED', 'RENEWAL_DUE', 'INSTALLMENT_OVERDUE', 'COMMISSION_BATCH_DONE', 'INVITATION_ACCEPTED', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ChatRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "ChatMessageStatus" AS ENUM ('COMPLETE', 'INTERRUPTED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "role" TEXT DEFAULT 'user',
    "banned" BOOLEAN DEFAULT false,
    "ban_reason" TEXT,
    "ban_expires" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" TEXT NOT NULL,
    "active_brokerage_id" TEXT,
    "impersonated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMP(3),
    "refresh_token_expires_at" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brokerages" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logo" TEXT,
    "metadata" TEXT,
    "legal_name" TEXT NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "susep_code" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "zip_code" VARCHAR(8),
    "street" TEXT,
    "number" TEXT,
    "complement" TEXT,
    "district" TEXT,
    "city" TEXT,
    "state" VARCHAR(2),
    "plan" "PlanCode" NOT NULL DEFAULT 'FREE',
    "status" "BrokerageStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brokerages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "members" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "inviter_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brokerage_sequences" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brokerage_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "type" "PersonType" NOT NULL,
    "name" TEXT NOT NULL,
    "trade_name" TEXT,
    "document" VARCHAR(14) NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "mobile" TEXT,
    "birth_date" DATE,
    "occupation" TEXT,
    "state_registration" TEXT,
    "zip_code" VARCHAR(8),
    "street" TEXT,
    "number" TEXT,
    "complement" TEXT,
    "district" TEXT,
    "city" TEXT,
    "state" VARCHAR(2),
    "producer_id" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "ai_summary" TEXT,
    "ai_summary_status" "AiSummaryStatus",
    "ai_summary_error" TEXT,
    "ai_summary_requested_at" TIMESTAMP(3),
    "ai_summary_requested_by_id" TEXT,
    "ai_summary_generated_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insurers" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legal_name" TEXT,
    "cnpj" VARCHAR(14),
    "susep_code" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "default_commission_rate_percent" DECIMAL(5,2),
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "insurers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insurance_lines" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "iof_rate_percent" DECIMAL(5,2) NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "insurance_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coverages" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "line_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_basic" BOOLEAN NOT NULL DEFAULT false,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agents" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "type" "PersonType" NOT NULL,
    "name" TEXT NOT NULL,
    "document" VARCHAR(14),
    "email" TEXT,
    "phone" TEXT,
    "user_id" TEXT,
    "commission_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "pix_key" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "producers" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "name" TEXT NOT NULL,
    "document" VARCHAR(14),
    "email" TEXT,
    "phone" TEXT,
    "susep_code" TEXT,
    "user_id" TEXT,
    "commission_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "pix_key" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "producers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "covered_items" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "type" "CoveredItemType" NOT NULL,
    "description" TEXT NOT NULL,
    "identifier" TEXT,
    "details" JSONB NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "covered_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposals" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "insurer_id" TEXT NOT NULL,
    "line_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "renewal_id" TEXT,
    "deal_id" TEXT,
    "status" "ProposalStatus" NOT NULL DEFAULT 'DRAFT',
    "insurer_proposal_number" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "valid_until" DATE,
    "net_premium" DECIMAL(14,2) NOT NULL,
    "policy_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "iof_amount" DECIMAL(14,2) NOT NULL,
    "total_premium" DECIMAL(14,2) NOT NULL,
    "installments_count" INTEGER NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "first_due_date" DATE NOT NULL,
    "commission_rate_percent" DECIMAL(5,2) NOT NULL,
    "agent_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "producer_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMP(3),
    "decided_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "cancellation_reason" TEXT,
    "notes" TEXT,
    "ai_summary" TEXT,
    "ai_summary_status" "AiSummaryStatus",
    "ai_summary_error" TEXT,
    "ai_summary_requested_at" TIMESTAMP(3),
    "ai_summary_requested_by_id" TEXT,
    "ai_summary_generated_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_items" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "proposal_id" TEXT NOT NULL,
    "covered_item_id" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposal_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_item_coverages" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "proposal_item_id" TEXT NOT NULL,
    "coverage_id" TEXT NOT NULL,
    "insured_amount" DECIMAL(14,2) NOT NULL,
    "deductible_amount" DECIMAL(14,2),
    "premium_amount" DECIMAL(14,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposal_item_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policies" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "policy_number" TEXT NOT NULL,
    "proposal_id" TEXT NOT NULL,
    "previous_policy_id" TEXT,
    "client_id" TEXT NOT NULL,
    "insurer_id" TEXT NOT NULL,
    "line_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "status" "PolicyStatus" NOT NULL DEFAULT 'ACTIVE',
    "issue_date" DATE NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "net_premium" DECIMAL(14,2) NOT NULL,
    "policy_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "iof_amount" DECIMAL(14,2) NOT NULL,
    "total_premium" DECIMAL(14,2) NOT NULL,
    "installments_count" INTEGER NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "commission_rate_percent" DECIMAL(5,2) NOT NULL,
    "agent_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "producer_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "cancellation_date" DATE,
    "cancellation_reason" TEXT,
    "refund_net_premium" DECIMAL(14,2),
    "cancelled_at" TIMESTAMP(3),
    "notes" TEXT,
    "ai_summary" TEXT,
    "ai_summary_status" "AiSummaryStatus",
    "ai_summary_error" TEXT,
    "ai_summary_requested_at" TIMESTAMP(3),
    "ai_summary_requested_by_id" TEXT,
    "ai_summary_generated_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_items" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "policy_id" TEXT NOT NULL,
    "covered_item_id" TEXT NOT NULL,
    "status" "PolicyItemStatus" NOT NULL DEFAULT 'ACTIVE',
    "included_at" DATE NOT NULL,
    "excluded_at" DATE,
    "included_by_endorsement_id" TEXT,
    "excluded_by_endorsement_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policy_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_item_coverages" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "policy_item_id" TEXT NOT NULL,
    "coverage_id" TEXT NOT NULL,
    "insured_amount" DECIMAL(14,2) NOT NULL,
    "deductible_amount" DECIMAL(14,2),
    "premium_amount" DECIMAL(14,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policy_item_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_installments" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "policy_id" TEXT NOT NULL,
    "endorsement_id" TEXT,
    "sequence" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "net_amount" DECIMAL(14,2) NOT NULL,
    "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" DATE,
    "paid_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policy_installments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "endorsements" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "policy_id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "insurer_endorsement_number" TEXT,
    "type" "EndorsementType" NOT NULL,
    "status" "EndorsementStatus" NOT NULL DEFAULT 'DRAFT',
    "description" TEXT NOT NULL,
    "effective_date" DATE NOT NULL,
    "requested_at" TIMESTAMP(3),
    "issue_date" DATE,
    "premium_delta" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "iof_delta" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_delta" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "installments_count" INTEGER,
    "first_due_date" DATE,
    "changes" JSONB NOT NULL,
    "rejection_reason" TEXT,
    "cancellation_reason" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "endorsements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "insurer_claim_number" TEXT,
    "policy_id" TEXT NOT NULL,
    "policy_item_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'REPORTED',
    "occurrence_date" DATE NOT NULL,
    "reported_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "location" TEXT,
    "claimed_amount" DECIMAL(14,2),
    "approved_amount" DECIMAL(14,2),
    "deductible_amount" DECIMAL(14,2),
    "paid_amount" DECIMAL(14,2),
    "paid_date" DATE,
    "denied_reason" TEXT,
    "closed_at" TIMESTAMP(3),
    "ai_summary" TEXT,
    "ai_summary_status" "AiSummaryStatus",
    "ai_summary_error" TEXT,
    "ai_summary_requested_at" TIMESTAMP(3),
    "ai_summary_requested_by_id" TEXT,
    "ai_summary_generated_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_history" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "from_status" "ClaimStatus",
    "to_status" "ClaimStatus",
    "note" TEXT,
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claim_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "renewals" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "previous_policy_id" TEXT NOT NULL,
    "new_policy_id" TEXT,
    "status" "RenewalStatus" NOT NULL DEFAULT 'PENDING',
    "due_date" DATE NOT NULL,
    "assigned_to_user_id" TEXT,
    "lost_reason" TEXT,
    "notes" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "renewals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "kind" "CommissionKind" NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
    "policy_id" TEXT NOT NULL,
    "installment_id" TEXT,
    "endorsement_id" TEXT,
    "insurer_id" TEXT NOT NULL,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "base_amount" DECIMAL(14,2) NOT NULL,
    "rate_percent" DECIMAL(5,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "competence_date" DATE NOT NULL,
    "settled_at" DATE,
    "settlement_reference" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_splits" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "commission_id" TEXT NOT NULL,
    "beneficiary_type" "SplitBeneficiaryType" NOT NULL,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "kind" "CommissionKind" NOT NULL,
    "share_percent" DECIMAL(5,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" "SplitStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" DATE,
    "payment_reference" TEXT,
    "reversed_at" TIMESTAMP(3),
    "reversal_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_splits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipelines" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pipelines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_stages" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "pipeline_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "StageKind" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pipeline_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "pipeline_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "client_id" TEXT,
    "lead_name" TEXT,
    "lead_email" TEXT,
    "lead_phone" TEXT,
    "line_id" TEXT,
    "insurer_id" TEXT,
    "expected_premium" DECIMAL(14,2),
    "expected_close_date" DATE,
    "owner_user_id" TEXT,
    "agent_id" TEXT,
    "producer_id" TEXT,
    "status" "DealStatus" NOT NULL DEFAULT 'OPEN',
    "won_at" TIMESTAMP(3),
    "lost_at" TIMESTAMP(3),
    "lost_reason" TEXT,
    "notes" TEXT,
    "ai_summary" TEXT,
    "ai_summary_status" "AiSummaryStatus",
    "ai_summary_error" TEXT,
    "ai_summary_requested_at" TIMESTAMP(3),
    "ai_summary_requested_by_id" TEXT,
    "ai_summary_generated_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_activities" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "type" "DealActivityType" NOT NULL,
    "content" TEXT NOT NULL,
    "due_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deal_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "owner_type" "AttachmentOwnerType" NOT NULL,
    "client_id" TEXT,
    "proposal_id" TEXT,
    "policy_id" TEXT,
    "claim_id" TEXT,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "deleted_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_exports" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "requested_by_id" TEXT NOT NULL,
    "type" "ReportType" NOT NULL,
    "format" "ReportFormat" NOT NULL,
    "filters" JSONB NOT NULL,
    "status" "ExportStatus" NOT NULL DEFAULT 'PENDING',
    "storage_key" TEXT,
    "file_name" TEXT,
    "size_bytes" INTEGER,
    "row_count" INTEGER,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "dedupe_key" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "role" "ChatRole" NOT NULL,
    "content" TEXT NOT NULL,
    "status" "ChatMessageStatus" NOT NULL DEFAULT 'COMPLETE',
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "brokerage_id" TEXT,
    "actor_type" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "changes" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

-- CreateIndex
CREATE INDEX "verifications_expires_at_idx" ON "verifications"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "brokerages_slug_key" ON "brokerages"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "brokerages_cnpj_key" ON "brokerages"("cnpj");

-- CreateIndex
CREATE INDEX "brokerages_status_idx" ON "brokerages"("status");

-- CreateIndex
CREATE INDEX "brokerages_plan_idx" ON "brokerages"("plan");

-- CreateIndex
CREATE INDEX "brokerages_created_at_idx" ON "brokerages"("created_at");

-- CreateIndex
CREATE INDEX "members_brokerage_id_idx" ON "members"("brokerage_id");

-- CreateIndex
CREATE INDEX "members_user_id_idx" ON "members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "members_brokerage_id_user_id_key" ON "members"("brokerage_id", "user_id");

-- CreateIndex
CREATE INDEX "invitations_brokerage_id_idx" ON "invitations"("brokerage_id");

-- CreateIndex
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

-- CreateIndex
CREATE INDEX "invitations_status_idx" ON "invitations"("status");

-- CreateIndex
CREATE INDEX "brokerage_sequences_brokerage_id_idx" ON "brokerage_sequences"("brokerage_id");

-- CreateIndex
CREATE UNIQUE INDEX "brokerage_sequences_brokerage_id_key_key" ON "brokerage_sequences"("brokerage_id", "key");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_idx" ON "clients"("brokerage_id");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_name_idx" ON "clients"("brokerage_id", "name");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_type_idx" ON "clients"("brokerage_id", "type");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_status_idx" ON "clients"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_producer_id_idx" ON "clients"("brokerage_id", "producer_id");

-- CreateIndex
CREATE INDEX "clients_brokerage_id_created_at_idx" ON "clients"("brokerage_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "clients_brokerage_id_document_key" ON "clients"("brokerage_id", "document");

-- CreateIndex
CREATE INDEX "insurers_brokerage_id_idx" ON "insurers"("brokerage_id");

-- CreateIndex
CREATE INDEX "insurers_brokerage_id_status_idx" ON "insurers"("brokerage_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "insurers_brokerage_id_name_key" ON "insurers"("brokerage_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "insurers_brokerage_id_cnpj_key" ON "insurers"("brokerage_id", "cnpj");

-- CreateIndex
CREATE INDEX "insurance_lines_brokerage_id_idx" ON "insurance_lines"("brokerage_id");

-- CreateIndex
CREATE INDEX "insurance_lines_brokerage_id_status_idx" ON "insurance_lines"("brokerage_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "insurance_lines_brokerage_id_code_key" ON "insurance_lines"("brokerage_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "insurance_lines_brokerage_id_name_key" ON "insurance_lines"("brokerage_id", "name");

-- CreateIndex
CREATE INDEX "coverages_brokerage_id_idx" ON "coverages"("brokerage_id");

-- CreateIndex
CREATE INDEX "coverages_brokerage_id_line_id_idx" ON "coverages"("brokerage_id", "line_id");

-- CreateIndex
CREATE INDEX "coverages_brokerage_id_status_idx" ON "coverages"("brokerage_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "coverages_brokerage_id_line_id_code_key" ON "coverages"("brokerage_id", "line_id", "code");

-- CreateIndex
CREATE INDEX "agents_brokerage_id_idx" ON "agents"("brokerage_id");

-- CreateIndex
CREATE INDEX "agents_brokerage_id_status_idx" ON "agents"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "agents_brokerage_id_name_idx" ON "agents"("brokerage_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "agents_brokerage_id_document_key" ON "agents"("brokerage_id", "document");

-- CreateIndex
CREATE UNIQUE INDEX "agents_brokerage_id_user_id_key" ON "agents"("brokerage_id", "user_id");

-- CreateIndex
CREATE INDEX "producers_brokerage_id_idx" ON "producers"("brokerage_id");

-- CreateIndex
CREATE INDEX "producers_brokerage_id_agent_id_idx" ON "producers"("brokerage_id", "agent_id");

-- CreateIndex
CREATE INDEX "producers_brokerage_id_status_idx" ON "producers"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "producers_brokerage_id_name_idx" ON "producers"("brokerage_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "producers_brokerage_id_document_key" ON "producers"("brokerage_id", "document");

-- CreateIndex
CREATE UNIQUE INDEX "producers_brokerage_id_user_id_key" ON "producers"("brokerage_id", "user_id");

-- CreateIndex
CREATE INDEX "covered_items_brokerage_id_idx" ON "covered_items"("brokerage_id");

-- CreateIndex
CREATE INDEX "covered_items_brokerage_id_client_id_idx" ON "covered_items"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "covered_items_brokerage_id_type_idx" ON "covered_items"("brokerage_id", "type");

-- CreateIndex
CREATE INDEX "covered_items_brokerage_id_identifier_idx" ON "covered_items"("brokerage_id", "identifier");

-- CreateIndex
CREATE UNIQUE INDEX "proposals_renewal_id_key" ON "proposals"("renewal_id");

-- CreateIndex
CREATE UNIQUE INDEX "proposals_deal_id_key" ON "proposals"("deal_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_idx" ON "proposals"("brokerage_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_status_idx" ON "proposals"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_client_id_idx" ON "proposals"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_insurer_id_idx" ON "proposals"("brokerage_id", "insurer_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_line_id_idx" ON "proposals"("brokerage_id", "line_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_agent_id_idx" ON "proposals"("brokerage_id", "agent_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_producer_id_idx" ON "proposals"("brokerage_id", "producer_id");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_start_date_idx" ON "proposals"("brokerage_id", "start_date");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_valid_until_idx" ON "proposals"("brokerage_id", "valid_until");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_created_at_idx" ON "proposals"("brokerage_id", "created_at");

-- CreateIndex
CREATE INDEX "proposals_brokerage_id_deleted_at_idx" ON "proposals"("brokerage_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "proposals_brokerage_id_number_key" ON "proposals"("brokerage_id", "number");

-- CreateIndex
CREATE INDEX "proposal_items_brokerage_id_idx" ON "proposal_items"("brokerage_id");

-- CreateIndex
CREATE INDEX "proposal_items_brokerage_id_covered_item_id_idx" ON "proposal_items"("brokerage_id", "covered_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_items_proposal_id_covered_item_id_key" ON "proposal_items"("proposal_id", "covered_item_id");

-- CreateIndex
CREATE INDEX "proposal_item_coverages_brokerage_id_idx" ON "proposal_item_coverages"("brokerage_id");

-- CreateIndex
CREATE INDEX "proposal_item_coverages_brokerage_id_coverage_id_idx" ON "proposal_item_coverages"("brokerage_id", "coverage_id");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_item_coverages_proposal_item_id_coverage_id_key" ON "proposal_item_coverages"("proposal_item_id", "coverage_id");

-- CreateIndex
CREATE UNIQUE INDEX "policies_proposal_id_key" ON "policies"("proposal_id");

-- CreateIndex
CREATE UNIQUE INDEX "policies_previous_policy_id_key" ON "policies"("previous_policy_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_idx" ON "policies"("brokerage_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_status_idx" ON "policies"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_client_id_idx" ON "policies"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_insurer_id_idx" ON "policies"("brokerage_id", "insurer_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_line_id_idx" ON "policies"("brokerage_id", "line_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_agent_id_idx" ON "policies"("brokerage_id", "agent_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_producer_id_idx" ON "policies"("brokerage_id", "producer_id");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_start_date_idx" ON "policies"("brokerage_id", "start_date");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_end_date_idx" ON "policies"("brokerage_id", "end_date");

-- CreateIndex
CREATE INDEX "policies_brokerage_id_issue_date_idx" ON "policies"("brokerage_id", "issue_date");

-- CreateIndex
CREATE UNIQUE INDEX "policies_brokerage_id_policy_number_key" ON "policies"("brokerage_id", "policy_number");

-- CreateIndex
CREATE INDEX "policy_items_brokerage_id_idx" ON "policy_items"("brokerage_id");

-- CreateIndex
CREATE INDEX "policy_items_brokerage_id_policy_id_idx" ON "policy_items"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "policy_items_brokerage_id_covered_item_id_idx" ON "policy_items"("brokerage_id", "covered_item_id");

-- CreateIndex
CREATE INDEX "policy_items_brokerage_id_status_idx" ON "policy_items"("brokerage_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "policy_items_policy_id_covered_item_id_key" ON "policy_items"("policy_id", "covered_item_id");

-- CreateIndex
CREATE INDEX "policy_item_coverages_brokerage_id_idx" ON "policy_item_coverages"("brokerage_id");

-- CreateIndex
CREATE INDEX "policy_item_coverages_brokerage_id_coverage_id_idx" ON "policy_item_coverages"("brokerage_id", "coverage_id");

-- CreateIndex
CREATE UNIQUE INDEX "policy_item_coverages_policy_item_id_coverage_id_key" ON "policy_item_coverages"("policy_item_id", "coverage_id");

-- CreateIndex
CREATE INDEX "policy_installments_brokerage_id_idx" ON "policy_installments"("brokerage_id");

-- CreateIndex
CREATE INDEX "policy_installments_brokerage_id_status_due_date_idx" ON "policy_installments"("brokerage_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "policy_installments_brokerage_id_policy_id_idx" ON "policy_installments"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "policy_installments_brokerage_id_paid_at_idx" ON "policy_installments"("brokerage_id", "paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "policy_installments_policy_id_sequence_key" ON "policy_installments"("policy_id", "sequence");

-- CreateIndex
CREATE INDEX "endorsements_brokerage_id_idx" ON "endorsements"("brokerage_id");

-- CreateIndex
CREATE INDEX "endorsements_brokerage_id_policy_id_idx" ON "endorsements"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "endorsements_brokerage_id_status_idx" ON "endorsements"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "endorsements_brokerage_id_type_idx" ON "endorsements"("brokerage_id", "type");

-- CreateIndex
CREATE INDEX "endorsements_brokerage_id_effective_date_idx" ON "endorsements"("brokerage_id", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "endorsements_policy_id_number_key" ON "endorsements"("policy_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "endorsements_policy_id_insurer_endorsement_number_key" ON "endorsements"("policy_id", "insurer_endorsement_number");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_idx" ON "claims"("brokerage_id");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_status_idx" ON "claims"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_policy_id_idx" ON "claims"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_client_id_idx" ON "claims"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_occurrence_date_idx" ON "claims"("brokerage_id", "occurrence_date");

-- CreateIndex
CREATE INDEX "claims_brokerage_id_created_at_idx" ON "claims"("brokerage_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "claims_brokerage_id_number_key" ON "claims"("brokerage_id", "number");

-- CreateIndex
CREATE INDEX "claim_history_brokerage_id_idx" ON "claim_history"("brokerage_id");

-- CreateIndex
CREATE INDEX "claim_history_brokerage_id_claim_id_created_at_idx" ON "claim_history"("brokerage_id", "claim_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "renewals_previous_policy_id_key" ON "renewals"("previous_policy_id");

-- CreateIndex
CREATE UNIQUE INDEX "renewals_new_policy_id_key" ON "renewals"("new_policy_id");

-- CreateIndex
CREATE INDEX "renewals_brokerage_id_idx" ON "renewals"("brokerage_id");

-- CreateIndex
CREATE INDEX "renewals_brokerage_id_status_idx" ON "renewals"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "renewals_brokerage_id_due_date_idx" ON "renewals"("brokerage_id", "due_date");

-- CreateIndex
CREATE INDEX "renewals_brokerage_id_assigned_to_user_id_idx" ON "renewals"("brokerage_id", "assigned_to_user_id");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_idx" ON "commissions"("brokerage_id");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_status_idx" ON "commissions"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_kind_idx" ON "commissions"("brokerage_id", "kind");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_policy_id_idx" ON "commissions"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_insurer_id_idx" ON "commissions"("brokerage_id", "insurer_id");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_competence_date_idx" ON "commissions"("brokerage_id", "competence_date");

-- CreateIndex
CREATE INDEX "commissions_brokerage_id_installment_id_idx" ON "commissions"("brokerage_id", "installment_id");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_brokerage_id_source_key_key" ON "commissions"("brokerage_id", "source_key");

-- CreateIndex
CREATE INDEX "commission_splits_brokerage_id_idx" ON "commission_splits"("brokerage_id");

-- CreateIndex
CREATE INDEX "commission_splits_brokerage_id_status_idx" ON "commission_splits"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "commission_splits_brokerage_id_agent_id_idx" ON "commission_splits"("brokerage_id", "agent_id");

-- CreateIndex
CREATE INDEX "commission_splits_brokerage_id_producer_id_idx" ON "commission_splits"("brokerage_id", "producer_id");

-- CreateIndex
CREATE INDEX "commission_splits_brokerage_id_beneficiary_type_idx" ON "commission_splits"("brokerage_id", "beneficiary_type");

-- CreateIndex
CREATE UNIQUE INDEX "commission_splits_commission_id_beneficiary_type_key" ON "commission_splits"("commission_id", "beneficiary_type");

-- CreateIndex
CREATE UNIQUE INDEX "pipelines_brokerage_id_key" ON "pipelines"("brokerage_id");

-- CreateIndex
CREATE INDEX "pipelines_brokerage_id_idx" ON "pipelines"("brokerage_id");

-- CreateIndex
CREATE INDEX "pipeline_stages_brokerage_id_idx" ON "pipeline_stages"("brokerage_id");

-- CreateIndex
CREATE INDEX "pipeline_stages_brokerage_id_pipeline_id_position_idx" ON "pipeline_stages"("brokerage_id", "pipeline_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_pipeline_id_name_key" ON "pipeline_stages"("pipeline_id", "name");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_idx" ON "deals"("brokerage_id");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_stage_id_position_idx" ON "deals"("brokerage_id", "stage_id", "position");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_status_idx" ON "deals"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_client_id_idx" ON "deals"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_owner_user_id_idx" ON "deals"("brokerage_id", "owner_user_id");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_agent_id_idx" ON "deals"("brokerage_id", "agent_id");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_producer_id_idx" ON "deals"("brokerage_id", "producer_id");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_expected_close_date_idx" ON "deals"("brokerage_id", "expected_close_date");

-- CreateIndex
CREATE INDEX "deals_brokerage_id_created_at_idx" ON "deals"("brokerage_id", "created_at");

-- CreateIndex
CREATE INDEX "deal_activities_brokerage_id_idx" ON "deal_activities"("brokerage_id");

-- CreateIndex
CREATE INDEX "deal_activities_brokerage_id_deal_id_created_at_idx" ON "deal_activities"("brokerage_id", "deal_id", "created_at");

-- CreateIndex
CREATE INDEX "deal_activities_brokerage_id_due_at_idx" ON "deal_activities"("brokerage_id", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_storage_key_key" ON "attachments"("storage_key");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_idx" ON "attachments"("brokerage_id");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_owner_type_idx" ON "attachments"("brokerage_id", "owner_type");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_client_id_idx" ON "attachments"("brokerage_id", "client_id");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_proposal_id_idx" ON "attachments"("brokerage_id", "proposal_id");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_policy_id_idx" ON "attachments"("brokerage_id", "policy_id");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_claim_id_idx" ON "attachments"("brokerage_id", "claim_id");

-- CreateIndex
CREATE INDEX "attachments_brokerage_id_deleted_at_idx" ON "attachments"("brokerage_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "report_exports_storage_key_key" ON "report_exports"("storage_key");

-- CreateIndex
CREATE INDEX "report_exports_brokerage_id_idx" ON "report_exports"("brokerage_id");

-- CreateIndex
CREATE INDEX "report_exports_brokerage_id_requested_by_id_created_at_idx" ON "report_exports"("brokerage_id", "requested_by_id", "created_at");

-- CreateIndex
CREATE INDEX "report_exports_brokerage_id_status_idx" ON "report_exports"("brokerage_id", "status");

-- CreateIndex
CREATE INDEX "report_exports_expires_at_idx" ON "report_exports"("expires_at");

-- CreateIndex
CREATE INDEX "notifications_brokerage_id_idx" ON "notifications"("brokerage_id");

-- CreateIndex
CREATE INDEX "notifications_brokerage_id_user_id_read_at_idx" ON "notifications"("brokerage_id", "user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_brokerage_id_user_id_created_at_idx" ON "notifications"("brokerage_id", "user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_brokerage_id_user_id_dedupe_key_key" ON "notifications"("brokerage_id", "user_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "chat_sessions_brokerage_id_idx" ON "chat_sessions"("brokerage_id");

-- CreateIndex
CREATE INDEX "chat_sessions_brokerage_id_user_id_last_message_at_idx" ON "chat_sessions"("brokerage_id", "user_id", "last_message_at");

-- CreateIndex
CREATE INDEX "chat_messages_brokerage_id_idx" ON "chat_messages"("brokerage_id");

-- CreateIndex
CREATE INDEX "chat_messages_brokerage_id_session_id_created_at_idx" ON "chat_messages"("brokerage_id", "session_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_brokerage_id_idx" ON "audit_logs"("brokerage_id");

-- CreateIndex
CREATE INDEX "audit_logs_brokerage_id_created_at_idx" ON "audit_logs"("brokerage_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs"("actor_user_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brokerage_sequences" ADD CONSTRAINT "brokerage_sequences_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurers" ADD CONSTRAINT "insurers_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insurance_lines" ADD CONSTRAINT "insurance_lines_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coverages" ADD CONSTRAINT "coverages_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coverages" ADD CONSTRAINT "coverages_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "insurance_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agents" ADD CONSTRAINT "agents_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producers" ADD CONSTRAINT "producers_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "producers" ADD CONSTRAINT "producers_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "covered_items" ADD CONSTRAINT "covered_items_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "covered_items" ADD CONSTRAINT "covered_items_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_insurer_id_fkey" FOREIGN KEY ("insurer_id") REFERENCES "insurers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "insurance_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_renewal_id_fkey" FOREIGN KEY ("renewal_id") REFERENCES "renewals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_items" ADD CONSTRAINT "proposal_items_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_items" ADD CONSTRAINT "proposal_items_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_items" ADD CONSTRAINT "proposal_items_covered_item_id_fkey" FOREIGN KEY ("covered_item_id") REFERENCES "covered_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_item_coverages" ADD CONSTRAINT "proposal_item_coverages_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_item_coverages" ADD CONSTRAINT "proposal_item_coverages_proposal_item_id_fkey" FOREIGN KEY ("proposal_item_id") REFERENCES "proposal_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_item_coverages" ADD CONSTRAINT "proposal_item_coverages_coverage_id_fkey" FOREIGN KEY ("coverage_id") REFERENCES "coverages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_previous_policy_id_fkey" FOREIGN KEY ("previous_policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_insurer_id_fkey" FOREIGN KEY ("insurer_id") REFERENCES "insurers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "insurance_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policies" ADD CONSTRAINT "policies_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_items" ADD CONSTRAINT "policy_items_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_items" ADD CONSTRAINT "policy_items_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_items" ADD CONSTRAINT "policy_items_covered_item_id_fkey" FOREIGN KEY ("covered_item_id") REFERENCES "covered_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_item_coverages" ADD CONSTRAINT "policy_item_coverages_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_item_coverages" ADD CONSTRAINT "policy_item_coverages_policy_item_id_fkey" FOREIGN KEY ("policy_item_id") REFERENCES "policy_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_item_coverages" ADD CONSTRAINT "policy_item_coverages_coverage_id_fkey" FOREIGN KEY ("coverage_id") REFERENCES "coverages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_installments" ADD CONSTRAINT "policy_installments_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_installments" ADD CONSTRAINT "policy_installments_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_installments" ADD CONSTRAINT "policy_installments_endorsement_id_fkey" FOREIGN KEY ("endorsement_id") REFERENCES "endorsements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "endorsements" ADD CONSTRAINT "endorsements_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_policy_item_id_fkey" FOREIGN KEY ("policy_item_id") REFERENCES "policy_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_history" ADD CONSTRAINT "claim_history_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_history" ADD CONSTRAINT "claim_history_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewals" ADD CONSTRAINT "renewals_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewals" ADD CONSTRAINT "renewals_previous_policy_id_fkey" FOREIGN KEY ("previous_policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewals" ADD CONSTRAINT "renewals_new_policy_id_fkey" FOREIGN KEY ("new_policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "policy_installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_endorsement_id_fkey" FOREIGN KEY ("endorsement_id") REFERENCES "endorsements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_insurer_id_fkey" FOREIGN KEY ("insurer_id") REFERENCES "insurers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_splits" ADD CONSTRAINT "commission_splits_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_splits" ADD CONSTRAINT "commission_splits_commission_id_fkey" FOREIGN KEY ("commission_id") REFERENCES "commissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_splits" ADD CONSTRAINT "commission_splits_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_splits" ADD CONSTRAINT "commission_splits_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipelines" ADD CONSTRAINT "pipelines_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_stages" ADD CONSTRAINT "pipeline_stages_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pipeline_stages" ADD CONSTRAINT "pipeline_stages_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "pipelines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_pipeline_id_fkey" FOREIGN KEY ("pipeline_id") REFERENCES "pipelines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "pipeline_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "insurance_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_insurer_id_fkey" FOREIGN KEY ("insurer_id") REFERENCES "insurers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_producer_id_fkey" FOREIGN KEY ("producer_id") REFERENCES "producers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_activities" ADD CONSTRAINT "deal_activities_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_activities" ADD CONSTRAINT "deal_activities_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_exports" ADD CONSTRAINT "report_exports_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_brokerage_id_fkey" FOREIGN KEY ("brokerage_id") REFERENCES "brokerages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
