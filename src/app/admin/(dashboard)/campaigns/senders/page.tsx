import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listSendersForAdmin } from "@/lib/campaign/server";
import { CampaignSenders } from "@/components/admin/campaign-senders";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";

export default function CampaignSendersPage() {
  return (
    <ContentPage title="Sender accounts">
      <Senders />
    </ContentPage>
  );
}

async function Senders() {
  await requireAdmin();
  await connection();
  const senders = await listSendersForAdmin();
  if (!senders) return <SetupNotice />;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/campaigns" className="text-sm text-muted-foreground hover:underline">
        ← All campaigns
      </Link>
      <CampaignSenders initial={senders} />
    </div>
  );
}
