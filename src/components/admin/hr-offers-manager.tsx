"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2Icon, CopyIcon, FileTextIcon, MailIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  COMPENSATION_TYPES,
  EMPLOYEE_CATEGORIES,
  OFFER_STATUS_LABELS,
  WORK_MODES,
  compensationSummary,
  formatLongDate,
  type CompensationType,
  type EmployeeCategory,
  type JobOfferRecord,
  type OfferStatus,
} from "@/lib/hr-schema";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field, Panel, controlClass } from "./content-form";

const todayIso = () => new Date().toISOString().slice(0, 10);

type OfferFormState = {
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateAddress: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  workMode: string;
  compensationType: CompensationType;
  salaryAmount: string;
  commissionRate: string;
  joiningDate: string;
  expiresAt: string;
  probationPeriod: string;
  reportingTo: string;
  terms: string;
  sendEmail: boolean;
};

const blankOffer = (): OfferFormState => ({
  candidateName: "",
  candidateEmail: "",
  candidatePhone: "",
  candidateAddress: "",
  designation: "",
  department: "",
  category: "ENGINEER",
  workMode: "Remote",
  compensationType: "MONTHLY_SALARY",
  salaryAmount: "",
  commissionRate: "",
  joiningDate: todayIso(),
  expiresAt: "",
  probationPeriod: "3 months",
  reportingTo: "",
  terms: "",
  sendEmail: true,
});

