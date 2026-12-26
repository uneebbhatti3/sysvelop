import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CAMPAIGN_LABELS, dateTime } from "@/lib/campaign/labels";
import { ifReady, listSendersForAdmin, mailSettings, sendingProblems, testMode } from "@/lib/campaign/server";
import { TEST_KEY, type CampaignStatus } from "@/lib/campaign/store";
import { db } from "@/lib/db";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { SendingNotice } from "@/components/admin/campaign-controls";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function CampaignsPage() {
  return (
    <ContentPage title="Email campaigns">
      <Campaigns />
    </ContentPage>
  );
}

type Row = { id: string; name: string; status: CampaignStatus; created_at: Date; total: number; sent: number; failed: number; test: boolean };

async function Campaigns() {
  await requireAdmin();
  await connection();
  const rows = await ifReady(() => db()<Row[]>`
    select c.id, c.name, c.status::text as status, c.created_at, count(r.id)::int as total,
      (count(*) filter (where r.status = 'SENT'))::int as sent,
      (count(*) filter (where r.status = 'FAILED'))::int as failed,
      c.request_key like ${TEST_KEY + "%"} as test
    from campaigns c left join campaign_recipients r on r.campaign_id = c.id
    group by c.id order by c.created_at desc
  `);
  if (!rows) return <SetupNotice />;
  const { timeZone } = mailSettings();
  const [problems, senders] = await Promise.all([sendingProblems(), listSendersForAdmin()]);
  const activeCount = senders?.filter((s) => s.enabled).length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <SendingNotice problems={problems} />
      {testMode() ? <p role="status" className="rounded-lg border bg-card p-4 text-sm">Test mode: every email goes to you, not to the leads.</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {activeCount > 0
            ? `${activeCount} active sender account${activeCount === 1 ? "" : "s"} (auto-failover enabled). “Sent” means the mail server accepted it.`
            : "“Sent” means the mail server accepted it."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/campaigns/senders" className={buttonVariants({ variant: "outline", className: "h-11 px-4 md:h-9" })}>
            Sender accounts
          </Link>
          <Link href="/admin/campaigns/suppressions" className={buttonVariants({ variant: "outline", className: "h-11 px-4 md:h-9" })}>
            Do not email
          </Link>
          <Link href="/admin/campaigns/new" className={buttonVariants({ className: "h-11 px-4 md:h-9" })}>
            <PlusIcon />
            New campaign
          </Link>
        </div>
      </div>

      {rows.length ? (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead className="text-right">Sent</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="max-w-64 whitespace-normal">
                    <Link href={`/admin/campaigns/${c.id}`} className="font-medium break-words hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{dateTime(c.created_at, timeZone)}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.sent} of {c.total}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{c.failed}</TableCell>
                  <TableCell>
                    <Badge variant={c.status === "SENDING" ? "default" : c.status === "COMPLETED" ? "secondary" : "outline"}>{CAMPAIGN_LABELS[c.status]}</Badge>
                    {c.test ? <Badge variant="outline" className="ml-1">Test</Badge> : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No campaigns yet.</p>
      )}
    </div>
  );
}
