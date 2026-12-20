"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileTextIcon, MailIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import {
  CATEGORY_LABELS,
  COMPENSATION_LABELS,
  COMPENSATION_TYPES,
  EMPLOYEE_CATEGORIES,
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_LABELS,
  WORK_MODES,
  compensationSummary,
  formatLongDate,
  type CompensationType,
  type EmployeeCategory,
  type EmployeeRecord,
  type EmployeeStatus,
} from "@/lib/hr-schema";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

type FormState = {
  fullName: string;
  email: string;
  phone: string;
  cnicOrId: string;
  address: string;
  designation: string;
  department: string;
  category: EmployeeCategory;
  workMode: string;
  compensationType: CompensationType;
  salaryAmount: string;
  commissionRate: string;
  joiningDate: string;
  probationPeriod: string;
  reportingTo: string;
  terms: string;
  status: EmployeeStatus;
  sendEmail: boolean;
};

const blankForm = (): FormState => ({
  fullName: "",
  email: "",
  phone: "",
  cnicOrId: "",
  address: "",
  designation: "",
  department: "",
  category: "ENGINEER",
  workMode: "Remote",
  compensationType: "MONTHLY_SALARY",
  salaryAmount: "",
  commissionRate: "",
  joiningDate: todayIso(),
  probationPeriod: "3 months",
  reportingTo: "",
  terms: "",
  status: "ACTIVE",
  sendEmail: true,
});

