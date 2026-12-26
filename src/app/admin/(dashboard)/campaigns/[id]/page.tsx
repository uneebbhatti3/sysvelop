import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CAMPAIGN_LABELS, RECIPIENT_LABELS, dateTime } from "@/lib/campaign/labels";
import { ifReady, listSendersForAdmin, mailSettings, sendingProblems, testMode } from "@/lib/campaign/server";
import { TEST_KEY, isMaybeSent, type CampaignStatus, type RecipientStatus } from "@/lib/campaign/store";
import { db } from "@/lib/db";
import { ID_PATTERN } from "@/lib/id";
import { CampaignControls, SendingNotice } from "@/components/admin/campaign-controls";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function CampaignPage({ params }: PageProps<"/admin/campaigns/[id]">) {
  return (
    <ContentPage title="Campaign">
      <Campaign params={params} />
    </ContentPage>
  );
}

type Recipient = { id: string; name: string; company_name: string; email: string; sender_email: string; email_subject: string; email_content: string; status: RecipientStatus; error: string; updated_at: Date };

async function Campaign({ params }: Pick<PageProps<"/admin/campaigns/[id]">, "params">) {
  await requireAdmin();
  await connection();
  const { id } = await params;
  if (!ID_PATTERN.test(id)) notFound();

  const found = await ifReady(async () => {
    const sql = db();
    const [campaign] = await sql<{ name: string; subject: string; body: string; status: CampaignStatus; sender_email: string; note: string; request_key: string }[]>`
      select name, subject, body, status::text as status, sender_email, note, request_key from campaigns where id = ${id}
    `;
    // shortcut: the whole list on one page; a campaign holds 2,000 rows at most.
    const recipients = await sql<Recipient[]>`
      select id, name, company_name, email, sender_email, email_subject, email_content, status::text as status, error, updated_at
      from campaign_recipients where campaign_id = ${id} order by position
    `;
    return { campaign, recipients };
  });
  if (!found) return <SetupNotice />;
  const { campaign, recipients } = found;
  if (!campaign) notFound();

  const { timeZone } = mailSettings();
  const allSenders = await listSendersForAdmin();
  const senderOptions = (allSenders ?? []).filter((s) => s.enabled).map((s) => ({ email: s.email, label: s.label }));
  const isTest = campaign.request_key.startsWith(TEST_KEY);
  // This server sends only the kind of campaign its mode matches.
  const runHere = isTest === testMode();
  const count = (s: RecipientStatus) => recipients.filter((r) => r.status === s).length;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/campaigns" className="text-sm text-muted-foreground hover:underline">
        ← All campaigns
      </Link>
      {campaign.status === "SENDING" ? <SendingNotice problems={await sendingProblems()} /> : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-medium break-words">{campaign.name}</h2>
          <Badge variant={campaign.status === "SENDING" ? "default" : "outline"}>{CAMPAIGN_LABELS[campaign.status]}</Badge>
          {isTest ? <Badge variant="outline">Test</Badge> : null}
        </div>
        {isTest ? <p className="text-sm text-muted-foreground">Test campaign: every email goes to you, not to the leads.</p> : null}
        {runHere && campaign.status === "SENDING" ? (
          <p className="text-sm text-muted-foreground">
            Sending in the background — you can safely leave or close this page.
          </p>
        ) : null}
        {campaign.note ? (
          <p role="alert" className="text-sm break-words text-destructive">
            {campaign.note}
          </p>
        ) : null}
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {(Object.keys(RECIPIENT_LABELS) as RecipientStatus[]).map((s) => (
            <div key={s} className="flex gap-1.5">
              <dt className="text-muted-foreground">{RECIPIENT_LABELS[s]}</dt>
              <dd className="tabular-nums">{count(s)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <CampaignControls
        id={id}
        runHere={runHere}
        status={campaign.status}
        senderEmail={campaign.sender_email}
        senderOptions={senderOptions}
        retryable={recipients.filter((r) => r.status === "FAILED" && !isMaybeSent(r.error)).length}
      />

      <details className="rounded-lg border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">Message</summary>
        {campaign.subject ? (
          <p className="mt-3 font-medium break-words">{campaign.subject}</p>
        ) : (
          <p className="mt-3 text-muted-foreground">Each recipient uses their own subject from the uploaded lead file.</p>
        )}
        {campaign.body ? (
          <p className="mt-2 break-words whitespace-pre-wrap">{campaign.body}</p>
        ) : (
          <p className="mt-2 text-muted-foreground">Each recipient uses their own email content from the uploaded lead file.</p>
        )}
      </details>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lead</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recipients.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="max-w-72 break-words whitespace-normal">
                  <span className="font-medium">{r.name}</span>, {r.company_name}
                  <p className="text-xs text-muted-foreground">
                    {r.email}
                    {r.sender_email ? ` · via ${r.sender_email}` : ""}
                  </p>
                  {r.email_subject || r.email_content ? (
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary className="cursor-pointer hover:underline">Custom email</summary>
                      {r.email_subject ? <p className="mt-1 font-medium text-foreground">{r.email_subject}</p> : null}
                      {r.email_content ? <p className="mt-1 whitespace-pre-wrap text-foreground">{r.email_content}</p> : null}
                    </details>
                  ) : null}
                  {r.error ? <p className="text-xs text-destructive">{r.error}</p> : null}
                </TableCell>
                <TableCell>
                  <Badge variant={r.status === "SENT" ? "secondary" : r.status === "FAILED" ? "destructive" : "outline"}>{RECIPIENT_LABELS[r.status]}</Badge>
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">{dateTime(r.updated_at, timeZone)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