export function HrOffersManager({ offers }: { offers: JobOfferRecord[] }) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<OfferStatus | "ALL">("ALL");
  const [editing, setEditing] = React.useState<JobOfferRecord | "new" | null>(null);
  const [form, setForm] = React.useState<OfferFormState>(blankOffer);
  const [error, setError] = React.useState("");
  const [converting, setConverting] = React.useState<JobOfferRecord | null>(null);
  const [deleting, setDeleting] = React.useState<JobOfferRecord | null>(null);
  const [pending, startTransition] = React.useTransition();

  const visible = filter === "ALL" ? offers : offers.filter((o) => o.status === filter);
  const signedCount = offers.filter((o) => o.status === "SIGNED").length;

  function openNew() {
    setEditing("new");
    setForm(blankOffer());
    setError("");
  }

  function openEdit(offer: JobOfferRecord) {
    setEditing(offer);
    setForm({
      candidateName: offer.candidateName,
      candidateEmail: offer.candidateEmail,
      candidatePhone: offer.candidatePhone,
      candidateAddress: offer.candidateAddress,
      designation: offer.designation,
      department: offer.department,
      category: offer.category,
      workMode: offer.workMode,
      compensationType: offer.compensationType,
      salaryAmount: offer.salaryAmount,
      commissionRate: offer.commissionRate,
      joiningDate: offer.joiningDate,
      expiresAt: offer.expiresAt ?? "",
      probationPeriod: offer.probationPeriod,
      reportingTo: offer.reportingTo,
      terms: offer.terms,
      sendEmail: false,
    });
    setError("");
  }

  function setCategory(category: EmployeeCategory) {
    setForm((prev) => ({
      ...prev,
      category,
      compensationType:
        category === "COMMISSION"
          ? "COMMISSION_PER_ORDER"
          : category === "INTERN"
            ? "STIPEND"
            : prev.compensationType === "COMMISSION_PER_ORDER" || prev.compensationType === "STIPEND"
              ? "MONTHLY_SALARY"
              : prev.compensationType,
    }));
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    startTransition(async () => {
      const isNew = editing === "new";
      const res = await callApi<{ offer?: JobOfferRecord; emailSent?: boolean; emailError?: string }>(
        isNew ? "/api/admin/hr/offers" : `/api/admin/hr/offers/${editing.id}`,
        isNew ? "POST" : "PATCH",
        form,
      );
      if (!res.ok) return setError(res.message);
      if (isNew) {
        if (res.data.emailSent) toast.success("Offer letter created and emailed to candidate!");
        else if (form.sendEmail && res.data.emailError) toast.warning(`Offer created, but email failed: ${res.data.emailError}`);
        else toast.success("Offer letter created");
      } else {
        toast.success("Offer letter updated");
      }
      setEditing(null);
      router.refresh();
    });
  }

  function copyLink(offer: JobOfferRecord) {
    const url = `${window.location.origin}/hr/offer/${offer.shareToken}`;
    void navigator.clipboard.writeText(url).then(
      () => toast.success("Signing link copied"),
      () => toast.error("Could not copy link"),
    );
  }

  function resend(offer: JobOfferRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/hr/offers/${offer.id}`, "PATCH", { action: "resend" });
      if (!res.ok) return void toast.error(res.message);
      toast.success(`Offer letter emailed to ${offer.candidateEmail}`);
      router.refresh();
    });
  }

  function approveAndConvert(offer: JobOfferRecord) {
    startTransition(async () => {
      const res = await callApi<{ emailSent?: boolean; emailError?: string }>(`/api/admin/hr/offers/${offer.id}`, "PATCH", {
        action: "convert",
      });
      if (!res.ok) return void toast.error(res.message);
      if (res.data.emailSent) toast.success("Approved! Added to Employees and Job Appointment Order emailed.");
      else if (res.data.emailError) toast.warning(`Converted to Employee, but appointment email failed: ${res.data.emailError}`);
      else toast.success("Approved! Converted to Appointment Order and added to Employees.");
      router.refresh();
    });
  }

  function remove(offer: JobOfferRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/hr/offers/${offer.id}`, "DELETE");
      if (!res.ok) return void toast.error(res.message);
      toast.success("Offer letter deleted");
      router.refresh();
    });
  }

  const showSalary = form.compensationType !== "COMMISSION_PER_ORDER";
  const showCommission = form.compensationType === "COMMISSION_PER_ORDER" || form.compensationType === "HYBRID";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[66ch] text-sm leading-relaxed text-muted-foreground">
          Issue e-signable Job Offer Letters. Once a candidate signs their offer online, review it here and click{" "}
          <strong>Approve &amp; Convert to Employee</strong> to automatically generate their Job Appointment Order and add them to Employees.
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/admin/hr" className={buttonVariants({ variant: "outline", className: "h-11 px-4 md:h-9" })}>
            All employees
          </Link>
          <Button type="button" className="h-11 px-4 md:h-9" onClick={openNew}>
            <PlusIcon />
            New offer letter
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={filter === "ALL" ? "default" : "outline"} size="sm" onClick={() => setFilter("ALL")}>
          All ({offers.length})
        </Button>
        <Button type="button" variant={filter === "SIGNED" ? "default" : "outline"} size="sm" onClick={() => setFilter("SIGNED")}>
          Signed — ready for review ({signedCount})
        </Button>
        <Button type="button" variant={filter === "SENT" ? "default" : "outline"} size="sm" onClick={() => setFilter("SENT")}>
          Awaiting signature ({offers.filter((o) => o.status === "SENT" || o.status === "DRAFT").length})
        </Button>
        <Button type="button" variant={filter === "CONVERTED" ? "default" : "outline"} size="sm" onClick={() => setFilter("CONVERTED")}>
          Converted ({offers.filter((o) => o.status === "CONVERTED").length})
        </Button>
      </div>

      {editing !== null ? (
        <form onSubmit={save}>
          <Panel title={editing === "new" ? "Create Job Offer Letter" : `Edit offer: ${editing.offerNumber}`} error={error}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Candidate name *">
                {(props) => (
                  <Input
                    {...props}
                    required
                    maxLength={120}
                    value={form.candidateName}
                    onChange={(e) => setForm({ ...form, candidateName: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Candidate email *">
                {(props) => (
                  <Input
                    {...props}
                    type="email"
                    required
                    maxLength={254}
                    value={form.candidateEmail}
                    onChange={(e) => setForm({ ...form, candidateEmail: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Candidate phone">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={40}
                    value={form.candidatePhone}
                    onChange={(e) => setForm({ ...form, candidatePhone: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Category *">
                {(props) => (
                  <select
                    {...props}
                    value={form.category}
                    onChange={(e) => setCategory(e.target.value as EmployeeCategory)}
                    className={`${controlClass} h-11 md:h-9`}
                  >
                    {EMPLOYEE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Designation / Role title *">
                {(props) => (
                  <Input
                    {...props}
                    required
                    maxLength={120}
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Department">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={80}
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Compensation type *">
                {(props) => (
                  <select
                    {...props}
                    value={form.compensationType}
                    onChange={(e) => setForm({ ...form, compensationType: e.target.value as CompensationType })}
                    className={`${controlClass} h-11 md:h-9`}
                  >
                    {COMPENSATION_TYPES.map((c) => (
                      <option key={c} value={c}>
                        {COMPENSATION_LABELS[c]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              {showSalary ? (
                <Field label={form.compensationType === "STIPEND" ? "Stipend amount" : "Monthly salary"}>
                  {(props) => (
                    <Input
                      {...props}
                      maxLength={80}
                      placeholder="e.g. PKR 120,000 / month"
                      value={form.salaryAmount}
                      onChange={(e) => setForm({ ...form, salaryAmount: e.target.value })}
                      className="h-11 bg-card md:h-9"
                    />
                  )}
                </Field>
              ) : null}
              {showCommission ? (
                <Field label="Commission rate per order">
                  {(props) => (
                    <Input
                      {...props}
                      maxLength={120}
                      placeholder="e.g. 15% per order or PKR 5,000 / order"
                      value={form.commissionRate}
                      onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
                      className="h-11 bg-card md:h-9"
                    />
                  )}
                </Field>
              ) : null}
              <Field label="Proposed joining date *">
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    required
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Offer valid until (optional)">
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Work mode">
                {(props) => (
                  <select
                    {...props}
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                    className={`${controlClass} h-11 md:h-9`}
                  >
                    {WORK_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Probation / Duration (optional)">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={80}
                    value={form.probationPeriod}
                    onChange={(e) => setForm({ ...form, probationPeriod: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Reporting to (optional)">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={120}
                    value={form.reportingTo}
                    onChange={(e) => setForm({ ...form, reportingTo: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
            </div>

            <Field label="Additional offer terms (optional)">
              {(props) => (
                <textarea
                  {...props}
                  rows={3}
                  maxLength={6000}
                  value={form.terms}
                  onChange={(e) => setForm({ ...form, terms: e.target.value })}
                  className={`${controlClass} py-2`}
                />
              )}
            </Field>

            {editing === "new" ? (
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={form.sendEmail}
                  onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })}
                />
                Automatically email the offer letter &amp; signing link to the candidate
              </label>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending} className="h-11 px-4 md:h-9">
                {pending ? "Saving…" : editing === "new" ? "Create offer letter" : "Save changes"}
              </Button>
              <Button type="button" variant="outline" disabled={pending} className="h-11 px-4 md:h-9" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </Panel>
        </form>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No offer letters here yet. Click “New offer letter” to send one to a candidate.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {visible.map((offer) => (
            <li key={offer.id} className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{offer.candidateName}</span>
                  <Badge variant={offer.status === "SIGNED" ? "default" : offer.status === "DECLINED" ? "destructive" : "outline"}>
                    {OFFER_STATUS_LABELS[offer.status]}
                  </Badge>
                  <Badge variant="secondary">{CATEGORY_LABELS[offer.category]}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {offer.offerNumber} · {offer.designation} · {compensationSummary(offer)} · Joining {formatLongDate(offer.joiningDate)}
                </p>
                <p className="text-xs text-muted-foreground">{offer.candidateEmail}</p>

                {offer.status === "SIGNED" ? (
                  <div className="mt-2 flex flex-wrap items-center gap-4 rounded-md border bg-muted/30 p-3 text-xs">
                    {offer.signatureData ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={offer.signatureData} alt="Candidate signature" className="h-10 rounded border bg-white px-2" />
                    ) : null}
                    <div>
                      <p className="font-medium text-foreground">
                        Signed by {offer.signedName} on {formatLongDate(offer.signedAt)}
                      </p>
                      {offer.signedCnicOrId ? <p className="text-muted-foreground">ID / CNIC: {offer.signedCnicOrId}</p> : null}
                    </div>
                  </div>
                ) : null}
                {offer.status === "DECLINED" && offer.declinedReason ? (
                  <p className="text-xs text-destructive">Reason: {offer.declinedReason}</p>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {offer.status === "SIGNED" ? (
                  <Button type="button" size="sm" disabled={pending} className="h-9 gap-1.5" onClick={() => setConverting(offer)}>
                    <CheckCircle2Icon className="size-4" />
                    Approve &amp; Convert to Employee
                  </Button>
                ) : null}
                <Link
                  href={`/hr/offer/${offer.shareToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm", className: "h-9 gap-1.5" })}
                >
                  <FileTextIcon className="size-3.5" />
                  View / PDF
                </Link>
                {offer.status !== "CONVERTED" ? (
                  <>
                    <Button type="button" variant="ghost" size="icon" className="size-9 text-muted-foreground" title="Copy signing link" onClick={() => copyLink(offer)}>
                      <CopyIcon />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" disabled={pending} className="size-9 text-muted-foreground" title="Email offer letter" onClick={() => resend(offer)}>
                      <MailIcon />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="size-9 text-muted-foreground" title="Edit offer" onClick={() => openEdit(offer)}>
                      <PencilIcon />
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground hover:text-destructive"
                  title="Delete offer"
                  onClick={() => setDeleting(offer)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={converting !== null} onOpenChange={(open) => !open && setConverting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve &amp; convert to employee?</AlertDialogTitle>
            <AlertDialogDescription>
              {converting
                ? `This will add “${converting.signedName || converting.candidateName}” to Employees, generate their official Job Appointment Order, and email it to ${converting.candidateEmail}.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (converting) approveAndConvert(converting);
                setConverting(null);
              }}
            >
              Approve &amp; Issue Appointment Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this offer letter?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `Offer ${deleting.offerNumber} for ${deleting.candidateName} will be permanently removed.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove(deleting);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
