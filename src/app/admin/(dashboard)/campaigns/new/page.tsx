import { connection } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { activeSmtpConfig, ifReady, listSendersForAdmin, mailSettings, sendingProblems, testMode } from "@/lib/campaign/server";
import { db } from "@/lib/db";
import { CampaignEditor, type Template } from "@/components/admin/campaign-editor";
import { ContentPage, SetupNotice } from "@/components/admin/content-page";

export default function NewCampaignPage() {
  return (
    <ContentPage title="New campaign">
      <Editor />
    </ContentPage>
  );
}

async function Editor() {
  const session = await requireAdmin();
  await connection();
  const templates = await ifReady(async () => [...(await db()<Template[]>`select id, name, subject, body from email_templates order by name`)]);
  if (!templates) return <SetupNotice />;
  const { sender } = mailSettings();
  const [smtp, problems, allSenders] = await Promise.all([activeSmtpConfig(), sendingProblems(), listSendersForAdmin()]);
  const senderOptions = (allSenders ?? []).filter((s) => s.enabled).map((s) => ({ email: s.email, label: s.label }));

  return (
    <CampaignEditor
      templates={templates}
      sender={{ ...sender, from: smtp.user }}
      senderOptions={senderOptions}
      adminEmail={session.user.email}
      problems={problems}
      testMode={testMode()}
    />
  );
}
