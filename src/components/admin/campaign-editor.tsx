"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import { FIELDS, MAX_CSV_BYTES, MAX_ROWS, guessMapping, parseCsv, type Lead, type Mapping, type MappingField, type Rejected } from "@/lib/campaign/csv";
import { PLACEHOLDERS, buildMessage, templateProblems, type Sender } from "@/lib/campaign/template";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { xlsxToCsv } from "@/lib/campaign/xlsx";
import { SendingNotice } from "./campaign-controls";
import { Field, Panel, controlClass } from "./content-form";

export type Template = { id: string; name: string; subject: string; body: string };
type Upload = { csv: string; headers: string[] };
type Review = { valid: Lead[]; rejected: Rejected[] };

const API = "/api/admin/campaigns";
const button = "h-11 px-4 md:h-9";
const input = "h-11 bg-card md:h-9";
const select = `${controlClass} h-11 md:h-9`;
const LABELS: Record<MappingField, string> = {
  name: "Name",
  company_name: "Company name",
  email: "Email",
  email_subject: "Email subject (optional)",
  email_content: "Email content (optional)",
};
const complete = (m: Mapping) => FIELDS.every((f) => m[f] >= 0);

export function CampaignEditor({
  templates,
  sender,
  senderOptions = [],
  adminEmail,
  problems,
  testMode,
}: {
  templates: Template[];
  sender: Sender;
  senderOptions?: { email: string; label: string }[];
  adminEmail: string;
  problems: string[];
  testMode: boolean;
}) {
  const router = useRouter();
  const [upload, setUpload] = React.useState<Upload | null>(null);
  const [mapping, setMapping] = React.useState<Mapping>({ name: -1, company_name: -1, email: -1, email_subject: -1, email_content: -1 });
  const [review, setReview] = React.useState<Review | null>(null);
  const [csvError, setCsvError] = React.useState("");

  const [templateId, setTemplateId] = React.useState("");
  const [templateName, setTemplateName] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");

  const [sample, setSample] = React.useState(0);
  // The server's proof that this exact subject and message were tested.
  const [tested, setTested] = React.useState<{ subject: string; body: string; proof: string } | null>(null);
  const [name, setName] = React.useState("");
  const [selectedSender, setSelectedSender] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [requestKey, setRequestKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  const subjectRef = React.useRef<HTMLInputElement>(null);
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);
  const lastField = React.useRef<"subject" | "body">("body");
  const latestCheck = React.useRef(0);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // Pages are hidden, not unmounted, on navigation: don't come back to an open dialog.
  React.useLayoutEffect(() => () => setRequestKey(null), []);

  async function check(csv: string, map: Mapping) {
    const mine = ++latestCheck.current;
    setReview(null);
    setCsvError("");
    setSample(0);
    if (!complete(map)) return;
    const result = await callApi<Review>(`${API}/preview`, "POST", { csv, mapping: map });
    if (mine !== latestCheck.current) return; // a newer choice is already being checked
    if (result.ok) setReview(result.data);
    else setCsvError(result.message);
  }

  async function readFile(file: File | undefined) {
    latestCheck.current++;
    setUpload(null);
    setReview(null);
    setCsvError("");
    if (!file) return;
    if (file.size > MAX_CSV_BYTES) return setCsvError("The file is larger than 1 MB.");
    try {
      const type = file.name.toLowerCase().split(".").pop();
      if (type !== "csv" && type !== "xlsx") return setCsvError("Choose a .csv or .xlsx file. Save an older .xls or a PDF list as one of those first.");
      const csv = type === "xlsx" ? await xlsxToCsv(await file.arrayBuffer()) : await file.text();
      const [headers] = parseCsv(csv);
      if (!headers) return setCsvError("The file is empty.");
      const map = guessMapping(headers);
      setUpload({ csv, headers });
      setMapping(map);
      await check(csv, map);
    } catch (e) {
      setCsvError((e as Error).message);
    }
  }

  function insert(placeholder: string) {
    const field = lastField.current;
    const el = field === "subject" ? subjectRef.current : bodyRef.current;
    if (!el) return;
    const token = `{{${placeholder}}}`;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    (field === "subject" ? setSubject : setBody)(el.value.slice(0, start) + token + el.value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function chooseTemplate(id: string) {
    const t = templates.find((x) => x.id === id);
    setTemplateId(id);
    setTemplateName(t?.name ?? "");
    if (t) {
      setSubject(t.subject);
      setBody(t.body);
    }
  }

  const saveTemplate = (asNew: boolean) =>
    startTransition(async () => {
      const result = await callApi<{ id: string }>(`${API}/templates`, "POST", { id: asNew ? undefined : templateId, name: templateName, subject, body });
      if (!result.ok) return void toast.error(result.message);
      setTemplateId(result.data.id);
      toast.success("Template saved");
      router.refresh();
    });

  const deleteTemplate = () =>
    startTransition(async () => {
      const result = await callApi(`${API}/templates`, "DELETE", { id: templateId });
      if (!result.ok) return void toast.error(result.message);
      chooseTemplate("");
      toast.success("Template deleted");
      router.refresh();
    });

  const leads = review?.valid ?? [];
  const lead = leads[Math.min(sample, leads.length - 1)];
  const withSubject = leads.filter((l) => Boolean(l.emailSubject)).length;
  const allHaveSubject = leads.length > 0 && withSubject === leads.length;
  const someHaveSubject = withSubject > 0 && !allHaveSubject;
  const withContent = leads.filter((l) => Boolean(l.emailContent)).length;
  const allHaveContent = leads.length > 0 && withContent === leads.length;
  const someHaveContent = withContent > 0 && !allHaveContent;
  const written = Boolean(subject.trim() || body.trim() || (allHaveSubject && allHaveContent));
  const templateFaults = written ? templateProblems(subject, body, { subjectOptional: allHaveSubject, bodyOptional: allHaveContent }) : [];
  const contentFaults = leads.flatMap((l) => {
    if (!l.emailSubject && !l.emailContent) return [];
    const rowSubject = l.emailSubject || subject.trim() || "x";
    const rowBody = l.emailContent || body.trim() || "x";
    return templateProblems(rowSubject, rowBody).map((msg) => `Row ${l.row}: ${msg}`);
  });
  const faults = [...templateFaults, ...contentFaults];
  const ready = written && !faults.length;
  const canSaveTemplate = ready && Boolean(subject.trim() && body.trim());
  const effectiveFrom = selectedSender || sender.from;
  const preview =
    ready && lead
      ? buildMessage({ subject, body }, lead, "test", { ...sender, from: effectiveFrom, postalAddress: sender.postalAddress || "[Postal address not set yet]" })
      : null;
  const proof = tested && tested.subject === subject && tested.body === body ? tested.proof : null;

  const blocked = [
    !lead && "Upload a file with at least one row that can be sent.",
    !ready && "Finish the message.",
    !name.trim() && "Name the campaign.",
    ...problems,
  ].filter((p): p is string => Boolean(p));

  const sendTest = () =>
    startTransition(async () => {
      setError("");
      const result = await callApi<{ to: string; proof: string }>(`${API}/test`, "POST", { subject, body, lead, senderEmail: selectedSender });
      if (!result.ok) return setError(result.message);
      setTested({ subject, body, proof: result.data.proof });
      toast.success(`Test sent to ${result.data.to}`);
    });

  const start = () =>
    startTransition(async () => {
      if (!upload || !requestKey) return;
      const result = await callApi<{ id: string }>(API, "POST", {
        requestKey,
        name,
        senderEmail: selectedSender,
        csv: upload.csv,
        mapping,
        subject,
        body,
        ...(proof ? { testProof: proof } : {}),
        consent,
      });
      setRequestKey(null);
      if (!result.ok) return setError(result.message);
      // This page stays mounted: clear it so the same list can't be sent by coming back.
      setUpload(null);
      setReview(null);
      setTested(null);
      setName("");
      setConsent(false);
      if (fileRef.current) fileRef.current.value = "";
      router.push(`/admin/campaigns/${result.data.id}`);
    });

  return (
    <div className="flex flex-col gap-6">
      <SendingNotice problems={problems} />
      {testMode ? (
        <p role="status" className="rounded-lg border bg-card p-4 text-sm break-words">
          Test mode: every email goes to {adminEmail}, not to the leads.
        </p>
      ) : null}

      <Panel title="1. Recipients" hint={`A CSV or Excel (.xlsx) file with name, company name, email, and optional email subject and email content columns. Up to 1 MB and ${MAX_ROWS} rows. Only the first sheet is read.`} error={csvError}>
        <Field label="Lead file">
          {(props) => (
            <input
              {...props}
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="text-sm file:mr-3 file:h-11 file:rounded-md file:border file:border-input file:bg-card file:px-3 md:file:h-9"
              // Cleared first, so choosing the same file again after editing it reads it again.
              onClick={(e) => (e.currentTarget.value = "")}
              onChange={(e) => readFile(e.target.files?.[0])}
            />
          )}
        </Field>
        {upload ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {([...FIELDS, "email_subject", "email_content"] as MappingField[]).map((f) => {
                const optional = f === "email_subject" || f === "email_content";
                const value = mapping[f] ?? -1;
                return (
                  <Field key={f} label={`${LABELS[f]} column`}>
                    {(props) => (
                      <select
                        {...props}
                        className={select}
                        value={value}
                        onChange={(e) => {
                          const next = { ...mapping, [f]: Number(e.target.value) };
                          setMapping(next);
                          check(upload.csv, next);
                        }}
                      >
                        <option value={-1}>{optional ? (f === "email_subject" ? "None (use subject below)" : "None (use message below)") : "Choose…"}</option>
                        {upload.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h || `Column ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                );
              })}
            </div>
          </>
        ) : null}
        {review ? (
          <div className="flex flex-col gap-3">
            <p role="status" className="text-sm font-medium">
              {review.valid.length} ready to send, {review.rejected.length} rejected
            </p>
            {review.rejected.length ? <Rows title="Rejected rows" rows={review.rejected} /> : null}
            {review.valid.length ? <Rows title="Rows to send" rows={review.valid} /> : null}
          </div>
        ) : null}
      </Panel>

      <Panel title="2. Message" hint="Plain text. The unsubscribe link and postal address are added under it.">
        {allHaveSubject && allHaveContent ? (
          <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">
            Using each recipient&apos;s subject and email content from the uploaded file ({leads.length} of {leads.length} rows). You don&apos;t need to fill in Subject or Message below.
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Saved templates">
            {(props) => (
              <select {...props} className={select} value={templateId} onChange={(e) => chooseTemplate(e.target.value)}>
                <option value="">New message</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Template name">
            {(props) => <Input {...props} maxLength={80} value={templateName} onChange={(e) => setTemplateName(e.target.value)} className={input} />}
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Insert</span>
          {PLACEHOLDERS.map((p) => (
            <Button key={p} type="button" variant="outline" className={button} onClick={() => insert(p)}>
              {`{{${p}}}`}
            </Button>
          ))}
        </div>
        <Field
          label={allHaveSubject ? "Subject (optional — using lead file)" : someHaveSubject ? "Fallback subject" : "Subject"}
          hint={
            allHaveSubject
              ? `Auto-fetched subject for all ${withSubject} recipients from the uploaded file. Leave blank unless you want a fallback.`
              : someHaveSubject
                ? `${withSubject} of ${leads.length} recipients have a subject in the file. This subject will be used for the remaining ${leads.length - withSubject}.`
                : undefined
          }
        >
          {(props) => (
            <Input
              {...props}
              ref={subjectRef}
              maxLength={200}
              value={subject}
              onFocus={() => (lastField.current = "subject")}
              onChange={(e) => setSubject(e.target.value)}
              className={input}
            />
          )}
        </Field>
        <Field
          label={allHaveContent ? "Message (optional — using lead file content)" : someHaveContent ? "Fallback message" : "Message"}
          hint={
            allHaveContent
              ? `Auto-fetched email content for all ${withContent} recipients from the uploaded file. Leave blank unless you want a fallback.`
              : someHaveContent
                ? `${withContent} of ${leads.length} recipients have email content in the file. This message will be sent to the remaining ${leads.length - withContent}.`
                : undefined
          }
        >
          {(props) => (
            <textarea
              {...props}
              ref={bodyRef}
              rows={10}
              maxLength={10_000}
              value={body}
              onFocus={() => (lastField.current = "body")}
              onChange={(e) => setBody(e.target.value)}
              className={`${controlClass} py-2 leading-relaxed`}
            />
          )}
        </Field>
        {faults.length ? (
          <ul role="alert" className="text-sm text-destructive">
            {faults.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {templateId ? (
            <Button type="button" variant="outline" className={button} disabled={pending || !canSaveTemplate} onClick={() => saveTemplate(false)}>
              Update template
            </Button>
          ) : null}
          <Button type="button" variant="outline" className={button} disabled={pending || !canSaveTemplate || !templateName.trim()} onClick={() => saveTemplate(true)}>
            Save as new template
          </Button>
          {templateId ? (
            <Button type="button" variant="ghost" className={button} disabled={pending} onClick={deleteTemplate}>
              Delete template
            </Button>
          ) : null}
        </div>
      </Panel>

      <Panel title="3. Preview">
        {preview ? (
          <>
            {leads.length > 1 ? (
              <div className="flex items-center gap-2 text-sm">
                <Button type="button" variant="outline" className={button} disabled={sample === 0} onClick={() => setSample(sample - 1)}>
                  Previous
                </Button>
                <span className="tabular-nums">
                  {sample + 1} of {leads.length}
                </span>
                <Button type="button" variant="outline" className={button} disabled={sample >= leads.length - 1} onClick={() => setSample(sample + 1)}>
                  Next
                </Button>
                {lead?.emailSubject || lead?.emailContent ? (
                  <span className="text-xs text-muted-foreground">
                    Using {lead.emailSubject && lead.emailContent ? "subject & content" : lead.emailSubject ? "subject" : "content"} from file
                  </span>
                ) : null}
              </div>
            ) : lead?.emailSubject || lead?.emailContent ? (
              <p className="text-xs text-muted-foreground">
                Using {lead.emailSubject && lead.emailContent ? "subject & content" : lead.emailSubject ? "subject" : "content"} from file
              </p>
            ) : null}
            <Sample message={preview} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Upload a file and write a message (or include an email content column) to see it here.</p>
        )}
      </Panel>

      <Panel title="4. Send">
        <Field label="Campaign name" hint="Only you see this.">
          {(props) => <Input {...props} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={input} />}
        </Field>
        {senderOptions.length > 0 ? (
          <Field label="Send from" hint="If this mailbox reaches its limit, sending automatically switches to the next active account.">
            {(props) => (
              <select
                {...props}
                value={selectedSender}
                onChange={(e) => setSelectedSender(e.target.value)}
                className="h-11 w-full rounded-md border border-input bg-card px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm"
              >
                <option value="">Auto (priority order with failover)</option>
                {senderOptions.map((s) => (
                  <option key={s.email} value={s.email}>
                    {s.email}
                    {s.label ? ` (${s.label})` : ""}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className={button} disabled={pending || !ready || !lead} onClick={sendTest}>
            Send test to myself
          </Button>
          <Button
            type="button"
            className={button}
            disabled={pending || blocked.length > 0}
            onClick={() => {
              setError("");
              setConsent(false);
              setRequestKey(crypto.randomUUID());
            }}
          >
            Review and send
          </Button>
        </div>
        <p className="text-sm break-words text-muted-foreground">The test goes to {adminEmail}.</p>
        {blocked.length ? (
          <ul className="list-disc pl-5 text-sm text-muted-foreground">
            {blocked.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm break-words text-destructive">
            {error}
          </p>
        ) : null}
      </Panel>

      <AlertDialog open={requestKey !== null} onOpenChange={(open) => !open && !pending && setRequestKey(null)}>
        <AlertDialogContent className="max-h-[85svh] overflow-y-auto data-[size=default]:sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Send this campaign?</AlertDialogTitle>
            <AlertDialogDescription>
              From {effectiveFrom} to {leads.length} {leads.length === 1 ? "person" : "people"}, one email each.
              {testMode ? ` Test mode: all of them are delivered to ${adminEmail} instead.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {preview ? <Sample message={preview} /> : null}
          <label className="flex items-start gap-2 text-sm leading-relaxed">
            <input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            These recipients agreed to be contacted.
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Back</AlertDialogCancel>
            <Button disabled={!consent || pending} onClick={start}>
              Start sending
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Sample({ message }: { message: ReturnType<typeof buildMessage> }) {
  return (
    <div className="min-w-0 rounded-md border bg-muted/40 p-3 text-sm">
      <p className="break-words text-muted-foreground">
        To: {message.to.name} &lt;{message.to.address}&gt;
      </p>
      <p className="mt-1 font-medium break-words">{message.subject}</p>
      <p className="mt-3 break-words whitespace-pre-wrap">{message.text}</p>
    </div>
  );
}

function Rows({ title, rows }: { title: string; rows: (Lead | Rejected)[] }) {
  const rejected = "reason" in rows[0];
  const hasSubject = rows.some((r) => Boolean(r.emailSubject));
  const hasContent = rows.some((r) => Boolean(r.emailContent));
  return (
    <details open={rejected} className="text-sm">
      <summary className="min-h-11 cursor-pointer content-center font-medium md:min-h-9">
        {title} ({rows.length})
      </summary>
      <div className="max-h-72 overflow-auto rounded-md border" tabIndex={0} role="region" aria-label={title}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Row</TableHead>
              {rejected ? <TableHead>Reason</TableHead> : null}
              <TableHead>Name</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Email</TableHead>
              {hasSubject ? <TableHead>Subject</TableHead> : null}
              {hasContent ? <TableHead>Email content</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.row}>
                <TableCell className="tabular-nums">{r.row}</TableCell>
                {"reason" in r ? <TableCell className="text-destructive">{r.reason}</TableCell> : null}
                <TableCell>{r.name}</TableCell>
                <TableCell>{r.companyName}</TableCell>
                <TableCell>{r.email}</TableCell>
                {hasSubject ? (
                  <TableCell className="max-w-56 truncate text-muted-foreground" title={r.emailSubject ?? ""}>
                    {r.emailSubject || "—"}
                  </TableCell>
                ) : null}
                {hasContent ? (
                  <TableCell className="max-w-72 truncate text-muted-foreground" title={r.emailContent ?? ""}>
                    {r.emailContent || "—"}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
