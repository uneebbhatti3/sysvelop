import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getEmployeeByToken } from "@/lib/hr";
import { AppointmentLetterDocument } from "@/components/hr/letter-document";
import { PrintButton } from "@/components/invoices/print-button";

export const metadata: Metadata = {
  title: "Job Appointment Order",
  robots: { index: false, follow: false },
};

export default function AppointmentLetterPage({ params }: PageProps<"/hr/appointment/[token]">) {
  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:py-12">
      <Suspense fallback={<p role="status" className="mx-auto max-w-4xl text-sm text-muted-foreground">Loading appointment order…</p>}>
        <AppointmentLetter params={params} />
      </Suspense>
    </main>
  );
}

async function AppointmentLetter({ params }: Pick<PageProps<"/hr/appointment/[token]">, "params">) {
  await connection();
  const employee = await getEmployeeByToken((await params).token);
  if (!employee) notFound();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="flex justify-end print:hidden">
        <PrintButton label="Download / Print PDF" />
      </div>
      <AppointmentLetterDocument employee={employee} className="rounded-lg border shadow-sm" />
    </div>
  );
}