export function HrEmployeesManager({ employees }: { employees: EmployeeRecord[] }) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<EmployeeCategory | "ALL">("ALL");
  const [editing, setEditing] = React.useState<EmployeeRecord | "new" | null>(null);
  const [form, setForm] = React.useState<FormState>(blankForm);
  const [error, setError] = React.useState("");
  const [deleting, setDeleting] = React.useState<EmployeeRecord | null>(null);
  const [pending, startTransition] = React.useTransition();

  const visible = filter === "ALL" ? employees : employees.filter((e) => e.category === filter);

  function openNew() {
    setEditing("new");
    setForm(blankForm());
    setError("");
  }

  function openEdit(emp: EmployeeRecord) {
    setEditing(emp);
    setForm({
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      cnicOrId: emp.cnicOrId,
      address: emp.address,
      designation: emp.designation,
      department: emp.department,
      category: emp.category,
      workMode: emp.workMode,
      compensationType: emp.compensationType,
      salaryAmount: emp.salaryAmount,
      commissionRate: emp.commissionRate,
      joiningDate: emp.joiningDate,
      probationPeriod: emp.probationPeriod,
      reportingTo: emp.reportingTo,
      terms: emp.terms,
      status: emp.status,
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
      const res = await callApi<{ employee?: EmployeeRecord; emailSent?: boolean; emailError?: string }>(
        isNew ? "/api/admin/hr/employees" : `/api/admin/hr/employees/${editing.id}`,
        isNew ? "POST" : "PATCH",
        form,
      );
      if (!res.ok) return setError(res.message);
      if (isNew) {
        if (res.data.emailSent) toast.success("Employee added and Job Appointment Order emailed!");
        else if (form.sendEmail && res.data.emailError) toast.warning(`Employee added, but email failed: ${res.data.emailError}`);
        else toast.success("Employee added and Job Appointment Order generated.");
      } else {
        toast.success("Employee updated");
      }
      setEditing(null);
      router.refresh();
    });
  }

  function resend(emp: EmployeeRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/hr/employees/${emp.id}`, "PATCH", { action: "resend" });
      if (!res.ok) return void toast.error(res.message);
      toast.success(`Appointment letter emailed to ${emp.email}`);
      router.refresh();
    });
  }

  function remove(emp: EmployeeRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/hr/employees/${emp.id}`, "DELETE");
      if (!res.ok) return void toast.error(res.message);
      toast.success("Employee removed");
      router.refresh();
    });
  }

  const showSalary = form.compensationType !== "COMMISSION_PER_ORDER";
  const showCommission = form.compensationType === "COMMISSION_PER_ORDER" || form.compensationType === "HYBRID";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[66ch] text-sm leading-relaxed text-muted-foreground">
          Manage staff, engineers, internees, and commission-per-order team members. Adding an employee automatically generates and emails their
          Job Appointment Order, which you can download anytime.
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/admin/hr/offers" className={buttonVariants({ variant: "outline", className: "h-11 px-4 md:h-9" })}>
            Job offer letters
          </Link>
          <Button type="button" className="h-11 px-4 md:h-9" onClick={openNew}>
            <PlusIcon />
            Add employee
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={filter === "ALL" ? "default" : "outline"} size="sm" onClick={() => setFilter("ALL")}>
          All ({employees.length})
        </Button>
        {EMPLOYEE_CATEGORIES.map((cat) => (
          <Button key={cat} type="button" variant={filter === cat ? "default" : "outline"} size="sm" onClick={() => setFilter(cat)}>
            {CATEGORY_LABELS[cat]} ({employees.filter((e) => e.category === cat).length})
          </Button>
        ))}
      </div>

      {editing !== null ? (
        <form onSubmit={save}>
          <Panel
            title={editing === "new" ? "Add employee & issue Appointment Order" : `Edit employee: ${editing.fullName}`}
            error={error}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Full name *">
                {(props) => (
                  <Input
                    {...props}
                    required
                    maxLength={120}
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Email *">
                {(props) => (
                  <Input
                    {...props}
                    type="email"
                    required
                    maxLength={254}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Phone">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={40}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
                    placeholder="e.g. Full Stack Engineer, Sales Partner"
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
                    placeholder="e.g. Engineering, Growth, Operations"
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
              <Field label="Joining date *">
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
              <Field label="CNIC / National ID (optional)">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={60}
                    value={form.cnicOrId}
                    onChange={(e) => setForm({ ...form, cnicOrId: e.target.value })}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Probation / Duration (optional)">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={80}
                    placeholder="e.g. 3 months"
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
              {editing !== "new" ? (
                <Field label="Status">
                  {(props) => (
                    <select
                      {...props}
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeStatus })}
                      className={`${controlClass} h-11 md:h-9`}
                    >
                      {EMPLOYEE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {EMPLOYEE_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : null}
            </div>

            <Field label="Address (optional)">
              {(props) => (
                <Input
                  {...props}
                  maxLength={400}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="h-11 bg-card md:h-9"
                />
              )}
            </Field>

            <Field label="Additional terms / notes on Appointment Order (optional)">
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
                Automatically send the Job Appointment Order to the employee&apos;s email
              </label>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending} className="h-11 px-4 md:h-9">
                {pending ? "Saving…" : editing === "new" ? "Add employee & issue letter" : "Save changes"}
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
          No employees in this category yet. Click “Add employee” or approve a signed Job Offer Letter.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Role &amp; Category</TableHead>
                <TableHead>Compensation</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((emp) => (
                <TableRow key={emp.id}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{emp.fullName}</span>
                      <Badge variant={emp.status === "ACTIVE" ? "secondary" : "outline"}>{EMPLOYEE_STATUS_LABELS[emp.status]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {emp.employeeCode} · {emp.email}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{emp.designation}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge variant="outline">{CATEGORY_LABELS[emp.category]}</Badge>
                      {emp.department ? <span className="text-xs text-muted-foreground">{emp.department}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{compensationSummary(emp)}</TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{formatLongDate(emp.joiningDate)}</TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1">
                      <Link
                        href={`/hr/appointment/${emp.appointmentToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({ variant: "outline", size: "sm", className: "h-9 gap-1.5" })}
                        title="View or download Job Appointment Order (PDF)"
                      >
                        <FileTextIcon className="size-3.5" />
                        Letter
                      </Link>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={pending}
                        className="size-9 text-muted-foreground"
                        title="Email Appointment Order to employee"
                        aria-label={`Email appointment letter to ${emp.fullName}`}
                        onClick={() => resend(emp)}
                      >
                        <MailIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9 text-muted-foreground"
                        aria-label={`Edit ${emp.fullName}`}
                        onClick={() => openEdit(emp)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9 text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${emp.fullName}`}
                        onClick={() => setDeleting(emp)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this employee record?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `“${deleting.fullName}” (${deleting.employeeCode}) and their appointment order link will be permanently removed.` : null}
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
