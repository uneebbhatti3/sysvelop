-- CreateTable
CREATE TABLE "admin_roles" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" VARCHAR(240) NOT NULL DEFAULT '',
    "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "user" ADD COLUMN "role_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "admin_roles_name_key" ON "admin_roles"("name");

-- CreateIndex
CREATE INDEX "user_role_id_idx" ON "user"("role_id");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed default Super Admin role and assign existing admin users to it.
INSERT INTO "admin_roles" ("id", "name", "description", "permissions", "is_system")
VALUES (
    'role_super_admin',
    'Super Admin',
    'Full access to all admin modules, roles, and users.',
    ARRAY['enquiries', 'applications', 'campaigns', 'clients', 'case-studies', 'services', 'testimonials', 'careers', 'invoices', 'users'],
    true
)
ON CONFLICT ("name") DO NOTHING;

UPDATE "user" SET "role_id" = 'role_super_admin' WHERE "role_id" IS NULL;
