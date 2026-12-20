import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getOfferByToken } from "@/lib/hr";
import { formatLongDate } from "@/lib/hr-schema";
import { OfferLetterDocument } from "@/components/hr/letter-document";
import { OfferSignForm } from "@/components/hr/offer-sign-form";
import { PrintButton } from "@/components/invoices/print-button";

export const metadata: Metadata = {
  title: "Job Offer Letter",
  robots: { index: false, follow: false },
};

export default function PublicOfferPage({ params }: PageProps<"/hr/offer/[token]">) {
  return (
    <main className="min-h-svh bg-muted/40 px-4 py-8 sm:py-12">
      <Suspense fallback={<p role="status" className="mx-auto max-w-4xl text-sm text-muted-foreground">Loading offer letter…</p>}>
        <PublicOffer params={params} />
      </Suspense>
    </main>
  );
}

async function PublicOffer({ params }: Pick<PageProps<"/hr/offer/[token]">, "params">) {
  await connection();
  const offer = await getOfferByToken((await params).token);
  if (!offer) notFound();

  const expired = Boolean(offer.expiresAt && new Date(`${offer.expiresAt}T23:59:59Z`) < new Date());
  const canSign = (offer.status === "SENT" || offer.status === "DRAFT") && !expired;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        {offer.status === "SIGNED" ? (
          <p role="status" className="rounded-md border border-emerald-600/30 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Signed on {formatLongDate(offer.signedAt)}. Our HR team is reviewing your acceptance and will email your Appointment Order shortly.
          </p>
        ) : offer.status === "CONVERTED" ? (
          <p role="status" className="rounded-md border border-emerald-600/30 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Approved! Your Job Appointment Order has been issued and emailed to you.
          </p>
        ) : offer.status === "DECLINED" ? (
          <p role="status" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            This offer letter was declined.
          </p>
        ) : expired ? (
          <p role="status" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            This offer letter expired on {formatLongDate(offer.expiresAt)}. Please contact HR.
          </p>
        ) : (
          <span />
        )}
        <PrintButton label="Download / Print PDF" variant="outline" />
      </div>

      <OfferLetterDocument offer={offer} className="rounded-lg border shadow-sm" />

      {canSign ? <OfferSignForm offer={offer} /> : null}
    </div>
  );
}
