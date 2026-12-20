"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import type { JobOfferRecord } from "@/lib/hr-schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function OfferSignForm({ offer }: { offer: JobOfferRecord }) {
  const router = useRouter();
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const drawing = React.useRef(false);
  const [hasDrawn, setHasDrawn] = React.useState(false);

  const [signedName, setSignedName] = React.useState(offer.candidateName);
  const [signedCnicOrId, setSignedCnicOrId] = React.useState("");
  const [candidatePhone, setCandidatePhone] = React.useState(offer.candidatePhone);
  const [candidateAddress, setCandidateAddress] = React.useState(offer.candidateAddress);
  const [agreed, setAgreed] = React.useState(false);
  const [declining, setDeclining] = React.useState(false);
  const [declinedReason, setDeclinedReason] = React.useState("");
  const [error, setError] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawing.current = true;
    const { x, y } = getPoint(e);
    ctx.strokeStyle = "#1b1b1b";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  }

  function onPointerUp() {
    drawing.current = false;
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  function submitSign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!signedName.trim()) return setError("Please type your full legal name.");
    if (!agreed) return setError("Please confirm that you accept the terms of this offer.");

    const signatureData = hasDrawn && canvasRef.current ? canvasRef.current.toDataURL("image/png") : "";
    startTransition(async () => {
      const res = await callApi(`/api/hr/offers/${offer.shareToken}`, "POST", {
        action: "sign",
        signedName,
        signedCnicOrId,
        candidatePhone,
        candidateAddress,
        signatureData,
      });
      if (!res.ok) return setError(res.message);
      toast.success("Offer letter signed! Our HR team will review it and issue your Appointment Order.");
      router.refresh();
    });
  }

  function submitDecline() {
    setError("");
    startTransition(async () => {
      const res = await callApi(`/api/hr/offers/${offer.shareToken}`, "POST", {
        action: "decline",
        declinedReason,
      });
      if (!res.ok) return setError(res.message);
      toast.success("Offer declined.");
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border bg-card p-6 shadow-sm print:hidden sm:p-8">
      <h2 className="text-lg font-semibold">Accept &amp; Sign Offer Letter</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Review the offer above. Once you sign, our HR team will review your acceptance and issue your official Job Appointment Order.
      </p>

      <form onSubmit={submitSign} className="mt-6 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Full legal name *</span>
            <Input required maxLength={120} value={signedName} onChange={(e) => setSignedName(e.target.value)} className="h-11 bg-background" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">CNIC / National ID (optional)</span>
            <Input maxLength={60} value={signedCnicOrId} onChange={(e) => setSignedCnicOrId(e.target.value)} className="h-11 bg-background" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Phone number</span>
            <Input maxLength={40} value={candidatePhone} onChange={(e) => setCandidatePhone(e.target.value)} className="h-11 bg-background" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Address (optional)</span>
            <Input maxLength={400} value={candidateAddress} onChange={(e) => setCandidateAddress(e.target.value)} className="h-11 bg-background" />
          </label>
        </div>

        <div className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium">Draw your signature (optional)</span>
            {hasDrawn ? (
              <Button type="button" variant="ghost" size="sm" onClick={clearSignature}>
                Clear
              </Button>
            ) : null}
          </div>
          <canvas
            ref={canvasRef}
            width={640}
            height={160}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="h-36 w-full touch-none rounded-md border border-dashed bg-white"
          />
        </div>

        <label className="flex items-start gap-2.5 text-sm leading-relaxed">
          <input type="checkbox" className="mt-1 size-4 shrink-0" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>I have read and accept the terms and conditions of this Job Offer Letter.</span>
        </label>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button type="submit" disabled={pending} className="h-11 px-5">
            {pending ? "Submitting…" : "Accept & Sign Offer"}
          </Button>
          <Button type="button" variant="outline" disabled={pending} className="h-11 px-4" onClick={() => setDeclining((v) => !v)}>
            Decline offer
          </Button>
        </div>
      </form>

      {declining ? (
        <div className="mt-6 flex flex-col gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm font-medium">Decline this offer?</p>
          <Input
            placeholder="Optional reason"
            maxLength={400}
            value={declinedReason}
            onChange={(e) => setDeclinedReason(e.target.value)}
            className="h-11 bg-background"
          />
          <div className="flex gap-2">
            <Button type="button" variant="destructive" disabled={pending} onClick={submitDecline}>
              Confirm decline
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setDeclining(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
