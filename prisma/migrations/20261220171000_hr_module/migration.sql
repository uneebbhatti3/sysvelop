-- CreateEnum
CREATE TYPE "employee_category" AS ENUM ('STAFF', 'ENGINEER', 'INTERN', 'COMMISSION');

-- CreateEnum
CREATE TYPE "employee_status" AS ENUM ('ACTIVE', 'ON_LEAVE', 'TERMINATED');

-- CreateEnum
CREATE TYPE "compensation_type" AS ENUM ('MONTHLY_SALARY', 'STIPEND', 'COMMISSION_PER_ORDER', 'HYBRID');

-- CreateEnum
CREATE TYPE "offer_status" AS ENUM ('DRAFT', 'SENT', 'SIGNED', 'CONVERTED', 'DECLINED');

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "employee_code" VARCHAR(40) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "cnic_or_id" VARCHAR(60) NOT NULL DEFAULT '',
    "address" VARCHAR(400) NOT NULL DEFAULT '',
    "designation" VARCHAR(120) NOT NULL,
    "department" VARCHAR(80) NOT NULL DEFAULT '',
    "category" "employee_category" NOT NULL,
    "work_mode" VARCHAR(40) NOT NULL DEFAULT 'Remote',
    "compensation_type" "compensation_type" NOT NULL,
    "salary_amount" VARCHAR(80) NOT NULL DEFAULT '',
    "commission_rate" VARCHAR(120) NOT NULL DEFAULT '',
    "joining_date" DATE NOT NULL,
    "probation_period" VARCHAR(80) NOT NULL DEFAULT '',
    "reporting_to" VARCHAR(120) NOT NULL DEFAULT '',
    "terms" TEXT NOT NULL DEFAULT '',
    "status" "employee_status" NOT NULL DEFAULT 'ACTIVE',
    "appointment_number" VARCHAR(40) NOT NULL,
    "appointment_token" VARCHAR(64) NOT NULL,
    "appointment_sent_at" TIMESTAMPTZ(6),
    "source_offer_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_offers" (
    "id" TEXT NOT NULL,
    "offer_number" VARCHAR(40) NOT NULL,
    "share_token" VARCHAR(64) NOT NULL,
    "candidate_name" VARCHAR(120) NOT NULL,
    "candidate_email" VARCHAR(254) NOT NULL,
    "candidate_phone" VARCHAR(40) NOT NULL DEFAULT '',
    "candidate_address" VARCHAR(400) NOT NULL DEFAULT '',
    "designation" VARCHAR(120) NOT NULL,
    "department" VARCHAR(80) NOT NULL DEFAULT '',
    "category" "employee_category" NOT NULL,
    "work_mode" VARCHAR(40) NOT NULL DEFAULT 'Remote',
    "compensation_type" "compensation_type" NOT NULL,
    "salary_amount" VARCHAR(80) NOT NULL DEFAULT '',
    "commission_rate" VARCHAR(120) NOT NULL DEFAULT '',
    "joining_date" DATE NOT NULL,
    "expires_at" DATE,
    "probation_period" VARCHAR(80) NOT NULL DEFAULT '',
    "reporting_to" VARCHAR(120) NOT NULL DEFAULT '',
    "terms" TEXT NOT NULL DEFAULT '',
    "status" "offer_status" NOT NULL DEFAULT 'SENT',
    "sent_at" TIMESTAMPTZ(6),
    "signed_name" VARCHAR(120) NOT NULL DEFAULT '',
    "signed_cnic_or_id" VARCHAR(60) NOT NULL DEFAULT '',
    "signature_data" TEXT NOT NULL DEFAULT '',
    "signed_at" TIMESTAMPTZ(6),
    "declined_reason" VARCHAR(400) NOT NULL DEFAULT '',
    "reviewed_at" TIMESTAMPTZ(6),
    "employee_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_offers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_employee_code_key" ON "employees"("employee_code");
CREATE UNIQUE INDEX "employees_appointment_number_key" ON "employees"("appointment_number");
CREATE UNIQUE INDEX "employees_appointment_token_key" ON "employees"("appointment_token");
CREATE UNIQUE INDEX "employees_source_offer_id_key" ON "employees"("source_offer_id");
CREATE INDEX "employees_category_idx" ON "employees"("category");
CREATE INDEX "employees_status_idx" ON "employees"("status");
CREATE INDEX "employees_created_at_idx" ON "employees"("created_at");

CREATE UNIQUE INDEX "job_offers_offer_number_key" ON "job_offers"("offer_number");
CREATE UNIQUE INDEX "job_offers_share_token_key" ON "job_offers"("share_token");
CREATE INDEX "job_offers_status_idx" ON "job_offers"("status");
CREATE INDEX "job_offers_created_at_idx" ON "job_offers"("created_at");

-- Grant 'hr' permission to Super Admin role
UPDATE "admin_roles"
SET "permissions" = array_append("permissions", 'hr')
WHERE "is_system" = true AND NOT ('hr' = ANY("permissions"));
