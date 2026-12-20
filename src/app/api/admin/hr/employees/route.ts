import { adminGuard, fail, ok, readJson, serverError } from "@/lib/api";
import { createEmployeeRecord, listEmployees, sendAppointmentEmail } from "@/lib/hr";
import { employeeSchema } from "@/lib/hr-schema";

export async function GET(req: Request) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  try {
    const employees = await listEmployees();
    return ok({ employees: employees ?? [] });
  } catch {
    console.error("admin: list_employees_failed");
    return serverError();
  }
}

/** Creates an employee, auto-generates their Job Appointment Order, and emails it to them. */
export async function POST(req: Request) {
  const denied = await adminGuard(req, "hr");
  if (denied) return denied;
  const parsed = employeeSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "invalid", parsed.error.issues[0]?.message ?? "Check the employee details.");

  const { sendEmail, ...data } = parsed.data;
  try {
    const employee = await createEmployeeRecord(data);
    const emailResult = sendEmail ? await sendAppointmentEmail(employee) : { sent: false };
    return ok({ employee, emailSent: emailResult.sent, emailError: emailResult.error }, 201);
  } catch {
    console.error("admin: create_employee_failed");
    return serverError();
  }
}
