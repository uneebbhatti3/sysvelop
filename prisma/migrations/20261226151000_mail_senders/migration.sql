CREATE TABLE IF NOT EXISTS "mail_senders" (
    "id" TEXT NOT NULL,
    "label" VARCHAR(80) NOT NULL DEFAULT '',
    "email" VARCHAR(254) NOT NULL,
    "host" VARCHAR(120) NOT NULL DEFAULT 'smtp.hostinger.com',
    "port" INTEGER NOT NULL DEFAULT 465,
    "password_enc" TEXT NOT NULL,
    "daily_limit" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "position" SERIAL NOT NULL,
    "cooldown_until" TIMESTAMPTZ(6),
    "last_error" VARCHAR(300) NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_senders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mail_senders_email_key" ON "mail_senders"("email");
CREATE INDEX IF NOT EXISTS "mail_senders_enabled_position_idx" ON "mail_senders"("enabled", "position");

ALTER TABLE "campaign_recipients" ADD COLUMN IF NOT EXISTS "sender_email" VARCHAR(254) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "campaign_recipients_sender_email_sent_at_idx" ON "campaign_recipients"("sender_email", "sent_at");
