import { adminGuard, fail, notFound, ok, readJson, serverError } from "@/lib/api";
import { db } from "@/lib/db";
import { getEmployee, sendAppointmentEmail } from "@/lib/hr";
import { employeeSchema } from "@/lib/hr-schema";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/hr/employees/[id]">) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  const raw = (await readJson(req)) as { action?: string } | undefined;
  try {
    const existing = await getEmployee(id);
    if (!existing) return notFound();

    if (raw?.action === "resend") {
      const result = await sendAppointmentEmail(existing);
      if (!result.sent) return fail(502, "email_failed", result.error ?? "Appointment email could not be sent.");
      return ok({ ok: true });
    }

    const parsed = employeeSchema.safeParse(raw);
    if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the employee details.");
    const d = parsed.data;

    await db()`
      update employees set
        full_name = ${d.fullName},
        email = ${d.email},
        phone = ${d.phone},
        cnic_or_id = ${d.cnicOrId},
        address = ${d.address},
        designation = ${d.designation},
        department = ${d.department},
        category = ${d.category},
        work_mode = ${d.workMode},
        compensation_type = ${d.compensationType},
        salary_amount = ${d.salaryAmount},
        commission_rate = ${d.commissionRate},
        joining_date = ${d.joiningDate},
        probation_period = ${d.probationPeriod},
        reporting_to = ${d.reportingTo},
        terms = ${d.terms},
        status = ${d.status},
        updated_at = now()
      where id = ${id}
    `;
    return ok({ ok: true });
  } catch {
    console.error("admin: update_employee_failed");
    return serverError();
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/hr/employees/[id]">) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!id || id.length > 64) return notFound();

  try {
    const { count } = await db()`delete from employees where id = ${id}`;
    if (!count) return notFound();
    return ok({ ok: true });
  } catch {
    console.error("admin: delete_employee_failed");
    return serverError();
  }
}
