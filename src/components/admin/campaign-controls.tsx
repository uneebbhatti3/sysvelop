"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import type { CampaignAction, CampaignStatus } from "@/lib/campaign/store";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const button = "h-11 px-4 md:h-9";

export function SendingNotice({ problems }: { problems: string[] }) {
  if (!problems.length) return null;
  return (
    <div role="status" className="rounded-lg border bg-card p-4 text-sm leading-relaxed">
      <p className="font-medium">Campaigns can&apos;t be sent from this server yet.</p>
      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

const CONFIRM = {
  cancel: { title: "Cancel this campaign?", text: "Leads still waiting will not be emailed. This can't be undone.", yes: "Cancel campaign" },
  retry: {
    title: "Retry the failed rows?",
    text: "Rows that may already have been sent are left as they are, so nobody gets the email twice.",
    yes: "Retry",
  },
};

export function CampaignControls({
  id,
  status,
  retryable,
  runHere,
  senderEmail = "",
  senderOptions = [],
}: {
  id: string;
  status: CampaignStatus;
  retryable: number;
  runHere: boolean;
  senderEmail?: string;
  senderOptions?: { email: string; label: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [confirm, setConfirm] = React.useState<keyof typeof CONFIRM | null>(null);
  const [selectedSender, setSelectedSender] = React.useState(senderEmail);

  // While a campaign is going out, this page asks the server to send what is due and keeps the
  // statuses current.
  React.useEffect(() => {
    if (status !== "SENDING") return;
    const update = async () => {
      if (runHere) await callApi("/api/admin/campaigns/run", "POST");
      router.refresh();
    };
    if (runHere) update();
    const timer = setInterval(update, runHere ? 5_000 : 15_000);
    return () => clearInterval(timer);
  }, [status, runHere, router]);
  // Pages are hidden, not unmounted, on navigation: don't come back to an open dialog.
  React.useLayoutEffect(() => () => setConfirm(null), []);

  const run = (action: CampaignAction) => {
    setConfirm(null);
    startTransition(async () => {
      const result = await callApi(`/api/admin/campaigns/${id}`, "PATCH", { action });
      if (!result.ok) toast.error(result.message);
      router.refresh();
    });
  };

  const setSender = (nextEmail: string) => {
    setSelectedSender(nextEmail);
    startTransition(async () => {
      const result = await callApi(`/api/admin/campaigns/${id}`, "PATCH", { action: "set_sender", senderEmail: nextEmail });
      if (!result.ok) {
        toast.error(result.message);
        setSelectedSender(senderEmail);
        return;
      }
      toast.success(nextEmail ? `Sending from ${nextEmail} (with auto-failover).` : "Switched to auto priority order.");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {(status === "SENDING" || status === "PAUSED") && senderOptions.length > 0 ? (
        <select
          aria-label="Send from"
          disabled={pending}
          value={selectedSender}
          onChange={(e) => setSender(e.target.value)}
          className="h-11 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9"
        >
          <option value="">Auto (priority order)</option>
          {senderOptions.map((s) => (
            <option key={s.email} value={s.email}>
              From: {s.email}
            </option>
          ))}
        </select>
      ) : null}
      {status === "SENDING" ? (
        <Button variant="outline" className={button} disabled={pending} onClick={() => run("pause")}>
          Pause
        </Button>
      ) : null}
      {status === "PAUSED" ? (
        <Button className={button} disabled={pending} onClick={() => run("resume")}>
          Resume
        </Button>
      ) : null}
      {retryable && status !== "CANCELLED" ? (
        <Button variant="outline" className={button} disabled={pending} onClick={() => setConfirm("retry")}>
          Retry failed ({retryable})
        </Button>
      ) : null}
      {status === "SENDING" || status === "PAUSED" ? (
        <Button variant="destructive" className={button} disabled={pending} onClick={() => setConfirm("cancel")}>
          Cancel campaign
        </Button>
      ) : null}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        {confirm ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{CONFIRM[confirm].title}</AlertDialogTitle>
              <AlertDialogDescription>{CONFIRM[confirm].text}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Back</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(confirm)}>{CONFIRM[confirm].yes}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </div>
  );
}

export function SuppressionForm() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [pending, startTransition] = React.useTransition();
  const id = React.useId();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await callApi("/api/admin/campaigns/suppressions", "POST", { email });
          if (!result.ok) return setError(result.message);
          setError("");
          setEmail("");
          router.refresh();
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        Email address
      </label>
      <div className="flex gap-2">
        <Input id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 max-w-sm bg-card md:h-9" />
        <Button type="submit" variant="outline" className={button} disabled={pending}>
          Add
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
